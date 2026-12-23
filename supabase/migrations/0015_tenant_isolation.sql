-- ForgeSync Rebuild — 0015 tenant isolation hardening
-- Apply in the Supabase SQL Editor AFTER 0001–0014, in order. This file is
-- the database half of Michael's rule: each organisation has its own
-- information and data, with no cross-contamination between organisations.
-- (The client half — org-scoped queries, org-keyed local storage, cache
-- resets on organisation switch / sign-out — lives in src/ and is guarded
-- by scripts/smoke-isolation.mjs.)
--
-- Properties:
--   * Idempotent: safe to re-run. Every step is a dynamic loop over the
--     live catalogue (pg_tables / pg_policies / information_schema), a
--     create-or-replace, a drop-if-exists, or a create-if-not-exists.
--   * No seeds, no data changes, nothing removed. The only objects dropped
--     are this migration's own trigger (recreated immediately) and any
--     policy found on stripe_webhook_events (see section 2 — that table
--     must never carry a client policy).
--   * Organisation creation is untouched: Organisation Management remains
--     the only place an organisation is created, via the existing
--     create_organisation() / decide_access_request() RPCs (0008/0014).
--   * Data API exposure is NOT changed here. At the time of writing only
--     17 of 69 public relations are exposed through the Data API; exposing
--     the rest is a separate, deliberate dashboard step. This migration
--     makes that step safe: whatever gets exposed afterwards is already
--     behind RLS, has no anon access, and cannot be moved between tenants.
--
-- ── Inventory from 0001–0014 (reasoned from the dynamic DO loops in
--    0005/0008/0009/0010/0013, not just static create-table statements) ────
-- 68 public tables + 1 view (audit_trail, security_invoker, 0009) = the 69
-- relations the Data API counts. 64 tables carry organisation_id; the 4
-- without it are organisations (the tenant itself), profiles (the person),
-- user_preferences (own-row, keyed by user_id) and stripe_webhook_events
-- (service-role only). organisation_id is nullable on exactly 4 tables:
-- notifications, audit_log, access_requests, mfa_enrolment_events. It is
-- the primary key on organisation_settings, organisation_onboarding and
-- ai_org_quotas, and part of the composite key on notification_preferences.
--
--   0001 organisations, profiles, memberships, participants, shifts,
--        incidents, notifications, audit_log
--   0003 invitations, shift_clocks
--   0004 participant_goals, credentials, tasks, leave_requests,
--        announcements, activity_events, incident_follow_ups
--   0005 participant_access, referrals, service_agreements, funding_plans,
--        claims, invoices, behaviour_support_plans, restrictive_practices,
--        medication_charts, medication_administrations,
--        recruitment_candidates, complaints, consent_records,
--        form_submissions
--   0007 payroll_approvals, integration_connections, user_preferences
--   0008 access_requests
--   0009 notification_preferences, push_subscriptions,
--        calendar_feed_tokens, mfa_enrolment_events, family_updates,
--        family_messages, progress_notes, documents, care_plans,
--        printable_reports, emergency_plans, first_aid_assets,
--        worker_availability, shift_swap_requests, expense_claims,
--        organisation_onboarding, organisation_settings, custom_fields,
--        custom_forms, document_templates, locations (+ audit_trail view,
--        + storage.objects policies, see section 7)
--   0010 handover_notes, worker_messages, training_courses,
--        training_enrolments, policies, policy_acknowledgements
--   0011 billing_customers, organisation_subscriptions, billing_invoices,
--        stripe_webhook_events
--   0012 (form_submissions columns/policies only)
--   0013 ai_org_quotas, ai_usage_events (notification_preferences /
--        push_subscriptions / calendar_feed_tokens restated from 0009)
--
-- Existing policy patterns this migration deliberately preserves (it adds
-- a policy only where a table has none at all — section 3):
--   * participants and participant-linked clinical tables: managers, or a
--     support worker assigned to that participant, or a participant_access
--     grant (0005/0008/0010). participants must NEVER get a broad
--     any-member policy; the dynamic skip in section 3 protects it, and it
--     is also on the explicit deny-list there as a second lock.
--   * participant_access: coordinator-and-above only (0005 loop).
--   * memberships / invitations / access_requests: owner/admin-gated,
--     approval-based (0002/0003/0006/0008). An account is not access.
--   * organisation_settings: member read, org-admin write (0009).
--     organisation_onboarding: manager read, org-admin write (0009).
--   * notifications: own-row read + mark-read; no client insert (0001/0002).
--   * audit_log: developer/org_admin read of their own organisation, no
--     client writes — rows arrive via audit_row_change() triggers and the
--     manager-only log_audit() RPC (0001/0004/0006). activity_events is
--     the same shape: read-only feed, inserts via log_activity() only.
--   * billing_customers / organisation_subscriptions / billing_invoices:
--     developer/org_admin read of their own organisation; writes only by
--     the billing worker using the service role (0011).
--   * ai_org_quotas: member read, org-admin/platform-owner write (0013).
--     ai_usage_events: own/admin/platform-owner read; service-role writes
--     only, so the ledger cannot be forged or wiped from the app (0013).
--   * mfa_enrolment_events: own/admin read; server-side writer only (0009).
--   * payroll_approvals: manager read + insert pinned to the approver; no
--     update/delete policy on purpose — it is an audit record (0007).
--   * push_subscriptions / calendar_feed_tokens /
--     notification_preferences: own-row (plus org-admin read/revoke from
--     0013), active membership required (0009/0013).
--   * profiles: own-row insert/update; read own row or a co-member's row
--     via shares_org() (0001/0002/0008). No delete policy.
--   * user_preferences: own-row for all commands (0007).
--   * form_submissions: managers manage; staff insert; support workers
--     read their own / assigned-participant submissions (0005/0012).
--   * stripe_webhook_events: no client access at all (0011).
--
-- Helpers relied on (all security definer, active-membership based):
-- public.is_member(uuid), public.is_org_admin(uuid),
-- public.has_role(uuid, app_role[]), public.is_platform_owner() (0014
-- owner-email allowlist), public.audit_row_change(),
-- public.set_updated_at().

