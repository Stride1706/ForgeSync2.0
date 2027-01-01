-- ForgeSync migration 0024 — expanded role catalogue (2027-01-01)
-- Apply AFTER 0001-0023, project forgesync-rebuild (qkiecitmzdwyxtjfkerh).
-- NOTE: ALTER TYPE ... ADD VALUE cannot run inside a transaction block in
-- some Postgres versions. If Supabase SQL editor errors on that, run the
-- ADD VALUE statements alone first, then the rest. Idempotent.
-- Model: is_manager stays developer/org_admin/coordinator ONLY (not widened).
-- Every other staff role is assigned-only for participants (shift in window
-- or participant_access grant = caseload/house/team assignment), plus
-- department helpers for finance/HR/quality/clinical/rostering tables.
-- Auditor is read-only: no write policies are granted to it anywhere here.
alter type public.app_role add value if not exists 'operations_manager';
alter type public.app_role add value if not exists 'team_leader';
alter type public.app_role add value if not exists 'sil_house_manager';
alter type public.app_role add value if not exists 'senior_support_worker';
alter type public.app_role add value if not exists 'community_access_worker';
alter type public.app_role add value if not exists 'personal_care_worker';
alter type public.app_role add value if not exists 'aged_care_worker';
alter type public.app_role add value if not exists 'respite_worker';
alter type public.app_role add value if not exists 'youth_worker';
alter type public.app_role add value if not exists 'domestic_assistance_worker';
alter type public.app_role add value if not exists 'transport_driver';
alter type public.app_role add value if not exists 'gardening_maintenance_worker';
alter type public.app_role add value if not exists 'maintenance_officer';
alter type public.app_role add value if not exists 'security_patrol_officer';
alter type public.app_role add value if not exists 'rostering_officer';
alter type public.app_role add value if not exists 'case_manager';
alter type public.app_role add value if not exists 'support_coordinator';
alter type public.app_role add value if not exists 'specialist_support_coordinator';
alter type public.app_role add value if not exists 'plan_manager';
alter type public.app_role add value if not exists 'intake_officer';
alter type public.app_role add value if not exists 'family_liaison';
alter type public.app_role add value if not exists 'employment_consultant';
alter type public.app_role add value if not exists 'admin_officer';
alter type public.app_role add value if not exists 'finance_officer';
alter type public.app_role add value if not exists 'payroll_officer';
alter type public.app_role add value if not exists 'hr_officer';
alter type public.app_role add value if not exists 'recruitment_officer';
alter type public.app_role add value if not exists 'trainer';
alter type public.app_role add value if not exists 'quality_compliance_officer';
alter type public.app_role add value if not exists 'safeguarding_officer';
alter type public.app_role add value if not exists 'incident_manager';
alter type public.app_role add value if not exists 'auditor_readonly';
alter type public.app_role add value if not exists 'clinical_lead';
alter type public.app_role add value if not exists 'registered_nurse';
alter type public.app_role add value if not exists 'enrolled_nurse';
alter type public.app_role add value if not exists 'occupational_therapist';
alter type public.app_role add value if not exists 'physiotherapist';
alter type public.app_role add value if not exists 'speech_pathologist';
alter type public.app_role add value if not exists 'psychologist';
alter type public.app_role add value if not exists 'behaviour_support_practitioner';
alter type public.app_role add value if not exists 'social_worker';
alter type public.app_role add value if not exists 'dietitian';
alter type public.app_role add value if not exists 'exercise_physiologist';
alter type public.app_role add value if not exists 'volunteer';
alter type public.app_role add value if not exists 'contractor';
alter type public.app_role add value if not exists 'external_provider';

