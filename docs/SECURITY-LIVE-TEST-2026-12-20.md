# ForgeSync — Security hardening + live-test checklist (20 Dec 2026)

Scope of this change (nothing in `src/` was touched, nothing deployed,
nothing committed):

| File | Change |
| --- | --- |
| `public/_worker.js` | Security headers + CSP on **every** response, per-IP rate limits, fail-closed `/api/push/*` and `/api/calendar/feed`, `/api/status` health |
| `public/sw.js` | Cache `forgesync-shell-v3`, `push` + `notificationclick` + `pushsubscriptionchange` handlers |
| `supabase/migrations/0013_ultimate_elite.sql` | Push/preferences/calendar-token hardening, `ai_org_quotas`, `ai_usage_events`, audit-trigger coverage. No seeds |
| this doc | Findings, keys to set, backup/restore, first-organisation live test |

**Honest status:** the Worker code was syntax-checked (`node --check`) and
exercised locally with a mocked asset binding (headers, 429s, 503/501/401
paths, ICS output). The migration has **not** been run against the live
Supabase project, and none of this is live until the next Cloudflare Pages
deploy + migration apply. Push **sending** and personal calendar events do
not exist yet — the endpoints fail closed instead of pretending.

---

## 1. Audit findings and what was done

| # | Finding | Severity | Status |
| --- | --- | --- | --- |
| 1 | No security headers/CSP on any response (clickjacking, MIME sniffing, XSS blast radius) | High | **Fixed** — see §2 |
| 2 | `/api/ai` and billing checkout/portal had no rate limiting; free AI quota / Stripe session creation could be burst-abused | High | **Fixed (best-effort)** — §3 |
| 3 | `/api/ai` does not require sign-in; anyone who finds the URL can spend free-tier AI quota (aggregate-context only, no care data is exposed by it) | Medium | **Open** — rate limit blunts it; proper fix is Supabase JWT + org quota check in the Worker (tables now exist, §6) |
| 4 | Push subscriptions table existed but no endpoint contract; risk of a future fake "sent" success | Medium | **Fixed fail-closed** — §4 |
| 5 | Calendar tokens table existed but no feed; risk of raw tokens in URLs/logs | Medium | **Fixed fail-closed** — §5 |
| 6 | Sensitive tables had no audit triggers: `participants`, `participant_access`, `access_requests`, medication charts/administrations, restrictive practices, behaviour support plans, consent records, complaints, handover notes, form submissions, referrals, service agreements, funding plans, claims, invoices, payroll approvals, billing customers, organisation subscriptions, recruitment candidates, training enrolments, policies, calendar tokens, AI quotas; push enrolment/removal | High | **Fixed in 0013** (metadata = id/status/role only) |
| 7 | No durable AI usage/quota accounting; only provider free-tier limits | Medium | **Tables + `ai_quota_status()` added**; Worker does not write/enforce yet |
| 8 | Service worker had no push handlers, cache was v2 | Low | **Fixed** — v3 + handlers |
| 9 | Org admins can SELECT push `endpoint`+`keys` for their org (new policy) | Low | Accepted + documented: treat `org_admin` as trusted; sender should use service role, not admin browsing |
| 10 | `img-src https:` and `style-src 'unsafe-inline'` are broad | Low | Accepted: user preview/branding/signed-storage images and React inline styles require them; scripts/frames/connect stay tight |
| 11 | Audit triggers are best-effort (failure = Postgres warning, transaction still commits — 0004 design) | Medium | **Open**: monitor Postgres logs for `audit insert failed`; do not claim audit is tamper-proof |
| 12 | `SUPABASE_SERVICE_ROLE_KEY` in the Worker bypasses RLS | High if leaked | By design for billing; keep it an encrypted Pages secret, rotate if ever exposed, never put it in `VITE_*` |

Not re-audited here: RLS policy correctness table-by-table (0006/0008/0010
hardening), the Base44 original (separate, still paused), Stripe live-mode
readiness. The live test in §9 is how isolation gets proven.

## 2. Security headers + CSP

Applied by wrapping the router: static assets, SPA fallback, API JSON, ICS
and even the 500 error path all get:

