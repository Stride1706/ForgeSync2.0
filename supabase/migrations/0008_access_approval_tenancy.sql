-- ForgeSync Rebuild — 0008 owner-approved access, role assignment, tenancy
-- Apply in Supabase SQL Editor after 0001–0007. Additive + policy-tightening.
--
-- Access model (Michael's rule): an account is NOT access.
--   * Nobody joins an organisation by signing up. The organisation owner
--     (developer / org_admin) either invites them (role pre-assigned) or
--     approves their access request and assigns the role at approval.
--   * Pending / suspended / rejected memberships see NOTHING: every RLS
--     helper requires status = 'active'.
--   * New organisations are owner-approved too: the first organisation on a
--     fresh platform may be created by its owner (bootstrap); after that only
--     a platform developer can create one directly, everyone else requests
--     and a developer approves.
--   * Strict tenancy: all data policies are organisation-scoped through
--     active membership; cross-organisation references are blocked by
--     composite foreign keys where the referenced table is tenant-owned.

create extension if not exists pgcrypto;

-- ── Membership approval status ─────────────────────────────────────────────
alter table public.memberships
  add column if not exists status text not null default 'active'
    check (status in ('pending','active','suspended','rejected')),
  add column if not exists approved_by uuid references public.profiles(id),
  add column if not exists approved_at timestamptz;
update public.memberships set approved_at = coalesce(approved_at, now())
  where status = 'active';
create index if not exists idx_memberships_org_status
  on public.memberships(organisation_id, status);
create index if not exists idx_memberships_user_status
  on public.memberships(user_id, status);

-- ── RLS helpers: ACTIVE membership only ────────────────────────────────────
create or replace function public.is_member(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.memberships m
                where m.organisation_id=org and m.user_id=auth.uid()
                  and m.status='active')
$$;
create or replace function public.has_role(org uuid, roles public.app_role[]) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.memberships m
                where m.organisation_id=org and m.user_id=auth.uid()
                  and m.status='active' and m.role = any(roles))
$$;
create or replace function public.shares_org(other uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.memberships mine
    join public.memberships theirs on theirs.organisation_id = mine.organisation_id
    where mine.user_id = auth.uid() and theirs.user_id = other
      and mine.status='active' and theirs.status='active'
  )
$$;
-- Platform owner = active developer in any organisation.
create or replace function public.is_platform_owner() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.memberships m
                where m.user_id=auth.uid() and m.status='active'
                  and m.role='developer')
$$;
create or replace function public.platform_is_empty() returns boolean
language sql stable security definer set search_path=public as $$
  select not exists(select 1 from public.organisations)
$$;
revoke execute on function public.is_member(uuid) from public, anon;
revoke execute on function public.has_role(uuid, public.app_role[]) from public, anon;
revoke execute on function public.shares_org(uuid) from public, anon;
revoke execute on function public.is_platform_owner() from public, anon;
revoke execute on function public.platform_is_empty() from public, anon;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.app_role[]) to authenticated;
grant execute on function public.shares_org(uuid) to authenticated;
grant execute on function public.is_platform_owner() to authenticated;
grant execute on function public.platform_is_empty() to authenticated;

-- Participant access grants also require an active membership in that org.
create or replace function public.can_access_participant(p uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.participants pt
    where pt.id = p and (
      public.has_role(pt.organisation_id,
        array['developer','org_admin','coordinator','support_worker']::public.app_role[])
      or exists (select 1 from public.participant_access pa
                 join public.memberships m
                   on m.organisation_id = pt.organisation_id
                  and m.user_id = auth.uid() and m.status='active'
                 where pa.participant_id = pt.id and pa.user_id = auth.uid()
                   and (pa.expires_at is null or pa.expires_at > now()))
    ))
$$;
revoke execute on function public.can_access_participant(uuid) from public, anon;
grant execute on function public.can_access_participant(uuid) to authenticated;

-- ── Access requests (join an org, or create a new org) ─────────────────────
create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'join_org' check (kind in ('join_org','create_org')),
  organisation_id uuid references public.organisations(id) on delete cascade,
  org_name text,                       -- create_org requests only
  org_sector public.sector,            -- create_org requests only
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text not null,
  full_name text,
  requested_role public.app_role not null default 'support_worker',
  assigned_role public.app_role,       -- set by owner at approval
  message text,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','cancelled')),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind='join_org' and organisation_id is not null)
      or (kind='create_org' and org_name is not null))
);
create unique index if not exists uq_access_requests_pending_join
  on public.access_requests(organisation_id, user_id) where status='pending';
create unique index if not exists uq_access_requests_pending_create
  on public.access_requests(user_id) where status='pending' and kind='create_org';
create index if not exists idx_access_requests_org_status
  on public.access_requests(organisation_id, status);
