# ForgeSync roadmap execution — 27 December 2026

Michael approved "do all of it in order". This document records the local build
prep for steps 4, 5 and 7 plus the invite security fix. **Nothing here is
pushed, deployed or applied live yet.** Live support-worker / form / clock
tests (steps 1–2) are run separately by the parent agent; real care data
waits until those pass.

## Status by step

| Step | Item | Status |
| --- | --- | --- |
| 1 | Support-worker isolation live test | Parent agent, live, fake records only |
| 2 | Form + clock live test | Parent agent, live, fake records only |
| 3 | Keys/secrets | Michael sets in Cloudflare (names below), never chat |
| 4 | Push sender + calendar feed | **Built locally, ready for keys** (below) |
| 5 | AI quota enforcement | **Built locally, ready for env** (below) |
| 6 | Stripe live | Not in this build; payout review + live prices/keys/webhook + test checkout still required |
| 7 | Backup/restore + trust pages | **Built locally** (below); live restore is preview-only by design |
| — | Invite email-match | **Migration 0018 written, not applied** (below) |
| 8 | First real organisation | Only after steps 1–2 pass |
| 9 | Phone check | Michael's iPhone |
| 10 | Trusted JS / repo visibility decisions | Michael |
| 11 | Base44 original | Credits renew 1 Jan 2027 00:00 UTC; ForgeSync security first, rotate exposed Groq key, then EliteVault hubs |

## Invite security — migration 0018

`supabase/migrations/0018_invite_email_match.sql`

- Finding: `accept_invitation` already checked email match since 0008. The
  real gaps were `get_invitation` (0003) leaking the full invited email to
  any signed-in link-holder, and the invite card telling mismatched users
  accepting would add their account.
- 0018 re-asserts `accept_invitation` with explicit
  `lower(btrim(...))` email match and a clear error, checked before invite
  status so a wrong account learns nothing; expiry/revoked/accepted and
  profile/membership logic preserved.
- `get_invitation` now returns organisation name, role, status, expiry, a
  masked email (`j•••@domain`) and `email_match` for non-matching users;
  full email only to the invitee. Grants: authenticated only.
- Invite landing copy updated: mismatched account is told to sign out and
  sign in with the invited email; accept button disabled. Frontend works
  against both pre- and post-0018 databases.

**Apply steps (Michael/parent, Supabase SQL editor, project
`forgesync-rebuild` ref `qkiecitmzdwyxtjfkerh`):** paste the whole file,
run, expect "Success. No rows returned", then run the commented
verification queries. Retest: open an invite link signed in with a
different email — masked email, `email_match` false, accept blocked with
clear error; correct email accepts normally. Clean up the test invite.

## Step 4 — Push + calendar (Worker)

`public/_worker.js`, UI in Alerts Centre / Calendar Sync (`src/pages/AddAll.tsx`).

- **Push**: real Web Push sender — VAPID ES256 JWT (RFC 8292) +
  `aes128gcm` payload encryption (RFC 8291: ECDH P-256, HKDF, AES-128-GCM).
  `POST /api/push/send` requires org admin/developer (Supabase token +
  membership), reads subscriptions org-scoped, marks 404/410 subscriptions
  disabled, returns honest sent/failed/gone counts. Payload is
  de-identified: allowlisted fields only, participant names redacted
  server-side, lookup failure fails closed. No keys → 503 and status
  endpoints say so.
- **Calendar**: `POST /api/calendar/token` (signed-in active member) mints
  an HMAC-signed, expiring, revocable feed token; whole-org scope or named
  details only for admin/coordinator. `GET /api/calendar/feed` verifies
  signature, expiry, revocation and active membership, returns ICS
  (org-scoped shifts, "Support shift" titles and no location by default).
  No secret/env → 503.
- Tests: `scripts/test-worker-pure.mjs` (31 checks incl. encrypt→decrypt
  round-trip, VAPID JWT, ICS, token tamper/expiry, quota logic).
- Limits: not live-tested against FCM/Apple/Mozilla or a real phone
  subscription; admin-triggered sends only (no scheduled reminders,
  quiet hours or per-category targeting yet).

## Step 5 — AI quotas (Worker)

- Client sends organisation id + session token; Worker trusts the org only
  after membership verification. Before the provider call it checks
  `ai_org_quotas` caps (defaults daily 200 / monthly 1000 requests, 1M
  tokens) against `ai_usage_events` (Australia/Sydney boundaries); over
  cap → honest 429 naming the limit. Usage recorded after (provider token
  counts when returned, else estimate; counts/codes only, never prompt
  text).
- Fail-closed on quota exceeded and on unverifiable caller when the quota
  system is configured. No org / no env / tables unreachable → previous
  behaviour preserved, status shows `quotaEnforcement: false`.
- `ai_org_quotas.enabled = false` means quotas off for that org (not an AI
  kill switch) — flag if the opposite was intended.
- Limits: read-then-call race can overshoot slightly under concurrency;
  usage fetch caps at 10,000 events/month; not tested against live
  Supabase yet.

