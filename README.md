# ForgeSync Rebuild (free-stack MVP)

A clean-room rebuild inspired by Michael's ForgeSync care-sector platform. The original Base44 app and `Stride1706/forgesync` repo are **not touched** — this is a separate project in `~/workspace/forgesync-rebuild/`.

## Stack (completely free to start)
- **Frontend:** React + Vite + TypeScript + Tailwind CSS (open source). Host free on Cloudflare Pages / Netlify / Vercel free tiers, or run locally.
- **Backend:** Supabase free tier — Postgres, Auth, Row Level Security, Storage, Edge Functions, Realtime.
  - Free limits (checked Dec 2026): 2 active projects, 500 MB database, 1 GB file storage, 5 GB egress/month, 50,000 monthly active auth users, 500k Edge Function invocations/month.
  - Catch: free projects pause after ~1 week of inactivity (restore from dashboard; data kept). No automatic backups on free — schedule your own `pg_dump` exports. Pro is $25/mo only if/when it outgrows free.
- **AI:** free-provider fallback gateway via a same-origin Pages Function (`public/_worker.js` → `POST /api/ai`): Cloudflare Workers AI → Groq → Google Gemini. No keys in frontend/repo — Cloudflare uses a binding, Groq/Gemini keys are encrypted Pages env vars. See “Forge AI” below. (The older Supabase Edge Function skeleton in `supabase/functions/ai-assistant` remains as the future shared-AI-for-all-apps path.)

### Why not Appwrite / PocketBase?
- **Appwrite Cloud free:** generous (75k MAU, 2 GB storage, 750k function executions) and Michael already uses Appwrite, but free is limited to 1 database/bucket and 2 functions per project, TablesDB instead of full Postgres/SQL, and also pauses when idle. Good fallback.
- **PocketBase:** truly free forever (MIT, single binary, SQLite, auth, storage, realtime) but self-hosting means Michael runs the server, TLS, backups and uptime; SQLite single-node scaling. Best later if he gets a cheap VPS/home server and wants zero vendor limits.
- **Supabase wins for ForgeSync** because multi-organisation care data needs real Postgres, SQL reporting, and row-level security policies per organisation/role — exactly what RLS does.

## Multi-tenancy + roles
Every business table carries `organisation_id`. Users join organisations via `memberships` with a role:
`developer`, `org_admin`, `coordinator`, `support_worker`, `participant`, `family`.
RLS policies (see `supabase/migrations/0001_init.sql`) enforce:
- Members only see their organisation's rows.
- Coordinators/admins write participants, shifts; workers read shifts and create incidents; participants/family get narrow read access (to be tightened per-feature).
- Audit log readable by developer/org_admin only; inserts via service role/Edge Functions only.

## Run locally
```bash
cd ~/workspace/forgesync-rebuild
npm install
npm run dev
```
Open the Vite URL.
- **With `.env` set** (Supabase URL + publishable/anon key): you get a sign-up/sign-in screen and live data. A "mock demo" link on the auth screen still lets you browse sample data signed-out.
- **Without env vars**: pure mock mode with sample data — Dashboard, Organisations, Participants, Roster, Incidents, Audit, AI Assistant placeholder. The badge in the sidebar always says which mode you are in.

