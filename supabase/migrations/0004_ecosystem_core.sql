-- ForgeSync Rebuild — ecosystem core: goals, credentials, tasks, leave,
-- announcements, activity feed, incident follow-ups, and audit triggers
-- Run AFTER 0001_init.sql, 0002_bootstrap_policies.sql and
-- 0003_invites_clock.sql, in the Supabase SQL Editor
-- (Dashboard > SQL Editor > New query > Run).
--
-- IMPORTANT — Data API exposure: creating these tables is not enough for the
-- app to reach them over REST. After running this migration, expose the new
-- tables in the Supabase dashboard under Integrations > Data API settings
-- (add participant_goals, credentials, tasks, leave_requests, announcements,
-- activity_events and incident_follow_ups to the exposed tables), otherwise
-- PostgREST calls will fail even though RLS and grants below are correct.
--
-- Conventions matched from 0001–0003:
--   * "managers" = developer / org_admin / coordinator (public.has_role).
--   * Members read their organisation's rows (public.is_member), with the
--     narrower exceptions noted per table (credentials, leave, announcements).
--   * anon gets nothing; authenticated gets table privileges and RLS decides
--     which rows are visible.
--   * Idempotent: safe to re-run (create table/index if not exists,
--     drop policy/trigger if exists, create or replace functions).
--
-- Status vocabularies the app must use (enforced by check constraints):
--   participant_goals.status : active | achieved | paused | cancelled
--   credentials.status       : pending | verified | expired | revoked
--   tasks.priority           : low | normal | high | urgent
--   tasks.status             : todo | in_progress | done | cancelled
--   leave_requests.status    : pending | approved | declined | cancelled
--   announcements.audience   : all | staff | managers  (see RLS note below)
-- Free-text fields (goal category, credential type, leave_type) are left
-- unconstrained so the app can extend them without a migration.
--
-- Requires Postgres 15+ (Supabase default) for the column-list form of
-- ON DELETE SET NULL used by tasks.participant_id.

-- ---------------------------------------------------------------------------
-- Cross-organisation integrity helpers
-- Composite foreign keys below reference (id, organisation_id) so a goal /
-- task / follow-up can never point at a participant or incident belonging to
-- a different organisation than the row itself claims.
-- ---------------------------------------------------------------------------
create unique index if not exists participants_id_org_uidx
  on public.participants(id, organisation_id);
create unique index if not exists incidents_id_org_uidx
  on public.incidents(id, organisation_id);

-- ---------------------------------------------------------------------------
-- Participant goals
-- ---------------------------------------------------------------------------
create table if not exists public.participant_goals (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid not null,
  title text not null,
  description text,
  category text,
  status text not null default 'active'
    check (status in ('active', 'achieved', 'paused', 'cancelled')),
  progress_percent integer not null default 0
    check (progress_percent >= 0 and progress_percent <= 100),
  target_date date,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id) on delete cascade
);
create index if not exists participant_goals_org_status_idx
  on public.participant_goals(organisation_id, status);
create index if not exists participant_goals_participant_idx
  on public.participant_goals(participant_id);
create index if not exists participant_goals_org_target_idx
  on public.participant_goals(organisation_id, target_date);

-- ---------------------------------------------------------------------------
-- Worker credentials (WWCC, first aid, licences, training, ...)
-- ---------------------------------------------------------------------------
create table if not exists public.credentials (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  worker_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  issued_at timestamptz,
  expires_at timestamptz,
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'expired', 'revoked')),
  document_url text,
  verified_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (issued_at is null or expires_at is null or expires_at >= issued_at)
);
create index if not exists credentials_org_expires_idx
  on public.credentials(organisation_id, expires_at);
create index if not exists credentials_org_status_idx
  on public.credentials(organisation_id, status);
