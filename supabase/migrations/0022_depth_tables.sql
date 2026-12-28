-- ForgeSync migration 0022 — depth tables (28 Dec 2026).
-- Apply in Supabase SQL Editor AFTER 0001-0021, project forgesync-rebuild
-- (ref qkiecitmzdwyxtjfkerh). Idempotent. NOT applied by this code change.
-- Adds live, organisation-scoped tables for Asset Register, External
-- Providers, Services Catalogue, Grants & Contracts, and the OAuth-ready
-- integration framework (connections + sync log).
--
-- Security model:
--  * RLS on every table; anon/PUBLIC revoked; authenticated CRUD only
--    (no TRUNCATE/REFERENCES/TRIGGER).
--  * assets/external_providers/services_catalogue/grants_contracts:
--    developer/org_admin/coordinator only. Support workers, participants
--    and family get NO access (these pages are coordinator+ in the app).
--  * integration_connections/integration_sync_log: developer/org_admin
--    only (finance/payroll plumbing is admin territory).
--  * organisation_id immutable (prevent_organisation_change, 0015).
--  * NO OAuth tokens are stored in these tables. token_ref is an opaque
--    reference to a server-side vault entry (Cloudflare secret / Supabase
--    Vault) created only by a future server-side OAuth callback. The
--    browser can never read or write a real token. status can only reach
--    'connected' via that server flow; the app UI never sets it.
--  * After applying, expose these 6 tables in Data API settings to
--    authenticated ONLY (never anon), like participant_intakes (0019).
--    Do not let the Data API UI save override grants with anon access.

-- ── Assets ────────────────────────────────────────────────────────────────
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  category text not null default 'other' check (category in
    ('assistive_technology','medical_equipment','it_device','furniture',
     'appliance','vehicle_equipment','safety_equipment','other')),
  serial_number text, brand text, model text,
  location_site text, custodian text,
  ownership text not null default 'organisation'
    check (ownership in ('organisation','participant','leased','donated')),
  condition text check (condition in ('new','good','fair','poor','damaged')),
  purchase_date date, warranty_expiry date,
  service_due date, last_service_date date,
  maintenance_interval_days integer check (maintenance_interval_days is null or maintenance_interval_days > 0),
  maintenance_provider text, maintenance_notes text,
  purchase_cost numeric(12,2) check (purchase_cost is null or purchase_cost >= 0),
  residual_value numeric(12,2) check (residual_value is null or residual_value >= 0),
  useful_life_years numeric(5,1) check (useful_life_years is null or useful_life_years > 0),
  depreciation_method text check (depreciation_method in ('straight_line','diminishing_value','none')),
  insured boolean not null default false, insurance_policy_ref text,
  status text not null default 'in_service' check (status in
    ('in_service','in_storage','under_repair','missing','written_off','disposed')),
  disposal_date date, disposal_method text, disposal_approved_by text,
  notes text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id)
);

-- ── External providers ────────────────────────────────────────────────────
create table if not exists public.external_providers (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  discipline text not null default 'other' check (discipline in
    ('occupational_therapy','physiotherapy','speech_pathology','psychology',
     'behaviour_support','gp_medical','pharmacy','hospital','dental',
     'dietetics','social_work','community_service','other')),
  contact_person text, email text, phone text, suburb text,
  address text, website text, abn text,
  ndis_registered boolean, registration_number text,
  referral_pathway text, wait_time text, fees text,
  telehealth boolean not null default false,
  languages text, cultural_strengths text,
  consent_sharing text check (consent_sharing in
    ('consent_on_file','consent_per_referral','no_sharing')),
  preferred text check (preferred in
    ('preferred','approved','use_with_caution','do_not_use')),
  compliance_status text not null default 'unchecked' check (compliance_status in
    ('unchecked','verified','expiring','expired','suspended')),
  insurance_expiry date, insurance_verified_date date,
  qualifications_verified_date date, screening_verified_date date,
  last_verified_date date, next_review_date date,
  report_turnaround_days integer check (report_turnaround_days is null or report_turnaround_days >= 0),
  status text not null default 'active' check (status in ('active','inactive','removed')),
  notes text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id)
);

