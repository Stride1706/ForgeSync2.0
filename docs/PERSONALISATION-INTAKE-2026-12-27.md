# Personalisation, logo, avatars and deep intake — 2026-12-27

Michael asked for organisation personalisation (logos, colours, schemas),
the ForgeSync logo matched to the Base44 app, profile-picture uploads with
customisation, and deeply expanded worker/participant intake.

## Default ForgeSync logo (Base44 asset)

- Downloaded Michael's own Base44 logo to `public/forgesync-logo.png`
  (verified real PNG, 1024×1024, 442,862 bytes). That local PNG (plus
  `forgesync-icon-192/512.png`) is the master copy in the repo for
  Michael's VS Code use.
- **Deployed logo delivery:** the GitHub snapshot push rejects binary
  PNGs, so the deployed app loads the logo from Michael's Base44
  storage URL (`FORGESYNC_LOGO_URL` in
  `src/components/ForgeSyncLogo.tsx`:
  `https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/698d38df04fe7972e8dde764/e16e90c46_Designer.png`).
  Used in the sidebar and login page (`LogoMark`), header when no
  organisation is selected, favicon, Apple touch icon, PWA manifest
  icons and service-worker notification icon (badge `/icon.svg`;
  shell cache `forgesync-shell-v5`, precaching `/icon.svg` not the PNG
  so SW install cannot fail on a missing binary). `onError` falls
  back to `/icon.svg` (flame), then an initials tile, so the app never
  breaks if the Base44 asset moves. Worker CSP verified:
  `img-src 'self' data: blob: https:` allows the remote logo.
- An organisation logo still overrides the default per organisation.
- `src/components/ForgeSyncLogo.tsx` is the marked logo slot component.

## Organisation personalisation / schemas

Per organisation in `organisation_settings.settings.appearance`
(read-merged, live preview, contrast warnings, reset, `?safe-mode=1`
bypass, other organisations unaffected):

- 18 colour presets (5 dark), custom colours, saved schemes per org
  (save/name/rename/duplicate/delete/apply, export/import JSON validated).
- Typography (6 system font stacks, text scale), density
  (compact/comfortable/spacious), corner radius, sidebar/header styles
  (gradient/solid/light), button style (rounded/pill/square).
- Per-role accent colours, dark-mode scheme pairing (applied with
  `applyAppearance(appearance, enabled, dark, role)`).
- Logo shape/size/padding/background, dark logo variant,
  favicon-from-logo option, wordmark text/font/colour/show (sidebar).
- Login-card and org-card branding previews in the panel.

## Profile pictures with customisation

- `AvatarEditor`: upload/drag-drop/paste, crop/zoom/position (drag,
  pinch, keyboard, sliders), shape, ring colour/width, background
  colour/gradient/initials colour, filter presets + brightness/contrast/
  saturation, previews at multiple sizes, remove/replace.
- Validation mirrors existing image rules (PNG/JPEG/WebP/GIF/SVG, 10 MB,
  script-bearing SVG rejected, EXIF orientation, resize ≤512 px,
  EXIF stripped on re-encode).
- Wired: own profile (Account & Security, saves to user preferences +
  `profiles.avatar_url`), participant record photo (saves to
  `participants.photo_url`); workers change their own picture the same
  way. Framing/filter style is stored on-device (labelled in UI);
  the saved image is the resized source, style applied at render by
  the new `Avatar` component.

## Participant intake (deep)

- "Participant intake" button on Participants (admin/coordinator only;
  support workers cannot create/intake).
- 8-step wizard: identity/preferred name/pronouns/DOB/NDIS (masked),
  contacts/emergency/guardian/nominee, address/living, funding/plan/
  budget categories, goals, health/allergies/medication/risks,
  communication/accessibility/cultural/language, services, consent/
  privacy/photo consent, documents checklist, referral, status
  enquiry → assessment → approved → active / waitlist / declined.
