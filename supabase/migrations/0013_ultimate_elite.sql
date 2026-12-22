-- ForgeSync 0013 — Ultimate Elite hardening (2026-12-20).
-- Apply AFTER 0001–0012 (needs organisations/profiles/memberships/audit_log
-- from 0001, is_member/has_role/is_platform_owner from 0008, is_org_admin /
-- set_updated_at / push+calendar+preferences tables from 0009, and
-- audit_row_change() from 0004). Idempotent: safe to re-run. NO seed data —
-- nothing here creates organisations, users, quotas or demo rows.
--
-- What this adds:
--   1. Re-asserts push_subscriptions / notification_preferences /
--      calendar_feed_tokens (created in 0009) + sender bookkeeping columns,
--      org-admin read/revoke policies on top of the existing own-row RLS.
--   2. ai_org_quotas + ai_usage_events: durable AI quota/usage accounting.
--      Usage rows are service-role-written only (clients cannot forge or
--      erase them) and must NEVER contain prompt/response text.
--   3. Audit-trigger coverage for sensitive tables that lacked it
--      (participants, medication, restrictive practices, billing, forms…).
--      audit_row_change() copies only id/status/role into metadata, so no
--      names, notes, push keys or token hashes enter audit_log.
-- Companion worker changes + live-test checklist:
--   docs/SECURITY-LIVE-TEST-2026-12-20.md

-- ===========================================================================
-- 1. Push subscriptions / notification preferences / calendar feed tokens
--    (definitions match 0009; create-if-not-exists only)
-- ===========================================================================

create table if not exists public.notification_preferences (
  user_id uuid not null references public.profiles(id) on delete cascade,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb
    check (jsonb_typeof(preferences) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, organisation_id)
);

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

-- Sender bookkeeping: a future push sender increments failure_count on
-- 404/410 from the push service and sets disabled_at instead of retrying a
-- dead endpoint forever. Calendar tokens get an explicit created_by trail
-- via audit triggers below; token_hash stays hash-only (SHA-256 hex of the
-- raw token, shown to the user once — never store the raw token).
alter table public.push_subscriptions
  add column if not exists failure_count int not null default 0
    check (failure_count >= 0),
  add column if not exists disabled_at timestamptz;

create index if not exists idx_notification_preferences_org
  on public.notification_preferences(organisation_id);
create index if not exists idx_push_subscriptions_user_org
  on public.push_subscriptions(user_id, organisation_id);
create index if not exists idx_push_subscriptions_org_active
  on public.push_subscriptions(organisation_id)
  where disabled_at is null;
create index if not exists idx_calendar_feed_tokens_user_org
  on public.calendar_feed_tokens(user_id, organisation_id)
  where revoked_at is null;
create index if not exists idx_calendar_feed_tokens_expiry
  on public.calendar_feed_tokens(expires_at)
  where revoked_at is null and expires_at is not null;

alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.calendar_feed_tokens enable row level security;

-- Own-row policies (unchanged from 0009, re-asserted).
drop policy if exists notification_preferences_own on public.notification_preferences;
create policy notification_preferences_own on public.notification_preferences
  for all to authenticated
  using (user_id = auth.uid() and public.is_member(organisation_id))
  with check (user_id = auth.uid() and public.is_member(organisation_id));

drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid() and public.is_member(organisation_id))
  with check (user_id = auth.uid() and public.is_member(organisation_id));

drop policy if exists calendar_feed_tokens_own on public.calendar_feed_tokens;
create policy calendar_feed_tokens_own on public.calendar_feed_tokens
  for all to authenticated
  using (user_id = auth.uid() and public.is_member(organisation_id))
  with check (user_id = auth.uid() and public.is_member(organisation_id));