## Supabase status + first-time setup
Free Supabase project `forgesync-rebuild` (Sydney region) is created and
`supabase/migrations/0001_init.sql` (schema + RLS) has been applied. Local `.env`
already contains `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable key —
safe in the frontend; RLS is what protects the data). Never put the service-role
key in `.env` or frontend code.

Remaining first-time steps for Michael:
1. **Run `supabase/migrations/0002_bootstrap_policies.sql`** in the Supabase
   Dashboard > SQL Editor. This adds the insert policies a new user needs to
   create their profile, create their first organisation, and become its
   org_admin. Without it, sign-up works but organisation creation is blocked by RLS.
2. `npm run dev`, open the app, **Create account** with email + password.
   Supabase free tier usually sends a confirmation email — click the link, then
   sign in. (To skip confirmation during testing: Dashboard > Authentication >
   Providers > Email > turn off "Confirm email".)
3. On first sign-in the app creates your `profiles` row automatically, then
   offers **Create your first organisation** (name + sector; slug auto-generated).
   You become `org_admin`.
4. Add participants, roster shifts, and report incidents — all scoped to the
   selected organisation (switcher in the sidebar). Coordinators/admins can
   write participants/shifts; any member can report incidents; audit log is
   developer/org_admin read-only.
5. **Run `supabase/migrations/0003_invites_clock.sql`** in the SQL Editor for
   worker invites, roles and clock in/out (see “Worker invites…” below).
   Until it is run, the app shows a hint on the Workers page and those
   features stay off; everything else keeps working.
6. AI: add the Workers AI binding named `AI`, and optionally `GROQ_API_KEY` /
   `GEMINI_API_KEY` encrypted env vars, to the Cloudflare Pages project
   (see “Forge AI” below). No cost on the free tiers.

### Free-tier notes
- 2 active projects, 500 MB database, 1 GB storage, 5 GB egress/month,
  50,000 monthly active auth users, 500k Edge Function invocations/month.
- Free projects pause after ~1 week of inactivity (restore from dashboard;
  data kept). No automatic backups — schedule your own `pg_dump` exports
  before putting real participant data in.
- Auth confirmation emails on free tier are rate-limited and come from
  Supabase's shared sender; fine for testing, add custom SMTP before real users.

## Worker invites, roles and clock in/out

Database: `supabase/migrations/0003_invites_clock.sql` (**run it in the
Supabase SQL Editor after 0001 + 0002**, then redeploy the frontend).
It adds `invitations` and `shift_clocks`, two security-definer RPCs
(`get_invitation`, `accept_invitation`), a worker shift-status policy, and
guard triggers so workers can only change their shift status / close their
own clock — never rewrite times or assignments. Anonymous access is revoked;
RLS decides everything else. Audit-log client inserts remain disallowed
(server-side `log_audit()`/triggers are a later migration), so invite/clock
actions do not write audit rows yet.

### Invite flow (no email is sent)
1. A **developer / org_admin / coordinator** opens **People → Workers →
   Invite worker**, enters the worker's email and role, and gets a copyable
   link: `https://forgesync-rebuild.pages.dev/?invite=TOKEN`
   (token = 32 random bytes, hex; generated in the browser, stored in
   `invitations`, expires after **14 days**, one pending invite per email
   per organisation).
2. Send the link yourself (text, email, Messenger — ForgeSync does not email
   it yet). Anyone holding the link can accept it once signed in, so send it
   privately and **revoke** it on the Workers page if it leaks.
3. The invitee opens the link. The token is stored in `localStorage` and
   stripped from the URL, so it survives sign-up + email confirmation.
   After sign-in they see an accept card (organisation, role, invited email,
   expiry — via `get_invitation`, minimal fields only) and tap **Accept
   invitation**. `accept_invitation` validates pending/not-expired, creates
   the membership with the invited role, marks the invite accepted, and the
   app switches to that organisation. Expired/revoked/already-accepted links
   fail with a clear message; accepting when already a member is safe and
   does not duplicate the membership. If they signed in with a different
   email than invited, the card warns but still allows accepting (the link
   is the credential).
4. Pending invites are listed on the Workers page with **Copy link** and
   **Revoke**.

### Roles
| Role | Can do |
|---|---|
| `developer` | Everything, including inviting other developers |
| `org_admin` | Everything in the org: invites, role changes, remove members, audit log |
| `coordinator` | Roster/participants/incidents write, invite workers, see who's clocked in, correct clocks |
| `support_worker` | My Shifts + clock in/out, view participants/roster, report incidents |
| `participant` / `family` | Narrow read access (dashboard, own shifts, notifications, hubs); tighten per-feature later |

