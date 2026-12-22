-- ForgeSync Rebuild — 0014 platform owner by email allowlist
-- Apply in Supabase SQL Editor after 0008 (independent of 0013).
--
-- Bug: is_platform_owner() (0008) only recognised an active 'developer'
-- membership. Michael (aylett1706@gmail.com) is the platform owner but holds
-- Org Admin in BroCare, so create_organisation() refused him with
-- "New organisations need platform-owner approval" — approving himself.
--
-- Fix: the owner email allowlist below is recognised everywhere
-- is_platform_owner() is used (direct org creation, approving create_org
-- requests, reading the create_org queue, 0013 owner policies), in addition
-- to the existing developer-role path. Keep in sync with
-- src/lib/platformOwner.ts (VITE_PLATFORM_OWNER_EMAILS).

create or replace function public.is_platform_owner() returns boolean
language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = auth.uid() and m.status = 'active'
      and m.role = 'developer'
  ) or exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and lower(u.email) = any (array['aylett1706@gmail.com'])
  )
$$;
revoke execute on function public.is_platform_owner() from public, anon;
grant execute on function public.is_platform_owner() to authenticated;

-- Verification (run signed in as the owner; expect true):
--   select public.is_platform_owner();