-- ── Services catalogue ────────────────────────────────────────────────────
create table if not exists public.services_catalogue (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  category text not null default 'other' check (category in
    ('core_daily_living','core_social_community','capacity_building_daily',
     'capacity_building_social','therapy','behaviour_support',
     'support_coordination','plan_management','aged_home_care',
     'youth_mentoring','security_services','other')),
  line_item text, support_item_name text,
  unit text not null default 'hour'
    check (unit in ('hour','session','day','week','km','item','each')),
  price numeric(12,2) check (price is null or price >= 0),
  price_cap numeric(12,2) check (price_cap is null or price_cap >= 0),
  price_review_date date,
  gst_treatment text check (gst_treatment in ('gst_free','plus_gst','gst_included','no_gst_not_registered')),
  capacity integer check (capacity is null or capacity >= 0),
  waitlist integer check (waitlist is null or waitlist >= 0),
  ratio text, min_participants integer, max_participants integer,
  delivery_sites text, delivery_mode text
    check (delivery_mode in ('in_person','telehealth','hybrid','community')),
  intake_status text not null default 'open'
    check (intake_status in ('open','waitlist_only','closed','coming_soon')),
  status text not null default 'draft'
    check (status in ('draft','published','paused','retired')),
  description text, eligibility text, exclusions text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  check (price is null or price_cap is null or price <= price_cap)
);

-- ── Grants & contracts ────────────────────────────────────────────────────
create table if not exists public.grants_contracts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  funder text not null check (length(trim(funder)) > 0),
  contract_number text, program text,
  value numeric(14,2) check (value is null or value >= 0),
  amount_received numeric(14,2) check (amount_received is null or amount_received >= 0),
  amount_spent numeric(14,2) check (amount_spent is null or amount_spent >= 0),
  gst_treatment text,
  starts_at date, ends_at date,
  reporting_due date, reporting_frequency text,
  acquittal_due date,
  acquittal_status text not null default 'not_due' check (acquittal_status in
    ('not_due','in_preparation','submitted','accepted','overdue')),
  next_milestone text, next_milestone_due date,
  milestones jsonb not null default '[]'::jsonb
    check (jsonb_typeof(milestones) = 'array'),
  owner text,
  status text not null default 'prospect' check (status in
    ('prospect','applied','active','reporting','acquitting','closed','unsuccessful')),
  obligations text, renewal_notes text, variation_notes text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);

-- ── Integration connections (OAuth-ready, fail-closed) ────────────────────
create table if not exists public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  provider text not null check (provider in
    ('xero','myob','employment_hero','keypay','ndia_proda')),
  status text not null default 'not_connected' check (status in
    ('not_connected','oauth_requested','connected','error','disabled')),
  external_account_label text, external_tenant_id text,
  scopes text[] not null default '{}',
  -- Opaque server-side vault reference ONLY. Never a token value.
  token_ref text check (token_ref is null or token_ref ~ '^[A-Za-z0-9:_-]{4,200}$'),
  token_expires_at timestamptz,
  mapping jsonb not null default '{}'::jsonb
    check (jsonb_typeof(mapping) = 'object'),
  sync_direction text not null default 'export_only' check (sync_direction in
    ('export_only','push','pull','two_way')),
  sync_entities text[] not null default '{}',
  last_sync_at timestamptz, last_error text,
  connected_by uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  unique (organisation_id, provider)
);
-- Existing 0007 table: add 0022 columns additively.
alter table public.integration_connections add column if not exists external_account_label text;
alter table public.integration_connections add column if not exists external_tenant_id text;
alter table public.integration_connections add column if not exists scopes text[] not null default '{}';
alter table public.integration_connections add column if not exists token_ref text;
alter table public.integration_connections add column if not exists token_expires_at timestamptz;
alter table public.integration_connections add column if not exists mapping jsonb not null default '{}'::jsonb;
alter table public.integration_connections add column if not exists sync_direction text not null default 'export_only';
alter table public.integration_connections add column if not exists sync_entities text[] not null default '{}';
alter table public.integration_connections add column if not exists last_error text;
alter table public.integration_connections add column if not exists connected_by uuid references public.profiles(id) on delete set null;
alter table public.integration_connections add column if not exists created_by uuid references public.profiles(id) on delete set null default auth.uid();
alter table public.integration_connections add column if not exists updated_by uuid references public.profiles(id) on delete set null;
alter table public.integration_connections add column if not exists notes text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='integration_connections_id_org_key') then
    alter table public.integration_connections add constraint integration_connections_id_org_key unique (id, organisation_id);
  end if;
end $$;
drop policy if exists integration_connections_write on public.integration_connections;
comment on column public.integration_connections.token_ref is
  'Opaque reference to a server-side vault entry. OAuth tokens are NEVER stored in this table or readable by the browser.';