-- Fail closed with a clear message if the prerequisites are missing,
-- rather than half-applying isolation on top of a schema that cannot
-- enforce it.
do $$
begin
  if to_regprocedure('public.is_member(uuid)') is null
     or to_regprocedure('public.is_org_admin(uuid)') is null
     or to_regprocedure('public.is_platform_owner()') is null then
    raise exception
      '0015 needs is_member/is_org_admin/is_platform_owner — apply 0001–0014 first.';
  end if;
end $$;

-- ===========================================================================
-- 1. RLS on every public table; no anon (or PUBLIC) access anywhere
--    Dynamic over pg_tables so tables added by future migrations — or any
--    table a static list would miss — are covered on re-run. FORCE row
--    level security is deliberately NOT used: the security-definer RPCs
--    (create_organisation, decide_access_request, accept_invitation,
--    log_audit, …) run as the table owner and must keep working; RLS
--    still binds anon/authenticated, which is where clients connect.
-- ===========================================================================
do $$
declare t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', t);
    end if;
    -- PUBLIC privileges would quietly re-grant anon, so remove those too.
    -- Explicit authenticated/service_role grants are unaffected.
    execute format('revoke all on public.%I from public', t);
  end loop;

  -- Views are not in pg_tables. audit_trail (0009) is security_invoker, so
  -- the caller's audit_log policy decides visibility; it still gets no
  -- anon access, and authenticated read only.
  for t in
    select viewname from pg_views where schemaname = 'public'
  loop
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', t);
    end if;
    execute format('revoke all on public.%I from public', t);
  end loop;
  -- Sequences: no anon/PUBLIC access (UUID keys mean few exist; cover all).
  for t in
    select sequence_name from information_schema.sequences
     where sequence_schema = 'public'
  loop
    execute format('revoke all on sequence public.%I from public', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on sequence public.%I from anon', t);
    end if;
  end loop;

  -- Functions: revoke PUBLIC/anon execute on every public function, then
  -- grant execute to authenticated so RLS helpers and app RPCs keep working
  -- for signed-in users only. No anon exception (see header).
  for t in
    select p.oid::regprocedure::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
  loop
    execute format('revoke execute on function %s from public', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke execute on function %s from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('grant execute on function %s to authenticated', t);
    end if;
  end loop;

  -- Authenticated must never hold TRUNCATE (bypasses RLS), REFERENCES or
  -- TRIGGER on any table.
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    for t in select tablename from pg_tables where schemaname = 'public' loop
      execute format(
        'revoke truncate, references, trigger on public.%I from authenticated', t);
    end loop;
  end if;

  if to_regclass('public.audit_trail') is not null
     and exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.audit_trail from authenticated;
    grant select on public.audit_trail to authenticated;
  end if;
end $$;

-- ===========================================================================
-- 2. Service-role-only and client-read-only tables, pinned explicitly
--    stripe_webhook_events holds raw Stripe payloads: RLS on (section 1),
--    no grants to anon or authenticated, and no policy of any kind — the
--    billing worker reaches it with the service role, which bypasses RLS.
--    Any policy found on it is dropped so "no permissive policy" holds
--    even if the live database has drifted from 0011.
--    The read-only list keeps its existing select policies (admin/own
--    reads) but loses any insert/update/delete privilege a default grant
--    may have handed out; writes stay with triggers, RPCs and the
--    service role, exactly as 0004/0009/0011/0013 designed.
-- ===========================================================================
do $$
declare t text; p text;
begin
  if to_regclass('public.stripe_webhook_events') is not null then
    for p in
      select policyname from pg_policies
       where schemaname = 'public' and tablename = 'stripe_webhook_events'
    loop
      execute format('drop policy if exists %I on public.stripe_webhook_events', p);
    end loop;
    if exists (select 1 from pg_roles where rolname = 'anon') then
      revoke all on public.stripe_webhook_events from anon;
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      revoke all on public.stripe_webhook_events from authenticated;
    end if;
  end if;

  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    foreach t in array array[
      'audit_log', 'activity_events', 'mfa_enrolment_events',
      'billing_customers', 'organisation_subscriptions', 'billing_invoices',
      'ai_usage_events'
    ] loop
      if to_regclass('public.' || t) is not null then
        execute format(
          'revoke insert, update, delete on public.%I from authenticated', t);
      end if;
    end loop;
  end if;
end $$;

-- ===========================================================================
-- 3. Safety-net tenant policies — ONLY where a table has no policy at all
--    Why dynamic-only-where-missing: the existing policies are stricter
--    than "any active member" almost everywhere (assigned-participant
--    scoping, manager-only finance/HR, own-row, admin-only billing…).
--    Adding a broad member policy beside them would widen access, because
--    permissive policies OR together. So this loop touches only a table
--    that genuinely has zero policies in pg_policies AND carries
--    organisation_id, giving it member-scoped select/insert/update/delete
--    (is_member requires an ACTIVE membership in that exact organisation,
--    so family/participant members of another tenant still see nothing).
--    On the current live schema every organisation table already has
--    policies, so this section is expected to create nothing — it exists
--    so a future table can never sit exposed-but-unpolicied (RLS with no
--    policy denies everyone, which is safe but broken; a member policy is
--    the correct default for a plain tenant table).
--
--    Deny-list: tables whose correct policy is narrower than any-member
--    NEVER receive the safety net, even if their policies have gone
--    missing. For those, RLS-with-no-policy (deny all clients) plus a
--    warning is the safe failure — restore their real policies from the
--    migration noted in the inventory instead. This protects, among
--    others, the support-worker assigned-only access on participants
--    (0010) and the coordinator-only participant_access grants (0005).
-- ===========================================================================
do $$
declare t text;
begin
  for t in
    select c.table_name
      from information_schema.columns c
      join pg_tables pt
        on pt.schemaname = 'public' and pt.tablename = c.table_name
     where c.table_schema = 'public'
       and c.column_name = 'organisation_id'
       and not exists (select 1 from pg_policies pol
                        where pol.schemaname = 'public'
                          and pol.tablename = c.table_name)
  loop
    if t = any (array[
      'participants', 'participant_access', 'memberships', 'invitations',
      'access_requests', 'notifications', 'audit_log', 'activity_events',
      'mfa_enrolment_events', 'payroll_approvals', 'billing_customers',
      'organisation_subscriptions', 'billing_invoices', 'ai_usage_events',
      'ai_org_quotas', 'organisation_settings', 'organisation_onboarding',
      'notification_preferences', 'push_subscriptions',
      'calendar_feed_tokens'
    ]) then
      raise warning
        '0015: public.% has no RLS policy and is on the tenant-isolation deny-list; no broad member policy added. Restore its policies from its original migration.', t;
      continue;
    end if;

    raise warning
      '0015: public.% had no RLS policy; adding tenant_isolation_0015 member policies. Review whether a narrower policy is needed.', t;
    execute format('drop policy if exists tenant_isolation_0015_select on public.%I', t);
    execute format('drop policy if exists tenant_isolation_0015_insert on public.%I', t);
    execute format('drop policy if exists tenant_isolation_0015_update on public.%I', t);
    execute format('drop policy if exists tenant_isolation_0015_delete on public.%I', t);
    execute format(
      'create policy tenant_isolation_0015_select on public.%I '
      'for select to authenticated using (public.is_member(organisation_id))', t);
    execute format(
      'create policy tenant_isolation_0015_insert on public.%I '
      'for insert to authenticated with check (public.is_member(organisation_id))', t);
    execute format(
      'create policy tenant_isolation_0015_update on public.%I '
      'for update to authenticated using (public.is_member(organisation_id)) '
      'with check (public.is_member(organisation_id))', t);
    execute format(
      'create policy tenant_isolation_0015_delete on public.%I '
      'for delete to authenticated using (public.is_member(organisation_id))', t);
  end loop;
end $$;

-- profiles / user_preferences have no organisation_id, so section 3 cannot
-- cover them. Their own-row policies already exist (0002/0007); this only
-- restores a minimal own-row set if a table somehow has no policy at all.
-- It never widens co-member profile reads beyond what 0002 set up.
do $$
begin
  if to_regclass('public.profiles') is not null
     and not exists (select 1 from pg_policies
                      where schemaname = 'public' and tablename = 'profiles') then
    raise warning '0015: profiles had no RLS policy; adding own-row policies.';
    create policy tenant_isolation_0015_profile_select on public.profiles
      for select to authenticated using (id = auth.uid());
    create policy tenant_isolation_0015_profile_insert on public.profiles
      for insert to authenticated with check (id = auth.uid());
    create policy tenant_isolation_0015_profile_update on public.profiles
      for update to authenticated
      using (id = auth.uid()) with check (id = auth.uid());
  end if;

  if to_regclass('public.user_preferences') is not null
     and not exists (select 1 from pg_policies
                      where schemaname = 'public'
                        and tablename = 'user_preferences') then
    raise warning '0015: user_preferences had no RLS policy; adding own-row policy.';
    create policy tenant_isolation_0015_user_preferences_own
      on public.user_preferences
      for all to authenticated
      using (user_id = auth.uid()) with check (user_id = auth.uid());
  end if;
end $$;

-- ===========================================================================
-- 4. Table privileges follow the policies
--    RLS decides which rows; grants decide whether the command may be
--    attempted at all. Several migrations (0005, 0007) created tables
--    without explicit grants, leaving access to whatever Supabase default
--    privileges handed out — the opposite of deliberate. This loop resets
--    authenticated to exactly the commands some policy gates for
--    authenticated (or PUBLIC): select/insert/update/delete only where a
--    matching policy exists. A privilege with no policy behind it is
--    unusable under RLS anyway, so nothing the app can do today is lost;
--    security-definer RPCs and the service role are unaffected.
--    stripe_webhook_events is excluded entirely (section 2). The service
--    role is granted full table access explicitly, as Supabase workers
--    (billing, AI usage, push) rely on it.
-- ===========================================================================
do $$
declare t text; priv text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format(
        'grant select, insert, update, delete on public.%I to service_role', t);
    end if;

    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      continue;
    end if;
    execute format('revoke all on public.%I from authenticated', t);
    if t = 'stripe_webhook_events' then
      continue;
    end if;
    for priv in
      select distinct p
        from (
          select unnest(
                   case when cmd = 'ALL'
                        then array['select', 'insert', 'update', 'delete']
                        else array[lower(cmd)] end) as p
            from pg_policies
           where schemaname = 'public'
             and tablename = t
             and roles && array['authenticated', 'public']::name[]
        ) gated
    loop
      execute format('grant %s on public.%I to authenticated', priv, t);
    end loop;
  end loop;
end $$;

-- ===========================================================================
-- 5. organisation_id is immutable for the life of a row
--    A record is created inside one organisation and can never be moved
--    to another — not by a patch that smuggles organisation_id through,
--    not by an admin, not by the service role. (A supervised data repair
--    that truly must re-home rows drops this trigger deliberately, does
--    the work, and re-runs this migration.) The trigger attaches to every
--    public table carrying organisation_id, found dynamically.
--
--    memberships is included: moving a membership between organisations
--    would smuggle access across tenants; remove and re-invite instead.
--    notifications / audit_log / mfa_enrolment_events are included even
--    though their organisation_id is nullable: null-to-set is still a
--    change of tenant and is blocked. (Foreign-key ON DELETE SET NULL
--    cascades do not fire user update triggers, so deleting an
--    organisation still cleans up as designed.)
--
--    One deliberate exception in shape, not in effect: access_requests.
--    A create_org request starts with organisation_id null and
--    decide_access_request() (0008) stamps the newly created
--    organisation onto it at approval. Its trigger therefore carries a
--    WHEN (old.organisation_id is not null) clause — null may become the
--    approved organisation exactly once; once set, it can never change,
--    and a join_org request's organisation can never change at all.
-- ===========================================================================
create or replace function public.prevent_organisation_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.organisation_id is distinct from new.organisation_id then
    raise exception
      'organisation_id cannot be changed on public.%: a record belongs to one organisation for its whole life. Create a new record in the correct organisation instead.',
      tg_table_name
      using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.prevent_organisation_change() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.prevent_organisation_change() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.prevent_organisation_change()
      to authenticated;
  end if;
end $$;

do $$
declare t text;
begin
  for t in
    select c.table_name
      from information_schema.columns c
      join pg_tables pt
        on pt.schemaname = 'public' and pt.tablename = c.table_name
     where c.table_schema = 'public'
       and c.column_name = 'organisation_id'
  loop
    execute format(
      'drop trigger if exists trg_prevent_organisation_change_0015 on public.%I', t);
    if t = 'access_requests' then
      execute format(
        'create trigger trg_prevent_organisation_change_0015 '
        'before update on public.%I for each row '
        'when (old.organisation_id is not null) '
        'execute function public.prevent_organisation_change()', t);
    else
      execute format(
        'create trigger trg_prevent_organisation_change_0015 '
        'before update on public.%I for each row '
        'execute function public.prevent_organisation_change()', t);
    end if;
  end loop;
end $$;

-- ===========================================================================
-- 6. Composite tenant anchors: unique (id, organisation_id)
--    These indexes let composite foreign keys (child_id, organisation_id)
--    -> parent(id, organisation_id) prove at the database level that a
--    child row and its parent live in the same organisation. 0004/0008/
--    0009 already anchored participants, incidents, shifts,
--    behaviour_support_plans and medication_charts, and 0008 added the
--    composite FKs for the participant-linked tables of its day. This
--    section anchors the remaining key parents (id is the primary key on
--    every table listed, verified against 0001–0014, so the unique index
--    cannot fail on existing data). push_subscriptions and
--    calendar_feed_tokens already declare unique (id, organisation_id)
--    in their table definitions and are skipped.
--
--    No new foreign-key constraints are added here: a constraint added
--    over data that already contains a cross-organisation mismatch would
--    fail the whole migration. Run the mismatch checks in section 8
--    first; once they return zero, composite FKs can be added table by
--    table in a follow-up, following the 0008 pattern.
--    Plain (non-concurrent) index creation briefly locks writes on each
--    table; these tables are small, and CONCURRENTLY cannot run inside
--    the SQL Editor's transaction.
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'participants', 'shifts', 'incidents', 'memberships', 'invitations',
    'participant_access', 'service_agreements', 'funding_plans', 'claims',
    'invoices', 'behaviour_support_plans', 'restrictive_practices',
    'medication_charts', 'medication_administrations', 'complaints',
    'consent_records', 'form_submissions', 'credentials', 'tasks',
    'locations', 'documents', 'care_plans', 'training_courses', 'policies',
    'custom_forms', 'family_updates', 'progress_notes'
  ] loop
    if to_regclass('public.' || t) is not null
       and exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = t
                      and column_name = 'id')
       and exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = t
                      and column_name = 'organisation_id') then
      execute format(
        'create unique index if not exists uq_%I_id_org '
        'on public.%I(id, organisation_id)', t, t);
    end if;
  end loop;