- Progress, per-step validation, completeness meter, duplicate warning
  (name+DOB/NDIS), device draft save/resume, print summary (NDIS masked),
  convert enquiry to active participant.
- Sensitive intake detail goes to `participant_intakes.data` (migration
  0019, manager-only RLS — support workers have no access); only
  frontline-safe fields land on the `participants` row. Until 0019 is
  applied, saving reports that honestly and keeps the device draft.

## Worker intake / onboarding (deep)

- "Worker intake / onboarding" button on Workers (admin/coordinator).
- 7-step wizard: identity/contact/address, role/employment type,
  qualifications/certificates with expiry (WWVP, NDIS screening, first
  aid/CPR, licence, police check), availability/preferences/areas,
  skills/languages, emergency contact, bank/tax/super (masked,
  admin-only in UI, never in exports by default, never in device drafts),
  onboarding checklist + status invited → documents → checks → approved
  → active, expiry alerts, completeness meter, duplicate check.
- Storage: `worker_intakes` (migration 0020; sensitive fields in a
  separate `sensitive_data` column, guard trigger, RLS manager-full /
  worker-own-row). Until 0020 is applied, saving reports that honestly.

## Migrations to apply (Supabase SQL Editor, in order)

1. `0018_invite_email_match.sql` (from roadmap prep, if not yet applied)
2. `0019_intake_personalisation.sql`
3. `0020_worker_intake.sql`

Then check Data API exposure for `participant_intakes`/`worker_intakes`
(authenticated only, never anon; RLS is the gate).

## Live retest script (ForgeSync Test Organisation, fake data)

1. Appearance: apply a dark preset + save a named scheme, change font/
   density/radius/button style, set wordmark + favicon-from-logo, save;
   navigate + reload (persists), switch to BroCare (unchanged default),
   back (scheme returns), `?safe-mode=1` (default look), export scheme
   JSON and re-import it.
2. Logo: sidebar/login/header show Base44 logo with no org logo; upload
   an org logo in Test org (overrides), remove it (default returns).
3. Avatar: Account & Security → upload photo, crop/zoom, ring + filter,
   save, reload; participant record → customise photo similarly.
4. Participant intake: start wizard, save draft, leave, resume, complete
   to active with fake TEST participant; duplicate warning on re-entry;
   print summary shows masked NDIS. Delete the TEST participant after.
5. Worker intake: complete fake worker with an expired CPR date (alert
   shows), sensitive fields masked, export summary contains no bank/TFN.
6. Cleanup: reset appearance in Test org, end on BroCare default.

## Verification (local)

- `npx tsc --noEmit` clean; `npm run build` green; logo PNG verified in
  `dist/`.
- `smoke-isolation.mjs`, `smoke-modernisation.mjs`,
  `test-worker-pure.mjs` all pass (new personalisation/intake assertions
  included).
- Not pushed/deployed; migrations 0019/0020 not applied; no live records.
- 179 pages preserved (wizards live inside existing Participants/Workers
  pages). Phone render of avatar drag/pinch still needs Michael's check.

## Live verified 2026-12-27 evening
Push 73bec40 then fix de590b1/ad5a4ac (appearance draft cache, intake dialogs main shell, header logo). Migrations 0018,0019,0020 applied+verified Supabase; authenticated CRUD only, TRUNCATE/REFERENCES/TRIGGER revoked, Data API UI 46/71, auto-expose OFF, stripe_webhook_events unexposed. Live PASS: Base44 logo sidebar/login/header, Purple care+Serif+Spacious save/persist navigate/reload/switch, BroCare unchanged, reset default; participant intake 8 steps draft autosave/restore/discard; worker intake 7 steps qualifications/expiry, sensitive masked admin-only, draft discarded; AvatarEditor controls. Ended BroCare default. Remaining: isolation Phase B secure password card, keys, push/calendar/quota retest, Stripe live, phone check.