create index if not exists credentials_worker_idx
  on public.credentials(worker_id);

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  title text not null,
  description text,
  assigned_to uuid references public.profiles(id) on delete set null,
  participant_id uuid,
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'done', 'cancelled')),
  due_at timestamptz,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Deleting the participant unlinks the task instead of deleting it;
  -- the column list keeps organisation_id intact (Postgres 15+).
  foreign key (participant_id, organisation_id)
    references public.participants(id, organisation_id)
    on delete set null (participant_id)
);
create index if not exists tasks_org_status_idx
  on public.tasks(organisation_id, status);
create index if not exists tasks_assignee_status_idx
  on public.tasks(assigned_to, status);
create index if not exists tasks_org_due_idx
  on public.tasks(organisation_id, due_at);
create index if not exists tasks_participant_idx
  on public.tasks(participant_id);

-- ---------------------------------------------------------------------------
-- Leave requests
-- ---------------------------------------------------------------------------
create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  worker_id uuid not null references public.profiles(id) on delete cascade,
  leave_type text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined', 'cancelled')),
  reason text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists leave_requests_org_status_idx
  on public.leave_requests(organisation_id, status);
create index if not exists leave_requests_worker_starts_idx
  on public.leave_requests(worker_id, starts_at);
create index if not exists leave_requests_org_starts_idx
  on public.leave_requests(organisation_id, starts_at);

-- ---------------------------------------------------------------------------
-- Announcements
-- audience is enforced by RLS (not just display targeting): 'all' = every
-- member, 'staff' = developer/org_admin/coordinator/support_worker,
-- 'managers' = developer/org_admin/coordinator only.
-- ---------------------------------------------------------------------------
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  title text not null,
  body text not null,
  pinned boolean not null default false,
  audience text not null default 'all'
    check (audience in ('all', 'staff', 'managers')),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists announcements_org_pinned_created_idx
  on public.announcements(organisation_id, pinned, created_at desc);
create index if not exists announcements_expires_idx
  on public.announcements(expires_at) where expires_at is not null;

-- ---------------------------------------------------------------------------
-- Activity events (organisation feed)
-- Members read; there is deliberately NO client insert/update/delete policy.
-- Rows are written only through the security-definer log_activity() function
-- below (or future server-side triggers), so actor_id can never be spoofed
-- and the feed cannot be edited or backdated from the client.
-- ---------------------------------------------------------------------------
create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  verb text not null,
  entity text not null,
  entity_id uuid,
  summary text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists activity_events_org_created_idx
  on public.activity_events(organisation_id, created_at desc);
create index if not exists activity_events_org_entity_idx
  on public.activity_events(organisation_id, entity, entity_id);
create index if not exists activity_events_actor_idx
  on public.activity_events(actor_id);

-- ---------------------------------------------------------------------------
-- Incident follow-ups (checklist items hanging off an incident)
-- ---------------------------------------------------------------------------
create table if not exists public.incident_follow_ups (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  incident_id uuid not null,
  label text not null,
  done boolean not null default false,
  due_at timestamptz,
  owner_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (incident_id, organisation_id)
    references public.incidents(id, organisation_id) on delete cascade
);
create index if not exists incident_follow_ups_incident_done_idx
  on public.incident_follow_ups(incident_id, done);
create index if not exists incident_follow_ups_org_due_idx
  on public.incident_follow_ups(organisation_id, due_at);
create index if not exists incident_follow_ups_owner_done_idx
  on public.incident_follow_ups(owner_id, done);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.participant_goals enable row level security;
alter table public.credentials enable row level security;
alter table public.tasks enable row level security;
alter table public.leave_requests enable row level security;
alter table public.announcements enable row level security;
alter table public.activity_events enable row level security;
alter table public.incident_follow_ups enable row level security;

-- Participant goals: members read, managers write.
drop policy if exists participant_goals_read_members on public.participant_goals;
create policy participant_goals_read_members on public.participant_goals
  for select to authenticated
  using (public.is_member(organisation_id));
drop policy if exists participant_goals_insert_managers on public.participant_goals;
create policy participant_goals_insert_managers on public.participant_goals
  for insert to authenticated
  with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    and created_by = auth.uid()
  );
