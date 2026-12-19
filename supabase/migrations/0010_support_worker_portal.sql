-- ForgeSync Rebuild — 0010 support-worker portal scoping + GPS clocks
-- Apply in Supabase SQL Editor after 0001–0009.
--
-- Support workers see ONLY assigned participants/shifts and their own
-- records. Assignment = a non-cancelled shift for that participant ending
-- no earlier than 30 days ago and starting no later than 180 days ahead,
-- or an explicit participant_access grant. Managers keep organisation
-- access. Family/participant keep grant-only access. Finance/admin tables
-- stay manager-only. UI filtering is defence in depth; this RLS is the
-- enforcement layer.

create extension if not exists pgcrypto;

-- ── Care fields support workers legitimately need ─────────────────────────
alter table public.participants
  add column if not exists support_needs text,
  add column if not exists communication text,
  add column if not exists allergies text,
  add column if not exists emergency_contact_role text,
  add column if not exists behaviour_strategies text;
alter table public.behaviour_support_plans
  add column if not exists strategies text,
  add column if not exists triggers text,
  add column if not exists deescalation text;
alter table public.medication_charts
  add column if not exists authorised boolean not null default true,
  add column if not exists authorised_worker_ids uuid[] not null default '{}';

-- ── GPS clock columns (never faked client-side; null when denied) ─────────
alter table public.shift_clocks
  add column if not exists clock_in_latitude double precision,
  add column if not exists clock_in_longitude double precision,
  add column if not exists clock_in_accuracy_m double precision,
  add column if not exists clock_in_gps_at timestamptz,
  add column if not exists clock_out_latitude double precision,
  add column if not exists clock_out_longitude double precision,
  add column if not exists clock_out_accuracy_m double precision,
  add column if not exists clock_out_gps_at timestamptz;

-- ── Assignment helpers ────────────────────────────────────────────────────
create or replace function public.is_assigned_participant(p uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.participants pt
    join public.memberships m
      on m.organisation_id = pt.organisation_id
     and m.user_id = auth.uid() and m.status = 'active'
     and m.role = 'support_worker'
    where pt.id = p and (
      exists (select 1 from public.shifts s
              where s.organisation_id = pt.organisation_id
                and s.participant_id = pt.id
                and s.worker_id = auth.uid()
                and coalesce(s.status, '') <> 'cancelled'
                and s.ends_at >= now() - interval '30 days'
                and s.starts_at <= now() + interval '180 days')
      or exists (select 1 from public.participant_access pa
                 where pa.participant_id = pt.id and pa.user_id = auth.uid()
                   and (pa.expires_at is null or pa.expires_at > now()))
    )
  )
$$;

create or replace function public.can_access_participant(p uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.participants pt
    where pt.id = p and (
      public.has_role(pt.organisation_id,
        array['developer','org_admin','coordinator']::public.app_role[])
      or public.is_assigned_participant(pt.id)
      or exists (select 1 from public.participant_access pa
                 join public.memberships m
                   on m.organisation_id = pt.organisation_id
                  and m.user_id = auth.uid() and m.status = 'active'
                 where pa.participant_id = pt.id and pa.user_id = auth.uid()
                   and (pa.expires_at is null or pa.expires_at > now()))
    )
  )
$$;
revoke execute on function public.is_assigned_participant(uuid) from public, anon;
revoke execute on function public.can_access_participant(uuid) from public, anon;
grant execute on function public.is_assigned_participant(uuid) to authenticated;
grant execute on function public.can_access_participant(uuid) to authenticated;

-- ── Core scoping: participants, shifts, incidents, clocks ─────────────────
drop policy if exists participants_read on public.participants;
create policy participants_read on public.participants for select
  to authenticated using (public.can_access_participant(id));

drop policy if exists shifts_read on public.shifts;
create policy shifts_read on public.shifts for select to authenticated using (
  public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[])
  or worker_id = auth.uid()
  or (participant_id is not null and public.can_access_participant(participant_id)
      and public.has_role(organisation_id,
        array['participant','family']::public.app_role[]))
);