Admins change roles and remove members on worker cards (confirm modal).
Guards: you cannot remove or re-role yourself, and the last
developer/org_admin cannot be removed or demoted. Membership reads were
widened in 0003 so every member can see the team list (needed to roster);
writes remain admin-only. Navigation hides Money/Admin/Developer sections
from support workers and most sections from participant/family roles —
RLS is the real enforcement, nav hiding is just tidiness.

### Clock in/out
- Assign shifts to real team members in the **Add shift** modal (Worker
  select; “Unassigned — needs cover” leaves it open). Shift lifecycle:
  `scheduled → in_progress` (clock in) `→ completed` (clock out), or
  `cancelled`.
- Workers use **Today → My Shifts** (also “My shift today” on the dashboard
  and clock buttons on their roster cards): **Clock in** with an optional
  note, elapsed timer while in, **Clock out** with an optional note. One
  open clock per worker per shift is enforced in the database; the UI also
  blocks clocking in to a second shift while one is open.
- Coordinators/admins see **Clocked in now** on the dashboard, roster and
  My Shifts, and can correct clock times in the database (timesheet fixes);
  workers can only close their own open clock.
- Clock records (`shift_clocks`) are the raw material for the Timesheets
  roadmap module (approval + SCHADS calculations + payroll export).
- Demo mode mirrors all of this locally: mock team/invites, a shift today
  assigned to Michael (Demo), and a teammate already clocked in. Demo
  invite links accept inside demo mode in the same browser session.


## Forge AI (free-provider fallback: Cloudflare → Groq → Gemini)

How it works:
- `public/_worker.js` is copied to `dist/_worker.js` by Vite (Cloudflare Pages
  advanced mode). It serves the static app and two same-origin endpoints:
  `POST /api/ai` (chat, returns `{ reply, model, provider }`) and
  `GET /api/ai/health`
  (`{ ok, aiConfigured, providers: { cloudflare, groq, gemini }, model, models }`
  — booleans only, never keys).
- **Fallback order:** 1) Cloudflare Workers AI (binding `env.AI`, no key),
  2) Groq free tier (`GROQ_API_KEY`), 3) Google Gemini free tier
  (`GEMINI_API_KEY`). Providers without a binding/key are skipped. Each
  configured provider is tried once per request with a ~20s timeout;
  429 / 5xx / timeout / network errors move to the next provider. If all
  fail: `502` with a friendly error listing providers tried. If none are
  configured: `503`, and the Forge AI page falls back to honest offline
  summaries (also what happens in local `npm run dev`/`preview`).
- Default models: Cloudflare `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
  (~6× cheaper alt: `@cf/meta/llama-3.1-8b-instruct-fp8-fast`), Groq
  `llama-3.3-70b-versatile`, Gemini `gemini-2.5-flash`. Override without a
  code change via env vars **`CF_AI_MODEL`**, **`GROQ_MODEL`**,
  **`GEMINI_MODEL`** (then redeploy). The Forge AI page shows which provider
  answered under each reply.
- System prompt: care-operations assistant (Australian English,
  NDIS/aged care/mental health/youth/family/security, never invent
  participant records, privacy warnings, escalate safety incidents to
  humans, 000 for immediate danger).
- **No API keys in the frontend or repo, ever.** Groq/Gemini keys exist only
  as encrypted Cloudflare Pages environment variables.
- Privacy: the frontend sends only the conversation plus an aggregate context
  line (organisation name/sector and counts of participants, upcoming shifts,
  shifts needing cover, open incidents). No participant names or details are
  sent. The page warns users not to paste identifying information.
- Abuse guards: same-origin only (no CORS headers), 32 KB body cap, max 20
  messages / 8,000 characters per request, 700 output tokens max,
  user/assistant roles only (no system-role injection).

Dashboard setup (one-time, after deploying a build that contains `_worker.js`):
1. **Cloudflare Workers AI (primary, no key):** Cloudflare dashboard →
   **Workers & Pages** → **forgesync-rebuild** → **Settings** → **Bindings**
   → **Add binding → Workers AI**, variable name exactly **`AI`**, save for
   **Production** (and Preview if wanted).
2. **Groq (fallback 1):** create a free account/key at
   https://console.groq.com (API Keys → Create API Key). Then Cloudflare →
   **forgesync-rebuild** → **Settings** → **Environment variables** → add
   **`GROQ_API_KEY`** = the key, tick **Encrypt**, for **Production** and
   **Preview**.
3. **Google Gemini (fallback 2):** create a free API key in Google AI Studio
   (https://aistudio.google.com → Get API key). Add it the same way as
   encrypted env var **`GEMINI_API_KEY`** (Production + Preview).
4. Redeploy (upload the new `dist` zip / create a new deployment) so the
   binding + env vars attach to the live worker.
5. Verify: open `https://forgesync-rebuild.pages.dev/api/ai/health` — expect
   `aiConfigured:true` and `providers` booleans matching what you set up.
   Then open Forge AI; the banner should read **Live AI · Cloudflare + Groq +
   Gemini free tiers** (only configured providers are named).

