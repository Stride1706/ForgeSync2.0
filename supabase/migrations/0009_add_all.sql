-- ForgeSync Rebuild — 0009 "Add All" (19 Dec 2026)
-- Apply in the Supabase SQL Editor AFTER 0001–0008, in order. Additive only:
-- no existing table is dropped or narrowed, no real data / seeds are inserted.
-- Idempotent-ish: safe to re-run (create table/index if not exists,
-- drop policy/trigger if exists, create or replace functions/view, bucket
-- upsert). It cannot repair a half-applied earlier migration.
--
-- Adds: notification preferences + web-push subscriptions, family portal
-- updates/messages, progress notes (incl. voice transcripts), participant
-- documents metadata + private Storage bucket, calendar feed tokens (hash
-- only), MFA enrolment audit, care plans + printable report metadata,
-- audit-trail view/indexes, worker availability, shift swap requests,
-- expense/mileage claims, organisation onboarding state, and creative
-- per-organisation customisation (settings, custom fields/forms, document
-- templates, locations/hubs, public-read branding bucket).
--
-- Security model (unchanged from 0008): an account is not access.
--   * is_member / has_role / can_access_participant require an ACTIVE
--     membership in that exact organisation; pending/suspended/rejected
--     memberships see nothing. There is no global/cross-organisation admin:
--     "developer" powers exist only inside organisations where the user
--     holds an active developer membership.
--   * Participant/family access is per-participant via participant_access
--     grants (0005/0008), never broad organisation reads.
--   * Composite foreign keys (x_id, organisation_id) block cross-tenant
--     references at the database level where the target is tenant-owned.
--   * No secrets in this file or these tables: push endpoints/keys are the
--     browser subscription the user themselves created, calendar tokens are
--     stored hashed only, VAPID private keys / API keys never belong here.
--
-- IMPORTANT — Data API exposure: creating tables is not enough for the app
-- to reach them over REST. After running this, expose the new tables (and
-- the audit_trail view) under Integrations > Data API settings in the
-- Supabase dashboard. See docs/ADD-ALL-2026-12-19.md for the full list.
--
-- Role shorthands used below (helpers wrap has_role, so active-membership
-- and tenant scoping are inherited):
--   is_org_admin(org) = developer / org_admin          (owner level)
--   is_manager(org)   = developer / org_admin / coordinator
--   is_staff(org)     = managers + support_worker
-- Requires Postgres 15+ (Supabase default) for security_invoker views and
-- the column-list form of ON DELETE SET NULL.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tenant anchors + shared helpers
-- ---------------------------------------------------------------------------
-- participants(id, organisation_id) unique index already exists (0004/0008);
-- shifts needs one so progress notes / swaps can composite-reference it.
create unique index if not exists uq_shifts_id_org
  on public.shifts(id, organisation_id);
create unique index if not exists uq_participants_id_org
  on public.participants(id, organisation_id);

create or replace function public.is_org_admin(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.has_role(org, array['developer','org_admin']::public.app_role[])
$$;
create or replace function public.is_manager(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.has_role(org,
    array['developer','org_admin','coordinator']::public.app_role[])
$$;
create or replace function public.is_staff(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.has_role(org,
    array['developer','org_admin','coordinator','support_worker']::public.app_role[])
$$;

-- Family-portal read gate: staff of the participant's organisation, or a
-- granted user whose participant_access scope actually covers updates
-- ('updates'/'full') with an active membership. can_access_participant()
-- alone ignores scope, so family updates use this stricter check.
create or replace function public.can_view_family_updates(p uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.participants pt
    where pt.id = p and (
      public.is_staff(pt.organisation_id)
      or exists (
        select 1 from public.participant_access pa
        join public.memberships m
          on m.organisation_id = pt.organisation_id
         and m.user_id = auth.uid() and m.status = 'active'
        where pa.participant_id = pt.id and pa.user_id = auth.uid()
          and pa.scope in ('updates','full')
          and (pa.expires_at is null or pa.expires_at > now()))
    ))
$$;

-- Safe uuid extraction from a storage path segment (returns null instead of
-- raising on a malformed path, so one bad object cannot break a listing).
create or replace function public.path_uuid_segment(path text, idx int)
returns uuid language sql immutable set search_path=public as $$
  select case
    when split_part(path, '/', idx) ~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then split_part(path, '/', idx)::uuid
  end
$$;

-- Same definition as 0004; restated so this file is self-contained.
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path=public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.is_org_admin(uuid) from public, anon;
revoke execute on function public.is_manager(uuid) from public, anon;
revoke execute on function public.is_staff(uuid) from public, anon;
revoke execute on function public.can_view_family_updates(uuid) from public, anon;
revoke execute on function public.path_uuid_segment(text, int) from public, anon;
grant execute on function public.is_org_admin(uuid) to authenticated;
grant execute on function public.is_manager(uuid) to authenticated;
grant execute on function public.is_staff(uuid) to authenticated;
grant execute on function public.can_view_family_updates(uuid) to authenticated;
grant execute on function public.path_uuid_segment(text, int) to authenticated;

-- ===========================================================================
-- 1. Notifications / alerts preferences, web push, calendar tokens, MFA
-- ===========================================================================

-- Per-user, per-organisation alert preferences. preferences jsonb shape the
-- UI uses: {uncovered, credentials, incidents, quietFrom, quietTo,
-- criticalBypass, channels:{in_app,push,email}, categories:{...}}.
-- Own-row only, and only while an active member of that organisation.
create table if not exists public.notification_preferences (
  user_id uuid not null references public.profiles(id) on delete cascade,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb
    check (jsonb_typeof(preferences) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, organisation_id)
);
create index if not exists idx_notification_preferences_org
  on public.notification_preferences(organisation_id);
alter table public.notification_preferences enable row level security;
drop policy if exists notification_preferences_own on public.notification_preferences;
create policy notification_preferences_own on public.notification_preferences
  for all to authenticated
  using (user_id = auth.uid() and public.is_member(organisation_id))
  with check (user_id = auth.uid() and public.is_member(organisation_id));

-- Web-push subscriptions (one row per browser/device subscription).
-- endpoint + keys {p256dh, auth} are the subscription the user's own
-- browser created; they are not server secrets, but they are still
-- own-row-only and must never be shared. Sending needs VAPID keys and a
-- sender service — neither is in this migration (see docs).
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  keys jsonb not null check (jsonb_typeof(keys) = 'object'
                             and keys ? 'p256dh' and keys ? 'auth'),
  user_agent text,
  expires_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id)
);
create index if not exists idx_push_subscriptions_user_org
  on public.push_subscriptions(user_id, organisation_id);
create index if not exists idx_push_subscriptions_org
  on public.push_subscriptions(organisation_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid() and public.is_member(organisation_id))
  with check (user_id = auth.uid() and public.is_member(organisation_id));
comment on table public.push_subscriptions is
  'Browser web-push subscriptions. Own-row RLS. VAPID private key and the '
  'push sender service live server-side only, never in this table/repo.';

-- Calendar feed tokens: HASH ONLY. The app generates a high-entropy token,
-- shows it to the user once, and stores e.g. its SHA-256 hex here. A leaked
-- database therefore does not leak usable feed URLs. No feed endpoint is
-- created by this migration; ICS export stays client-side (see docs).
create table if not exists public.calendar_feed_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  token_hash text not null unique
    check (char_length(token_hash) between 32 and 512),
  label text,
  scope text not null default 'my_shifts'
    check (scope in ('my_shifts','my_calendar')),
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id)
);
create index if not exists idx_calendar_feed_tokens_user_org
  on public.calendar_feed_tokens(user_id, organisation_id)
  where revoked_at is null;
