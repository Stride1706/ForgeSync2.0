-- ForgeSync migration 0023 — service agreements by category, funding
-- run-out warnings, record bundles (30 Dec 2026). Idempotent.
-- Apply AFTER 0001-0022, project forgesync-rebuild (qkiecitmzdwyxtjfkerh).
-- NOT applied by this code change; app falls back to device-local labelled
-- storage until applied + tables exposed to authenticated only (never anon).
-- Finance/agreement/bundle data: developer/org_admin/coordinator only.
-- Support workers/family/participants get NO access to these tables.

alter table public.service_agreements
  add column if not exists category text not null default 'Other',
  add column if not exists custom_category text,
  add column if not exists title text,
  add column if not exists provider_name text,
  add column if not exists rate numeric(12,2) check (rate is null or rate >= 0),
  add column if not exists unit text,
  add column if not exists units numeric(12,2) check (units is null or units >= 0),
  add column if not exists total_value numeric(12,2) check (total_value is null or total_value >= 0),
  add column if not exists spent numeric(12,2) not null default 0 check (spent >= 0),
  add column if not exists committed numeric(12,2) not null default 0 check (committed >= 0),
  add column if not exists signed_by text,
  add column if not exists file_name text,
  add column if not exists file_mime text,
  add column if not exists file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  add column if not exists file_sha256 text,
  add column if not exists extracted_text text,
  add column if not exists notes text,
  add column if not exists archived_at timestamptz,
  add column if not exists created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  add column if not exists updated_at timestamptz not null default now();
-- widen status for archive workflow
alter table public.service_agreements drop constraint if exists service_agreements_status_check;
alter table public.service_agreements add constraint service_agreements_status_check
  check (status in ('draft','sent','signed','active','expired','ended','archived'));

alter table public.funding_plans
  add column if not exists category text,
  add column if not exists committed numeric(12,2) not null default 0 check (committed >= 0),
  add column if not exists rostered_forecast numeric(12,2) not null default 0 check (rostered_forecast >= 0),
  add column if not exists alert_thresholds jsonb not null default '[90,75,50,25,10]'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.record_bundles (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid references public.participants(id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  kind text not null default 'Custom',
  category text,
  date_from date, date_to date,
  status text not null default 'draft' check (status in ('draft','ready','shared','archived')),
  notes text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organisation_id)
);
create table if not exists public.record_bundle_items (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  bundle_id uuid not null,
  item_type text not null check (item_type in
    ('shift_note','invoice','plan','agreement','incident','form','document','claim','other')),
  source_table text, source_id text,
  title text not null check (length(trim(title)) > 0),
  participant_id uuid references public.participants(id) on delete set null,
  category text, item_date date, status text,
  metadata jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, organisation_id),
  foreign key (bundle_id, organisation_id)
    references public.record_bundles(id, organisation_id) on delete cascade
);
create index if not exists idx_sa_org_category on public.service_agreements(organisation_id, category);
create index if not exists idx_sa_org_ends on public.service_agreements(organisation_id, ends_on);
create index if not exists idx_fp_org_category on public.funding_plans(organisation_id, category);
create index if not exists idx_bundles_org on public.record_bundles(organisation_id, created_at desc);
create index if not exists idx_bundle_items_bundle on public.record_bundle_items(bundle_id, sort_order);

-- RLS: manager-only for all four tables (finance). Drop legacy broad policies.
do $$
declare t text; p record;
begin
  foreach t in array array['service_agreements','funding_plans','record_bundles','record_bundle_items'] loop
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy if exists %I on public.%I', p.policyname, t);
    end loop;
    execute format('create policy %I on public.%I for select to authenticated using (public.is_manager(organisation_id))', t||'_manager_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_manager(organisation_id))', t||'_manager_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_manager(organisation_id)) with check (public.is_manager(organisation_id))', t||'_manager_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_manager(organisation_id))', t||'_manager_delete', t);
    execute format('revoke all on public.%I from public, anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- organisation_id immutable where trigger fn exists (0015)
do $$
begin
  if exists (select 1 from pg_proc where proname='prevent_organisation_change') then
    drop trigger if exists trg_bundles_org_immutable on public.record_bundles;
    create trigger trg_bundles_org_immutable before update on public.record_bundles
      for each row execute function public.prevent_organisation_change();
    drop trigger if exists trg_bundle_items_org_immutable on public.record_bundle_items;
    create trigger trg_bundle_items_org_immutable before update on public.record_bundle_items
      for each row execute function public.prevent_organisation_change();
  end if;
end $$;
