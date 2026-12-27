-- ForgeSync Rebuild — 0020 worker intake / onboarding records
-- Apply in the Supabase SQL Editor AFTER 0001–0019, in order. Idempotent:
-- safe to re-run. NOT applied by the code change that added this file —
-- the platform owner runs it manually, like every earlier migration.
--
-- Purpose: one onboarding record per worker per organisation (identity,
-- contact, role/employment, qualifications with expiry, availability,
-- skills/languages, emergency contact, checklist, status
-- invited -> documents -> checks -> approved -> active).
-- Client model + mapping: src/lib/workerIntake.ts
-- (splitForStorage / mergeFromStorage), wizard: src/components/WorkerIntake.tsx.
--
-- Sensitive split (the point of the two jsonb columns):
--   * `data`           — everything non-sensitive. Safe to select for
--                        lists, summaries, org backup/export.
--   * `sensitive_data` — bank / tax file number / superannuation /
--                        work-rights detail ONLY. Stored separately so a
--                        plain `select data` can never leak it, excluded
--                        from exports by default (exportSafeSummary in
--                        the client; masked values only, never raw), and
--                        guarded below so a worker can never write it and
--                        nobody can smuggle it into `data`.
--   * The audit_row_change() trigger (0004) is deliberately NOT attached
--     here: it copies the full old/new row into audit_log, which would
--     duplicate sensitive_data into a second table. Audit status changes
--     from the app via log_audit() with non-sensitive metadata instead.
--
-- Access model (active membership required throughout, via the 0008/0009
-- helpers is_member / is_manager / is_org_admin):
--   * developer / org_admin / coordinator (is_manager): full read/write
--     for their own organisation. The client wizard is stricter — it only
--     shows/edits the sensitive section for developer/org_admin — but the
--     database floor set here is manager-level, per specification.
--   * The worker themselves: read and update ONLY their own row, and the
--     guard trigger limits that to non-sensitive fields — they cannot
--     change sensitive_data, status, email, user_id or organisation_id,
--     so a support worker can never approve themselves or touch payroll
--     details. Their own row is matched by user_id, or (before the invite
--     is accepted and user_id linked) by the invite-bound email while an
--     active member of that organisation.
--   * Support workers see NO other worker's intake. Participant/family
--     roles and non-members see nothing. Delete is org-admin only.
--   * user_id is nullable: an intake can be created at invite time, before
--     the worker has an account, then linked on acceptance. It references
--     profiles(id) (0001) like memberships/invitations/credentials do.
--
-- Data API note: creating this table is not enough for the app to reach it
-- over REST. After running this, expose worker_intakes under
-- Integrations > Data API settings in the Supabase dashboard (same manual
-- step as 0009/0015). RLS below is what makes that exposure safe; anon and
-- PUBLIC get nothing.

create extension if not exists pgcrypto;

-- Fail closed if the tenancy helpers this migration relies on are missing.
do $$
begin
  if to_regprocedure('public.is_member(uuid)') is null
     or to_regprocedure('public.is_manager(uuid)') is null
     or to_regprocedure('public.is_org_admin(uuid)') is null then
    raise exception
      '0020 needs is_member/is_manager/is_org_admin — apply 0001–0009 first.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table if not exists public.worker_intakes (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  -- profiles.id once the worker has an account; null while only invited.
  user_id uuid references public.profiles(id) on delete set null,
  -- Invite-bound email (invitations.email / profiles.email). Normalised to
  -- lower-case trimmed by the guard trigger; uniqueness below is per org.
  email text not null,
  status text not null default 'invited'
    check (status in ('invited', 'documents', 'checks', 'approved', 'active')),
  -- Non-sensitive onboarding record (WorkerIntakeData minus `sensitive`).
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object'),
  -- Bank / tax / super / work-rights detail ONLY. Never export by default.
  sensitive_data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(sensitive_data) = 'object'),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (position('@' in email) > 1),
  -- Tenant anchor for composite FKs, following 0015 section 6.
  unique (id, organisation_id)
);