end $$;

-- ===========================================================================
-- 7. Storage (storage.objects) — reviewed, deliberately untouched
--    0009 already scopes both buckets by the organisation uuid in the
--    first path segment: participant-documents (private) requires staff
--    of that organisation, or a granted member reading a family/shared
--    document; org-branding writes require org-admin of that
--    organisation. storage.objects is owned by Supabase's storage role,
--    so altering it here would fail with 42501. One standing caveat from
--    0009: org-branding is a public bucket, so a logo is downloadable by
--    anyone holding its exact URL — logos only, never participant or
--    staff photos/documents. Verify with the storage query in section 8.
-- ===========================================================================

-- ===========================================================================
-- 8. Verification queries (comments only — run in the SQL Editor after
--    applying; nothing here runs as part of the migration)
--
--    a) Tables without RLS — expect 0 rows:
--         select tablename from pg_tables
--          where schemaname = 'public' and not rowsecurity;
--
--    b) Tables with no policy — expect only stripe_webhook_events
--       (service-role only). Anything else needs its real policies
--       restored; check the 0015 warnings from section 3:
--         select t.tablename from pg_tables t
--          where t.schemaname = 'public'
--            and not exists (select 1 from pg_policies p
--                             where p.schemaname = 'public'
--                               and p.tablename = t.tablename);
--
--    c) Safety-net policies created by section 3 — expect 0 rows on the
--       current schema. Any row means that table had lost its policies;
--       review whether member-wide access is narrow enough for it:
--         select tablename, policyname, cmd from pg_policies
--          where schemaname = 'public'
--            and policyname like 'tenant_isolation_0015%';
--
--    d) anon / PUBLIC table privileges — expect 0 rows:
--         select table_name, grantee, privilege_type
--           from information_schema.table_privileges
--          where table_schema = 'public'
--            and grantee in ('anon', 'PUBLIC');
--
--    e) authenticated privileges on the service-role-only table —
--       expect 0 rows:
--         select privilege_type from information_schema.table_privileges
--          where table_schema = 'public'
--            and table_name = 'stripe_webhook_events'
--            and grantee = 'authenticated';
--
--    f) Immutability triggers — expect one per table carrying
--       organisation_id (64 on the current schema). The second query
--       lists any organisation table missing its trigger; expect 0 rows:
--         select count(*) from pg_trigger
--          where tgname = 'trg_prevent_organisation_change_0015'
--            and not tgisinternal;
--         select c.table_name from information_schema.columns c
--           join pg_tables t on t.schemaname = 'public'
--                           and t.tablename = c.table_name
--          where c.table_schema = 'public'
--            and c.column_name = 'organisation_id'
--            and not exists (
--              select 1 from pg_trigger tr
--               where tr.tgname = 'trg_prevent_organisation_change_0015'
--                 and tr.tgrelid = ('public.' || c.table_name)::regclass);
--
--    g) Storage policies — expect the 8 participant_documents_* /
--       org_branding_* policies from 0009, all path-organisation-scoped:
--         select policyname, cmd, roles from pg_policies
--          where schemaname = 'storage' and tablename = 'objects'
--          order by policyname;
--
--    h) Cross-organisation reference mismatches — expect every count 0.
--       A non-zero count means existing rows already point across
--       tenants; fix the data (supervised, see section 5) before adding
--       composite foreign keys for that pair. Composite FKs from 0008
--       should already hold the participant pairs at 0; the rest are
--       the pairs 0008 predates or did not cover:
--         select 'participant_access -> participants' as pair, count(*)
--           from public.participant_access x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'shifts -> participants', count(*)
--           from public.shifts x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'claims -> participants', count(*)
--           from public.claims x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'claims -> shifts', count(*)
--           from public.claims x
--           join public.shifts s on s.id = x.shift_id
--          where s.organisation_id <> x.organisation_id
--         union all select 'form_submissions -> participants', count(*)
--           from public.form_submissions x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'restrictive_practices -> behaviour_support_plans',
--                  count(*)
--           from public.restrictive_practices x
--           join public.behaviour_support_plans b on b.id = x.plan_id
--          where b.organisation_id <> x.organisation_id
--         union all select 'medication_administrations -> medication_charts',
--                  count(*)
--           from public.medication_administrations x
--           join public.medication_charts c on c.id = x.chart_id
--          where c.organisation_id <> x.organisation_id
--         union all select 'incident_follow_ups -> incidents', count(*)
--           from public.incident_follow_ups x
--           join public.incidents i on i.id = x.incident_id
--          where i.organisation_id <> x.organisation_id
--         union all select 'shift_clocks -> shifts', count(*)
--           from public.shift_clocks x
--           join public.shifts s on s.id = x.shift_id
--          where s.organisation_id <> x.organisation_id
--         union all select 'shift_swap_requests -> shifts', count(*)
--           from public.shift_swap_requests x
--           join public.shifts s on s.id = x.shift_id
--          where s.organisation_id <> x.organisation_id
--         union all select 'progress_notes -> participants', count(*)
--           from public.progress_notes x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'progress_notes -> shifts', count(*)
--           from public.progress_notes x
--           join public.shifts s on s.id = x.shift_id
--          where s.organisation_id <> x.organisation_id
--         union all select 'documents -> participants', count(*)
--           from public.documents x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'care_plans -> participants', count(*)
--           from public.care_plans x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'printable_reports -> care_plans', count(*)
--           from public.printable_reports x
--           join public.care_plans c on c.id = x.care_plan_id
--          where c.organisation_id <> x.organisation_id
--         union all select 'family_updates -> participants', count(*)
--           from public.family_updates x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'family_messages -> participants', count(*)
--           from public.family_messages x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'handover_notes -> participants', count(*)
--           from public.handover_notes x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'worker_messages -> participants', count(*)
--           from public.worker_messages x
--           join public.participants p on p.id = x.participant_id
--          where p.organisation_id <> x.organisation_id
--         union all select 'training_enrolments -> training_courses', count(*)
--           from public.training_enrolments x
--           join public.training_courses c on c.id = x.course_id
--          where c.organisation_id <> x.organisation_id
--         union all select 'policy_acknowledgements -> policies', count(*)
--           from public.policy_acknowledgements x
--           join public.policies p on p.id = x.policy_id
--          where p.organisation_id <> x.organisation_id;
--
--    i) Worker references pointing at someone who is not an active member
--       of that organisation — informational (a worker who has left will
--       legitimately appear here on historical rows); review current /
--       future shifts only:
--         select s.id, s.organisation_id, s.worker_id, s.starts_at
--           from public.shifts s
--          where s.worker_id is not null
--            and s.ends_at >= now()
--            and not exists (select 1 from public.memberships m
--                             where m.organisation_id = s.organisation_id
--                               and m.user_id = s.worker_id
--                               and m.status = 'active');
--
--    j) Nullable-organisation rows whose organisation no longer exists —
--       expect 0 rows (foreign keys should already guarantee this):
--         select 'notifications' as tbl, count(*) from public.notifications x
--          where x.organisation_id is not null
--            and not exists (select 1 from public.organisations o
--                             where o.id = x.organisation_id)
--         union all select 'audit_log', count(*) from public.audit_log x
--          where x.organisation_id is not null
--            and not exists (select 1 from public.organisations o
--                             where o.id = x.organisation_id)
--         union all select 'access_requests', count(*)
--           from public.access_requests x
--          where x.organisation_id is not null
--            and not exists (select 1 from public.organisations o
--                             where o.id = x.organisation_id)
--         union all select 'mfa_enrolment_events', count(*)
--           from public.mfa_enrolment_events x
--          where x.organisation_id is not null
--            and not exists (select 1 from public.organisations o
--                             where o.id = x.organisation_id);
--
-- End of 0015. No seeds. After applying, run section 8, then expose Data
-- API tables deliberately (dashboard) knowing each one is RLS-gated,
-- anon-free and tenant-immutable.
