-- ForgeSync Rebuild — 0018 invite email binding (defence in depth)
-- Apply in the Supabase SQL Editor AFTER 0001–0017. Idempotent; safe to re-run.
-- NOT applied by the code change that added this file — the platform owner
-- runs it manually, like every earlier migration.
--
-- Why: an invitation link is a bearer token. Migration 0008 already made
-- accept_invitation() check that the signed-in account's email matches the
-- invited email, but get_invitation() (0003, never replaced since) still
-- returned the full invited email address to ANY signed-in user holding the
-- link — so a leaked/forwarded link disclosed who it was issued to, and the
-- acceptance rule rested on one function body from 0008. This migration:
--   1. Re-asserts accept_invitation() with the email match explicit
--      (case-insensitive, whitespace-trimmed) and a clear error, keeping
--      the expiry / revoked / accepted checks and the profile + membership
--      logic from 0008 unchanged.
--   2. Replaces get_invitation() so a non-matching signed-in user only sees
--      the organisation name, role, status, expiry, a MASKED invited email
--      (first character + domain) and email_match = false. The full invited
--      email is returned only to the account it was issued to. The invite
--      landing page can therefore say "sign in with the invited email"
--      without leaking the address to whoever holds the link.
--   3. Re-asserts grants: authenticated only, never anon/public.
--
-- Note: changing get_invitation's return type requires DROP first
-- (CREATE OR REPLACE cannot change a function's result columns). The drop
-- and recreate happen in this one script; run it in one go.

-- ── 1. get_invitation: masked email + email_match for non-matching users ───
drop function if exists public.get_invitation(text);
create function public.get_invitation(invite_token text)
returns table (
  organisation_name text,
  role public.app_role,
  email text,
  email_match boolean,
  status text,
  expires_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select o.name,
         i.role,
         case when m.matches then i.email
              -- Masked form, e.g. j•••@example.com — enough for the right
              -- person to recognise their address, not enough to harvest it.
              when position('@' in i.email) > 1
                then left(i.email, 1) || '•••@' || split_part(i.email, '@', 2)
              else '•••'
         end,
         m.matches,
         case when i.status = 'pending' and i.expires_at <= now()
              then 'expired' else i.status end,
         i.expires_at
  from public.invitations i
  join public.organisations o on o.id = i.organisation_id
  cross join lateral (
    select auth.uid() is not null
       and lower(btrim(coalesce(
             (select u.email from auth.users u where u.id = auth.uid()), '')))
           = lower(btrim(i.email)) as matches
  ) m
  where i.token = invite_token
$$;

-- ── 2. accept_invitation: email-bound acceptance (0008 logic, re-asserted) ─
create or replace function public.accept_invitation(invite_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare inv public.invitations%rowtype; uid uuid := auth.uid(); my_email text;
begin
  if uid is null then
    raise exception 'You must be signed in to accept an invitation.';
  end if;
  select email into my_email from auth.users where id = uid;
  select * into inv from public.invitations where token = invite_token for update;
  if not found then
    raise exception 'Invitation not found. Check the link, or ask for a new invite.';
  end if;
  -- Email binding, checked before status so a wrong account learns nothing
  -- about the invitation beyond "not for you" — and can never accept it,
  -- even with the link. Case-insensitive; surrounding spaces ignored.
  if lower(btrim(coalesce(my_email, ''))) <> lower(btrim(inv.email)) then
    raise exception 'This invitation was issued to a different email address. Sign out and sign in with the invited email, then open the link again.';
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
  select uid, u.email, u.raw_user_meta_data ->> 'full_name'
  from auth.users u where u.id = uid
  on conflict (id) do nothing;
  insert into public.memberships
    (organisation_id, user_id, role, status, approved_by, approved_at)
  values (inv.organisation_id, uid, inv.role, 'active', inv.invited_by, now())
  on conflict (organisation_id, user_id) do update
    set role = excluded.role, status = 'active',
        approved_by = excluded.approved_by, approved_at = now();
  update public.invitations
    set status = 'accepted', accepted_by = uid, accepted_at = now()
  where id = inv.id;
  return inv.organisation_id;
end $$;

-- ── 3. Grants: signed-in users only ────────────────────────────────────────
revoke execute on function public.get_invitation(text) from public, anon;
revoke execute on function public.accept_invitation(text) from public, anon;
grant execute on function public.get_invitation(text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;

-- Verification (run manually after applying; expect email_match = false and
-- a masked email when signed in as anyone other than the invitee, and an
-- error from accept_invitation for that same wrong account):
--   select * from public.get_invitation('<a pending invite token>');
--   select public.accept_invitation('<a pending invite token>'); -- wrong email: must raise