-- Columns for a table created by an earlier partial run of this file.
alter table public.worker_intakes
  add column if not exists user_id uuid references public.profiles(id) on delete set null,
  add column if not exists email text,
  add column if not exists status text not null default 'invited',
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists sensitive_data jsonb not null default '{}'::jsonb,
  add column if not exists created_by uuid references public.profiles(id) on delete set null,
  add column if not exists updated_by uuid references public.profiles(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- One intake per worker per organisation, by email and (once linked) user.
create unique index if not exists uq_worker_intakes_org_email
  on public.worker_intakes(organisation_id, lower(email));
create unique index if not exists uq_worker_intakes_org_user
  on public.worker_intakes(organisation_id, user_id)
  where user_id is not null;
create index if not exists idx_worker_intakes_org_status
  on public.worker_intakes(organisation_id, status);
create index if not exists idx_worker_intakes_user
  on public.worker_intakes(user_id);
create index if not exists idx_worker_intakes_org_updated
  on public.worker_intakes(organisation_id, updated_at desc);
-- Search inside the non-sensitive record (names, suburbs, skills).
-- Deliberately NO index on sensitive_data: it should never be searched.
create index if not exists idx_worker_intakes_data_gin
  on public.worker_intakes using gin (data);

comment on table public.worker_intakes is
  'Worker intake/onboarding per organisation. data = non-sensitive record; '
  'sensitive_data = bank/tax/super only, never export by default (masked '
  'summaries only). Expose via Integrations > Data API after applying; '
  'RLS restricts managers to their org and workers to their own row.';
comment on column public.worker_intakes.sensitive_data is
  'Bank/tax/super/work-rights detail. Admin-managed; workers cannot write '
  'it (guard trigger). Exclude from exports/backups by default.';
comment on column public.worker_intakes.user_id is
  'profiles.id; null until the invited worker has an account and the '
  'intake is linked.';
comment on column public.worker_intakes.status is
  'invited | documents | checks | approved | active. Approval is '
  'manager-only (guard trigger).';

-- ---------------------------------------------------------------------------
-- Guard + isolation trigger
--   * organisation_id is immutable for the life of the row (0015 rule,
--     enforced here directly so this table is safe even if 0015 is re-run
--     before/after; the 0015 trigger is also attached below when present).
--   * Email is normalised; sensitive keys are refused inside `data`.
--   * Non-managers (the worker themselves) may only write non-sensitive
--     fields on their own row: no sensitive_data, no status change, no
--     email/user_id/organisation change, no self-approval on insert.
--   * Service role (auth.uid() null) bypasses the non-manager limits for
--     supervised repairs/imports, but NOT organisation immutability or
--     the sensitive-in-data refusal.
-- ---------------------------------------------------------------------------
create or replace function public.worker_intakes_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  actor_is_manager boolean;
begin
  new.email := lower(btrim(coalesce(new.email, '')));
  if position('@' in new.email) <= 1 then
    raise exception 'Worker intake email is required and must be a valid address.'
      using errcode = '23514';
  end if;

  -- Sensitive material must live in sensitive_data, never inside data,
  -- where list/export queries would pick it up.
  if new.data ?| array['sensitive', 'sensitive_data', 'bank', 'tfn',
                       'tax_file_number', 'superannuation'] then
    raise exception
      'Sensitive bank/tax/super fields belong in sensitive_data, not data.'
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and old.organisation_id is distinct from new.organisation_id then
    raise exception
      'organisation_id cannot be changed on public.worker_intakes: a record belongs to one organisation for its whole life. Create a new record in the correct organisation instead.'
      using errcode = '42501';
  end if;

  if actor is not null then
    actor_is_manager := public.is_manager(new.organisation_id);
    if not actor_is_manager then
      -- The worker themselves (RLS already pinned the row to them).
      if tg_op = 'INSERT' then
        if new.user_id is distinct from actor then
          raise exception 'Workers may only create their own intake record.'
            using errcode = '42501';
        end if;
        if new.status not in ('invited', 'documents') then
          raise exception 'Workers cannot set their own onboarding status beyond documents; a coordinator/admin approves.'
            using errcode = '42501';
        end if;
        if new.sensitive_data <> '{}'::jsonb then
          raise exception 'Bank/tax/super details are recorded by an organisation admin, not through self-service intake.'
            using errcode = '42501';
        end if;
      else
        if new.sensitive_data is distinct from old.sensitive_data then
          raise exception 'Bank/tax/super details can only be changed by an organisation admin.'
            using errcode = '42501';
        end if;
        if new.status is distinct from old.status then
          raise exception 'Onboarding status is changed by a coordinator/admin, not by the worker.'
            using errcode = '42501';
        end if;
        if new.email is distinct from old.email
           or new.user_id is distinct from old.user_id then
          raise exception 'Intake email and linked user cannot be changed by the worker; ask your coordinator.'
            using errcode = '42501';
        end if;
      end if;
    end if;
    if tg_op = 'INSERT' then
      new.created_by := coalesce(new.created_by, actor);
    end if;
    new.updated_by := actor;
  end if;

  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.worker_intakes_guard() from public, anon;
grant execute on function public.worker_intakes_guard() to authenticated;

drop trigger if exists trg_worker_intakes_guard on public.worker_intakes;
create trigger trg_worker_intakes_guard
  before insert or update on public.worker_intakes
  for each row execute function public.worker_intakes_guard();

-- 0015 tenant-isolation trigger as a second lock, when that migration has
-- been applied (it attaches dynamically on re-run, but a table created
-- after 0015 needs it attached explicitly — as here).
do $$
begin
  if to_regprocedure('public.prevent_organisation_change()') is not null then
    execute 'drop trigger if exists trg_prevent_organisation_change_0015
               on public.worker_intakes';
    execute 'create trigger trg_prevent_organisation_change_0015
               before update on public.worker_intakes
               for each row
               execute function public.prevent_organisation_change()';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.worker_intakes enable row level security;
revoke all on public.worker_intakes from public, anon;
grant select, insert, update, delete on public.worker_intakes to authenticated;
-- service_role keeps its platform grants for supervised jobs; RLS does not
-- bind it, which is why the guard trigger above still refuses cross-tenant
-- moves and sensitive-in-data even for the service role.

-- Own-row test shared by the policies below: linked user, or the
-- invite-bound email while an active member of that organisation (covers
-- the window between accepting an invite and user_id being linked).
-- Managers of the organisation always qualify through is_manager().

drop policy if exists worker_intakes_select on public.worker_intakes;
create policy worker_intakes_select on public.worker_intakes
  for select to authenticated
  using (
    public.is_manager(organisation_id)
    or user_id = auth.uid()
    or (
      public.is_member(organisation_id)
      and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

drop policy if exists worker_intakes_insert on public.worker_intakes;
create policy worker_intakes_insert on public.worker_intakes
  for insert to authenticated
  with check (
    public.is_manager(organisation_id)
    or (user_id = auth.uid() and public.is_member(organisation_id))
  );

drop policy if exists worker_intakes_update on public.worker_intakes;
create policy worker_intakes_update on public.worker_intakes
  for update to authenticated
  using (
    public.is_manager(organisation_id)
    or user_id = auth.uid()
    or (
      public.is_member(organisation_id)
      and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  )
  with check (
    public.is_manager(organisation_id)
    or user_id = auth.uid()
    or (
      public.is_member(organisation_id)
      and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

-- Deleting an onboarding record (with payroll details) is admin-only;
-- coordinators archive by status instead.
drop policy if exists worker_intakes_delete on public.worker_intakes;
create policy worker_intakes_delete on public.worker_intakes
  for delete to authenticated
  using (public.is_org_admin(organisation_id));

-- Verification (run manually after applying; as a support worker expect
-- only your own row, an error if you try to update sensitive_data/status,
-- and zero rows for another organisation):
--   select id, organisation_id, email, status from public.worker_intakes;
--   update public.worker_intakes set status = 'active'
--     where user_id = auth.uid();            -- must raise for non-managers
--   select tablename from pg_tables
--     where schemaname = 'public' and tablename = 'worker_intakes'
--       and rowsecurity;                     -- expect 1 row