-- ── Integration sync log / queue ──────────────────────────────────────────
create table if not exists public.integration_sync_log (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  connection_id uuid,
  provider text not null check (provider in
    ('xero','myob','employment_hero','keypay','ndia_proda','csv_export')),
  direction text not null default 'export' check (direction in ('export','push','pull','webhook')),
  entity text not null default 'timesheets',
  status text not null default 'queued' check (status in
    ('queued','running','succeeded','failed','skipped','cancelled')),
  records_total integer not null default 0 check (records_total >= 0),
  records_ok integer not null default 0 check (records_ok >= 0),
  records_failed integer not null default 0 check (records_failed >= 0),
  attempt integer not null default 0 check (attempt >= 0),
  next_retry_at timestamptz,
  idempotency_key text,
  payload_hash text, -- SHA-256 hex of payload; payload itself never stored
  error_summary text,
  started_at timestamptz, finished_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (connection_id, organisation_id)
    references public.integration_connections(id, organisation_id)
    on delete set null (connection_id)
);
create unique index if not exists integration_sync_log_idempotency_idx
  on public.integration_sync_log (organisation_id, idempotency_key)
  where idempotency_key is not null;

-- ── Indexes ───────────────────────────────────────────────────────────────
create index if not exists assets_org_status_idx on public.assets (organisation_id, status, service_due);
create index if not exists assets_org_serial_idx on public.assets (organisation_id, serial_number);
create index if not exists external_providers_org_idx on public.external_providers (organisation_id, discipline, status);
create index if not exists external_providers_insurance_idx on public.external_providers (organisation_id, insurance_expiry);
create index if not exists services_catalogue_org_idx on public.services_catalogue (organisation_id, status, intake_status);
create index if not exists grants_contracts_org_idx on public.grants_contracts (organisation_id, status, acquittal_due);
create index if not exists integration_connections_org_idx on public.integration_connections (organisation_id, provider, status);
create index if not exists integration_sync_log_org_idx on public.integration_sync_log (organisation_id, status, created_at desc);

-- ── RLS, grants, triggers (all six tables) ────────────────────────────────
do $$
declare
  t text;
  roles text;
begin
  foreach t in array array['assets','external_providers','services_catalogue',
                           'grants_contracts','integration_connections',
                           'integration_sync_log']
  loop
    roles := case when t like 'integration_%'
      then 'array[''developer'',''org_admin'']::public.app_role[]'
      else 'array[''developer'',''org_admin'',''coordinator'']::public.app_role[]' end;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated '
      || 'using (public.has_role(organisation_id, %s))', t || '_read', t, roles);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated '
      || 'with check (public.has_role(organisation_id, %s) '
      || 'and (created_by is null or created_by = auth.uid()))', t || '_insert', t, roles);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    if t = 'integration_sync_log' then
      -- sync log has no updated_by column
      execute format('create policy %I on public.%I for update to authenticated '
        || 'using (public.has_role(organisation_id, %s)) '
        || 'with check (public.has_role(organisation_id, %s))', t || '_update', t, roles, roles);
    else
      execute format('create policy %I on public.%I for update to authenticated '
        || 'using (public.has_role(organisation_id, %s)) '
        || 'with check (public.has_role(organisation_id, %s) '
        || 'and (updated_by is null or updated_by = auth.uid()))', t || '_update', t, roles, roles);
    end if;
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated '
      || 'using (public.has_role(organisation_id, %s))', t || '_delete', t, roles);
    execute format('revoke all on public.%I from public', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    end if;
    if to_regprocedure('public.prevent_organisation_change()') is not null then
      execute format('drop trigger if exists trg_prevent_organisation_change_0015 on public.%I', t);
      execute format('create trigger trg_prevent_organisation_change_0015 '
        || 'before update on public.%I for each row '
        || 'execute function public.prevent_organisation_change()', t);
    end if;
    if to_regprocedure('public.set_updated_at()') is not null then
      execute format('drop trigger if exists trg_%s_updated_at on public.%I', t, t);
      execute format('create trigger trg_%s_updated_at '
        || 'before update on public.%I for each row '
        || 'execute function public.set_updated_at()', t, t);
    end if;
  end loop;
end $$;

-- Verification (run after applying):
--   select tablename, rowsecurity from pg_tables where schemaname='public'
--    and tablename in ('assets','external_providers','services_catalogue',
--      'grants_contracts','integration_connections','integration_sync_log');
--   -- expect 6 rows, rowsecurity = true for all
--   select tablename, count(*) from pg_policies where schemaname='public'
--    and tablename in ('assets','external_providers','services_catalogue',
--      'grants_contracts','integration_connections','integration_sync_log')
--    group by tablename; -- expect 4 policies each
--   select table_name, grantee, privilege_type
--     from information_schema.role_table_grants
--    where table_schema='public' and grantee in ('anon','PUBLIC')
--      and table_name in ('assets','external_providers','services_catalogue',
--        'grants_contracts','integration_connections','integration_sync_log');
--   -- expect 0 rows
-- Then expose the 6 tables in Data API settings (authenticated only).