drop policy if exists incidents_read on public.incidents;
create policy incidents_read on public.incidents for select to authenticated using (
  public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[])
  or reported_by = auth.uid()
  or (participant_id is not null and public.is_assigned_participant(participant_id))
);
drop policy if exists incidents_insert on public.incidents;
create policy incidents_insert on public.incidents for insert to authenticated
  with check (
    reported_by = auth.uid() and (
      public.has_role(organisation_id,
        array['developer','org_admin','coordinator']::public.app_role[])
      or (participant_id is not null and public.is_assigned_participant(participant_id))
    )
  );

drop policy if exists shift_clocks_read_members on public.shift_clocks;
create policy shift_clocks_read_scoped on public.shift_clocks for select
  to authenticated using (
    worker_id = auth.uid()
    or public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
  );
drop policy if exists shift_clocks_insert_own on public.shift_clocks;
create policy shift_clocks_insert_own on public.shift_clocks for insert
  to authenticated with check (
    worker_id = auth.uid()
    and public.is_member(organisation_id)
    and exists (select 1 from public.shifts s
                where s.id = shift_id and s.organisation_id = organisation_id
                  and (s.worker_id = auth.uid()
                       or public.has_role(organisation_id,
                         array['developer','org_admin','coordinator']::public.app_role[])))
  );

-- ── Participant-linked records: assigned or manager only ──────────────────
-- Helper pattern applied per table that carries participant_id.
do $$
declare t text;
begin
  foreach t in array array[
    'participant_goals','behaviour_support_plans','restrictive_practices',
    'medication_charts','progress_notes','documents','care_plans',
    'emergency_plans'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists %I on public.%I', t || '_read_scoped', t);
      execute format(
        'create policy %I on public.%I for select to authenticated using (
           public.has_role(organisation_id,
             array[''developer'',''org_admin'',''coordinator'']::public.app_role[])
           or (participant_id is not null
               and public.is_assigned_participant(participant_id)))',
        t || '_read_scoped', t);
    end if;
  end loop;
end $$;

-- Medication administrations: own records, assigned participant, or manager.
drop policy if exists medication_administrations_read on public.medication_administrations;
create policy medication_administrations_read on public.medication_administrations
  for select to authenticated using (
    administered_by = auth.uid()
    or public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    or exists (select 1 from public.medication_charts c
               where c.id = chart_id
                 and public.is_assigned_participant(c.participant_id))
  );

-- Tasks: assignee, assigned participant, or manager.
drop policy if exists tasks_read_members on public.tasks;
create policy tasks_read_scoped on public.tasks for select to authenticated using (
  assignee_id = auth.uid()
  or public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[])
  or (participant_id is not null and public.is_assigned_participant(participant_id))
);

-- Incident follow-ups: owner, assigned participant incident, or manager.
drop policy if exists incident_follow_ups_read_members on public.incident_follow_ups;
create policy incident_follow_ups_read_scoped on public.incident_follow_ups
  for select to authenticated using (
    owner_id = auth.uid()
    or public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
    or exists (select 1 from public.incidents i
               where i.id = incident_id
                 and i.participant_id is not null
                 and public.is_assigned_participant(i.participant_id))
  );

-- Activity feed is manager-only (contains org-wide operational detail).
drop policy if exists activity_events_read_members on public.activity_events;
create policy activity_events_read_managers on public.activity_events
  for select to authenticated using (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
  );

-- Family updates/messages: support workers do not read family threads.
drop policy if exists family_updates_insert_staff on public.family_updates;
create policy family_updates_insert_managers on public.family_updates
  for insert to authenticated with check (
    public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
  );