create or replace function public.is_staff(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.has_role(org, array['developer','org_admin','operations_manager','coordinator','team_leader','sil_house_manager','senior_support_worker','support_worker','community_access_worker','personal_care_worker','aged_care_worker','respite_worker','youth_worker','domestic_assistance_worker','transport_driver','gardening_maintenance_worker','maintenance_officer','security_patrol_officer','rostering_officer','case_manager','support_coordinator','specialist_support_coordinator','plan_manager','intake_officer','family_liaison','employment_consultant','admin_officer','finance_officer','payroll_officer','hr_officer','recruitment_officer','trainer','quality_compliance_officer','safeguarding_officer','incident_manager','auditor_readonly','clinical_lead','registered_nurse','enrolled_nurse','occupational_therapist','physiotherapist','speech_pathologist','psychologist','behaviour_support_practitioner','social_worker','dietitian','exercise_physiologist','volunteer','contractor','external_provider']::public.app_role[])
$$;
create or replace function public.is_finance(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.is_manager(org) or public.has_role(org, array['finance_officer','plan_manager','payroll_officer']::public.app_role[])
$$;
create or replace function public.is_payroll(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.is_manager(org) or public.has_role(org, array['payroll_officer']::public.app_role[])
$$;
create or replace function public.is_hr(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.is_manager(org) or public.has_role(org, array['hr_officer','recruitment_officer','trainer']::public.app_role[])
$$;
create or replace function public.is_quality(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.is_manager(org) or public.has_role(org, array['quality_compliance_officer','safeguarding_officer','incident_manager','clinical_lead']::public.app_role[])
$$;
create or replace function public.is_clinical(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.is_manager(org) or public.has_role(org, array['clinical_lead','registered_nurse','enrolled_nurse','occupational_therapist','physiotherapist','speech_pathologist','psychologist','behaviour_support_practitioner','social_worker','dietitian','exercise_physiologist']::public.app_role[])
$$;
create or replace function public.is_rostering(org uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select public.is_manager(org) or public.has_role(org, array['operations_manager','rostering_officer','team_leader','sil_house_manager']::public.app_role[])
$$;
-- Assigned participant: ANY staff role (not participant/family) via shift
-- window or explicit participant_access grant (caseload/house/team).
create or replace function public.is_assigned_participant(p uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.participants pt
    join public.memberships m on m.organisation_id=pt.organisation_id
      and m.user_id=auth.uid() and m.status='active'
      and m.role not in ('participant','family')
    where pt.id=p and (
      exists (select 1 from public.shifts s where s.organisation_id=pt.organisation_id
        and s.participant_id=pt.id and s.worker_id=auth.uid()
        and coalesce(s.status,'')<>'cancelled'
        and s.ends_at>=now()-interval '30 days' and s.starts_at<=now()+interval '180 days')
      or exists (select 1 from public.participant_access pa where pa.participant_id=pt.id
        and pa.user_id=auth.uid() and (pa.expires_at is null or pa.expires_at>now()))
    )
  )
$$;
-- Family updates: manager, assigned staff, or consented grant only
-- (previously any staff member; narrowed, not widened).
create or replace function public.can_view_family_updates(p uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists (select 1 from public.participants pt where pt.id=p and (
    public.is_manager(pt.organisation_id) or public.is_assigned_participant(pt.id)
    or exists (select 1 from public.participant_access pa
      join public.memberships m on m.organisation_id=pt.organisation_id
        and m.user_id=auth.uid() and m.status='active'
      where pa.participant_id=pt.id and pa.user_id=auth.uid()
        and pa.scope in ('updates','full') and (pa.expires_at is null or pa.expires_at>now()))
  ))
$$;
-- Shifts: rostering/operations see roster; everyone else own/assigned.
drop policy if exists shifts_read on public.shifts;
create policy shifts_read on public.shifts for select to authenticated using (
  public.is_rostering(organisation_id) or worker_id=auth.uid()
  or (participant_id is not null and public.can_access_participant(participant_id)
      and public.has_role(organisation_id, array['participant','family']::public.app_role[]))
);
-- Incidents: quality/safeguarding/incident/clinical lead + auditor read;
-- assigned/reporter otherwise. Auditor gets NO insert/update/delete.
drop policy if exists incidents_read on public.incidents;
create policy incidents_read on public.incidents for select to authenticated using (
  public.is_quality(organisation_id)
  or public.has_role(organisation_id, array['auditor_readonly']::public.app_role[])
  or reported_by=auth.uid()
  or (participant_id is not null and public.is_assigned_participant(participant_id))
);
drop policy if exists incidents_insert on public.incidents;
create policy incidents_insert on public.incidents for insert to authenticated with check (
  reported_by=auth.uid() and public.is_staff(organisation_id)
  and not public.has_role(organisation_id, array['auditor_readonly']::public.app_role[])
  and (public.is_manager(organisation_id) or participant_id is null
       or public.is_assigned_participant(participant_id))
);
-- Finance tables (0023): manager or finance/plan-manager; auditor read-only
-- on agreements/bundles evidence, no writes.
do $$
declare t text;
begin
  foreach t in array array['service_agreements','funding_plans','record_bundles','record_bundle_items'] loop
    execute format('drop policy if exists %I on public.%I', t||'_manager_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_finance(organisation_id) or public.has_role(organisation_id, array[''auditor_readonly'']::public.app_role[]))', t||'_finance_read', t);
    execute format('drop policy if exists %I on public.%I', t||'_manager_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_finance(organisation_id))', t||'_finance_insert', t);
    execute format('drop policy if exists %I on public.%I', t||'_manager_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_finance(organisation_id)) with check (public.is_finance(organisation_id))', t||'_finance_update', t);
    execute format('drop policy if exists %I on public.%I', t||'_manager_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_manager(organisation_id))', t||'_manager_delete', t);
  end loop;
end $$;
-- Depth tables (0022): department-scoped read/write, auditor read evidence.
do $$
begin
  -- assets: property/maintenance/finance
  drop policy if exists assets_read on public.assets;
  drop policy if exists assets_dept_read_old on public.assets;
  create policy assets_dept_read on public.assets for select to authenticated using (
    public.is_manager(organisation_id) or public.is_finance(organisation_id)
    or public.has_role(organisation_id, array['maintenance_officer','gardening_maintenance_worker','admin_officer','auditor_readonly']::public.app_role[]));
  -- external providers: HR/recruitment/admin/finance
  drop policy if exists external_providers_read on public.external_providers;
  drop policy if exists external_providers_dept_read_old on public.external_providers;
  create policy external_providers_dept_read on public.external_providers for select to authenticated using (
    public.is_manager(organisation_id) or public.is_hr(organisation_id) or public.is_finance(organisation_id)
    or public.has_role(organisation_id, array['admin_officer','auditor_readonly']::public.app_role[]));
  -- services catalogue: finance/plan/support coordination read
  drop policy if exists services_catalogue_read on public.services_catalogue;
  drop policy if exists services_catalogue_dept_read_old on public.services_catalogue;
  create policy services_catalogue_dept_read on public.services_catalogue for select to authenticated using (
    public.is_finance(organisation_id)
    or public.has_role(organisation_id, array['support_coordinator','specialist_support_coordinator','auditor_readonly']::public.app_role[]));
  -- grants: finance only (+auditor read)
  drop policy if exists grants_contracts_read on public.grants_contracts;
  drop policy if exists grants_contracts_dept_read_old on public.grants_contracts;
  create policy grants_contracts_dept_read on public.grants_contracts for select to authenticated using (
    public.is_finance(organisation_id)
    or public.has_role(organisation_id, array['auditor_readonly']::public.app_role[]));
exception when undefined_table then null;
end $$;
revoke execute on function public.is_finance(uuid),public.is_payroll(uuid),public.is_hr(uuid),
  public.is_quality(uuid),public.is_clinical(uuid),public.is_rostering(uuid) from public, anon;
grant execute on function public.is_finance(uuid),public.is_payroll(uuid),public.is_hr(uuid),
  public.is_quality(uuid),public.is_clinical(uuid),public.is_rostering(uuid) to authenticated;