alter table public.calendar_feed_tokens enable row level security;
drop policy if exists calendar_feed_tokens_own on public.calendar_feed_tokens;
create policy calendar_feed_tokens_own on public.calendar_feed_tokens
  for all to authenticated
  using (user_id = auth.uid() and public.is_member(organisation_id))
  with check (user_id = auth.uid() and public.is_member(organisation_id));
comment on table public.calendar_feed_tokens is
  'Hashed calendar-feed tokens only (never store the raw token). Own-row RLS.';

-- MFA readiness: Supabase Auth owns factors/enrolment (auth.mfa_factors);
-- no credential material belongs in public tables. This is an optional
-- audit trail of enrolment lifecycle events, written by a trusted server
-- process (service role / auth webhook) only — clients can read their own
-- rows (org admins can read rows tagged with their organisation) but there
-- is deliberately NO client insert/update/delete policy, so the trail
-- cannot be forged or erased from the app. Enable MFA itself in the
-- Supabase dashboard (Authentication > MFA); see docs.
create table if not exists public.mfa_enrolment_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  organisation_id uuid references public.organisations(id) on delete set null,
  event_type text not null check (event_type in
    ('enrolled','verified','challenge_failed','unenrolled','recovery_used')),
  factor_type text check (factor_type in ('totp','phone','webauthn')),
  success boolean not null default true,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists idx_mfa_events_user_created
  on public.mfa_enrolment_events(user_id, created_at desc);
create index if not exists idx_mfa_events_org_created
  on public.mfa_enrolment_events(organisation_id, created_at desc)
  where organisation_id is not null;
alter table public.mfa_enrolment_events enable row level security;
drop policy if exists mfa_enrolment_events_read on public.mfa_enrolment_events;
create policy mfa_enrolment_events_read on public.mfa_enrolment_events
  for select to authenticated
  using (user_id = auth.uid()
         or (organisation_id is not null
             and public.is_org_admin(organisation_id)));
-- No client write policies on purpose (server-side writer only).

-- ===========================================================================
-- 2. Family portal: updates (approval-gated) + messages (two-way thread)
-- ===========================================================================

-- Staff-written plain-language updates. Lifecycle:
--   draft -> pending -> approved -> published   (rejected / archived exits)
-- Granted family/participant users only ever see approved/published rows
-- for participants they are granted (scope 'updates'/'full'); staff see the
-- whole queue for their organisation. Support workers may draft/submit;
-- only managers approve/publish (enforced by guard trigger in section 7).
create table if not exists public.family_updates (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null,
  author_id uuid default auth.uid()
    references public.profiles(id) on delete set null,
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  status text not null default 'pending'
    check (status in ('draft','pending','approved','published','rejected','archived')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id) on delete cascade
);
create index if not exists idx_family_updates_participant_status
  on public.family_updates(participant_id, status, created_at desc);
create index if not exists idx_family_updates_org_status
  on public.family_updates(organisation_id, status, created_at desc);
alter table public.family_updates enable row level security;
drop policy if exists family_updates_read on public.family_updates;
create policy family_updates_read on public.family_updates
  for select to authenticated
  using (public.is_staff(organisation_id)
         or (status in ('approved','published')
             and public.can_view_family_updates(participant_id)));
drop policy if exists family_updates_insert_staff on public.family_updates;
create policy family_updates_insert_staff on public.family_updates
  for insert to authenticated
  with check (public.is_staff(organisation_id) and author_id = auth.uid());
drop policy if exists family_updates_update on public.family_updates;
create policy family_updates_update on public.family_updates
  for update to authenticated
  using (public.is_manager(organisation_id)
         or (author_id = auth.uid() and public.is_staff(organisation_id)
             and status in ('draft','pending','rejected')))
  with check (public.is_staff(organisation_id));
drop policy if exists family_updates_delete_managers on public.family_updates;
create policy family_updates_delete_managers on public.family_updates
  for delete to authenticated
  using (public.is_manager(organisation_id));

-- Two-way portal thread per participant. Anyone who can access the
-- participant (staff, or granted family/participant with active membership)
-- may read and post as themselves; sender_id is pinned to auth.uid().
-- Portal messages stay in ForgeSync — no email/SMS is sent by this schema.
create table if not exists public.family_messages (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null,
  sender_id uuid default auth.uid()
    references public.profiles(id) on delete set null,
  body text not null check (btrim(body) <> ''),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id) on delete cascade
);
create index if not exists idx_family_messages_participant_created
  on public.family_messages(participant_id, created_at desc);
create index if not exists idx_family_messages_org_created
  on public.family_messages(organisation_id, created_at desc);
alter table public.family_messages enable row level security;
drop policy if exists family_messages_read on public.family_messages;
create policy family_messages_read on public.family_messages
  for select to authenticated
  using (public.is_member(organisation_id)
         and public.can_access_participant(participant_id));
drop policy if exists family_messages_insert on public.family_messages;
create policy family_messages_insert on public.family_messages
  for insert to authenticated
  with check (sender_id = auth.uid()
              and public.is_member(organisation_id)
              and public.can_access_participant(participant_id));
-- Sender may edit own message; other granted/staff readers may only stamp
-- read_at (guard trigger in section 7); managers may moderate.
drop policy if exists family_messages_update on public.family_messages;
create policy family_messages_update on public.family_messages
  for update to authenticated
  using (public.is_manager(organisation_id)
         or (public.is_member(organisation_id)
             and public.can_access_participant(participant_id)))
  with check (public.is_member(organisation_id)
              and public.can_access_participant(participant_id));
drop policy if exists family_messages_delete on public.family_messages;
create policy family_messages_delete on public.family_messages
  for delete to authenticated
  using (public.is_manager(organisation_id)
         or (sender_id = auth.uid() and public.is_member(organisation_id)));

-- ===========================================================================
-- 3. Progress notes (typed or voice-transcribed), documents, care plans
-- ===========================================================================

-- Clinical/shift progress notes. Staff-only (family never reads these;
-- family-facing summaries go through family_updates approval instead).
-- source records provenance: 'voice_transcript' for dictated notes the
-- worker reviewed before saving. Author is pinned; managers may correct.
create table if not exists public.progress_notes (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null,
  author_id uuid default auth.uid()
    references public.profiles(id) on delete set null,
  body text not null check (btrim(body) <> ''),
  source text not null default 'manual'
    check (source in ('manual','voice','voice_transcript','dictation',
                      'import','ai_draft')),
  shift_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id) on delete cascade,
  foreign key (shift_id, organisation_id)
    references public.shifts(id, organisation_id)
    on delete set null (shift_id)
);
create index if not exists idx_progress_notes_participant_created
  on public.progress_notes(participant_id, created_at desc);
create index if not exists idx_progress_notes_org_created
  on public.progress_notes(organisation_id, created_at desc);
create index if not exists idx_progress_notes_shift
  on public.progress_notes(shift_id) where shift_id is not null;
