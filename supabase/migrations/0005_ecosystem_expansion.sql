-- ForgeSync Rebuild — 0005 ecosystem expansion + RLS hardening (19 Dec 2026)
-- Idempotent where practical. Apply in Supabase SQL Editor after 0001-0004.
-- Security principles (fixing Base44 original flaws, never recreating them):
--  * No global/cross-organisation admin: every policy is organisation-scoped.
--  * Family/participant roles get NO broad org read; access is per-participant
--    via participant_access grants with consent scope.
--  * Writes are role-gated; audit via existing audit_row_change trigger.

create extension if not exists pgcrypto;

-- ── Per-participant access grants (family / participant / nominee) ──────────
create table if not exists public.participant_access (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null default 'updates' check (scope in ('updates','roster','funding','full')),
  consent_recorded_at timestamptz not null default now(),
  expires_at timestamptz,
  unique (participant_id, user_id)
);

create or replace function public.can_access_participant(p uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.participants pt
    where pt.id = p and (
      public.has_role(pt.organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[])
      or exists (select 1 from public.participant_access pa
                 where pa.participant_id = pt.id and pa.user_id = auth.uid()
                   and (pa.expires_at is null or pa.expires_at > now()))
    ))
$$;

-- Tighten broad reads from 0001: participants/shifts staff-only (+ grants).
drop policy if exists participants_read on public.participants;
create policy participants_read on public.participants for select
  using (public.can_access_participant(id));
drop policy if exists shifts_read on public.shifts;
create policy shifts_read on public.shifts for select using (
  public.has_role(organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[])
  or (participant_id is not null and public.can_access_participant(participant_id))
  or worker_id = auth.uid()
);

-- ── Expansion tables ────────────────────────────────────────────────────────
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  source text, sector public.sector, stage text not null default 'enquiry'
    check (stage in ('enquiry','triage','assessment','quote','onboarding','active','declined','waitlist')),
  summary text, owner_id uuid references public.profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.service_agreements (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft','sent','signed','expired','ended')),
  starts_on date, ends_on date, schedule jsonb not null default '[]',
  signed_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.funding_plans (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  funding_type text not null default 'NDIS Core Supports',
  management text not null default 'plan' check (management in ('ndia','plan','self','aged_care','private')),
  budget numeric(12,2) not null default 0, spent numeric(12,2) not null default 0,
  plan_start date, plan_end date, created_at timestamptz not null default now()
);
create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid references public.participants(id),
  shift_id uuid references public.shifts(id),
  support_item text, service_date date, hours numeric(6,2), unit_price numeric(10,2),
  total numeric(12,2), status text not null default 'draft'
    check (status in ('draft','validated','submitted','paid','rejected','credited')),
  rejection_reason text, created_at timestamptz not null default now()
);
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid references public.participants(id),
  number text, amount numeric(12,2) not null default 0,
  status text not null default 'draft' check (status in ('draft','sent','paid','overdue','void')),
  issued_at timestamptz, due_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.behaviour_support_plans (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  practitioner text, status text not null default 'active',
  review_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.restrictive_practices (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  plan_id uuid references public.behaviour_support_plans(id),
  kind text not null check (kind in ('physical','chemical','mechanical','environmental','seclusion')),
  authorised boolean not null default false, authorisation_expires_at timestamptz,
  used_at timestamptz, duration_minutes int, debrief_at timestamptz,
  reportable boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.medication_charts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  medication text not null, dose text, route text, times text[] not null default '{}',
  instructions text, stock_days int, created_at timestamptz not null default now()
);
create table if not exists public.medication_administrations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  chart_id uuid not null references public.medication_charts(id) on delete cascade,
  administered_by uuid references public.profiles(id),
  outcome text not null check (outcome in ('given','missed','refused','withheld','self_administered','wasted')),
  administered_at timestamptz not null default now(), notes text
);
create table if not exists public.recruitment_candidates (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  stage text not null default 'applied'
    check (stage in ('applied','screening','interview','checks','induction','first_shift','rejected')),
  role_applied text, screening_status text not null default 'pending',
  created_at timestamptz not null default now()
);
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid references public.participants(id),
  category text, summary text, status text not null default 'logged'
    check (status in ('logged','acknowledged','investigating','action_plan','review','closed')),
  acknowledged_at timestamptz, closed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  consent_type text not null, scope text, granted boolean not null default true,
  expires_at timestamptz, recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create table if not exists public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  form_key text not null, participant_id uuid references public.participants(id),
  payload jsonb not null default '{}', submitted_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ── RLS: staff read, coordinator+ write; finance tables coordinator+ only ───
do $$
declare t text;
begin
  foreach t in array array['participant_access','referrals','service_agreements','funding_plans',
    'claims','invoices','behaviour_support_plans','restrictive_practices','medication_charts',
    'medication_administrations','recruitment_candidates','complaints','consent_records','form_submissions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
  end loop;
end $$;

-- Clinical/safety: staff read (workers need BSP/medication on shift), coord write.
create policy behaviour_support_plans_read on public.behaviour_support_plans for select
  using (public.has_role(organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[]));
create policy behaviour_support_plans_write on public.behaviour_support_plans for all
  using (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[]));
create policy restrictive_practices_read on public.restrictive_practices for select
  using (public.has_role(organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[]));
create policy restrictive_practices_write on public.restrictive_practices for all
  using (public.has_role(organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[]))
  with check (public.has_role(organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[]));
create policy medication_charts_read on public.medication_charts for select
  using (public.has_role(organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[]));
create policy medication_charts_write on public.medication_charts for all
  using (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[]));
create policy medication_administrations_read on public.medication_administrations for select
  using (public.has_role(organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[]));
create policy medication_administrations_write on public.medication_administrations for insert
  with check (public.has_role(organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[])
              and administered_by = auth.uid());

-- Coordinator+ only (finance, CRM, HR, quality, consent, forms, access grants).
do $$
declare t text;
begin
  foreach t in array array['participant_access','referrals','service_agreements','funding_plans',
    'claims','invoices','recruitment_candidates','complaints','consent_records','form_submissions']
  loop
    execute format(
      'create policy %I on public.%I for select using (public.has_role(organisation_id, array[''developer'',''org_admin'',''coordinator'']::public.app_role[]))',
      t || '_read', t);
    execute format(
      'create policy %I on public.%I for all using (public.has_role(organisation_id, array[''developer'',''org_admin'',''coordinator'']::public.app_role[])) with check (public.has_role(organisation_id, array[''developer'',''org_admin'',''coordinator'']::public.app_role[]))',
      t || '_write', t);
  end loop;
end $$;

create index if not exists idx_claims_org_status on public.claims(organisation_id, status);
create index if not exists idx_referrals_org_stage on public.referrals(organisation_id, stage);
create index if not exists idx_rp_participant on public.restrictive_practices(participant_id, used_at desc);
create index if not exists idx_med_admin_chart on public.medication_administrations(chart_id, administered_at desc);
create index if not exists idx_participant_access_user on public.participant_access(user_id);
