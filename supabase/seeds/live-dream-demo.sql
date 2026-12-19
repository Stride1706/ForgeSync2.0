-- Live Dream OPTIONAL demo seed — DO NOT run until migrations 0001-0009 applied.
-- Fictional mock data only. Idempotent: deterministic UUIDs + ON CONFLICT DO NOTHING.
-- Tenant-scoped to slug 'live-dream-demo'. Not executed by ForgeSync.
-- To also make yourself owner: replace the NULL below with your auth user UUID
-- (Supabase Dashboard > Authentication > Users), then run in SQL Editor.
do $$
declare
  owner_uuid uuid := null; -- <-- optional: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'
  org uuid := md5('forgesync-live-dream-demo-org')::uuid;
  p uuid; i int;
  names text[] := array['Ava Sinclair (demo)','Noah Bennett (demo)','Ruby Walsh (demo)','Ethan Brooks (demo)','Isla Hart (demo)','Lucas Reid (demo)','Mia Foster (demo)','Jack Murphy (demo)','Sophie Lane (demo)','Henry Cole (demo)','Grace Nolan (demo)','Oliver Grant (demo)'];
begin
  insert into public.organisations(id,name,slug,sector,status)
  values(org,'Live Dream (Demo)','live-dream-demo','mental_health','active')
  on conflict (slug) do nothing;
  select id into org from public.organisations where slug='live-dream-demo';

  if owner_uuid is not null then
    insert into public.profiles(id,email,full_name) values(owner_uuid,'owner@example.com','Live Dream Owner (demo)')
    on conflict (id) do nothing;
    insert into public.memberships(organisation_id,user_id,role) values(org,owner_uuid,'org_admin')
    on conflict (organisation_id,user_id) do nothing;
  end if;

  for i in 1..12 loop
    p := md5('live-dream-demo-participant-'||i)::uuid;
    insert into public.participants(id,organisation_id,display_name,sector,risk_level,notes)
    values(p,org,names[i],'mental_health',case when i%4=0 then 'high' when i%2=0 then 'medium' else 'low' end,
      'Fictional Live Dream demo participant.')
    on conflict (id) do nothing;
    insert into public.participant_goals(id,organisation_id,participant_id,title,category,status,progress_percent,target_date)
    values(md5('live-dream-demo-goal-'||i)::uuid,org,p,'Wellbeing and recovery goal (demo)','Wellbeing','active',20+(i*7)%70,current_date+60+i*10)
    on conflict (id) do nothing;
    insert into public.shifts(id,organisation_id,participant_id,starts_at,ends_at,status,location)
    values(md5('live-dream-demo-shift-'||i)::uuid,org,p,now()+(i||' days')::interval,now()+(i||' days')::interval+interval '2 hours',
      case when i%5=0 then 'cover needed' else 'scheduled' end,'Live Dream Centre (demo)')
    on conflict (id) do nothing;
    insert into public.incidents(id,organisation_id,participant_id,title,description,severity,status)
    values(md5('live-dream-demo-incident-'||i)::uuid,org,p,'Demo incident '||i,'Fictional incident for training/demo only.',
      case when i%4=0 then 'high' else 'low' end,case when i%3=0 then 'open' else 'closed' end)
    on conflict (id) do nothing;
    insert into public.tasks(id,organisation_id,title,description,participant_id,priority,status,due_at)
    values(md5('live-dream-demo-task-'||i)::uuid,org,'Review wellness plan (demo)','Live Dream demo task.',p,'normal','todo',now()+(i||' days')::interval)
    on conflict (id) do nothing;
  end loop;

  insert into public.announcements(id,organisation_id,title,body,pinned,audience) values
    (md5('live-dream-demo-ann-1')::uuid,org,'Welcome to Live Dream (demo)','Fictional mock organisation for exploring ForgeSync.',true,'all'),
    (md5('live-dream-demo-ann-2')::uuid,org,'First Aid Hub drill (demo)','CPR/AED drill this Friday.',false,'staff')
  on conflict (id) do nothing;
end $$;
-- Verify: select name,slug from public.organisations where slug='live-dream-demo';
-- Remove demo tenant entirely: delete from public.organisations where slug='live-dream-demo';
