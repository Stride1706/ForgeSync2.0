-- ForgeSync migration 0019 — intake & personalisation.
-- Apply in the Supabase SQL Editor AFTER 0001–0018. Idempotent; safe to
-- re-run. NOT applied by the code change that added this file — the
-- platform owner runs it manually, like every earlier migration.
--
-- This file is shared: the PARTICIPANT section below is complete, and the
-- worker-personalisation section is merged in after it by the parent
-- change. Section markers are explicit so the two halves never interleave.
--
-- ===========================================================================
-- PARTICIPANT SECTION — participant intake (enquiry → active participant)
-- ===========================================================================
--
-- Why a separate table instead of more columns on participants:
--   participants is readable by an ASSIGNED support worker
--   (can_access_participant, 0010), because workers legitimately need the
--   frontline summary (support_needs, communication, allergies,
--   behaviour_strategies, emergency_contact_role, risk_level, photo).
--   Intake collects far more sensitive detail — date of birth, NDIS
--   number, phone/address, guardian/nominee, funding and budgets, health
--   detail, consent — which support workers must NOT see. That detail
--   therefore lives in participant_intakes.data (jsonb), behind RLS that
--   allows developer/org_admin/coordinator only. Support workers,
--   participants and family get NO access to intakes at all.
--
--   The only new participants columns are preferred_name and pronouns:
--   frontline-appropriate personalisation a worker should use, alongside
--   the existing display_name. Date of birth / NDIS number are
--   deliberately NOT added to participants, for the reason above.
--
-- Lifecycle: participant_intakes.status is the intake pipeline
-- (enquiry → assessment → approved → active, or waitlist/declined).
-- participants.status (0017: active|review|archived) is a different
-- lifecycle; conversion to an active participant creates/updates the
-- participants row from the frontline-safe fields and stamps
-- participant_intakes.participant_id. An intake can exist with no
-- participant row (enquiry/waitlist/declined), and a participant can have
-- more than one intake over time (re-assessment), so participant_id is
-- nullable and not unique.
--
-- Data API exposure: creating this table does not by itself decide Data
-- API exposure (see 0015 — only some public relations are exposed, as a
-- deliberate dashboard step). If/when participant_intakes is exposed via
-- the Data API so the app can query it with PostgREST, expose it to the
-- `authenticated` role ONLY, never `anon`; the grants below plus RLS are
-- the enforcement layer, and a support worker querying it gets zero rows
-- and cannot insert/update/delete. Do not add a broad is_member() policy
-- to "make it load" — that would hand intake detail to every member,
-- including support workers.
--
-- Prerequisites: public.has_role(uuid, app_role[]) (0001/0008, active
-- membership), public.prevent_organisation_change() (0015) and
-- public.set_updated_at() (0004/0009) are used if present; the trigger
-- wiring below is conditional so this file still applies cleanly on a
-- database where 0015 has not run yet (re-run this file after 0015 to
-- pick the isolation trigger up).

-- ── 1. Frontline-safe personalisation columns on participants ─────────────
alter table public.participants
  add column if not exists preferred_name text,
  add column if not exists pronouns text;

comment on column public.participants.preferred_name is
  'Name the participant prefers to be called. Frontline-safe: visible to assigned support workers via participants RLS. Full legal name/DOB/NDIS number stay in participant_intakes (manager-only).';
comment on column public.participants.pronouns is
  'Participant pronouns, e.g. she/her. Frontline-safe personalisation, visible to assigned support workers via participants RLS.';

