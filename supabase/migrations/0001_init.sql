-- ForgeSync Rebuild — initial schema (Supabase Postgres)
create extension if not exists pgcrypto;
create type public.app_role as enum ('developer','org_admin','coordinator','support_worker','participant','family');
create type public.sector as enum ('disability','aged_home_care','mental_health','youth','family','security','other');

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null, slug text unique not null, sector public.sector not null default 'disability',
  status text not null default 'active', created_at timestamptz not null default now()
);
create table public.profiles (
  id uuid primary key, -- = auth.users.id
  email text not null, full_name text, created_at timestamptz not null default now()
);
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null,
  unique (organisation_id, user_id)
);
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  display_name text not null, sector public.sector, risk_level text default 'low',
  notes text, created_at timestamptz not null default now()
);
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid references public.participants(id),
  worker_id uuid references public.profiles(id),
  starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'scheduled', location text,
  check (ends_at > starts_at)
);
create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid references public.participants(id),
  reported_by uuid references public.profiles(id),
  title text not null, description text, severity text not null default 'low',
  status text not null default 'open', created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references public.organisations(id) on delete cascade,
  user_id uuid references public.profiles(id),
  title text not null, body text, read_at timestamptz, created_at timestamptz not null default now()
);
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references public.organisations(id),
  actor_id uuid, action text not null, entity text, entity_id uuid,
  metadata jsonb not null default '{}', risk text not null default 'normal',
  created_at timestamptz not null default now()
);
create index on public.memberships(user_id);
create index on public.participants(organisation_id);
create index on public.shifts(organisation_id, starts_at);
create index on public.incidents(organisation_id, status);
create index on public.audit_log(organisation_id, created_at desc);

-- RLS helpers
create or replace function public.is_member(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.memberships m where m.organisation_id=org and m.user_id=auth.uid())
$$;
create or replace function public.has_role(org uuid, roles public.app_role[]) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.memberships m where m.organisation_id=org and m.user_id=auth.uid() and m.role = any(roles))
$$;
alter table public.organisations enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.participants enable row level security;
alter table public.shifts enable row level security;
alter table public.incidents enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_log enable row level security;

create policy org_read on public.organisations for select using (public.is_member(id));
create policy profile_self on public.profiles for select using (id=auth.uid());
create policy membership_read on public.memberships for select using (user_id=auth.uid() or public.has_role(organisation_id, array['developer','org_admin']::public.app_role[]));
create policy participants_read on public.participants for select using (public.is_member(organisation_id));
create policy participants_write on public.participants for all using (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[])) with check (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[]));
create policy shifts_read on public.shifts for select using (public.is_member(organisation_id));
create policy shifts_write on public.shifts for all using (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[])) with check (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[]));
create policy incidents_read on public.incidents for select using (public.has_role(organisation_id, array['developer','org_admin','coordinator','support_worker']::public.app_role[]));
create policy incidents_insert on public.incidents for insert with check (public.is_member(organisation_id));
create policy incidents_update on public.incidents for update using (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[]));
create policy notifications_own on public.notifications for select using (user_id=auth.uid());
create policy audit_read on public.audit_log for select using (public.has_role(organisation_id, array['developer','org_admin']::public.app_role[]));
-- audit_log inserts only via service role / edge functions (no client insert policy)