Free limits + terms caveat: Workers AI includes a daily free allocation
(10,000 Neurons/day at time of writing, resets 00:00 UTC) — roughly 80–120
typical chats/day on the 70B model, several hundred on the 8B. Groq and
Gemini free tiers have their own per-minute/per-day request and token caps.
Limits and terms change — check each provider's current pricing/terms before
relying on them, and never add a payment method if you want hard $0 (free
tiers fail closed rather than billing). **Privacy warning:** Google's Gemini
free tier may use submitted content to improve Google products (paid tiers
differ), and free tiers generally offer weaker data guarantees. That is why
Forge AI sends aggregate counts only. Do not paste identifying participant
information into any free-tier provider; for real participant data, move to a
paid tier or per-organisation bring-your-own-key with appropriate agreements.

Future — one AI for all Michael's apps: reuse this gateway pattern per app,
or graduate to the shared Supabase Edge Function in
`supabase/functions/ai-assistant` (provider-agnostic, per-app keys + rate
limits, keys as function secrets) when apps need to call AI from outside
Cloudflare. Per-organisation quotas + BYOK are the multi-tenancy scaling
path. Forge AI is not a substitute for clinical or legal advice; safety
incidents go to a human supervisor.

## Design (original look, but better)
Redesigned 2026-12-13 from `docs/ORIGINAL-DESIGN-SPEC.md` (inspection of ~45
screens of the original Base44 app). Keeps the identity — Inter, blue→cyan
gradients, floating rounded sidebar, colour-coded gradient hero per module,
pastel icon chips, blueprint-grid background — and fixes the original's flaws:
nav reordered by job (Today/People/Operations/Safety/Money/Hubs/AI/Admin/
Developer) with a working Ctrl-K command palette, WCAG-safe primary `#2563eb`,
one stat row per screen (no duplicated counts), privacy-safe participant/worker
cards (no phone/address/NDIS), inline form validation + toasts instead of
silent failures, proper token-based dark mode, responsive layout with mobile
hamburger, and a clearly badged DEMO mode with rich fake data that never mixes
with live data. Wave 1 (2026-12-13) removed placeholder pages entirely: all
144 pages in `docs/PAGE-INVENTORY.md` plus 13 extras (157 total) are real
navigable screens via a data-driven registry (`src/pages/registry.ts`) +
rich generic renderer (`src/pages/GenericPage.tsx`), grouped collapsible
sidebar, Ctrl-K search across pages and records, participant/worker/incident
detail pages with tabs, dashboard setup checklist/charts/alerts/announcements/
activity, roster cover pool + filters + overlap warnings + shift drawer.
Demo mode uses the coherent ecosystem dataset in `src/data/ecosystem.ts`
(24 participants, 16 workers, ~90 shifts over 4 weeks, incidents with
timelines/follow-ups, credentials, tasks, leave, training, funding,
agreements, invoices, documents, messages, policies, properties, fleet,
medications, goals, risks). Live mode uses real DB rows for core modules and
clearly-labelled demo-detail previews elsewhere until each table lands.
Icons: Lucide (`lucide-react`, free/ISC). Font: Inter via Google Fonts with
system-stack fallback.