drop policy if exists participant_goals_update_managers on public.participant_goals;
create policy participant_goals_update_managers on public.participant_goals
  for update to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));
drop policy if exists participant_goals_delete_managers on public.participant_goals;
create policy participant_goals_delete_managers on public.participant_goals
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));

-- Credentials: sensitive compliance documents, so NOT member-readable.
-- The worker reads their own; managers read and write all in the org.
drop policy if exists credentials_read_own_or_managers on public.credentials;
create policy credentials_read_own_or_managers on public.credentials
  for select to authenticated
  using (
    (worker_id = auth.uid() and public.is_member(organisation_id))
    or public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
  );
drop policy if exists credentials_insert_managers on public.credentials;
create policy credentials_insert_managers on public.credentials
  for insert to authenticated
  with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    -- The credential must belong to a current member of this organisation.
    and exists (
      select 1 from public.memberships m
      where m.organisation_id = credentials.organisation_id
        and m.user_id = credentials.worker_id
    )
  );
drop policy if exists credentials_update_managers on public.credentials;
-- No membership check on update (unlike insert): managers must still be
-- able to expire/revoke the credential of someone who has left the org.
create policy credentials_update_managers on public.credentials
  for update to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));
drop policy if exists credentials_delete_managers on public.credentials;
create policy credentials_delete_managers on public.credentials
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));

-- Tasks: members read, managers write, and the assignee may update their
-- own task (guard trigger below limits non-managers to status changes,
-- and cancelling stays a manager action).
drop policy if exists tasks_read_members on public.tasks;
create policy tasks_read_members on public.tasks
  for select to authenticated
  using (public.is_member(organisation_id));
drop policy if exists tasks_insert_managers on public.tasks;
create policy tasks_insert_managers on public.tasks
  for insert to authenticated
  with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    and created_by = auth.uid()
    -- Assignee, when set, must be a current member of this organisation.
    and (assigned_to is null or exists (
      select 1 from public.memberships m
      where m.organisation_id = tasks.organisation_id
        and m.user_id = tasks.assigned_to
    ))
  );
drop policy if exists tasks_update_managers on public.tasks;
create policy tasks_update_managers on public.tasks
  for update to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    and (assigned_to is null or exists (
      select 1 from public.memberships m
      where m.organisation_id = tasks.organisation_id
        and m.user_id = tasks.assigned_to
    ))
  );
drop policy if exists tasks_update_assignee on public.tasks;
create policy tasks_update_assignee on public.tasks
  for update to authenticated
  using (assigned_to = auth.uid() and public.is_member(organisation_id))
  with check (
    assigned_to = auth.uid()
    and public.is_member(organisation_id)
    and status in ('todo', 'in_progress', 'done')
  );
drop policy if exists tasks_delete_managers on public.tasks;
create policy tasks_delete_managers on public.tasks
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));

-- Leave requests: a worker inserts and reads only their own (and cannot
-- self-approve — inserts must land as pending with no reviewer); managers
-- read and update all in the org. Delete is admin-only so leave history
-- is not casually erased; workers/managers cancel via status instead.
drop policy if exists leave_requests_read_own_or_managers on public.leave_requests;
create policy leave_requests_read_own_or_managers on public.leave_requests
  for select to authenticated
  using (
    (worker_id = auth.uid() and public.is_member(organisation_id))
    or public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
  );
drop policy if exists leave_requests_insert_own on public.leave_requests;
create policy leave_requests_insert_own on public.leave_requests
  for insert to authenticated
  with check (
    worker_id = auth.uid()
    and public.is_member(organisation_id)
    and status = 'pending'
    and reviewed_by is null
  );
drop policy if exists leave_requests_update_managers on public.leave_requests;
-- No membership check on update (unlike insert): managers must still be
-- able to close out a pending request from someone who has left the org.
create policy leave_requests_update_managers on public.leave_requests
  for update to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));
