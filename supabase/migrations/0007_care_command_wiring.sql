-- ForgeSync Rebuild — 0007 Care Command wiring (19 Dec 2026)
-- Additive only. Apply in Supabase SQL Editor after 0001–0006, then expose
-- new tables under Integrations → Data API settings.
-- Adds: display names for pipelines, complaint due dates, medication
-- scheduled-round timestamps, payroll approval records, integration
-- connection register, per-user preferences, and supporting indexes.
-- Security: organisation-scoped RLS everywhere, no cross-org access,
-- no service-role shortcuts, approval rows pinned to the approver.

create extension if not exists pgcrypto;

-- ── Pipeline display names + complaint due dates ───────────────────────────
alter table public.referrals
  add column if not exists display_name text,
  add column if not exists next_action text,
  add column if not exists due_at timestamptz;
alter table public.recruitment_candidates
  add column if not exists display_name text,
  add column if not exists next_action text;
alter table public.complaints
  add column if not exists display_name text,
  add column if not exists next_action text,
  add column if not exists due_at timestamptz;

-- ── Medication rounds: which scheduled round an outcome belongs to ─────────
alter table public.medication_administrations
  add column if not exists scheduled_for text;

-- ── Claims: batch grouping for validated drafts ────────────────────────────
alter table public.claims
  add column if not exists batch_label text;
create index if not exists idx_claims_org_batch
  on public.claims(organisation_id, batch_label);
-- Guard against exact duplicate validated lines for the same shift/item.
create unique index if not exists uq_claims_shift_item_validated
  on public.claims(shift_id, support_item, service_date)
  where shift_id is not null and status in ('validated','submitted','paid');

-- ── Payroll approvals (who approved which timesheet lines) ─────────────────
create table if not exists public.payroll_approvals (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  approved_by uuid not null references public.profiles(id),
  line_count int not null default 0 check (line_count >= 0),
  total_hours numeric(8,2) not null default 0 check (total_hours >= 0),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.payroll_approvals enable row level security;
drop policy if exists payroll_approvals_read on public.payroll_approvals;
create policy payroll_approvals_read on public.payroll_approvals for select
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));
drop policy if exists payroll_approvals_insert on public.payroll_approvals;
create policy payroll_approvals_insert on public.payroll_approvals for insert
  with check (public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    and approved_by = auth.uid());
-- Approvals are an audit record: no update/delete policies on purpose.

-- ── Integration connection register (status only, never credentials) ───────
create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  provider text not null,
  status text not null default 'not_connected'
    check (status in ('not_connected','csv_ready','connected','error','disabled')),
  last_sync_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, provider)
);
alter table public.integration_connections enable row level security;
drop policy if exists integration_connections_read on public.integration_connections;
create policy integration_connections_read on public.integration_connections for select
  using (public.has_role(organisation_id,
    array['developer','org_admin']::public.app_role[]));
drop policy if exists integration_connections_write on public.integration_connections;
create policy integration_connections_write on public.integration_connections for all
  using (public.has_role(organisation_id,
    array['developer','org_admin']::public.app_role[]))
  with check (public.has_role(organisation_id,
    array['developer','org_admin']::public.app_role[]));

-- ── Per-user preferences (accessibility, display) ──────────────────────────
create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  preferences jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.user_preferences enable row level security;
drop policy if exists user_preferences_own on public.user_preferences;
create policy user_preferences_own on public.user_preferences for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── Supporting indexes for Care Command queries ────────────────────────────
create index if not exists idx_funding_org_participant
  on public.funding_plans(organisation_id, participant_id);
create index if not exists idx_med_charts_org
  on public.medication_charts(organisation_id);
create index if not exists idx_bsp_org_review
  on public.behaviour_support_plans(organisation_id, review_at);
create index if not exists idx_recruitment_org_stage
  on public.recruitment_candidates(organisation_id, stage);
create index if not exists idx_complaints_org_status
  on public.complaints(organisation_id, status);
create index if not exists idx_form_submissions_org_key
  on public.form_submissions(organisation_id, form_key, created_at desc);
create index if not exists idx_payroll_approvals_org
  on public.payroll_approvals(organisation_id, created_at desc);