-- ── 2. participant_intakes table ──────────────────────────────────────────
create table if not exists public.participant_intakes (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null
    references public.organisations(id) on delete cascade,
  -- Set on conversion to a participant; null while enquiry/assessment/
  -- waitlist/declined. The composite FK proves the participant belongs to
  -- the same organisation as the intake (participants(id, organisation_id)
  -- unique index from 0004/0009). ON DELETE SET NULL (participant_id)
  -- needs PostgreSQL 15+ (Supabase current); deleting a participant keeps
  -- the intake record for audit, unlinked.
  participant_id uuid,
  status text not null default 'enquiry'
    constraint participant_intakes_status_check
    check (status in ('enquiry', 'assessment', 'approved', 'active',
                      'waitlist', 'declined')),
  -- Full IntakeData document (src/lib/participantIntake.ts). Sensitive:
  -- DOB, NDIS number, contacts, address, funding, health, consent.
  data jsonb not null default '{}'::jsonb
    constraint participant_intakes_data_object_check
    check (jsonb_typeof(data) = 'object'),
  created_by uuid references public.profiles(id) on delete set null
    default auth.uid(),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint participant_intakes_participant_same_org_fk
    foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id)
    on delete set null (participant_id)
);

comment on table public.participant_intakes is
  'Participant intake pipeline (enquiry/assessment/approved/active/waitlist/declined). data jsonb holds sensitive intake detail (DOB, NDIS number, contacts, funding, health, consent). Developer/org_admin/coordinator only — support workers have NO access. Frontline-safe summary is copied to participants on conversion.';
comment on column public.participant_intakes.data is
  'IntakeData JSON document (src/lib/participantIntake.ts). Manager-only via RLS; never copy sensitive fields onto participants, which assigned support workers can read.';
comment on column public.participant_intakes.participant_id is
  'Converted participant, same organisation (composite FK). Null until conversion; kept (unlinked) if the participant row is deleted.';