## Step 7 — Backup/restore + trust

`src/lib/orgBackup.ts`, Security & Trust tab (`src/pages/UltimateElite.tsx`).

- Admin-only org-scoped export: 49 allowlisted tables, every query scoped
  to the selected organisation, foreign rows dropped and counted, skipped
  tables recorded with reasons, secret-bearing tables excluded
  (invitation tokens, calendar tokens, push subscriptions, integration
  connections, Stripe), secret-named fields stripped, SHA-256 checksum,
  file named `forgesync-backup-{org-slug}-{date}.json`.
- Restore preview: counts per section, live id-conflict check, device
  overwrite count, checksum mismatch refused, mismatched-organisation
  backup refused outright (never re-scoped or merged), in-app confirm
  dialogue, audit-logged (`backup_exported`, `backup_restore_previewed`,
  `backup_restore_refused`, `backup_restored_device_entries`).
- **Honest limit**: confirming a restore writes device entries only.
  Live-table restore from the browser cannot safely handle foreign-key
  order, memberships/roles or audit history (restoring audit rows would
  forge evidence), so it is preview-only by design and labelled as such.
  Live recovery = Supabase database backups (retention is plan-dependent,
  not verified) or a reviewed import.
- Trust/privacy/security content filled in honestly: data map (Supabase
  Postgres/Auth + RLS, Cloudflare Pages shell, device storage), secrets
  never in exports, sandboxed custom code, `?safe-mode=1`, assigned-only
  support workers, and the banner that real care data should wait until
  the support-worker isolation live test passes (pending 27 Dec 2026).
  No certification, pen-test, residency or point-in-time-recovery claims.
- Also fixed: five existing `log_audit` calls in `src/App.tsx` passed
  `p_detail`/`p_summary`, which do not match the database signature
  (`p_metadata`/`p_risk`) and likely failed silently; now `p_metadata`
  with summary inside.

## Environment variables Michael must set (names only, never in chat)

Cloudflare dashboard → Workers & Pages → **forgesync** project (the
aylett1706-glitch / aylett1706@gmail.com side) → Settings → Variables and
secrets → add as **Secret**, then redeploy.

| Name | For | Notes |
| --- | --- | --- |
| `GROQ_API_KEY` | AI provider | Free tier key from Groq console |
| `GEMINI_API_KEY` | AI provider | Free tier key from Google AI Studio |
| `VAPID_PUBLIC_KEY` | Push | Base64url P-256 pair, e.g. `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | Push | Pair with above; secret |
| `VAPID_SUBJECT` | Push | `mailto:` or `https:` contact |
| `CALENDAR_FEED_SECRET` | Calendar feed | ≥32 random characters; rotating revokes all feed tokens |
| `SUPABASE_URL` | Worker → Supabase | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Worker → Supabase | Service-role secret; never in frontend/repo/chat |
| `STRIPE_SECRET_KEY` | Stripe live (step 6) | Live key only when live billing is ready |
| `STRIPE_WEBHOOK_SECRET` | Stripe live | From the live webhook endpoint |
| `STRIPE_PRICE_SETUP_FOUNDING` / `STRIPE_PRICE_SETUP_STANDARD` / `STRIPE_PRICE_PER_10_WORKERS_MONTHLY` | Stripe | $499 founding / $999 standard setup + $300/month per 10 workers, quantity=blocks (pricing locked 2026-12-27, no tiers, no GST wording; see docs/PRICING-2026-12-27.md, migration 0021) |

Stripe names verified against `public/_worker.js`; live mode must fail
closed until the full set exists. After setting push/calendar/quota env, `/api/status`
should show the configured booleans true (no secret values are exposed).

## Retest scripts (after push/deploy + keys)

1. **Invite**: wrong-email account opens invite → masked email, accept
   blocked; correct email accepts; revoke/expire still honoured.
2. **Push**: Alerts Centre shows sender ready → subscribe on phone →
   admin sends test → de-identified notification arrives, tap opens app;
   remove subscription → next send counts it gone/disabled.
3. **Calendar**: mint feed URL → subscribe in Google/Apple Calendar →
   shifts appear as "Support shift" with no participant names; revoke
   token → feed stops; other org's shifts never appear.
4. **AI quota**: set a tiny daily cap for Test org → chat until 429 with
   the limit named; BroCare unaffected; usage rows recorded without
   prompt text.
5. **Backup**: export Test org → filename/checksum/manifest correct, no
   secrets or other-org rows; preview restore into BroCare → refused;
   preview into Test org → counts/conflicts shown; confirm writes device
   entries only, audit entries present.
6. **Regression**: Code Studio test change, appearance persistence,
   org switching, safe-mode — all still per-organisation.

## Verification (local, 27 Dec 2026)

`npm run build` green; `scripts/smoke-isolation.mjs`,
`scripts/smoke-modernisation.mjs` and `scripts/test-worker-pure.mjs` all
pass. 179 pages preserved. Not pushed, not deployed, migration 0018 not
applied, no live records created.