## Project structure
- `src/App.tsx` — app shell (gradient header, floating sidebar, Ctrl-K palette, dark mode), auth screens, organisation bootstrap, live + demo pages, modals/toasts
- `src/index.css` — design tokens (light/dark), card/button/badge/hero/nav styles
- `src/data/mock.ts` — base demo orgs/notifications/invites/clocks (fake names only)
- `src/data/ecosystem.ts` — Wave 1 rich demo ecosystem dataset
- `src/pages/registry.ts` — all 157 pages (144 inventory + 13 extras), groups, roles, datasets
- `src/pages/GenericPage.tsx` — data-driven rich page renderer (list/board/chart/dashboard/hub/settings/centre/chat/detail/table)
- `src/components/widgets.tsx` — tabs, charts, timeline, checklist, drawer, severity matrix, etc.
- `src/lib/supabase.ts` — client, mock-mode detection
- `supabase/migrations/0001_init.sql` — schema + RLS (applied)
- `supabase/migrations/0002_bootstrap_policies.sql` — profile/org/membership insert policies (**run in SQL Editor — see setup above**)
- `supabase/migrations/0003_invites_clock.sql` — invitations + shift_clocks + accept/get invitation RPCs + worker status/clock guards (**run in SQL Editor after 0002**)
- `supabase/migrations/0004_ecosystem_core.sql` — participant_goals, credentials, tasks, leave_requests, announcements, activity_events, incident_follow_ups + RLS + log_audit()/log_activity() + audit triggers (**run in SQL Editor after 0003, then expose the 7 new tables in Supabase Integrations → Data API settings**)
- `supabase/functions/ai-assistant/index.ts` — shared AI API layer
- `docs/` — inventory, architecture, roadmap

## Care Command expansion (19 Dec 2026)
168 pages. New working modules: Roster Optimiser (explainable matching + SCHADS/
fatigue flags), NDIS Claims Centre (validation + bulk-claim CSV + funding
forecast), Payroll Export Centre (Employment Hero/KeyPay/Xero/MYOB CSVs),
Behaviour Support Centre (reportable-incident triage), Medication eMAR,
CRM/Referrals, Recruitment and Quality pipelines, Offline Worker Mode
(installable PWA + offline queue), Accessibility Centre, Integrations Centre.
Logic lives in `src/lib/careEngine.ts`; UI in `src/pages/CareCommand.tsx`.
Apply `supabase/migrations/0005_ecosystem_expansion.sql` in the Supabase SQL
Editor to add the expansion tables and tightened participant/shift RLS.
Full audit: `docs/COMPLETE-AUDIT-2026-12-19.md`. Demo data is always badged;
SCHADS/NDIS figures are indicative flags for human review, not advice.

## Improvement pass + owner-approved access (19 Dec 2026)
Care Command is now wired to Supabase (`src/lib/careStore.ts`): live shifts
drive the Roster Optimiser, Claims and Payroll centres; validated claim
drafts, medication outcomes, behaviour triage notes, pipeline stage moves and
payroll approvals save to the 0005 tables when present, with a clear
"migration pending — demo detail" badge otherwise. Generic pages gained bulk
select + CSV export; the app is code-split (GenericPage/CareCommand lazy,
vendor chunks), has a mobile bottom nav, mark-all-read notifications,
actionable onboarding checklist, and high-contrast accessibility that
re-applies on load. Apply migrations **0005 → 0006 → 0007 → 0008** in order.

**Access model:** an account is not access. Owners invite people (role
pre-assigned, email-bound links) or approve access requests and assign the
role; new organisations are platform-owner approved; suspended members see
nothing. Each role (developer, org_admin, coordinator, support_worker,
participant, family) gets a different dashboard, menu and data scope —
participant/family are default-deny. Demo mode includes a sidebar role
preview. Full detail: `docs/ACCESS-ROLES-TENANCY.md`.
