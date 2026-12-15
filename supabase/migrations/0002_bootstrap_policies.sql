-- ForgeSync Rebuild — bootstrap insert policies (run AFTER 0001_init.sql)
-- Run this in the Supabase SQL Editor (Dashboard > SQL Editor > New query > Run).
-- Purpose: let a newly signed-up user create their profile, create their first
-- organisation, and become its org_admin — without opening up other data.

-- Track who created an organisation so the creator can read it back before
-- their membership row exists (otherwise org_read hides the new row).
alter table public.organisations
  add column if not exists created_by uuid default auth.uid() references public.profiles(id);

-- Helper: does an organisation have zero members yet? SECURITY DEFINER so the
-- check is not itself filtered by membership RLS.
create or replace function public.org_has_no_members(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select not exists(select 1 from public.memberships m where m.organisation_id=org)
$$;

-- Helper: do I share an organisation with another profile? (for showing
-- worker/reporter names to co-members without exposing all profiles)
create or replace function public.shares_org(other uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.memberships mine
    join public.memberships theirs on theirs.organisation_id = mine.organisation_id
    where mine.user_id = auth.uid() and theirs.user_id = other
  )
$$;

-- Profiles: create/update only your own row; read your own or co-members'.
drop policy if exists profile_insert_own on public.profiles;
create policy profile_insert_own on public.profiles
  for insert to authenticated with check (id = auth.uid());
drop policy if exists profile_update_own on public.profiles;
create policy profile_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists profile_read_comember on public.profiles;
create policy profile_read_comember on public.profiles
  for select to authenticated using (id = auth.uid() or public.shares_org(id));

-- Organisations: any signed-in user may create one (they become creator);
-- creator or members can read; admins can update.
drop policy if exists org_insert_authenticated on public.organisations;
create policy org_insert_authenticated on public.organisations
  for insert to authenticated with check (created_by = auth.uid());
drop policy if exists org_read on public.organisations;
create policy org_read on public.organisations
  for select using (public.is_member(id) or created_by = auth.uid());
drop policy if exists org_update_admin on public.organisations;
create policy org_update_admin on public.organisations
  for update to authenticated
  using (public.has_role(id, array['developer','org_admin']::public.app_role[]))
  with check (public.has_role(id, array['developer','org_admin']::public.app_role[]));

-- Memberships: bootstrap rule — you may insert YOURSELF as org_admin only
-- into an organisation that has no members yet (i.e. one you just created).
-- Existing developer/org_admin members may add other people.
drop policy if exists membership_insert_bootstrap on public.memberships;
create policy membership_insert_bootstrap on public.memberships
  for insert to authenticated with check (
    (user_id = auth.uid() and role = 'org_admin' and public.org_has_no_members(organisation_id))
    or public.has_role(organisation_id, array['developer','org_admin']::public.app_role[])
  );
drop policy if exists membership_update_admin on public.memberships;
create policy membership_update_admin on public.memberships
  for update to authenticated
  using (public.has_role(organisation_id, array['developer','org_admin']::public.app_role[]))
  with check (public.has_role(organisation_id, array['developer','org_admin']::public.app_role[]));
drop policy if exists membership_delete_admin on public.memberships;
create policy membership_delete_admin on public.memberships
  for delete to authenticated
  using (public.has_role(organisation_id, array['developer','org_admin']::public.app_role[]));

-- Notifications: mark your own as read.
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Explicit table privileges (RLS still decides which rows are visible).
-- No anon access: signed-out REST calls get nothing.
grant select, insert, update, delete on
  public.organisations, public.profiles, public.memberships,
  public.participants, public.shifts, public.incidents, public.notifications
  to authenticated;
grant select on public.audit_log to authenticated;
revoke all on
  public.organisations, public.profiles, public.memberships,
  public.participants, public.shifts, public.incidents,
  public.notifications, public.audit_log
  from anon;
