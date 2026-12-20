-- ForgeSync 0012 — Form Template Library (1,092 templates).
-- Templates are generated in-app (src/lib/formTemplates.ts); submissions
-- land in form_submissions (0005). This migration lets frontline staff
-- actually submit: support workers insert their own submissions and read
-- their own / assigned-participant submissions; coordinators+ manage all
-- in their organisation. Tenant isolation unchanged.

alter table public.form_submissions
  add column if not exists status text not null default 'submitted'
    check (status in ('draft','submitted','in-review','approved','returned','archived')),
  add column if not exists assigned_to text,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_form_submissions_org_status
  on public.form_submissions(organisation_id, status, created_at desc);
create index if not exists idx_form_submissions_submitted_by
  on public.form_submissions(submitted_by, created_at desc);

alter table public.form_submissions enable row level security;

drop policy if exists form_submissions_read on public.form_submissions;
create policy form_submissions_read on public.form_submissions
  for select to authenticated using (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    or submitted_by = auth.uid()
    or (participant_id is not null
        and public.is_assigned_participant(participant_id))
  );

drop policy if exists form_submissions_write on public.form_submissions;
create policy form_submissions_insert_staff on public.form_submissions
  for insert to authenticated with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator','support_worker']::public.app_role[])
    and (submitted_by is null or submitted_by = auth.uid()
         or public.has_role(organisation_id,
              array['developer','org_admin','coordinator']::public.app_role[]))
    and (participant_id is null
         or public.has_role(organisation_id,
              array['developer','org_admin','coordinator']::public.app_role[])
         or public.is_assigned_participant(participant_id))
  );

create policy form_submissions_update_managers on public.form_submissions
  for update to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[])
    or submitted_by = auth.uid())
  with check (public.has_role(organisation_id,
    array['developer','org_admin','coordinator','support_worker']::public.app_role[]));

create policy form_submissions_delete_managers on public.form_submissions
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin']::public.app_role[]));
