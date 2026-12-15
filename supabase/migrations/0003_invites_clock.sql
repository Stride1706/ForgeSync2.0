-- ForgeSync Rebuild — worker invitations, roles, clock in/out
-- Run AFTER 0001_init.sql and 0002_bootstrap_policies.sql in the Supabase
-- SQL Editor (Dashboard > SQL Editor > New query > Run).
-- Purpose: org admins/coordinators invite workers by shareable token link,
-- invitees accept after signing up/in, and workers clock in/out of shifts.
-- No email is sent by the database — the app shows a copyable invite link.

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------
create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  email text not null,
  role public.app_role not null default 'support_worker',
  -- Bearer token: 32 random bytes as hex. Anyone holding the link can accept
  -- once signed in, so treat invite links like passwords and revoke if leaked.
  token text not null unique default encode(gen_random_bytes(32), 'hex'),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid references public.profiles(id),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_by uuid references public.profiles(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists invitations_org_status_idx
  on public.invitations(organisation_id, status);
-- One live invite per email per organisation (revoke/expire before re-inviting).
create unique index if not exists invitations_one_pending_per_email
  on public.invitations(organisation_id, lower(email))
  where status = 'pending';

alter table public.invitations enable row level security;

-- Developer / org_admin / coordinator manage invites for their organisation.
-- Invitees never read this table directly; they use get_invitation() below.
drop policy if exists invitations_read_managers on public.invitations;
create policy invitations_read_managers on public.invitations
  for select to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));
drop policy if exists invitations_insert_managers on public.invitations;
create policy invitations_insert_managers on public.invitations
  for insert to authenticated
  with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    and invited_by = auth.uid()
    -- Only a developer may invite another developer.
    and (role <> 'developer'
         or public.has_role(organisation_id, array['developer']::public.app_role[]))
  );
drop policy if exists invitations_update_managers on public.invitations;
create policy invitations_update_managers on public.invitations
  for update to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));
drop policy if exists invitations_delete_admin on public.invitations;
create policy invitations_delete_admin on public.invitations
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin']::public.app_role[]));