drop policy if exists leave_requests_delete_admin on public.leave_requests;
create policy leave_requests_delete_admin on public.leave_requests
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin']::public.app_role[]));

-- Announcements: managers write; members read subject to audience.
drop policy if exists announcements_read_audience on public.announcements;
create policy announcements_read_audience on public.announcements
  for select to authenticated
  using (
    (audience = 'all' and public.is_member(organisation_id))
    or (audience = 'staff' and public.has_role(organisation_id,
      array['developer','org_admin','coordinator','support_worker']::public.app_role[]))
    or (audience = 'managers' and public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[]))
  );
drop policy if exists announcements_insert_managers on public.announcements;
create policy announcements_insert_managers on public.announcements
  for insert to authenticated
  with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    and created_by = auth.uid()
  );
drop policy if exists announcements_update_managers on public.announcements;
create policy announcements_update_managers on public.announcements
  for update to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));
drop policy if exists announcements_delete_managers on public.announcements;
create policy announcements_delete_managers on public.announcements
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));

-- Activity events: members read only. No insert/update/delete policy on
-- purpose — writes go through log_activity() below.
drop policy if exists activity_events_read_members on public.activity_events;
create policy activity_events_read_members on public.activity_events
  for select to authenticated
  using (public.is_member(organisation_id));

-- Incident follow-ups: members read, managers write, and the owner may
-- update their own item (guard trigger limits non-managers to toggling
-- done, mirroring the task assignee rule).
drop policy if exists incident_follow_ups_read_members on public.incident_follow_ups;
create policy incident_follow_ups_read_members on public.incident_follow_ups
  for select to authenticated
  using (public.is_member(organisation_id));
drop policy if exists incident_follow_ups_insert_managers on public.incident_follow_ups;
create policy incident_follow_ups_insert_managers on public.incident_follow_ups
  for insert to authenticated
  with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    and (owner_id is null or exists (
      select 1 from public.memberships m
      where m.organisation_id = incident_follow_ups.organisation_id
        and m.user_id = incident_follow_ups.owner_id
    ))
  );
drop policy if exists incident_follow_ups_update_managers on public.incident_follow_ups;
create policy incident_follow_ups_update_managers on public.incident_follow_ups
  for update to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    and (owner_id is null or exists (
      select 1 from public.memberships m
      where m.organisation_id = incident_follow_ups.organisation_id
        and m.user_id = incident_follow_ups.owner_id
    ))
  );
drop policy if exists incident_follow_ups_update_owner on public.incident_follow_ups;
create policy incident_follow_ups_update_owner on public.incident_follow_ups
  for update to authenticated
  using (owner_id = auth.uid() and public.is_member(organisation_id))
  with check (owner_id = auth.uid() and public.is_member(organisation_id));
drop policy if exists incident_follow_ups_delete_managers on public.incident_follow_ups;
create policy incident_follow_ups_delete_managers on public.incident_follow_ups
  for delete to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists participant_goals_set_updated_at on public.participant_goals;
create trigger participant_goals_set_updated_at
  before update on public.participant_goals
  for each row execute function public.set_updated_at();
drop trigger if exists credentials_set_updated_at on public.credentials;
create trigger credentials_set_updated_at
  before update on public.credentials
  for each row execute function public.set_updated_at();
drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();
drop trigger if exists leave_requests_set_updated_at on public.leave_requests;
create trigger leave_requests_set_updated_at
  before update on public.leave_requests
  for each row execute function public.set_updated_at();
drop trigger if exists announcements_set_updated_at on public.announcements;
create trigger announcements_set_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();
drop trigger if exists incident_follow_ups_set_updated_at on public.incident_follow_ups;
create trigger incident_follow_ups_set_updated_at
  before update on public.incident_follow_ups
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Guard / stamp triggers (same pattern as the 0003 shift guards: RLS decides
-- WHICH rows you may touch, the guard decides WHAT you may change)
-- ---------------------------------------------------------------------------