-- Org-admin oversight: read within their own organisation only, plus delete
-- (offboarding / lost device) for push + calendar tokens. Admins get NO
-- insert/update on other people's rows, so they cannot plant a subscription
-- or token for someone else. Note: admin SELECT on push_subscriptions does
-- expose endpoint+keys to that org's admins — treat org_admin as trusted,
-- and prefer service-role sender queries over admin browsing.
drop policy if exists notification_preferences_admin_read on public.notification_preferences;
create policy notification_preferences_admin_read on public.notification_preferences
  for select to authenticated
  using (public.is_org_admin(organisation_id));

drop policy if exists push_subscriptions_admin_read on public.push_subscriptions;
create policy push_subscriptions_admin_read on public.push_subscriptions
  for select to authenticated
  using (public.is_org_admin(organisation_id));
drop policy if exists push_subscriptions_admin_delete on public.push_subscriptions;
create policy push_subscriptions_admin_delete on public.push_subscriptions
  for delete to authenticated
  using (public.is_org_admin(organisation_id));

drop policy if exists calendar_feed_tokens_admin_read on public.calendar_feed_tokens;
create policy calendar_feed_tokens_admin_read on public.calendar_feed_tokens
  for select to authenticated
  using (public.is_org_admin(organisation_id));
drop policy if exists calendar_feed_tokens_admin_delete on public.calendar_feed_tokens;
create policy calendar_feed_tokens_admin_delete on public.calendar_feed_tokens
  for delete to authenticated
  using (public.is_org_admin(organisation_id));

comment on table public.push_subscriptions is
  'Browser web-push subscriptions. Own-row RLS + org-admin read/delete. '
  'VAPID private key and the push sender live server-side only.';
comment on table public.calendar_feed_tokens is
  'Hashed calendar-feed tokens only (SHA-256 hex; never the raw token). '
  'Own-row RLS + org-admin read/delete. Revoke by setting revoked_at.';
comment on table public.notification_preferences is
  'Per-user, per-organisation alert preferences (quiet hours, channels, '
  'categories). Own-row RLS + org-admin read.';

-- ===========================================================================
-- 2. AI quotas + usage accounting
-- ===========================================================================

-- One row per organisation; absence of a row means the defaults in
-- ai_quota_status() below. Only org admins (or the platform owner) may
-- change limits; every member may read their org's limits.
create table if not exists public.ai_org_quotas (
  organisation_id uuid primary key
    references public.organisations(id) on delete cascade,
  enabled boolean not null default true,
  daily_request_limit int not null default 200
    check (daily_request_limit >= 0),
  monthly_request_limit int not null default 1000
    check (monthly_request_limit >= 0),
  monthly_token_limit bigint not null default 1000000
    check (monthly_token_limit >= 0),
  notes text,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Append-only usage ledger. Written by the server (service role) once the
-- Worker sends organisation context with /api/ai; clients get SELECT only.
-- Privacy rule: counts and codes only — NEVER prompt or response text,
-- participant names, or free-text error messages from providers.
create table if not exists public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null
    references public.organisations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  provider text not null default 'other'
    check (provider in ('cloudflare','groq','gemini','other')),
  model text,
  feature text not null default 'assistant',
  status text not null default 'ok'
    check (status in ('ok','error','rate_limited','quota_exceeded')),
  prompt_chars int not null default 0 check (prompt_chars >= 0),
  completion_chars int not null default 0 check (completion_chars >= 0),
  estimated_tokens int not null default 0 check (estimated_tokens >= 0),
  latency_ms int check (latency_ms is null or latency_ms >= 0),
  error_code text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_usage_events_org_created
  on public.ai_usage_events(organisation_id, created_at desc);
create index if not exists idx_ai_usage_events_user_created
  on public.ai_usage_events(user_id, created_at desc)
  where user_id is not null;
create index if not exists idx_ai_usage_events_org_provider_created
  on public.ai_usage_events(organisation_id, provider, created_at desc);

alter table public.ai_org_quotas enable row level security;
alter table public.ai_usage_events enable row level security;

drop policy if exists ai_org_quotas_read on public.ai_org_quotas;
create policy ai_org_quotas_read on public.ai_org_quotas
  for select to authenticated
  using (public.is_member(organisation_id) or public.is_platform_owner());
drop policy if exists ai_org_quotas_admin_write on public.ai_org_quotas;
create policy ai_org_quotas_admin_write on public.ai_org_quotas
  for all to authenticated
  using (public.is_org_admin(organisation_id) or public.is_platform_owner())
  with check (public.is_org_admin(organisation_id) or public.is_platform_owner());

-- Own usage, or everything in-org for admins / platform owner. No client
-- insert/update/delete policy at all: the ledger cannot be forged or wiped
-- from the app (service role bypasses RLS for server writes).
drop policy if exists ai_usage_events_read on public.ai_usage_events;
create policy ai_usage_events_read on public.ai_usage_events
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_org_admin(organisation_id)
    or public.is_platform_owner()
  );