-- Minimal invite preview for the accept screen. Authenticated only, and only
-- the fields needed to decide: organisation name, role, invited email,
-- effective status (pending past expiry reads as expired), and expiry.
create or replace function public.get_invitation(invite_token text)
returns table (
  organisation_name text,
  role public.app_role,
  email text,
  status text,
  expires_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select o.name, i.role, i.email,
         case when i.status = 'pending' and i.expires_at <= now()
              then 'expired' else i.status end,
         i.expires_at
  from public.invitations i
  join public.organisations o on o.id = i.organisation_id
  where i.token = invite_token
$$;

-- Accept an invitation: validates pending + not expired, creates the
-- membership with the invited role, marks the invite accepted, and returns
-- the organisation id so the app can switch to it. Idempotent for someone
-- who is already a member (marks accepted, returns the organisation).
create or replace function public.accept_invitation(invite_token text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  inv public.invitations%rowtype;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'You must be signed in to accept an invitation.';
  end if;

  select * into inv from public.invitations
  where token = invite_token
  for update;

  if not found then
    raise exception 'Invitation not found. Check the link, or ask for a new invite.';
  end if;
  if inv.status = 'revoked' then
    raise exception 'This invitation has been revoked. Ask your coordinator for a new invite.';
  end if;
  if inv.status = 'accepted' then
    raise exception 'This invitation has already been accepted.';
  end if;
  if inv.status = 'expired' or inv.expires_at <= now() then
    update public.invitations set status = 'expired' where id = inv.id;
    raise exception 'This invitation has expired. Ask your coordinator for a new invite.';
  end if;

  -- Membership references profiles; make sure the accepter has one even if
  -- the app has not upserted it yet.
  insert into public.profiles (id, email, full_name)
  select uid,
         coalesce(u.email, inv.email),
         u.raw_user_meta_data ->> 'full_name'
  from auth.users u where u.id = uid
  on conflict (id) do nothing;

  insert into public.memberships (organisation_id, user_id, role)
  values (inv.organisation_id, uid, inv.role)
  on conflict (organisation_id, user_id) do nothing;

  update public.invitations
  set status = 'accepted', accepted_by = uid, accepted_at = now()
  where id = inv.id;

  return inv.organisation_id;
end;
$$;

revoke execute on function public.get_invitation(text) from public, anon;
revoke execute on function public.accept_invitation(text) from public, anon;
grant execute on function public.get_invitation(text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;

-- Members need to see the team list (names/roles) to roster shifts; widen
-- membership reads from self/admins (0001) to all members of the org.
-- Writes stay admin-only (0002 policies unchanged).
drop policy if exists membership_read on public.memberships;
create policy membership_read on public.memberships
  for select to authenticated
  using (public.is_member(organisation_id));

-- ---------------------------------------------------------------------------
-- Shift clocks (clock in / out)
-- Shift status lifecycle: scheduled -> in_progress (clock in)
--                         -> completed (clock out) | cancelled.
-- Demo-only legacy values (confirmed / cover needed) are display states;
-- live shifts use scheduled / in_progress / completed / cancelled.
-- ---------------------------------------------------------------------------
create table if not exists public.shift_clocks (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shift_id uuid not null references public.shifts(id) on delete cascade,
  worker_id uuid not null references public.profiles(id),
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  clock_in_note text,
  clock_out_note text,
  created_at timestamptz not null default now(),
  check (clock_out is null or clock_out >= clock_in)
);
create index if not exists shift_clocks_org_open_idx
  on public.shift_clocks(organisation_id, clock_out);
create index if not exists shift_clocks_worker_idx
  on public.shift_clocks(worker_id, clock_in desc);
-- One open clock per worker per shift.
create unique index if not exists shift_clocks_one_open_per_shift
  on public.shift_clocks(worker_id, shift_id)
  where clock_out is null;

alter table public.shift_clocks enable row level security;

drop policy if exists shift_clocks_read_members on public.shift_clocks;
create policy shift_clocks_read_members on public.shift_clocks
  for select to authenticated
  using (public.is_member(organisation_id));
-- A worker clocks in only for themselves, only in their org, and only on a
-- shift in that org assigned to them (or still unassigned).
drop policy if exists shift_clocks_insert_own on public.shift_clocks;
create policy shift_clocks_insert_own on public.shift_clocks
  for insert to authenticated
  with check (
    worker_id = auth.uid()
    and public.is_member(organisation_id)
    and exists (
      select 1 from public.shifts s
      where s.id = shift_id
        and s.organisation_id = organisation_id
        and (s.worker_id = auth.uid() or s.worker_id is null)
    )
  );
-- Worker closes their own open clock; coordinators/admins can correct any
-- clock in their organisation (timesheet fixes).
drop policy if exists shift_clocks_update_own_or_managers on public.shift_clocks;
create policy shift_clocks_update_own_or_managers on public.shift_clocks
  for update to authenticated
  using (
    (worker_id = auth.uid() and clock_out is null)
    or public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
  )
  with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    or worker_id = auth.uid()
  );
drop policy if exists shift_clocks_delete_admin on public.shift_clocks;
create policy shift_clocks_delete_admin on public.shift_clocks
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin']::public.app_role[]));

-- Guard: a non-manager worker updating their clock may only close it
-- (set clock_out / clock_out_note once) — not rewrite clock_in or reassign.
create or replace function public.guard_shift_clock_update()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and not public.has_role(old.organisation_id,
       array['developer','org_admin','coordinator']::public.app_role[]) then
    if new.organisation_id <> old.organisation_id
       or new.shift_id <> old.shift_id
       or new.worker_id <> old.worker_id
       or new.clock_in <> old.clock_in
       or new.clock_in_note is distinct from old.clock_in_note
       or old.clock_out is not null then
      raise exception 'Workers can only clock out of an open clock; ask a coordinator to correct times.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists shift_clocks_guard_update on public.shift_clocks;
create trigger shift_clocks_guard_update
  before update on public.shift_clocks
  for each row execute function public.guard_shift_clock_update();

-- ---------------------------------------------------------------------------
-- Worker shift status (clock in/out flips scheduled -> in_progress -> completed)
-- ---------------------------------------------------------------------------
drop policy if exists shifts_worker_status on public.shifts;
create policy shifts_worker_status on public.shifts
  for update to authenticated
  using (worker_id = auth.uid())
  with check (
    worker_id = auth.uid()
    and status in ('scheduled', 'in_progress', 'completed')
  );

-- Guard: a non-manager worker updating their shift may only change status —
-- not times, participant, location, or assignee.
create or replace function public.guard_shift_worker_update()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and not public.has_role(old.organisation_id,
       array['developer','org_admin','coordinator']::public.app_role[]) then
    if new.organisation_id <> old.organisation_id
       or new.participant_id is distinct from old.participant_id
       or new.worker_id is distinct from old.worker_id
       or new.starts_at <> old.starts_at
       or new.ends_at <> old.ends_at
       or new.location is distinct from old.location then
      raise exception 'Workers can only update the status of their own shifts.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists shifts_guard_worker_update on public.shifts;
create trigger shifts_guard_worker_update
  before update on public.shifts
  for each row execute function public.guard_shift_worker_update();

-- ---------------------------------------------------------------------------
-- Privileges (RLS still decides which rows are visible; anon gets nothing)
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on
  public.invitations, public.shift_clocks
  to authenticated;
revoke all on public.invitations, public.shift_clocks from anon;

-- Audit: client inserts into audit_log remain disallowed (0001). Invite /
-- clock audit entries wait for a server-side log_audit() function or
-- triggers in a later migration; nothing here writes audit rows.