-- A non-manager assignee updating their task may only change status —
-- not title, assignee, participant, priority, due date or creator.
create or replace function public.guard_task_assignee_update()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and not public.has_role(old.organisation_id,
       array['developer','org_admin','coordinator']::public.app_role[]) then
    if new.organisation_id <> old.organisation_id
       or new.title <> old.title
       or new.description is distinct from old.description
       or new.assigned_to is distinct from old.assigned_to
       or new.participant_id is distinct from old.participant_id
       or new.priority <> old.priority
       or new.due_at is distinct from old.due_at
       or new.created_by is distinct from old.created_by
       or new.created_at <> old.created_at
       or new.status = 'cancelled' then
      raise exception 'Assignees can only update the status of their own tasks.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists tasks_guard_assignee_update on public.tasks;
create trigger tasks_guard_assignee_update
  before update on public.tasks
  for each row execute function public.guard_task_assignee_update();

-- A non-manager owner updating a follow-up may only toggle done.
create or replace function public.guard_follow_up_owner_update()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and not public.has_role(old.organisation_id,
       array['developer','org_admin','coordinator']::public.app_role[]) then
    if new.organisation_id <> old.organisation_id
       or new.incident_id <> old.incident_id
       or new.label <> old.label
       or new.due_at is distinct from old.due_at
       or new.owner_id is distinct from old.owner_id
       or new.created_at <> old.created_at then
      raise exception 'Owners can only mark their own follow-ups done or not done.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists incident_follow_ups_guard_owner_update on public.incident_follow_ups;
create trigger incident_follow_ups_guard_owner_update
  before update on public.incident_follow_ups
  for each row execute function public.guard_follow_up_owner_update();

-- Stamp who verified a credential when it enters 'verified' (insert or
-- update), so verified_by cannot be attributed to someone else.
create or replace function public.stamp_credential_verified()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'verified' and auth.uid() is not null then
    if TG_OP = 'INSERT' then
      new.verified_by := auth.uid();
    elsif old.status is distinct from 'verified' then
      new.verified_by := auth.uid();
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists credentials_stamp_verified on public.credentials;
create trigger credentials_stamp_verified
  before insert or update on public.credentials
  for each row execute function public.stamp_credential_verified();

-- Stamp who reviewed a leave request when it is approved/declined.
create or replace function public.stamp_leave_review()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('approved', 'declined')
     and old.status is distinct from new.status
     and auth.uid() is not null then
    new.reviewed_by := auth.uid();
  end if;
  return new;
end;
$$;
drop trigger if exists leave_requests_stamp_review on public.leave_requests;
create trigger leave_requests_stamp_review
  before update on public.leave_requests
  for each row execute function public.stamp_leave_review();

-- ---------------------------------------------------------------------------
-- Audit logging
-- audit_log (0001) stays client-read-only for developer/org_admin and has no
-- client insert policy. Rows are written by:
--   * log_audit()            — callable by a signed-in member of the org
--                              (actor is always auth.uid(), never spoofable)
--   * audit_row_change()     — trigger on the tables listed below
-- _log_audit_internal() does the raw insert and is not executable by any
-- client role; the trigger needs it because the actor may legitimately no
-- longer be a member at audit time (e.g. deleting a membership).
-- ---------------------------------------------------------------------------
-- Audit rows must outlive the organisation they describe, and must never
-- block deleting it: during an organisation cascade-delete the triggers
-- below insert audit rows referencing that organisation, which would then
-- violate the original (no-action) FK from 0001 when the parent row goes.
-- SET NULL keeps the audit history and lets the delete complete.
alter table public.audit_log
  drop constraint if exists audit_log_organisation_id_fkey;
alter table public.audit_log
  add constraint audit_log_organisation_id_fkey
  foreign key (organisation_id) references public.organisations(id)
  on delete set null;

