-- ForgeSync migration 0016 — appearance photos (2026-12-23)
-- Idempotent. Parent applies; the app degrades honestly before this runs
-- (participant photo save reports "migration 0016 not applied", profile
-- picture falls back to user_preferences.preferences.avatar).
--
-- What this adds:
--   profiles.avatar_url      — a user's own profile picture (compressed
--                              data URL written by the app, max ~384px JPEG).
--                              Existing profiles policies govern access:
--                              own-row update, co-member read (0002).
--   participants.photo_url   — participant photo on the participant record.
--                              Existing participants policies govern access
--                              (org staff / assigned support worker, 0010);
--                              organisation_id immutability trigger (0015)
--                              already covers the table.
--
-- Organisation logo + colours + group symbols need NO schema change: they
-- live in organisation_settings.settings.appearance, with the logo file in
-- the org-branding storage bucket (0009, path <organisation_id>/logo.png,
-- org-admin write) and a compressed data-URL fallback in settings.
--
-- No new tables, no policy changes, no data touched.

alter table public.profiles
  add column if not exists avatar_url text;

alter table public.participants
  add column if not exists photo_url text;

comment on column public.profiles.avatar_url is
  'Own profile picture (compressed data URL). Set by the user in Account & Security; mirrored in user_preferences.preferences.avatar.';
comment on column public.participants.photo_url is
  'Participant photo (compressed data URL) on the participant record. Tenant-isolated by participants RLS; never copy to public buckets.';

-- Verification (run after applying):
--   select column_name from information_schema.columns
--    where table_schema = 'public'
--      and ((table_name = 'profiles' and column_name = 'avatar_url')
--        or (table_name = 'participants' and column_name = 'photo_url'));
--   -- expect 2 rows
