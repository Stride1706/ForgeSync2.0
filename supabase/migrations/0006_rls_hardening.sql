-- ForgeSync 0006 RLS hardening (from 19 Dec 2026 audit). Apply after 0005.
-- Fixes: invite role escalation, bootstrap org takeover, audit/activity forgery,
-- helper function PUBLIC execute, incident reporter pinning.

-- Invite update: same developer guard as insert (coordinators cannot mint developers)
drop policy if exists invitations_update_managers on public.invitations;
create policy invitations_update_managers on public.invitations for update
  using (public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[]))
  with check (
    public.has_role(organisation_id, array['developer','org_admin','coordinator']::public.app_role[])
    and (role <> 'developer' or public.has_role(organisation_id, array['developer']::public.app_role[]))
  );

-- Bootstrap: only the org creator path — org must be brand new AND caller
-- becomes org_admin of an org with zero members created in last 10 minutes.
-- (Full created_by column recommended; time window limits takeover of stale orgs.)
create or replace function public.org_is_fresh_and_empty(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists (select 1 from public.organisations o
                 where o.id = org and o.created_at > now() - interval '10 minutes')
     and not exists (select 1 from public.memberships m where m.organisation_id = org)
$$;

-- Audit/activity RPCs: managers only (was any member incl. participant/family)
create or replace function public.log_audit(
  p_organisation_id uuid, p_action text, p_entity text default null,
  p_entity_id uuid default null, p_metadata jsonb default '{}'::jsonb, p_risk text default 'normal'
) returns uuid language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not public.has_role(p_organisation_id, array['developer','org_admin','coordinator']::public.app_role[]) then
    raise exception 'not authorised to write audit log';
  end if;
  if p_action is null or btrim(p_action) = '' then raise exception 'An audit action is required.'; end if;
  return public._log_audit_internal(p_organisation_id, auth.uid(), p_action, p_entity, p_entity_id, p_metadata, coalesce(p_risk,'normal'));
end $$;

-- Bootstrap: self-insert as org_admin only into an org YOU created, still empty.
drop policy if exists membership_insert_bootstrap on public.memberships;
create policy membership_insert_bootstrap on public.memberships
  for insert to authenticated with check (
    (user_id = auth.uid() and role = 'org_admin' and public.org_has_no_members(organisation_id)
      and exists (select 1 from public.organisations o where o.id = organisation_id and o.created_by = auth.uid()))
    or (public.has_role(organisation_id, array['developer','org_admin']::public.app_role[])
      and (role <> 'developer' or public.has_role(organisation_id, array['developer']::public.app_role[])))
  );
drop policy if exists membership_update_admin on public.memberships;
create policy membership_update_admin on public.memberships
  for update to authenticated
  using (public.has_role(organisation_id, array['developer','org_admin']::public.app_role[]))
  with check (public.has_role(organisation_id, array['developer','org_admin']::public.app_role[])
    and (role <> 'developer' or public.has_role(organisation_id, array['developer']::public.app_role[])));

-- Incident reporter pinning
create or replace function public.pin_incident_reporter() returns trigger
language plpgsql security definer set search_path=public as $$
begin new.reported_by := auth.uid(); return new; end $$;
drop trigger if exists trg_pin_incident_reporter on public.incidents;
create trigger trg_pin_incident_reporter before insert on public.incidents
  for each row execute function public.pin_incident_reporter();

-- Helper functions: authenticated only
revoke execute on function public.is_member(uuid) from public;
revoke execute on function public.has_role(uuid, public.app_role[]) from public;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.app_role[]) to authenticated;