alter table public.access_requests enable row level security;

-- Requester sees/cancels only their own; org owners see their queue;
-- platform developers see organisation-creation requests. No direct inserts:
-- requests go through request_access() so org lookup can't enumerate tenants.
drop policy if exists access_requests_read on public.access_requests;
create policy access_requests_read on public.access_requests for select
  to authenticated using (
    user_id = auth.uid()
    or (organisation_id is not null and public.has_role(organisation_id,
          array['developer','org_admin']::public.app_role[]))
    or (kind='create_org' and public.is_platform_owner())
  );
drop policy if exists access_requests_cancel_own on public.access_requests;
create policy access_requests_cancel_own on public.access_requests for update
  to authenticated
  using (user_id = auth.uid() and status='pending')
  with check (user_id = auth.uid() and status='cancelled');
grant select, update on public.access_requests to authenticated;
revoke all on public.access_requests from anon;

-- ── Request access by organisation slug (owner shares the slug/code) ───────
create or replace function public.request_access(
  p_org_slug text, p_requested_role public.app_role default 'support_worker',
  p_message text default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare org public.organisations%rowtype; uid uuid := auth.uid(); req_id uuid;
begin
  if uid is null then raise exception 'Sign in first, then request access.'; end if;
  select * into org from public.organisations where slug = lower(btrim(p_org_slug));
  if not found then
    raise exception 'Organisation code not recognised. Ask the owner for the correct code or an invite link.';
  end if;
  if public.is_member(org.id) then
    raise exception 'You already have active access to this organisation.';
  end if;
  insert into public.profiles (id, email, full_name)
  select uid, u.email, u.raw_user_meta_data ->> 'full_name'
  from auth.users u where u.id = uid on conflict (id) do nothing;
  insert into public.access_requests
    (kind, organisation_id, user_id, email, full_name, requested_role, message)
  select 'join_org', org.id, uid, u.email, u.raw_user_meta_data ->> 'full_name',
         coalesce(p_requested_role,'support_worker'), nullif(btrim(p_message),'')
  from auth.users u where u.id = uid
  on conflict (organisation_id, user_id) where status='pending'
  do update set requested_role = excluded.requested_role,
                message = excluded.message
  returning id into req_id;
  return req_id;
end $$;

create or replace function public.request_organisation(
  p_name text, p_sector public.sector default 'disability', p_message text default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare uid uuid := auth.uid(); req_id uuid;
begin
  if uid is null then raise exception 'Sign in first, then request an organisation.'; end if;
  if btrim(coalesce(p_name,'')) = '' then raise exception 'Organisation name is required.'; end if;
  insert into public.profiles (id, email, full_name)
  select uid, u.email, u.raw_user_meta_data ->> 'full_name'
  from auth.users u where u.id = uid on conflict (id) do nothing;
  insert into public.access_requests
    (kind, org_name, org_sector, user_id, email, full_name, requested_role, message)
  select 'create_org', btrim(p_name), coalesce(p_sector,'disability'), uid, u.email,
         u.raw_user_meta_data ->> 'full_name', 'org_admin', nullif(btrim(p_message),'')
  from auth.users u where u.id = uid
  on conflict (user_id) where status='pending' and kind='create_org'
  do update set org_name = excluded.org_name, org_sector = excluded.org_sector,
                message = excluded.message
  returning id into req_id;
  return req_id;
end $$;

-- ── Owner decision: approve (assign role) or reject ────────────────────────
create or replace function public.decide_access_request(
  p_request_id uuid, p_approve boolean,
  p_assigned_role public.app_role default null
) returns uuid language plpgsql security definer set search_path=public as $$
declare req public.access_requests%rowtype; uid uuid := auth.uid();
        final_role public.app_role; new_org uuid;
begin
  if uid is null then raise exception 'Sign in required.'; end if;
  select * into req from public.access_requests where id = p_request_id for update;
  if not found then raise exception 'Access request not found.'; end if;
  if req.status <> 'pending' then raise exception 'This request was already decided.'; end if;

  if req.kind = 'join_org' then
    if not public.has_role(req.organisation_id,
         array['developer','org_admin']::public.app_role[]) then
      raise exception 'Only the organisation owner/admin can approve access.';
    end if;
    final_role := coalesce(p_assigned_role, req.requested_role);
    if final_role = 'developer' and not public.has_role(req.organisation_id,
         array['developer']::public.app_role[]) then
      raise exception 'Only a developer can assign the developer role.';
    end if;
    if p_approve then
      insert into public.memberships
        (organisation_id, user_id, role, status, approved_by, approved_at)
      values (req.organisation_id, req.user_id, final_role, 'active', uid, now())
      on conflict (organisation_id, user_id) do update
        set role = excluded.role, status = 'active',
            approved_by = uid, approved_at = now();
    end if;
    update public.access_requests
      set status = case when p_approve then 'approved' else 'rejected' end,
          assigned_role = case when p_approve then final_role else null end,
          decided_by = uid, decided_at = now()
      where id = req.id;
    return req.organisation_id;
  else
    -- Organisation creation: platform developer approves; requester becomes
    -- org_admin of the new tenant (owner assigns all further roles).
    if not public.is_platform_owner() and not public.platform_is_empty() then
      raise exception 'Only the platform owner can approve new organisations.';
    end if;
    if p_approve then
      insert into public.organisations (name, slug, sector, created_by)
      values (req.org_name,
              lower(regexp_replace(req.org_name, '[^a-zA-Z0-9]+', '-', 'g'))
                || '-' || substr(gen_random_uuid()::text, 1, 6),
              coalesce(req.org_sector,'disability'), req.user_id)
      returning id into new_org;
      insert into public.memberships
        (organisation_id, user_id, role, status, approved_by, approved_at)
      values (new_org, req.user_id, 'org_admin', 'active', uid, now())
      on conflict (organisation_id, user_id) do update
        set role='org_admin', status='active', approved_by=uid, approved_at=now();
    end if;
    update public.access_requests
      set status = case when p_approve then 'approved' else 'rejected' end,
          assigned_role = case when p_approve then 'org_admin'::public.app_role else null end,
          organisation_id = coalesce(new_org, organisation_id),
          decided_by = uid, decided_at = now()
      where id = req.id;
    return new_org;
  end if;
end $$;
revoke execute on function public.request_access(text, public.app_role, text) from public, anon;
revoke execute on function public.request_organisation(text, public.sector, text) from public, anon;
revoke execute on function public.decide_access_request(uuid, boolean, public.app_role) from public, anon;
grant execute on function public.request_access(text, public.app_role, text) to authenticated;
grant execute on function public.request_organisation(text, public.sector, text) to authenticated;
grant execute on function public.decide_access_request(uuid, boolean, public.app_role) to authenticated;

-- ── Organisation creation: bootstrap first tenant, then owner-only ─────────
create or replace function public.create_organisation(
  p_name text, p_sector public.sector default 'disability'
) returns uuid language plpgsql security definer set search_path=public as $$
declare uid uuid := auth.uid(); new_org uuid;
begin
  if uid is null then raise exception 'Sign in required.'; end if;
  if btrim(coalesce(p_name,'')) = '' then raise exception 'Organisation name is required.'; end if;
  if not public.platform_is_empty() and not public.is_platform_owner() then
    raise exception 'New organisations need platform-owner approval. Submit an organisation request instead.';
  end if;
  insert into public.profiles (id, email, full_name)
  select uid, u.email, u.raw_user_meta_data ->> 'full_name'
  from auth.users u where u.id = uid on conflict (id) do nothing;
  insert into public.organisations (name, slug, sector, created_by)
  values (btrim(p_name),
          lower(regexp_replace(p_name, '[^a-zA-Z0-9]+', '-', 'g'))
            || '-' || substr(gen_random_uuid()::text, 1, 6),
          coalesce(p_sector,'disability'), uid)
  returning id into new_org;
  insert into public.memberships
    (organisation_id, user_id, role, status, approved_by, approved_at)
  values (new_org, uid, 'org_admin', 'active', uid, now());
  return new_org;
end $$;
revoke execute on function public.create_organisation(text, public.sector) from public, anon;
grant execute on function public.create_organisation(text, public.sector) to authenticated;
-- No direct tenant creation / self-membership outside the RPCs above.
drop policy if exists org_insert_authenticated on public.organisations;
drop policy if exists membership_insert_bootstrap on public.memberships;
drop policy if exists membership_insert_owner on public.memberships;
create policy membership_insert_owner on public.memberships
  for insert to authenticated with check (
    public.has_role(organisation_id, array['developer','org_admin']::public.app_role[])
    and status = 'active'
    and (role <> 'developer'
         or public.has_role(organisation_id, array['developer']::public.app_role[]))
  );

-- ── Invites: owner/admin only, email-bound acceptance ──────────────────────
drop policy if exists invitations_insert_managers on public.invitations;
drop policy if exists invitations_insert_owner on public.invitations;
create policy invitations_insert_owner on public.invitations
  for insert to authenticated with check (
    public.has_role(organisation_id, array['developer','org_admin']::public.app_role[])
    and invited_by = auth.uid()
    and (role <> 'developer'
         or public.has_role(organisation_id, array['developer']::public.app_role[]))
  );
drop policy if exists invitations_update_managers on public.invitations;
drop policy if exists invitations_update_owner on public.invitations;
create policy invitations_update_owner on public.invitations
  for update to authenticated
  using (public.has_role(organisation_id, array['developer','org_admin']::public.app_role[]))
  with check (
    public.has_role(organisation_id, array['developer','org_admin']::public.app_role[])
    and (role <> 'developer'
         or public.has_role(organisation_id, array['developer']::public.app_role[]))
  );

create or replace function public.accept_invitation(invite_token text)
returns uuid language plpgsql security definer set search_path=public as $$
declare inv public.invitations%rowtype; uid uuid := auth.uid(); my_email text;
begin
  if uid is null then raise exception 'You must be signed in to accept an invitation.'; end if;
  select email into my_email from auth.users where id = uid;
  select * into inv from public.invitations where token = invite_token for update;
  if not found then raise exception 'Invitation not found. Check the link, or ask for a new invite.'; end if;
  if lower(inv.email) <> lower(coalesce(my_email,'')) then
    raise exception 'This invitation was issued to a different email address. Sign in with the invited email.';
  end if;
  if inv.status = 'revoked' then raise exception 'This invitation has been revoked.'; end if;
  if inv.status = 'accepted' then raise exception 'This invitation has already been accepted.'; end if;
  if inv.status = 'expired' or inv.expires_at <= now() then
    update public.invitations set status='expired' where id=inv.id;
    raise exception 'This invitation has expired. Ask the owner for a new invite.';
  end if;
  insert into public.profiles (id, email, full_name)
  select uid, u.email, u.raw_user_meta_data ->> 'full_name'
  from auth.users u where u.id = uid on conflict (id) do nothing;
  insert into public.memberships
    (organisation_id, user_id, role, status, approved_by, approved_at)
  values (inv.organisation_id, uid, inv.role, 'active', inv.invited_by, now())
  on conflict (organisation_id, user_id) do update
    set role = excluded.role, status='active',
        approved_by = excluded.approved_by, approved_at = now();
  update public.invitations
    set status='accepted', accepted_by=uid, accepted_at=now() where id=inv.id;
  return inv.organisation_id;
end $$;
revoke execute on function public.accept_invitation(text) from public, anon;
grant execute on function public.accept_invitation(text) to authenticated;

-- ── Last-owner guard: never demote/suspend/remove the final active admin ───
create or replace function public.guard_last_admin() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if old.status='active' and old.role in ('developer','org_admin')
     and (tg_op='DELETE' or new.status<>'active'
          or new.role not in ('developer','org_admin')) then
    if not exists (select 1 from public.memberships m
                   where m.organisation_id=old.organisation_id
                     and m.id<>old.id and m.status='active'
                     and m.role in ('developer','org_admin')) then
      raise exception 'This is the last active owner/admin — assign another admin first.';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists trg_guard_last_admin on public.memberships;
create trigger trg_guard_last_admin before update or delete on public.memberships
  for each row execute function public.guard_last_admin();

-- ── Tenant integrity: composite FKs block cross-organisation references ────
do $$
declare pair text[];
begin
  -- unique (id, organisation_id) anchors
  foreach pair slice 1 in array array[
    ['participants'],['incidents'],['behaviour_support_plans'],['medication_charts']
  ] loop
    if to_regclass('public.'||pair[1]) is not null then
      execute format('create unique index if not exists uq_%I_id_org on public.%I(id, organisation_id)',
                     pair[1], pair[1]);
    end if;
  end loop;
  -- (table, fk column, referenced table)
  foreach pair slice 1 in array array[
    ['shifts','participant_id','participants'],
    ['incidents','participant_id','participants'],
    ['participant_goals','participant_id','participants'],
    ['tasks','participant_id','participants'],
    ['service_agreements','participant_id','participants'],
    ['funding_plans','participant_id','participants'],
    ['claims','participant_id','participants'],
    ['invoices','participant_id','participants'],
    ['behaviour_support_plans','participant_id','participants'],
    ['restrictive_practices','participant_id','participants'],
    ['medication_charts','participant_id','participants'],
    ['complaints','participant_id','participants'],
    ['consent_records','participant_id','participants'],
    ['form_submissions','participant_id','participants'],
    ['participant_access','participant_id','participants'],
    ['restrictive_practices','plan_id','behaviour_support_plans'],
    ['medication_administrations','chart_id','medication_charts']
  ] loop
    if to_regclass('public.'||pair[1]) is not null
       and exists (select 1 from information_schema.columns
                   where table_schema='public' and table_name=pair[1]
                     and column_name=pair[2]) then
      begin
        execute format(
          'alter table public.%I add constraint fk_%I_%I_tenant '
          'foreign key (%I, organisation_id) references public.%I(id, organisation_id)',
          pair[1], pair[1], pair[2], pair[2], pair[3]);
      exception when duplicate_object then null;
      end;
    end if;
  end loop;
end $$;
