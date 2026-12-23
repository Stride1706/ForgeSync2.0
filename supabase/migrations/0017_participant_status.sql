-- ForgeSync migration 0017 — participant archive status.
-- Participants had no status column, so Archive had nowhere to save.
-- Idempotent; existing participants policies (0001/0005/0010) and the
-- 0015 tenant-isolation triggers/grants govern access — no policy change.
-- Archive = status 'archived' (record kept, restorable); Delete remains a
-- hard delete gated by participants_write (developer/org_admin/coordinator).
alter table public.participants
  add column if not exists status text not null default 'active'
    check (status in ('active', 'review', 'archived'));

comment on column public.participants.status is
  'Participant lifecycle: active | review | archived. Archive/restore from the Participant Record (Org Admin/coordinator only, org-scoped).';

-- Verification (run after applying):
-- select column_name, data_type, column_default from information_schema.columns
--  where table_schema='public' and table_name='participants' and column_name='status';
-- select status, count(*) from public.participants group by status;