alter table public.progress_notes enable row level security;
drop policy if exists progress_notes_read_staff on public.progress_notes;
create policy progress_notes_read_staff on public.progress_notes
  for select to authenticated using (public.is_staff(organisation_id));
drop policy if exists progress_notes_insert_staff on public.progress_notes;
create policy progress_notes_insert_staff on public.progress_notes
  for insert to authenticated
  with check (public.is_staff(organisation_id) and author_id = auth.uid());
drop policy if exists progress_notes_update on public.progress_notes;
create policy progress_notes_update on public.progress_notes
  for update to authenticated
  using (public.is_manager(organisation_id)
         or (author_id = auth.uid() and public.is_staff(organisation_id)))
  with check (public.is_staff(organisation_id));
-- Notes are a care record: authors cannot delete, managers can.
drop policy if exists progress_notes_delete_managers on public.progress_notes;
create policy progress_notes_delete_managers on public.progress_notes
  for delete to authenticated using (public.is_manager(organisation_id));

-- Participant document metadata. The file itself lives in the private
-- Storage bucket 'participant-documents' (section 8) at
--   organisation_id/participant_id/filename
-- and storage_path must follow that convention (check below), so bucket
-- policies and this table always agree on tenancy. visibility:
--   staff_only (default) | family | shared (family + participant grants)
-- Granted family/participant users read only family/shared rows for their
-- participant; only managers may change visibility (guard, section 7).
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null,
  uploaded_by uuid default auth.uid()
    references public.profiles(id) on delete set null,
  title text not null check (btrim(title) <> ''),
  category text,
  storage_path text not null unique,
  file_name text,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  visibility text not null default 'staff_only'
    check (visibility in ('staff_only','family','shared')),
  status text not null default 'active'
    check (status in ('active','archived')),
  review_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id) on delete cascade,
  check (storage_path like
    organisation_id::text || '/' || participant_id::text || '/%')
);
create index if not exists idx_documents_participant_created
  on public.documents(participant_id, created_at desc);
create index if not exists idx_documents_org_category
  on public.documents(organisation_id, category);
create index if not exists idx_documents_org_review
  on public.documents(organisation_id, review_at) where review_at is not null;
alter table public.documents enable row level security;
drop policy if exists documents_read on public.documents;
create policy documents_read on public.documents
  for select to authenticated
  using (public.is_staff(organisation_id)
         or (visibility in ('family','shared') and status = 'active'
             and public.is_member(organisation_id)
             and public.can_access_participant(participant_id)));
drop policy if exists documents_insert_staff on public.documents;
create policy documents_insert_staff on public.documents
  for insert to authenticated
  with check (public.is_staff(organisation_id) and uploaded_by = auth.uid());
drop policy if exists documents_update on public.documents;
create policy documents_update on public.documents
  for update to authenticated
  using (public.is_manager(organisation_id)
         or (uploaded_by = auth.uid() and public.is_staff(organisation_id)))
  with check (public.is_staff(organisation_id));
drop policy if exists documents_delete_managers on public.documents;
create policy documents_delete_managers on public.documents
  for delete to authenticated using (public.is_manager(organisation_id));
comment on table public.documents is
  'Metadata for files in private bucket participant-documents at '
  'organisation_id/participant_id/filename. Never store public URLs here.';

-- Care plans: staff read; staff may draft, managers activate (guard).
create table if not exists public.care_plans (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null,
  title text not null check (btrim(title) <> ''),
  body text,
  status text not null default 'draft'
    check (status in ('draft','active','under_review','superseded','archived')),
  version int not null default 1 check (version >= 1),
  created_by uuid default auth.uid()
    references public.profiles(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id) on delete cascade
);
create index if not exists idx_care_plans_participant_status
  on public.care_plans(participant_id, status);
create index if not exists idx_care_plans_org_review
  on public.care_plans(organisation_id, review_at) where review_at is not null;
alter table public.care_plans enable row level security;
drop policy if exists care_plans_read_staff on public.care_plans;
create policy care_plans_read_staff on public.care_plans
  for select to authenticated using (public.is_staff(organisation_id));
drop policy if exists care_plans_insert_staff on public.care_plans;
create policy care_plans_insert_staff on public.care_plans
  for insert to authenticated
  with check (public.is_staff(organisation_id) and created_by = auth.uid());
drop policy if exists care_plans_update on public.care_plans;
create policy care_plans_update on public.care_plans
  for update to authenticated
  using (public.is_manager(organisation_id)
         or (created_by = auth.uid() and public.is_staff(organisation_id)))
  with check (public.is_staff(organisation_id));
drop policy if exists care_plans_delete_managers on public.care_plans;
create policy care_plans_delete_managers on public.care_plans
  for delete to authenticated using (public.is_manager(organisation_id));

-- Printable report metadata (care-plan printouts, family reports, ...).
-- Rendering/printing is client-side; this records what was produced, by
-- whom, and optionally where a generated file was stored. visibility
-- mirrors documents: granted family read only 'shared' active reports.
create table if not exists public.printable_reports (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid,
  care_plan_id uuid,
  title text not null check (btrim(title) <> ''),
  kind text not null default 'report',
  format text not null default 'print'
    check (format in ('print','pdf','html')),
  status text not null default 'generated'
    check (status in ('queued','generated','failed','archived')),
  visibility text not null default 'staff_only'
    check (visibility in ('staff_only','family','shared')),
  storage_path text,
  generated_by uuid default auth.uid()
    references public.profiles(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id)
    on delete set null (participant_id),
  foreign key (care_plan_id, organisation_id)
    references public.care_plans(id, organisation_id)
    on delete set null (care_plan_id),
  check (storage_path is null or participant_id is null or storage_path like
    organisation_id::text || '/' || participant_id::text || '/%')
);
create index if not exists idx_printable_reports_org_created
  on public.printable_reports(organisation_id, created_at desc);
create index if not exists idx_printable_reports_participant
  on public.printable_reports(participant_id, created_at desc)
  where participant_id is not null;
alter table public.printable_reports enable row level security;
drop policy if exists printable_reports_read on public.printable_reports;
create policy printable_reports_read on public.printable_reports
  for select to authenticated
  using (public.is_staff(organisation_id)
         or (visibility in ('family','shared') and status = 'generated'
             and participant_id is not null
             and public.is_member(organisation_id)
             and public.can_access_participant(participant_id)));
drop policy if exists printable_reports_insert_staff on public.printable_reports;
create policy printable_reports_insert_staff on public.printable_reports
  for insert to authenticated
  with check (public.is_staff(organisation_id) and generated_by = auth.uid());
drop policy if exists printable_reports_update_managers on public.printable_reports;
create policy printable_reports_update_managers on public.printable_reports
  for update to authenticated
  using (public.is_manager(organisation_id))
  with check (public.is_manager(organisation_id));
drop policy if exists printable_reports_delete_managers on public.printable_reports;
create policy printable_reports_delete_managers on public.printable_reports
  for delete to authenticated using (public.is_manager(organisation_id));

-- ===========================================================================
-- 4. First Aid Hub: emergency plans + kit/AED assets
--    Information recorded by the organisation for its own workers/family.
--    This is NOT medical advice and never replaces calling 000 (Australia)
--    or following a clinician-authored plan. See docs disclaimer.
-- ===========================================================================