-- If the table pre-existed from a partial run, add anything missing.
alter table public.participant_intakes
  add column if not exists participant_id uuid,
  add column if not exists status text not null default 'enquiry',
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists created_by uuid
    references public.profiles(id) on delete set null default auth.uid(),
  add column if not exists updated_by uuid
    references public.profiles(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'participant_intakes_status_check'
       and conrelid = 'public.participant_intakes'::regclass
  ) then
    alter table public.participant_intakes
      add constraint participant_intakes_status_check
      check (status in ('enquiry', 'assessment', 'approved', 'active',
                        'waitlist', 'declined'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'participant_intakes_data_object_check'
       and conrelid = 'public.participant_intakes'::regclass
  ) then
    alter table public.participant_intakes
      add constraint participant_intakes_data_object_check
      check (jsonb_typeof(data) = 'object');
  end if;

  -- Composite same-organisation participant link. Only added when the
  -- participants(id, organisation_id) anchor exists (0004/0009); without
  -- it, fall back to a plain participant FK rather than failing the run.
  if not exists (
    select 1 from pg_constraint
     where conname in ('participant_intakes_participant_same_org_fk',
                       'participant_intakes_participant_fk')
       and conrelid = 'public.participant_intakes'::regclass
  ) then
    if exists (
      select 1 from pg_indexes
       where schemaname = 'public' and tablename = 'participants'
         and indexdef ilike '%(id, organisation_id)%'
    ) then
      alter table public.participant_intakes
        add constraint participant_intakes_participant_same_org_fk
        foreign key (participant_id, organisation_id)
        references public.participants(id, organisation_id)
        on delete set null (participant_id);
    else
      alter table public.participant_intakes
        add constraint participant_intakes_participant_fk
        foreign key (participant_id)
        references public.participants(id)
        on delete set null;
    end if;
  end if;
end $$;

-- ── 3. Indexes ────────────────────────────────────────────────────────────
create index if not exists participant_intakes_org_status_idx
  on public.participant_intakes (organisation_id, status, updated_at desc);
create index if not exists participant_intakes_org_participant_idx
  on public.participant_intakes (organisation_id, participant_id);
create index if not exists participant_intakes_created_by_idx
  on public.participant_intakes (created_by);
-- Duplicate checks / search inside the intake document (name, DOB, NDIS).
create index if not exists participant_intakes_data_gin_idx
  on public.participant_intakes using gin (data jsonb_path_ops);

-- ── 4. Row-level security: managers only, support workers NO access ──────
-- "Member read" is deliberately narrowed to manager members
-- (developer/org_admin/coordinator): a plain is_member() read would give
-- every support worker, participant and family member in the organisation
-- the full intake document. has_role() requires an ACTIVE membership in
-- this exact organisation (0008), so reads/writes are organisation-scoped
-- with no cross-tenant access.
alter table public.participant_intakes enable row level security;

drop policy if exists participant_intakes_read on public.participant_intakes;
create policy participant_intakes_read on public.participant_intakes
  for select to authenticated
  using (public.has_role(organisation_id,
    array['developer', 'org_admin', 'coordinator']::public.app_role[]));

drop policy if exists participant_intakes_insert on public.participant_intakes;
create policy participant_intakes_insert on public.participant_intakes
  for insert to authenticated
  with check (
    public.has_role(organisation_id,
      array['developer', 'org_admin', 'coordinator']::public.app_role[])
    -- Creator cannot be spoofed as someone else.
    and (created_by is null or created_by = auth.uid())
  );

drop policy if exists participant_intakes_update on public.participant_intakes;
create policy participant_intakes_update on public.participant_intakes
  for update to authenticated
  using (public.has_role(organisation_id,
    array['developer', 'org_admin', 'coordinator']::public.app_role[]))
  with check (
    public.has_role(organisation_id,
      array['developer', 'org_admin', 'coordinator']::public.app_role[])
    and (updated_by is null or updated_by = auth.uid())
  );

drop policy if exists participant_intakes_delete on public.participant_intakes;
create policy participant_intakes_delete on public.participant_intakes
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer', 'org_admin', 'coordinator']::public.app_role[]));

-- Grants: authenticated only (RLS above decides which members), never
-- anon/public. Service role bypasses RLS as usual for server-side work.
revoke all on public.participant_intakes from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.participant_intakes from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant select, insert, update, delete
      on public.participant_intakes to authenticated;
  end if;
end $$;

-- ── 5. Tenant-isolation + updated_at triggers (if helpers exist) ─────────
do $$
begin
  -- organisation_id immutable for the life of the row (0015). Same trigger
  -- name as 0015's dynamic loop, so re-running 0015 stays consistent.
  if to_regprocedure('public.prevent_organisation_change()') is not null then
    drop trigger if exists trg_prevent_organisation_change_0015
      on public.participant_intakes;
    create trigger trg_prevent_organisation_change_0015
      before update on public.participant_intakes
      for each row execute function public.prevent_organisation_change();
  end if;

  if to_regprocedure('public.set_updated_at()') is not null then
    drop trigger if exists trg_participant_intakes_updated_at
      on public.participant_intakes;
    create trigger trg_participant_intakes_updated_at
      before update on public.participant_intakes
      for each row execute function public.set_updated_at();
  end if;
end $$;

-- Verification (run manually after applying):
--   select column_name from information_schema.columns
--    where table_schema = 'public'
--      and ((table_name = 'participants'
--            and column_name in ('preferred_name', 'pronouns'))
--        or table_name = 'participant_intakes')
--    order by table_name, ordinal_position;
--   select policyname, cmd, roles from pg_policies
--    where schemaname = 'public' and tablename = 'participant_intakes';
--   -- expect 4 policies, all to authenticated, none mentioning
--   -- support_worker / participant / family / is_member.
--   select relrowsecurity from pg_class
--    where oid = 'public.participant_intakes'::regclass;  -- expect true
--   -- As a support worker of the organisation (SQL editor impersonation
--   -- or the app): select count(*) from public.participant_intakes;
--   -- expect 0, and insert/update/delete must be denied by RLS.

-- ===========================================================================
-- END PARTICIPANT SECTION
-- (Worker-personalisation section is merged after this marker.)
-- ===========================================================================