-- ── Handover, worker messages, training, policies ─────────────────────────
create table if not exists public.handover_notes (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid references public.participants(id) on delete cascade,
  shift_id uuid references public.shifts(id) on delete set null,
  author_id uuid not null references public.profiles(id),
  body text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.worker_messages (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  participant_id uuid references public.participants(id) on delete set null,
  sender_id uuid not null references public.profiles(id),
  recipient_id uuid references public.profiles(id),
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.training_courses (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  title text not null, category text, mandatory boolean not null default false,
  due_days int, created_at timestamptz not null default now()
);
create table if not exists public.training_enrolments (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  course_id uuid not null references public.training_courses(id) on delete cascade,
  worker_id uuid not null references public.profiles(id),
  status text not null default 'assigned'
    check (status in ('assigned','in_progress','completed','expired')),
  completed_at timestamptz, expires_at timestamptz,
  unique (course_id, worker_id)
);
create table if not exists public.policies (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  title text not null, category text, body text, version text,
  acknowledgement_required boolean not null default false,
  status text not null default 'published',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.policy_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  policy_id uuid not null references public.policies(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  acknowledged_at timestamptz not null default now(),
  unique (policy_id, user_id)
);

alter table public.handover_notes enable row level security;
alter table public.worker_messages enable row level security;
alter table public.training_courses enable row level security;
alter table public.training_enrolments enable row level security;
alter table public.policies enable row level security;
alter table public.policy_acknowledgements enable row level security;

drop policy if exists handover_read on public.handover_notes;
create policy handover_read on public.handover_notes for select to authenticated using (
  author_id = auth.uid()
  or public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[])
  or (participant_id is not null and public.is_assigned_participant(participant_id))
);
drop policy if exists handover_insert on public.handover_notes;
create policy handover_insert on public.handover_notes for insert to authenticated
  with check (
    author_id = auth.uid() and public.is_member(organisation_id) and (
      public.has_role(organisation_id,
        array['developer','org_admin','coordinator']::public.app_role[])
      or participant_id is null
      or public.is_assigned_participant(participant_id)
    )
  );

drop policy if exists worker_messages_read on public.worker_messages;
create policy worker_messages_read on public.worker_messages for select
  to authenticated using (
    sender_id = auth.uid() or recipient_id = auth.uid()
    or public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
  );
drop policy if exists worker_messages_insert on public.worker_messages;
create policy worker_messages_insert on public.worker_messages for insert
  to authenticated with check (
    sender_id = auth.uid() and public.is_member(organisation_id) and (
      participant_id is null or public.can_access_participant(participant_id)
    )
  );
drop policy if exists worker_messages_update on public.worker_messages;
create policy worker_messages_update on public.worker_messages for update
  to authenticated using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

drop policy if exists training_courses_read on public.training_courses;
create policy training_courses_read on public.training_courses for select
  to authenticated using (public.is_member(organisation_id));
drop policy if exists training_courses_write on public.training_courses;
create policy training_courses_write on public.training_courses for all
  to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));
drop policy if exists training_enrolments_read on public.training_enrolments;
create policy training_enrolments_read on public.training_enrolments for select
  to authenticated using (
    worker_id = auth.uid()
    or public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[])
  );
drop policy if exists training_enrolments_write on public.training_enrolments;
create policy training_enrolments_write on public.training_enrolments for all
  to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));

drop policy if exists policies_read on public.policies;
create policy policies_read on public.policies for select to authenticated using (
  public.is_member(organisation_id) and status = 'published'
  or public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[])
);
drop policy if exists policies_write on public.policies;
create policy policies_write on public.policies for all to authenticated
  using (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]))
  with check (public.has_role(organisation_id,
    array['developer','org_admin','coordinator']::public.app_role[]));
drop policy if exists policy_acks_own on public.policy_acknowledgements;
create policy policy_acks_own on public.policy_acknowledgements for all
  to authenticated
  using (user_id = auth.uid()
    or public.has_role(organisation_id,
      array['developer','org_admin','coordinator']::public.app_role[]))
  with check (user_id = auth.uid() and public.is_member(organisation_id));

grant select, insert on public.handover_notes to authenticated;
grant select, insert, update on public.worker_messages to authenticated;
grant select, insert, update, delete on public.training_courses to authenticated;
grant select, insert, update, delete on public.training_enrolments to authenticated;
grant select, insert, update, delete on public.policies to authenticated;
grant select, insert, update on public.policy_acknowledgements to authenticated;
revoke all on public.handover_notes, public.worker_messages,
  public.training_courses, public.training_enrolments, public.policies,
  public.policy_acknowledgements from anon;

comment on function public.is_assigned_participant(uuid) is
  'Support-worker assignment scope: non-cancelled shift -30d..+180d or explicit grant.';