-- One current emergency plan per participant (upsert on
-- organisation_id,participant_id). Staff read; coordinator/admin
-- (is_manager) write; granted family/participant read their own
-- participant's plan via can_access_participant.
create table if not exists public.emergency_plans (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null,
  allergies text,
  conditions text,
  medications text,
  action_plan text,
  emergency_contacts jsonb not null default '[]'::jsonb
    check (jsonb_typeof(emergency_contacts) = 'array'),
  review_at timestamptz,
  created_by uuid default auth.uid()
    references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  unique (organisation_id, participant_id),
  foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id) on delete cascade
);
create index if not exists idx_emergency_plans_org_review
  on public.emergency_plans(organisation_id, review_at)
  where review_at is not null;
alter table public.emergency_plans enable row level security;
drop policy if exists emergency_plans_read on public.emergency_plans;
create policy emergency_plans_read on public.emergency_plans
  for select to authenticated
  using (public.is_staff(organisation_id)
         or (public.is_member(organisation_id)
             and public.can_access_participant(participant_id)));
drop policy if exists emergency_plans_write_managers on public.emergency_plans;
create policy emergency_plans_write_managers on public.emergency_plans
  for all to authenticated
  using (public.is_manager(organisation_id))
  with check (public.is_manager(organisation_id));
comment on table public.emergency_plans is
  'Organisation-recorded emergency information. Not medical advice; in an '
  'emergency call 000 (Australia) first.';