comment on table public.ai_org_quotas is
  'Per-organisation Forge AI limits. No row = defaults (200/day, '
  '1000/month, 1M tokens/month). Admin/platform-owner write, member read.';
comment on table public.ai_usage_events is
  'Append-only AI usage ledger (counts/codes only, never prompt/response '
  'text). Service-role writes; own/admin/platform-owner reads.';

-- Quota snapshot for the caller''s organisation (Australia/Sydney periods).
-- Returns defaults when no quota row exists. Raises for non-members so the
-- function cannot be used to probe other organisations'' usage.
create or replace function public.ai_quota_status(p_organisation_id uuid)
returns table (
  enabled boolean,
  daily_request_limit int,
  daily_requests_used bigint,
  monthly_request_limit int,
  monthly_requests_used bigint,
  monthly_token_limit bigint,
  monthly_tokens_used bigint
)
language plpgsql stable security definer set search_path = public as $$
declare
  day_start timestamptz :=
    date_trunc('day', now() at time zone 'Australia/Sydney')
      at time zone 'Australia/Sydney';
  month_start timestamptz :=
    date_trunc('month', now() at time zone 'Australia/Sydney')
      at time zone 'Australia/Sydney';
begin
  if auth.uid() is null
     or not (public.is_member(p_organisation_id) or public.is_platform_owner()) then
    raise exception 'not authorised to view AI quota for this organisation';
  end if;
  return query
  select
    coalesce(q.enabled, true),
    coalesce(q.daily_request_limit, 200),
    (select count(*) from public.ai_usage_events e
      where e.organisation_id = p_organisation_id
        and e.created_at >= day_start and e.status = 'ok'),
    coalesce(q.monthly_request_limit, 1000),
    (select count(*) from public.ai_usage_events e
      where e.organisation_id = p_organisation_id
        and e.created_at >= month_start and e.status = 'ok'),
    coalesce(q.monthly_token_limit, 1000000),
    (select coalesce(sum(e.estimated_tokens), 0) from public.ai_usage_events e
      where e.organisation_id = p_organisation_id
        and e.created_at >= month_start and e.status = 'ok')
  from (select 1) as one
  left join public.ai_org_quotas q
    on q.organisation_id = p_organisation_id;
end;
$$;
revoke execute on function public.ai_quota_status(uuid) from public, anon;
grant execute on function public.ai_quota_status(uuid) to authenticated;

-- ===========================================================================
-- 3. updated_at maintenance (re-assert; ai_org_quotas is new)
-- ===========================================================================
do $$
declare t text;
begin
  if exists (select 1 from pg_proc p
             join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'set_updated_at') then
    foreach t in array array[
      'notification_preferences','push_subscriptions',
      'calendar_feed_tokens','ai_org_quotas']
    loop
      execute format('drop trigger if exists %I on public.%I',
                     t || '_set_updated_at', t);
      execute format(
        'create trigger %I before update on public.%I '
        'for each row execute function public.set_updated_at()',
        t || '_set_updated_at', t);
    end loop;
  else
    raise warning 'set_updated_at() not found (apply 0004/0009 first); '
                  '0013 updated_at triggers skipped';
  end if;