create or replace function public._log_audit_internal(
  p_organisation_id uuid,
  p_actor_id uuid,
  p_action text,
  p_entity text,
  p_entity_id uuid,
  p_metadata jsonb,
  p_risk text
)
returns uuid
language sql security definer set search_path = public as $$
  insert into public.audit_log
    (organisation_id, actor_id, action, entity, entity_id, metadata, risk)
  values
    (p_organisation_id, p_actor_id, p_action, p_entity, p_entity_id,
     coalesce(p_metadata, '{}'::jsonb), coalesce(p_risk, 'normal'))
  returning id
$$;

create or replace function public.log_audit(
  p_organisation_id uuid,
  p_action text,
  p_entity text default null,
  p_entity_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_risk text default 'normal'
)
returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to write an audit entry.';
  end if;
  if p_organisation_id is null or not public.is_member(p_organisation_id) then
    raise exception 'You can only write audit entries for your own organisation.';
  end if;
  if p_action is null or btrim(p_action) = '' then
    raise exception 'An audit action is required.';
  end if;
  if coalesce(p_risk, 'normal') not in ('normal', 'high') then
    raise exception 'Audit risk must be normal or high.';
  end if;
  return public._log_audit_internal(
    p_organisation_id, auth.uid(), p_action, p_entity, p_entity_id,
    p_metadata, coalesce(p_risk, 'normal'));
end;
$$;

-- Trigger writer. Metadata is deliberately minimal — only id plus the
-- status/role fields when the table has them — so sensitive free text
-- (incident descriptions, leave reasons, participant notes, credential
-- document URLs, invitation tokens) is never copied into the audit log.
-- Best-effort by design: an audit failure raises a warning and lets the
-- main transaction commit rather than blocking care operations. The
-- trade-off is that audit rows can be silently lost if audit_log itself
-- is broken; monitor Postgres logs for 'audit insert failed' warnings.
create or replace function public.audit_row_change()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  full_old jsonb;
  full_new jsonb;
  meta jsonb;
  org_id uuid;
  ent_id uuid;
begin
  if TG_OP in ('UPDATE', 'DELETE') then
    full_old := to_jsonb(old);
  end if;
  if TG_OP in ('INSERT', 'UPDATE') then
    full_new := to_jsonb(new);
  end if;

  meta := jsonb_build_object('op', lower(TG_OP));
  if full_old is not null then
    meta := meta || jsonb_build_object('old', coalesce((
      select jsonb_object_agg(e.key, e.value)
      from jsonb_each(full_old) e
      where e.key in ('id', 'status', 'role')
    ), '{}'::jsonb));
  end if;
  if full_new is not null then
    meta := meta || jsonb_build_object('new', coalesce((
      select jsonb_object_agg(e.key, e.value)
      from jsonb_each(full_new) e
      where e.key in ('id', 'status', 'role')
    ), '{}'::jsonb));
  end if;

  org_id := nullif(coalesce(full_new, full_old) ->> 'organisation_id', '')::uuid;
  ent_id := nullif(coalesce(full_new, full_old) ->> 'id', '')::uuid;

  begin
    perform public._log_audit_internal(
      org_id,
      auth.uid(),
      TG_TABLE_NAME || '.' || lower(TG_OP),
      TG_TABLE_NAME,
      ent_id,
      meta,
      case when TG_OP = 'DELETE' then 'high' else 'normal' end);
  exception when others then
    raise warning 'ForgeSync audit insert failed for %.%: %',
      TG_TABLE_NAME, TG_OP, sqlerrm;
  end;

  return null; -- AFTER trigger: return value is ignored
end;
$$;

-- Existing tables (0001/0003) that gain audit coverage here, plus the new
-- org-scoped tables. activity_events and audit_log are excluded: auditing
-- the feed/audit log would be noise (and self-referential).
drop trigger if exists shifts_audit on public.shifts;
create trigger shifts_audit
  after insert or update or delete on public.shifts
  for each row execute function public.audit_row_change();
drop trigger if exists shift_clocks_audit on public.shift_clocks;
create trigger shift_clocks_audit
  after insert or update or delete on public.shift_clocks
  for each row execute function public.audit_row_change();