-- First-aid kits and AEDs: where they are, expiry/check dates, who checked.
-- Staff read (workers must find the nearest kit/AED fast); coordinator/
-- admin write, including stamping checks.
create table if not exists public.first_aid_assets (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  kind text not null check (kind in ('kit','aed')),
  location text,
  expiry_at timestamptz,
  last_checked_at timestamptz,
  next_check_at timestamptz,
  checked_by uuid references public.profiles(id) on delete set null,
  status text not null default 'ready'
    check (status in ('ready','check_due','expired','missing',
                      'out_of_service','unknown')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  check (next_check_at is null or last_checked_at is null
         or next_check_at >= last_checked_at)
);
create index if not exists idx_first_aid_assets_org_kind_status
  on public.first_aid_assets(organisation_id, kind, status);
create index if not exists idx_first_aid_assets_org_next_check
  on public.first_aid_assets(organisation_id, next_check_at)
  where next_check_at is not null;
create index if not exists idx_first_aid_assets_org_expiry
  on public.first_aid_assets(organisation_id, expiry_at)
  where expiry_at is not null;
alter table public.first_aid_assets enable row level security;
drop policy if exists first_aid_assets_read_staff on public.first_aid_assets;
create policy first_aid_assets_read_staff on public.first_aid_assets
  for select to authenticated using (public.is_staff(organisation_id));
drop policy if exists first_aid_assets_write_managers on public.first_aid_assets;
create policy first_aid_assets_write_managers on public.first_aid_assets
  for all to authenticated
  using (public.is_manager(organisation_id))
  with check (public.is_manager(organisation_id));

-- ===========================================================================
-- 5. Worker availability, shift swaps, expense / mileage claims
-- ===========================================================================

-- Recurring weekly availability windows. weekday uses the JavaScript
-- convention 0=Sunday .. 6=Saturday. Multiple windows per day are allowed
-- (split availability); overnight windows are not — record two rows.
-- Workers manage their own; managers read/edit the whole organisation's.
create table if not exists public.worker_availability (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  worker_id uuid not null references public.profiles(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  starts_at_time time not null,
  ends_at_time time not null,
  available boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  unique (organisation_id, worker_id, weekday, starts_at_time),
  check (ends_at_time > starts_at_time)
);
create index if not exists idx_worker_availability_org_weekday
  on public.worker_availability(organisation_id, weekday, available);
create index if not exists idx_worker_availability_worker
  on public.worker_availability(worker_id, weekday);
alter table public.worker_availability enable row level security;
drop policy if exists worker_availability_read on public.worker_availability;
create policy worker_availability_read on public.worker_availability
  for select to authenticated
  using (public.is_manager(organisation_id)
         or (worker_id = auth.uid() and public.is_staff(organisation_id)));
drop policy if exists worker_availability_insert on public.worker_availability;
create policy worker_availability_insert on public.worker_availability
  for insert to authenticated
  with check (public.is_manager(organisation_id)
              or (worker_id = auth.uid()
                  and public.is_staff(organisation_id)));
drop policy if exists worker_availability_update on public.worker_availability;
create policy worker_availability_update on public.worker_availability
  for update to authenticated
  using (public.is_manager(organisation_id)
         or (worker_id = auth.uid() and public.is_staff(organisation_id)))
  with check (public.is_manager(organisation_id)
              or (worker_id = auth.uid()
                  and public.is_staff(organisation_id)));
drop policy if exists worker_availability_delete on public.worker_availability;
create policy worker_availability_delete on public.worker_availability
  for delete to authenticated
  using (public.is_manager(organisation_id)
         or (worker_id = auth.uid() and public.is_staff(organisation_id)));

-- Shift swap / cover requests. Flow: requester (shift owner) creates
-- 'pending' -> optional target worker 'accepted'/'declined' -> manager
-- 'approved'/'declined' -> 'completed' once the roster is changed.
-- Approving a row here does NOT reassign the shift by itself: a manager
-- still updates shifts.worker_id through the normal roster path, so clock
-- and payroll guards keep applying. Transitions are guard-enforced.
create table if not exists public.shift_swap_requests (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shift_id uuid not null,
  requester_id uuid not null default auth.uid()
    references public.profiles(id) on delete cascade,
  target_worker_id uuid references public.profiles(id) on delete set null,
  reason text,
  status text not null default 'pending'
    check (status in ('pending','accepted','approved','declined',
                      'rejected','cancelled','completed')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (shift_id, organisation_id)
    references public.shifts(id, organisation_id) on delete cascade,
  check (target_worker_id is null or target_worker_id <> requester_id)
);
create index if not exists idx_shift_swaps_org_status
  on public.shift_swap_requests(organisation_id, status, created_at desc);
create index if not exists idx_shift_swaps_requester
  on public.shift_swap_requests(requester_id, status);
create index if not exists idx_shift_swaps_target
  on public.shift_swap_requests(target_worker_id, status)
  where target_worker_id is not null;
create index if not exists idx_shift_swaps_shift
  on public.shift_swap_requests(shift_id);
alter table public.shift_swap_requests enable row level security;
drop policy if exists shift_swap_requests_read on public.shift_swap_requests;
create policy shift_swap_requests_read on public.shift_swap_requests
  for select to authenticated
  using (public.is_manager(organisation_id)
         or (public.is_member(organisation_id)
             and (requester_id = auth.uid()
                  or target_worker_id = auth.uid())));
-- Only the worker who owns the shift may offer it for swap, as themselves.
drop policy if exists shift_swap_requests_insert_own on public.shift_swap_requests;
create policy shift_swap_requests_insert_own on public.shift_swap_requests
  for insert to authenticated
  with check (requester_id = auth.uid()
              and status = 'pending'
              and public.is_staff(organisation_id)
              and exists (select 1 from public.shifts s
                          where s.id = shift_id
                            and s.organisation_id = organisation_id
                            and s.worker_id = auth.uid()));
drop policy if exists shift_swap_requests_update on public.shift_swap_requests;
create policy shift_swap_requests_update on public.shift_swap_requests
  for update to authenticated
  using (public.is_manager(organisation_id)
         or requester_id = auth.uid()
         or target_worker_id = auth.uid())
  with check (public.is_staff(organisation_id));
drop policy if exists shift_swap_requests_delete_managers on public.shift_swap_requests;
create policy shift_swap_requests_delete_managers on public.shift_swap_requests
  for delete to authenticated using (public.is_manager(organisation_id));

-- Expense and mileage claims. Mileage rows must carry km + rate and an
-- amount consistent with km*rate (2c rounding tolerance). Workers create
-- and edit their own draft/submitted claims; managers approve/decline/pay
-- (guard-enforced, reviewer stamped). Amounts are AUD by convention.
create table if not exists public.expense_claims (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  worker_id uuid not null default auth.uid()
    references public.profiles(id) on delete cascade,
  kind text not null default 'other'
    check (kind in ('mileage','travel','parking','tolls','meals','supplies',
                    'equipment','training','other')),
  description text,
  km numeric(10,2) check (km is null or km >= 0),
  rate numeric(10,4) check (rate is null or rate >= 0),
  amount numeric(12,2) not null default 0 check (amount >= 0),
  status text not null default 'draft'
    check (status in ('draft','submitted','approved','declined','rejected',
                      'paid','cancelled')),
  incurred_on date not null default current_date,
  receipt_storage_path text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  check (kind <> 'mileage'
         or (km is not null and km > 0 and rate is not null and rate > 0
             and abs(amount - round(km * rate, 2)) <= 0.02))
);
create index if not exists idx_expense_claims_org_status
  on public.expense_claims(organisation_id, status, incurred_on desc);
create index if not exists idx_expense_claims_worker_status
  on public.expense_claims(worker_id, status, incurred_on desc);
alter table public.expense_claims enable row level security;
drop policy if exists expense_claims_read on public.expense_claims;
create policy expense_claims_read on public.expense_claims
  for select to authenticated
  using (public.is_manager(organisation_id)
         or (worker_id = auth.uid() and public.is_staff(organisation_id)));
drop policy if exists expense_claims_insert on public.expense_claims;
create policy expense_claims_insert on public.expense_claims
  for insert to authenticated
  with check (public.is_manager(organisation_id)
              or (worker_id = auth.uid()
                  and public.is_staff(organisation_id)
                  and status in ('draft','submitted')));
drop policy if exists expense_claims_update on public.expense_claims;
create policy expense_claims_update on public.expense_claims
  for update to authenticated
  using (public.is_manager(organisation_id)
         or (worker_id = auth.uid() and public.is_staff(organisation_id)
             and status in ('draft','submitted','declined','rejected')))
  with check (public.is_staff(organisation_id));
drop policy if exists expense_claims_delete on public.expense_claims;
create policy expense_claims_delete on public.expense_claims
  for delete to authenticated
  using (public.is_manager(organisation_id)
         or (worker_id = auth.uid() and status = 'draft'));

-- ===========================================================================
-- 6. Organisation onboarding + creative per-organisation customisation
--    Write: owner level only (developer / org_admin of THAT organisation).
--    Read: active members of that organisation only — never another tenant.
--    Settings/customisation are presentation + workflow configuration.
--    They are NOT a security boundary: RLS decides access regardless of
--    enabledModules / permissions values, and no secrets may be stored in
--    settings (every active member, incl. family, can read the row).
-- ===========================================================================

-- Onboarding wizard checklist state, one row per organisation.
-- state jsonb e.g. {steps:{profile:true,branding:false,...},
-- completed_at:null, dismissed:false}. Managers read, owners write.
create table if not exists public.organisation_onboarding (
  organisation_id uuid primary key
    references public.organisations(id) on delete cascade,
  state jsonb not null default '{}'::jsonb
    check (jsonb_typeof(state) = 'object'),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.organisation_onboarding enable row level security;
drop policy if exists organisation_onboarding_read_managers on public.organisation_onboarding;
create policy organisation_onboarding_read_managers on public.organisation_onboarding
  for select to authenticated using (public.is_manager(organisation_id));
drop policy if exists organisation_onboarding_write_admin on public.organisation_onboarding;
create policy organisation_onboarding_write_admin on public.organisation_onboarding
  for all to authenticated
  using (public.is_org_admin(organisation_id))
  with check (public.is_org_admin(organisation_id));

-- Branding / terminology / modules / widgets / rules / workflows /
-- permissions matrix / services & pricing defaults, one row per org.
-- settings jsonb follows the UI OrgCustomisation shape:
--   {displayName, tagline, logoText, logoUrl, primary, accent, theme,
--    cornerStyle, terminology:{participant,worker,...},
--    enabledModules:{...:bool}, dashboardWidgets:{role:[...]},
--    notificationRules:{uncoveredShiftHours,credentialDays,quietFrom,
--                       quietTo,criticalBypass},
--    approvalWorkflows:{...}, permissions:{role:{action:bool}},
--    services:[{id,name,unit,price}], pricingDefaults:{...}}
-- logoUrl should point at the org-branding bucket path
-- organisation_id/logo.<ext> (section 8) or be omitted for logoText.
create table if not exists public.organisation_settings (
  organisation_id uuid primary key
    references public.organisations(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb
    check (jsonb_typeof(settings) = 'object'),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.organisation_settings enable row level security;
drop policy if exists organisation_settings_read_members on public.organisation_settings;
create policy organisation_settings_read_members on public.organisation_settings
  for select to authenticated using (public.is_member(organisation_id));
drop policy if exists organisation_settings_write_admin on public.organisation_settings;
create policy organisation_settings_write_admin on public.organisation_settings
  for all to authenticated
  using (public.is_org_admin(organisation_id))
  with check (public.is_org_admin(organisation_id));
comment on table public.organisation_settings is
  'Member-readable per-organisation customisation (branding, terminology, '
  'modules, widgets, rules, workflows, permissions matrix, services). '
  'Presentation/workflow config only: RLS remains the security boundary '
  'and no secrets may be stored here.';

-- Custom field definitions per entity. entity/field_type are free text
-- because the UI uses display values ('Participant', 'Text', 'Number');
-- field_key is an optional stable machine key. Definitions only — field
-- VALUES are not stored by this migration (see docs).
create table if not exists public.custom_fields (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  entity text not null check (btrim(entity) <> ''),
  label text not null check (btrim(label) <> ''),
  field_type text not null default 'Text' check (btrim(field_type) <> ''),
  required boolean not null default false,
  options jsonb not null default '[]'::jsonb
    check (jsonb_typeof(options) in ('array','object')),
  field_key text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id)
);
create unique index if not exists uq_custom_fields_org_entity_key
  on public.custom_fields(organisation_id, entity, field_key)
  where field_key is not null;
create index if not exists idx_custom_fields_org_entity
  on public.custom_fields(organisation_id, entity, is_active, sort_order);
alter table public.custom_fields enable row level security;
drop policy if exists custom_fields_read_members on public.custom_fields;
create policy custom_fields_read_members on public.custom_fields
  for select to authenticated using (public.is_member(organisation_id));
drop policy if exists custom_fields_write_admin on public.custom_fields;
create policy custom_fields_write_admin on public.custom_fields
  for all to authenticated
  using (public.is_org_admin(organisation_id))
  with check (public.is_org_admin(organisation_id));

-- Custom form definitions; fields is an ordered jsonb array of field
-- descriptors ({key,label,type,required,options,...}). Submissions land in
-- the existing form_submissions table (0005, form_key = form name/key).
create table if not exists public.custom_forms (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  fields jsonb not null default '[]'::jsonb
    check (jsonb_typeof(fields) = 'array'),
  description text,
  status text not null default 'draft'
    check (status in ('draft','published','archived')),
  version int not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  unique (organisation_id, name)
);
create index if not exists idx_custom_forms_org_status
  on public.custom_forms(organisation_id, status);
alter table public.custom_forms enable row level security;
drop policy if exists custom_forms_read_members on public.custom_forms;
create policy custom_forms_read_members on public.custom_forms
  for select to authenticated using (public.is_member(organisation_id));
drop policy if exists custom_forms_write_admin on public.custom_forms;
create policy custom_forms_write_admin on public.custom_forms
  for all to authenticated
  using (public.is_org_admin(organisation_id))
  with check (public.is_org_admin(organisation_id));

-- Document / report templates. kind is free text (UI display values such
-- as 'Care plan', 'Progress note', 'Report'). Template bodies must never
-- contain participant data or secrets — members can read them.
create table if not exists public.document_templates (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  kind text not null check (btrim(kind) <> ''),
  name text not null check (btrim(name) <> ''),
  body text not null default '',
  variables jsonb not null default '[]'::jsonb
    check (jsonb_typeof(variables) in ('array','object')),
  status text not null default 'active'
    check (status in ('draft','active','archived')),
  version int not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  unique (organisation_id, kind, name)
);
create index if not exists idx_document_templates_org_kind
  on public.document_templates(organisation_id, kind, status);
alter table public.document_templates enable row level security;
drop policy if exists document_templates_read_members on public.document_templates;
create policy document_templates_read_members on public.document_templates
  for select to authenticated using (public.is_member(organisation_id));
drop policy if exists document_templates_write_admin on public.document_templates;
create policy document_templates_write_admin on public.document_templates
  for all to authenticated
  using (public.is_org_admin(organisation_id))
  with check (public.is_org_admin(organisation_id));

-- Locations / hubs. kind is free text (UI display values such as 'Hub',
-- 'Supported living'). Address detail is optional; suburb is what the UI
-- collects today. Member-readable, owner-write (like other customisation).
create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  kind text not null default 'Hub' check (btrim(kind) <> ''),
  suburb text,
  address_line text,
  state text,
  postcode text,
  capacity int check (capacity is null or capacity >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  unique (organisation_id, name)
);
create index if not exists idx_locations_org_active
  on public.locations(organisation_id, is_active, kind);
alter table public.locations enable row level security;
drop policy if exists locations_read_members on public.locations;
create policy locations_read_members on public.locations
  for select to authenticated using (public.is_member(organisation_id));
drop policy if exists locations_write_admin on public.locations;
create policy locations_write_admin on public.locations
  for all to authenticated
  using (public.is_org_admin(organisation_id))
  with check (public.is_org_admin(organisation_id));

-- ===========================================================================
-- 7. Guard / stamp triggers
--    RLS decides WHICH rows you may touch; guards decide WHAT you may
--    change (same pattern as 0003/0004). Service-role/server writes
--    (auth.uid() is null) bypass guards, as in earlier migrations.
-- ===========================================================================

-- Family updates: non-managers can never approve/publish or reassign;
-- managers get stamped as approver.
create or replace function public.guard_family_update()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null
     and not public.is_manager(new.organisation_id) then
    if new.status in ('approved','published') then
      raise exception 'Only a coordinator or admin can approve a family update.';
    end if;
    if (case when tg_op <> 'UPDATE' then false
             else new.organisation_id <> old.organisation_id
        or new.participant_id <> old.participant_id
        or new.author_id is distinct from old.author_id
        or old.status in ('approved','published') end) then
      raise exception 'Approved family updates can only be changed by a coordinator or admin.';
    end if;
  end if;
  if new.status in ('approved','published') and auth.uid() is not null
     and (case when tg_op = 'INSERT' then true
           else old.status is distinct from new.status end) then
    new.approved_by := auth.uid();
    new.approved_at := coalesce(new.approved_at, now());
    if new.status = 'published' then
      new.published_at := coalesce(new.published_at, now());
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists family_updates_guard on public.family_updates;
create trigger family_updates_guard
  before insert or update on public.family_updates
  for each row execute function public.guard_family_update();

-- Family messages: identity fields are immutable for non-managers, and a
-- reader who is not the sender may only stamp read_at.
create or replace function public.guard_family_message()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null
     and not public.is_manager(old.organisation_id) then
    if new.organisation_id <> old.organisation_id
       or new.participant_id <> old.participant_id
       or new.sender_id is distinct from old.sender_id then
      raise exception 'Message sender, participant and organisation cannot be changed.';
    end if;
    if old.sender_id is distinct from auth.uid()
       and new.body is distinct from old.body then
      raise exception 'You can only mark this message as read.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists family_messages_guard on public.family_messages;
create trigger family_messages_guard
  before update on public.family_messages
  for each row execute function public.guard_family_message();

-- Progress notes / care plans / documents: authors keep authorship and
-- tenancy fixed; only managers share documents with family or activate
-- care plans.
create or replace function public.guard_progress_note()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null
     and not public.is_manager(old.organisation_id)
     and (new.organisation_id <> old.organisation_id
          or new.participant_id <> old.participant_id
          or new.author_id is distinct from old.author_id) then
    raise exception 'Note author, participant and organisation cannot be changed.';
  end if;
  return new;
end;
$$;
drop trigger if exists progress_notes_guard on public.progress_notes;
create trigger progress_notes_guard
  before update on public.progress_notes
  for each row execute function public.guard_progress_note();

create or replace function public.guard_document()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null
     and not public.is_manager(new.organisation_id) then
    if tg_op = 'INSERT' and new.visibility <> 'staff_only' then
      raise exception 'Only a coordinator or admin can share a document with family.';
    end if;
    if (case when tg_op <> 'UPDATE' then false
             else new.visibility is distinct from old.visibility
        or new.organisation_id <> old.organisation_id
        or new.participant_id <> old.participant_id
        or new.storage_path <> old.storage_path
             or new.uploaded_by is distinct from old.uploaded_by end) then
      raise exception 'Document visibility, tenancy and storage path can only be changed by a coordinator or admin.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists documents_guard on public.documents;
create trigger documents_guard
  before insert or update on public.documents
  for each row execute function public.guard_document();

create or replace function public.guard_care_plan()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null
     and not public.is_manager(new.organisation_id) then
    if new.status in ('active','superseded') then
      raise exception 'Only a coordinator or admin can activate a care plan.';
    end if;
    if (case when tg_op <> 'UPDATE' then false
             else new.organisation_id <> old.organisation_id
        or new.participant_id <> old.participant_id
        or new.created_by is distinct from old.created_by end) then
      raise exception 'Care plan participant, organisation and author cannot be changed.';
    end if;
  end if;
  if auth.uid() is not null
     and new.status in ('active','under_review')
     and (case when tg_op <> 'UPDATE' then false
               else old.status is distinct from new.status end) then
    new.reviewed_by := auth.uid();
  end if;
  return new;
end;
$$;
drop trigger if exists care_plans_guard on public.care_plans;
create trigger care_plans_guard
  before insert or update on public.care_plans
  for each row execute function public.guard_care_plan();

-- Expense claims: workers cannot approve/pay their own claim.
create or replace function public.guard_expense_claim()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null
     and not public.is_manager(new.organisation_id) then
    if new.status not in ('draft','submitted','cancelled') then
      raise exception 'Only a coordinator or admin can approve, decline or pay a claim.';
    end if;
    if (case when tg_op <> 'UPDATE' then false
             else new.organisation_id <> old.organisation_id
        or new.worker_id <> old.worker_id end) then
      raise exception 'Claim worker and organisation cannot be changed.';
    end if;
  end if;
  if auth.uid() is not null
     and new.status in ('approved','declined','rejected','paid')
     and (case when tg_op <> 'UPDATE' then false
               else old.status is distinct from new.status end) then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists expense_claims_guard on public.expense_claims;
create trigger expense_claims_guard
  before insert or update on public.expense_claims
  for each row execute function public.guard_expense_claim();

-- Shift swaps: requester may only cancel, target may only accept/decline,
-- managers decide and are stamped. Roster reassignment stays manual.
create or replace function public.guard_shift_swap()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null
     and not public.is_manager(old.organisation_id) then
    if new.organisation_id <> old.organisation_id
       or new.shift_id <> old.shift_id
       or new.requester_id <> old.requester_id then
      raise exception 'Swap shift, requester and organisation cannot be changed.';
    end if;
    if auth.uid() = old.requester_id then
      if new.status <> 'cancelled'
         or new.target_worker_id is distinct from old.target_worker_id
         or new.reason is distinct from old.reason then
        raise exception 'Requesters can only cancel their swap request.';
      end if;
    elsif auth.uid() = old.target_worker_id then
      if old.status <> 'pending'
         or new.status not in ('accepted','declined')
         or new.target_worker_id is distinct from old.target_worker_id
         or new.reason is distinct from old.reason then
        raise exception 'Target workers can only accept or decline a pending swap.';
      end if;
    else
      raise exception 'Only the requester, target worker or a manager can update this swap.';
    end if;
  end if;
  if auth.uid() is not null
     and new.status in ('approved','declined','rejected','completed')
     and old.status is distinct from new.status
     and public.is_manager(old.organisation_id) then
    new.decided_by := auth.uid();
    new.decided_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists shift_swap_requests_guard on public.shift_swap_requests;
create trigger shift_swap_requests_guard
  before update on public.shift_swap_requests
  for each row execute function public.guard_shift_swap();

-- Stamp who last touched settings/onboarding/emergency plans, and who
-- checked a first-aid asset when its check time is recorded.
create or replace function public.stamp_updated_by()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;
drop trigger if exists organisation_settings_stamp on public.organisation_settings;
create trigger organisation_settings_stamp
  before insert or update on public.organisation_settings
  for each row execute function public.stamp_updated_by();
drop trigger if exists organisation_onboarding_stamp on public.organisation_onboarding;
create trigger organisation_onboarding_stamp
  before insert or update on public.organisation_onboarding
  for each row execute function public.stamp_updated_by();
drop trigger if exists emergency_plans_stamp on public.emergency_plans;
create trigger emergency_plans_stamp
  before insert or update on public.emergency_plans
  for each row execute function public.stamp_updated_by();

create or replace function public.stamp_first_aid_check()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null and new.last_checked_at is not null
     and (case when tg_op = 'INSERT' then true
               else old.last_checked_at is distinct from new.last_checked_at
          end) then
    new.checked_by := auth.uid();
  end if;
  return new;
end;
$$;
drop trigger if exists first_aid_assets_stamp_check on public.first_aid_assets;
create trigger first_aid_assets_stamp_check
  before insert or update on public.first_aid_assets
  for each row execute function public.stamp_first_aid_check();

-- updated_at maintenance for every new table that has the column.
do $$
declare t text;
begin
  foreach t in array array[
    'notification_preferences','push_subscriptions','calendar_feed_tokens',
    'family_updates','family_messages','progress_notes','documents',
    'care_plans','printable_reports','emergency_plans','first_aid_assets',
    'worker_availability','shift_swap_requests','expense_claims',
    'organisation_onboarding','organisation_settings','custom_fields',
    'custom_forms','document_templates','locations']
  loop
    execute format('drop trigger if exists %I on public.%I',
                   t || '_set_updated_at', t);
    execute format(
      'create trigger %I before update on public.%I '
      'for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end $$;

-- Audit coverage via the 0004 audit_row_change() trigger. Its metadata is
-- deliberately minimal (id + status/role only), so note bodies, document
-- paths, settings jsonb, push keys and token hashes are never copied into
-- audit_log. Excluded on purpose: family_messages, worker_availability,
-- push_subscriptions, calendar_feed_tokens, notification_preferences
-- (high-churn/own-row), and mfa_enrolment_events (it is an audit trail).
do $$
declare t text;
begin
  if exists (select 1 from pg_proc p
             join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'audit_row_change') then
    foreach t in array array[
      'family_updates','progress_notes','documents','care_plans',
      'printable_reports','emergency_plans','first_aid_assets',
      'shift_swap_requests','expense_claims','organisation_onboarding',
      'organisation_settings','custom_fields','custom_forms',
      'document_templates','locations']
    loop
      execute format('drop trigger if exists %I on public.%I',
                     t || '_audit', t);
      execute format(
        'create trigger %I after insert or update or delete on public.%I '
        'for each row execute function public.audit_row_change()',
        t || '_audit', t);
    end loop;
  else
    raise warning 'audit_row_change() not found (apply 0004 first); '
                  '0009 audit triggers skipped';
  end if;
end $$;

-- ===========================================================================
-- 8. Storage buckets + object policies
--    participant-documents: PRIVATE. Path organisation_id/participant_id/
--      filename. Staff read/write inside their tenant; granted family read
--      only objects whose documents row is family/shared + active; delete
--      is manager-only. Signed URLs only — never public URLs.
--    org-branding: PUBLIC-READ for logos only (path organisation_id/...),
--      owner/admin write. A logo must display pre-login and in family
--      portals, where signed URLs expire and complicate every render; the
--      trade-off is anyone with the exact public URL can view the logo.
--      That is acceptable for a logo and nothing else: never put
--      participant/staff photos or documents in this bucket. Listing via
--      the API stays member-only (select policy below); public download
--      URLs bypass RLS by design on a public bucket.
--    Guarded so the file still parses/applies on a plain Postgres without
--    the Supabase storage schema (buckets then need manual creation).
-- ===========================================================================
do $do$
begin
  if to_regclass('storage.buckets') is not null then
    begin
      execute $sql$
        insert into storage.buckets
          (id, name, public, file_size_limit, allowed_mime_types)
        values
          ('participant-documents', 'participant-documents', false, 26214400,
           array['application/pdf','image/jpeg','image/png','image/webp',
                 'image/gif','text/plain','text/csv','application/msword',
                 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                 'application/vnd.ms-excel',
                 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                 'application/vnd.oasis.opendocument.text']),
          ('org-branding', 'org-branding', true, 5242880,
           array['image/png','image/jpeg','image/webp','image/svg+xml'])
        on conflict (id) do update
          set name = excluded.name,
              public = excluded.public,
              file_size_limit = excluded.file_size_limit,
              allowed_mime_types = excluded.allowed_mime_types
      $sql$;
    exception when undefined_column then
      -- Older storage schema without size/mime columns: create basic rows.
      execute $sql$
        insert into storage.buckets (id, name, public) values
          ('participant-documents', 'participant-documents', false),
          ('org-branding', 'org-branding', true)
        on conflict (id) do update
          set name = excluded.name, public = excluded.public
      $sql$;
    end;
  else
    raise warning 'storage.buckets not found; create participant-documents '
                  '(private) and org-branding (public-read) manually';
  end if;

  if to_regclass('storage.objects') is not null then
    -- storage.objects RLS is enabled/managed by Supabase; altering it requires table ownership (42501), so do not alter here.

    execute $sql$ drop policy if exists participant_documents_select
      on storage.objects $sql$;
    execute $sql$
      create policy participant_documents_select on storage.objects
        for select to authenticated
        using (bucket_id = 'participant-documents'
          and exists (select 1 from public.participants pt
                      where pt.id = public.path_uuid_segment(name, 2)
                        and pt.organisation_id =
                            public.path_uuid_segment(name, 1))
          and (public.is_staff(public.path_uuid_segment(name, 1))
               or (public.is_member(public.path_uuid_segment(name, 1))
                   and public.can_access_participant(
                         public.path_uuid_segment(name, 2))
                   and exists (select 1 from public.documents d
                               where d.storage_path = name
                                 and d.visibility in ('family','shared')
                                 and d.status = 'active'))))
    $sql$;

    execute $sql$ drop policy if exists participant_documents_insert
      on storage.objects $sql$;
    execute $sql$
      create policy participant_documents_insert on storage.objects
        for insert to authenticated
        with check (bucket_id = 'participant-documents'
          and public.is_staff(public.path_uuid_segment(name, 1))
          and exists (select 1 from public.participants pt
                      where pt.id = public.path_uuid_segment(name, 2)
                        and pt.organisation_id =
                            public.path_uuid_segment(name, 1)))
    $sql$;

    execute $sql$ drop policy if exists participant_documents_update
      on storage.objects $sql$;
    execute $sql$
      create policy participant_documents_update on storage.objects
        for update to authenticated
        using (bucket_id = 'participant-documents'
          and public.is_staff(public.path_uuid_segment(name, 1))
          and (owner = auth.uid()
               or public.is_manager(public.path_uuid_segment(name, 1))))
        with check (bucket_id = 'participant-documents'
          and public.is_staff(public.path_uuid_segment(name, 1))
          and exists (select 1 from public.participants pt
                      where pt.id = public.path_uuid_segment(name, 2)
                        and pt.organisation_id =
                            public.path_uuid_segment(name, 1)))
    $sql$;

    execute $sql$ drop policy if exists participant_documents_delete
      on storage.objects $sql$;
    execute $sql$
      create policy participant_documents_delete on storage.objects
        for delete to authenticated
        using (bucket_id = 'participant-documents'
          and public.is_manager(public.path_uuid_segment(name, 1)))
    $sql$;

    execute $sql$ drop policy if exists org_branding_select
      on storage.objects $sql$;
    execute $sql$
      create policy org_branding_select on storage.objects
        for select to authenticated
        using (bucket_id = 'org-branding'
          and public.is_member(public.path_uuid_segment(name, 1)))
    $sql$;

    execute $sql$ drop policy if exists org_branding_insert
      on storage.objects $sql$;
    execute $sql$
      create policy org_branding_insert on storage.objects
        for insert to authenticated
        with check (bucket_id = 'org-branding'
          and public.is_org_admin(public.path_uuid_segment(name, 1)))
    $sql$;

    execute $sql$ drop policy if exists org_branding_update
      on storage.objects $sql$;
    execute $sql$
      create policy org_branding_update on storage.objects
        for update to authenticated
        using (bucket_id = 'org-branding'
          and public.is_org_admin(public.path_uuid_segment(name, 1)))
        with check (bucket_id = 'org-branding'
          and public.is_org_admin(public.path_uuid_segment(name, 1)))
    $sql$;

    execute $sql$ drop policy if exists org_branding_delete
      on storage.objects $sql$;
    execute $sql$
      create policy org_branding_delete on storage.objects
        for delete to authenticated
        using (bucket_id = 'org-branding'
          and public.is_org_admin(public.path_uuid_segment(name, 1)))
    $sql$;
  else
    raise warning 'storage.objects not found; storage policies skipped';
  end if;
end $do$;

-- ===========================================================================
-- 9. Audit trail view + supporting indexes
--    security_invoker: the view runs with the caller's rights, so the
--    existing audit_log RLS (developer/org_admin of that organisation)
--    decides visibility — the view grants nobody extra access.
-- ===========================================================================
create index if not exists idx_audit_log_entity_created
  on public.audit_log(entity, entity_id, created_at desc);
create index if not exists idx_audit_log_actor_created
  on public.audit_log(actor_id, created_at desc);
create index if not exists idx_audit_log_org_risk_created
  on public.audit_log(organisation_id, risk, created_at desc);
create index if not exists idx_notifications_user_created
  on public.notifications(user_id, created_at desc);
create index if not exists idx_notifications_org_created
  on public.notifications(organisation_id, created_at desc);

create or replace view public.audit_trail
with (security_invoker = true) as
select a.id,
       a.organisation_id,
       o.name as organisation_name,
       a.actor_id,
       p.full_name as actor_name,
       p.email as actor_email,
       a.action,
       a.entity,
       a.entity_id,
       a.risk,
       a.metadata,
       a.created_at
from public.audit_log a
left join public.organisations o on o.id = a.organisation_id
left join public.profiles p on p.id = a.actor_id;

-- ===========================================================================
-- 10. Privileges (RLS still decides which rows are visible; anon gets
--     nothing). MFA events are client-read-only; audit_trail is read-only.
-- ===========================================================================
grant select, insert, update, delete on
  public.notification_preferences, public.push_subscriptions,
  public.calendar_feed_tokens, public.family_updates,
  public.family_messages, public.progress_notes, public.documents,
  public.care_plans, public.printable_reports, public.emergency_plans,
  public.first_aid_assets, public.worker_availability,
  public.shift_swap_requests, public.expense_claims,
  public.organisation_onboarding, public.organisation_settings,
  public.custom_fields, public.custom_forms, public.document_templates,
  public.locations
  to authenticated;
grant select on public.mfa_enrolment_events, public.audit_trail
  to authenticated;
revoke insert, update, delete on public.mfa_enrolment_events
  from authenticated;
revoke all on
  public.notification_preferences, public.push_subscriptions,
  public.calendar_feed_tokens, public.mfa_enrolment_events,
  public.family_updates, public.family_messages, public.progress_notes,
  public.documents, public.care_plans, public.printable_reports,
  public.emergency_plans, public.first_aid_assets,
  public.worker_availability, public.shift_swap_requests,
  public.expense_claims, public.organisation_onboarding,
  public.organisation_settings, public.custom_fields, public.custom_forms,
  public.document_templates, public.locations, public.audit_trail
  from anon;

-- End of 0009. Next manual steps (docs/ADD-ALL-2026-12-19.md): expose the
-- new tables + audit_trail in Data API settings, verify both storage
-- buckets, enable MFA in Authentication settings if wanted, and configure
-- VAPID keys + a push sender server-side before promising web push.