- `Content-Security-Policy` (below)
- `Strict-Transport-Security: max-age=31536000; includeSubDomains` (https only)
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`
- `Cross-Origin-Opener-Policy: same-origin-allow-popups`,
  `Cross-Origin-Resource-Policy: same-origin`
- `Permissions-Policy`: geolocation/camera `(self)` (clock-in, photo
  capture), microphone/usb/bluetooth/serial/etc `()`, payment `(self)`
- `Referrer-Policy`: `no-referrer` on `/api/*` (calendar token must not
  leak), `strict-origin-when-cross-origin` elsewhere
- `X-Request-Id` for support correlation

CSP allowlist was derived from what the app actually loads:

```
default-src 'self'; base-uri 'self'; object-src 'none';
frame-ancestors 'none'; form-action 'self';
script-src 'self'; worker-src 'self';
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
font-src 'self' data: https://fonts.gstatic.com;
img-src 'self' data: blob: https:;
media-src 'self' blob: data:;
connect-src 'self' https://*.supabase.co wss://*.supabase.co
  https://rxnav.nlm.nih.gov https://api.fda.gov https://dailymed.nlm.nih.gov;
frame-src 'self' https://www.youtube-nocookie.com;
manifest-src 'self'; upgrade-insecure-requests
```

Notes: Inter comes from Google Fonts (`index.html`); First Aid embeds
YouTube-nocookie; medication reference calls RxNav/openFDA/DailyMed;
Supabase needs https **and** wss (Realtime). If `SUPABASE_URL` is set in the
Worker env its exact origin is added too (covers a custom Supabase domain).
Scripts get **no** `'unsafe-inline'` — Vite emits external modules only.
If something breaks after deploy, check the browser console for a CSP
violation naming the blocked host, then add that one host deliberately —
do not widen to `*`.

## 3. Rate limits (in-memory, per IP)

| Endpoint | Limit | Bucket |
| --- | --- | --- |
| `POST /api/ai` | 30/min | `ai` |
| `POST /api/billing/checkout` + `/api/billing/portal` | 10/min shared | `billing` |
| `POST /api/push/send` | 10/min | `push` |
| `GET /api/calendar/feed` | 30/min (token guessing) | `calendar` |

Over-limit returns `429` with `Retry-After` and `X-RateLimit-*`. IP comes
from `cf-connecting-ip` (fallback `x-forwarded-for`, else one shared
`unknown` bucket — fail-closed). **Limits:** memory lives in one Worker
isolate — resets on cold start, not shared across Cloudflare locations.
This blunts bursts; it is not a billing-grade quota. Durable enforcement =
`ai_usage_events`/`ai_org_quotas` checked in the Worker (roadmap, §6).

## 4. Web push — fail-closed, no sender yet

- `GET /api/push/status`
  - Keys missing/invalid → `503 {configured:false, senderReady:false,
    missing:[...names only...], setup:[...]}`
  - Keys set → `200 {configured:true, senderReady:false, publicKey}` —
    the public key is public by design; the app needs it to subscribe.
- `POST /api/push/send` `{organisation_id, title, body?, url?, tag?}`
  - Validates first: uuid org, title ≤120 chars, body ≤500, single-line,
    `url` must be a same-origin path (`/…`, never `//…`) — no
    open-redirect through a notification tap.
  - VAPID keys missing → `503`, nothing sent.
  - Supabase service env missing → `503` (caller cannot be verified).
  - Caller must be a signed-in `developer`/`org_admin` of that org
    (same check as billing) → `401`/`403` otherwise.
  - Everything valid → **`501` sender-not-configured. Nothing is
    delivered.** There is no fake success anywhere in this path.

The service worker renders `{title, body, url, tag, urgency}` payloads,
focuses/navigates an existing tab on click (same-origin only), and
re-subscribes on `pushsubscriptionchange`, posting the new subscription to
open pages so the app can persist it under own-row RLS. Payloads must stay
de-identified — no participant names or health detail on a lock screen.

**Sender roadmap (do not promise push until all done):** generate VAPID
keys (§8) → app subscribes via `pushManager.subscribe({userVisibleOnly:
true, applicationServerKey})` and upserts `push_subscriptions` → implement
RFC 8291 payload encryption + ES256 VAPID JWT signing in the Worker (or a
Supabase Edge Function) → read subscriptions via service role scoped to
the organisation → respect `notification_preferences` (quiet hours,
critical bypass) → prune endpoints returning 404/410 (`failure_count`,
`disabled_at` columns are ready) → test on a real Android + desktop
browser before announcing.

## 5. Calendar feed — fail-closed, empty calendar

- `GET /api/calendar/feed?token=…`
  - `CALENDAR_FEED_SECRET` unset or <32 chars → `503` + setup steps.
  - Wrong/missing token → `401` (generic; rate-limited).
  - Correct token → `200 text/calendar` with a valid but **empty**
    `VCALENDAR` (`X-WR-CALNAME:ForgeSync`, no events). It reads no shifts
    and is not a personal roster feed — do not sell it as one.
- Token derivation (secret itself never goes in a URL):
  `token = hex(HMAC-SHA256(CALENDAR_FEED_SECRET, "forgesync-calendar-feed:v1"))`

  ```bash
  # secret in your shell only — never commit it, never paste it in chat
  printf 'forgesync-calendar-feed:v1' | openssl dgst -sha256 -hmac "$CALENDAR_FEED_SECRET"
  # subscribe URL: https://forgesync.pages.dev/api/calendar/feed?token=<hex-output>
  ```

  Rotating the secret revokes the feed instantly.
- **Per-user roadmap:** app generates a high-entropy token, shows it once,
  stores `sha256(token)` hex in `calendar_feed_tokens` (hash-only, expiry +
  `revoked_at` already modelled) → Worker hashes the presented token,
  looks it up via service role, checks not revoked/expired and membership
  still `active` → emits only that worker's shifts with de-identified
  titles (no participant names) → stamps `last_used_at`.

## 6. Migration 0013 — what to apply and verify

Apply after 0001–0012 in the Supabase SQL editor (or CLI). Idempotent, no
seeds. It re-asserts the 0009 push/preferences/calendar tables, adds
`failure_count`/`disabled_at`, org-admin read (+ delete for push/calendar)
policies over the existing own-row RLS, creates:

- `ai_org_quotas` — one row per org; no row = defaults (200/day,
  1,000/month, 1M tokens/month, enabled). Members read; org admins /
  platform owner write.
- `ai_usage_events` — append-only ledger, **service-role writes only**
  (no client insert/update/delete policy), own/admin/platform-owner reads.
  Counts and error codes only — never prompt/response text.
- `ai_quota_status(org_uuid)` — Australia/Sydney day/month usage vs limits;
  raises for non-members.
- Audit triggers per finding #6. Excluded on purpose: `ai_usage_events`
  (is a ledger), preferences/notifications/messages (high churn),
  `audit_log`/`activity_events` (self-referential),
  `stripe_webhook_events` (no org; the row is the record).

Verify after applying:

```sql
select tablename, rowsecurity from pg_tables
 where schemaname='public' and tablename in
   ('push_subscriptions','notification_preferences','calendar_feed_tokens',
    'ai_usage_events','ai_org_quotas');            -- all true
select tgname from pg_trigger where tgname like '%\_audit' order by tgname;
select * from public.ai_quota_status('<your-org-uuid>');  -- as a member
```

If the app reads the two new tables directly, expose them under
Integrations → Data API settings. Rollback if needed: drop the new
policies/triggers and the two AI tables; the 0009 tables and their own-row
policies pre-date this migration and should stay.

**Quota enforcement is not wired yet:** `/api/ai` does not send org context,
write usage rows, or check `ai_quota_status()`. Until that Worker change
lands (JWT → membership → quota → provider → usage row), quotas are
accounting-ready, not enforced.

## 7. Backup, export and restore

Know which layer each backup covers — none of them cover everything:

| Layer | Backup | Gaps |
| --- | --- | --- |
| Supabase Postgres | Dashboard → Database → Backups (daily; PITR on paid plans) | Check your plan's retention; free tier = limited/no PITR |
| Manual dump | `pg_dump` with the connection string from Dashboard → Settings → Database | Connection string is a secret: shell/password-manager only, never repo/chat |
| Storage buckets | Separate download/sync of `participant-documents` (private) and `org-branding` | **Not** included in a database dump |
| Auth users | `auth` schema is in a full dump, but restoring users/passwords into a new project is fiddly | Test before you need it; worst case users re-register + memberships re-linked by email |
| Cloudflare env/secrets | Your password manager (values are write-only in Pages once encrypted) | Losing them = re-issue every key in §8 |
| Code + migrations | Git repo (`supabase/migrations/` is the schema source of truth) | Uncommitted work is not backed up |
| Stripe | Stripe holds customers/subscriptions/invoices | Webhook secret + price IDs must be re-entered on a new deployment |

Manual dump / restore sketch (placeholders only):

```bash
pg_dump "$SUPABASE_DB_URL" --format=custom --file=forgesync-$(date +%F).dump
# restore into a STAGING project first, never straight over production:
pg_restore --dbname "$STAGING_DB_URL" --clean --if-exists forgesync-YYYY-MM-DD.dump
```

Per-organisation export (e.g. a customer leaving): export that org's rows
table-by-table with `where organisation_id = '<uuid>'` to CSV/JSON from the
SQL editor or `psql \copy`, plus their storage prefix
`participant-documents/<organisation_id>/…`. There is no one-click org
export in the app yet — do not promise one.

Restore drill (quarterly, and before first paying customer): restore the
latest dump to staging → apply any newer migrations → point a preview
deployment at staging → run §9 checklist → record date/result here.
A backup that has never been restored is a hope, not a backup.

## 8. Keys Michael must set (Cloudflare Pages → Settings → Environment variables, encrypted, Production + Preview)

Never paste any of these into chat, code, or the repo. Set them directly
in the dashboards.

| Variable | Needed for | Notes |
| --- | --- | --- |
| Workers AI binding `AI` | Forge AI (first provider) | Binding, not a key |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | AI fallback providers | Optional but recommended; rotate the old exposed Groq key from the Base44 app — do not reuse it |
| `CF_AI_MODEL` / `GROQ_MODEL` / `GEMINI_MODEL` | Model overrides | Optional |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Billing + push caller verification | Service role bypasses RLS — highest-care secret here |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Billing | Webhook → `/api/billing/webhook`; test keys until live review/payouts are approved |
| `STRIPE_PRICE_SETUP_FOUNDING` / `_SETUP_STANDARD` / `_PER_10_WORKERS_MONTHLY` | Stripe prices | No defaults; billing fail-closed without all three (2026-12-27 pricing) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Push (future sender) | Generate fresh: `npx web-push generate-vapid-keys`; subject = `mailto:…` or https URL. Setting them alone sends nothing (§4) |
| `CALENDAR_FEED_SECRET` | Calendar feed | ≥32 random chars, e.g. `openssl rand -hex 32`; derive token per §5 |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Frontend build | Build-time, public by design (RLS is the protection); changing them needs a redeploy |

Check what the deployment sees: `GET /api/status` (feature booleans only,
no secrets), `GET /api/ai/health`, `GET /api/push/status`,
`GET /api/billing/status?organisation_id=…` (admin session required once
billing is connected).

## 9. Live-test checklist — first organisation + support worker

Use two browsers (or normal + incognito) and **fake/test people only**
until every box passes. Record date, deployment URL and tester.

**Setup**
- [ ] Deploy latest build; `GET /api/status` returns `ok:true` and the
      expected feature flags; response headers show CSP/HSTS/nosniff
      (DevTools → Network → document request).
- [ ] Browser console clean of CSP violations on: login, dashboard,
      First Aid (YouTube-nocookie video plays), Medication Reference
      (search returns results), fonts render as Inter.
- [ ] Apply migrations through 0013; run the §6 verify queries.
- [ ] Create Organisation A as owner/admin. Create Organisation B (second
      account) — isolation needs two tenants to prove anything.

**Support-worker isolation (the critical test)**
- [ ] Invite a support worker to Org A; accept invite; confirm role is
      `support_worker` and dashboard is the worker portal, not admin.
- [ ] As the worker: only assigned participants/shifts visible; no
      participant/worker creation, no billing, no org settings, no admin
      resources, no other workers' shifts.
- [ ] Assign the worker to Participant 1, not Participant 2. Worker can
      open Participant 1, cannot open Participant 2 by navigation **or by
      pasting Participant 2's URL/id** (expect denied/empty, not data).
- [ ] Worker cannot see anything from Org B (lists, search/Ctrl-K,
      notifications). Org B admin likewise sees none of Org A.
- [ ] Remove/deactivate the worker's membership → access ends on next
      load (not just hidden menus).

**Form + clock flows**
- [ ] As worker, submit a form from the Form Template Library for the
      assigned participant; submission saves (survives reload), appears
      for coordinator/admin, and does **not** appear for another worker
      or in Org B.
- [ ] Worker clocks in to today's assigned shift (allow geolocation),
      clocks out; times persist after reload; admin sees the clock
      record; worker cannot edit history or clock into someone else's
      shift; double clock-in is refused.
- [ ] Audit: admin opens audit trail; participant/form/clock/membership
      changes from this test appear with actor + time, and metadata
      contains no names/notes.

**Endpoints + abuse checks**
- [ ] `GET /api/push/status` → 503 with setup steps (or 200
      `senderReady:false` if VAPID set). `POST /api/push/send` as admin →
      503/501, and **no notification arrives** (honest failure).
- [ ] `GET /api/calendar/feed` without token → 503 (unconfigured) or 401;
      with derived token → empty ICS that imports into a calendar app
      without error and shows no events.
- [ ] Hammer `POST /api/ai` >30× in a minute from one IP → `429` with
      `Retry-After`; normal use unaffected after a minute.
- [ ] Billing in **test mode**: checkout with a Stripe test card →
      subscription shows active/trialing; portal opens; webhook events
      recorded once (replay = duplicate, no double state change).
- [ ] PWA: install prompt works, app shell loads offline, no care data
      visible offline after sign-out on a shared device.

**Sign-off**
- [ ] Backup taken (§7) and restore drill scheduled/done.
- [ ] Only now: real organisation data, real participants, live Stripe
      keys. Anything that failed above gets fixed and re-tested first.