drop trigger if exists incidents_audit on public.incidents;
create trigger incidents_audit
  after insert or update or delete on public.incidents
  for each row execute function public.audit_row_change();
drop trigger if exists memberships_audit on public.memberships;
create trigger memberships_audit
  after insert or update or delete on public.memberships
  for each row execute function public.audit_row_change();
drop trigger if exists invitations_audit on public.invitations;
create trigger invitations_audit
  after insert or update or delete on public.invitations
  for each row execute function public.audit_row_change();
drop trigger if exists participant_goals_audit on public.participant_goals;
create trigger participant_goals_audit
  after insert or update or delete on public.participant_goals
  for each row execute function public.audit_row_change();
drop trigger if exists credentials_audit on public.credentials;
create trigger credentials_audit
  after insert or update or delete on public.credentials
  for each row execute function public.audit_row_change();
drop trigger if exists tasks_audit on public.tasks;
create trigger tasks_audit
  after insert or update or delete on public.tasks
  for each row execute function public.audit_row_change();
drop trigger if exists leave_requests_audit on public.leave_requests;
create trigger leave_requests_audit
  after insert or update or delete on public.leave_requests
  for each row execute function public.audit_row_change();
drop trigger if exists announcements_audit on public.announcements;
create trigger announcements_audit
  after insert or update or delete on public.announcements
  for each row execute function public.audit_row_change();
drop trigger if exists incident_follow_ups_audit on public.incident_follow_ups;
create trigger incident_follow_ups_audit
  after insert or update or delete on public.incident_follow_ups
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- Activity feed writer
-- The only client-reachable way to insert into activity_events. The caller
-- must be a member of the organisation and is stamped as the actor, so a
-- member can add feed entries for their own org but cannot impersonate
-- anyone, write to another org, or edit/delete entries afterwards.
-- (Audit triggers intentionally do NOT write activity events: incident and
-- membership changes must not leak to every member through the feed. The
-- app calls log_activity() explicitly for feed-worthy events.)
-- ---------------------------------------------------------------------------
create or replace function public.log_activity(
  p_organisation_id uuid,
  p_verb text,
  p_entity text,
  p_entity_id uuid default null,
  p_summary text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to log activity.';
  end if;
  if p_organisation_id is null or not public.is_member(p_organisation_id) then
    raise exception 'You can only log activity for your own organisation.';
  end if;
  if p_verb is null or btrim(p_verb) = ''
     or p_entity is null or btrim(p_entity) = '' then
    raise exception 'Activity verb and entity are required.';
  end if;

  insert into public.activity_events
    (organisation_id, actor_id, verb, entity, entity_id, summary, metadata)
  values
    (p_organisation_id, auth.uid(), p_verb, p_entity, p_entity_id,
     p_summary, coalesce(p_metadata, '{}'::jsonb))
  returning id into new_id;

  return new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges (RLS still decides which rows are visible; anon gets nothing)
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on
  public.participant_goals, public.credentials, public.tasks,
  public.leave_requests, public.announcements, public.incident_follow_ups
  to authenticated;
-- Feed is read-only for clients; inserts only via log_activity().
grant select on public.activity_events to authenticated;
revoke insert, update, delete on public.activity_events from authenticated;
revoke all on
  public.participant_goals, public.credentials, public.tasks,
  public.leave_requests, public.announcements, public.activity_events,
  public.incident_follow_ups
  from anon;

revoke execute on function public._log_audit_internal(uuid, uuid, text, text, uuid, jsonb, text)
  from public, anon, authenticated;
revoke execute on function public.log_audit(uuid, text, text, uuid, jsonb, text)
  from public, anon;
grant execute on function public.log_audit(uuid, text, text, uuid, jsonb, text)
  to authenticated;
revoke execute on function public.log_activity(uuid, text, text, uuid, text, jsonb)
  from public, anon;
grant execute on function public.log_activity(uuid, text, text, uuid, text, jsonb)
  to authenticated;