end $$;

-- ===========================================================================
-- 4. Audit coverage
--    Existing coverage (0004/0009): shifts, shift_clocks, incidents,
--    memberships, invitations, participant_goals, credentials, tasks,
--    leave_requests, announcements, incident_follow_ups, family_updates,
--    progress_notes, documents, care_plans, printable_reports,
--    emergency_plans, first_aid_assets, shift_swap_requests,
--    expense_claims, organisation_onboarding, organisation_settings,
--    custom_fields, custom_forms, document_templates, locations.
--    Added here: the sensitive tables that had none. Deliberately excluded:
--    ai_usage_events (it is itself a ledger), notification_preferences /
--    notifications / worker_messages / family_messages (high-churn),
--    audit_log / activity_events (self-referential), stripe_webhook_events
--    (no organisation_id; the event row is the record).
-- ===========================================================================
do $$
declare t text;
begin
  if not exists (select 1 from pg_proc p
                 join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'audit_row_change') then
    raise warning 'audit_row_change() not found (apply 0004 first); '
                  '0013 audit triggers skipped';
    return;
  end if;
  foreach t in array array[
    -- people + access
    'participants','participant_access','access_requests',
    'recruitment_candidates','training_enrolments','policies',
    -- clinical / compliance
    'behaviour_support_plans','restrictive_practices','medication_charts',
    'medication_administrations','consent_records','complaints',
    'handover_notes','form_submissions','referrals',
    -- money
    'service_agreements','funding_plans','claims','invoices',
    'payroll_approvals','billing_customers','organisation_subscriptions',
    -- this migration
    'calendar_feed_tokens','ai_org_quotas']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
      execute format(
        'create trigger %I after insert or update or delete on public.%I '
        'for each row execute function public.audit_row_change()',
        t || '_audit', t);
    else
      raise warning 'table public.% not found; audit trigger skipped', t;
    end if;
  end loop;
  -- Push subscriptions: audit create/remove (device enrolment is a security
  -- event) but not updates (last_seen_at churn). Metadata holds id only —
  -- endpoint/keys are never copied by audit_row_change().
  if to_regclass('public.push_subscriptions') is not null then
    drop trigger if exists push_subscriptions_audit on public.push_subscriptions;
    create trigger push_subscriptions_audit
      after insert or delete on public.push_subscriptions
      for each row execute function public.audit_row_change();
  end if;
end $$;

-- ===========================================================================
-- 5. Privileges (RLS still decides rows; anon gets nothing)
-- ===========================================================================
grant select, insert, update, delete on
  public.notification_preferences, public.push_subscriptions,
  public.calendar_feed_tokens, public.ai_org_quotas
  to authenticated;
grant select on public.ai_usage_events to authenticated;
revoke insert, update, delete on public.ai_usage_events from authenticated;
revoke all on
  public.notification_preferences, public.push_subscriptions,
  public.calendar_feed_tokens, public.ai_org_quotas, public.ai_usage_events
  from anon;

-- End of 0013. No seeds. Manual follow-ups (docs/SECURITY-LIVE-TEST-2026-12-20.md):
-- expose ai_org_quotas/ai_usage_events in Data API settings if the app reads
-- them directly, set VAPID_*/CALENDAR_FEED_SECRET in Cloudflare Pages, and
-- run the first-organisation live-test checklist before real care data.
--
-- Verify (SQL editor):
--   select tablename, rowsecurity from pg_tables
--    where schemaname='public' and tablename in
--      ('push_subscriptions','notification_preferences','calendar_feed_tokens',
--       'ai_usage_events','ai_org_quotas');           -- all rowsecurity = true
--   select tgname from pg_trigger where tgname like '%\_audit'
--    order by tgname;                                  -- coverage list
--   select * from public.ai_quota_status('<org-uuid>'); -- as a member
