# ForgeSync complete audit — 19 December 2026

Scope: original `forgesync.base44.app` (read-only inventory/audits 13–17 Dec 2026;
Base44 untouched in this run, credits exhausted until 1 Jan 2027) vs the free-stack
rebuild in this repo (React/Vite/TypeScript/Tailwind + Supabase + Cloudflare Pages).

## Original (Base44) — what had to be recreated
- ~130–145 pages, ~150–163 entities, 48 backend functions, 2 AI agents.
- Sectors: disability/NDIS, aged & home care, mental health, youth, family, security.
- Roles: developer, org admin, coordinator, support worker, participant, family.
- Modules: dashboards per role, rostering/cover/swaps/clock/timesheets/payroll,
  participants, incidents/analytics, compliance, audit logs, notifications,
  messages, Forge AI, training suite, medication, case management, NDIS plans,
  funding, billing/invoicing/agreements, risk, restrictive practices, emergency
  plans, duress, fleet/property/maintenance, security patrol, sector hubs,
  developer command centre (roles matrix, analytics, feature flags, API explorer).
- Critical original flaws deliberately NOT recreated: hard-coded AI key in the
  browser bundle; participant records readable/writable by any same-org role
  incl. family/maintenance; global admin cross-org access; backend functions
  without auth checks; debug/export functions abusable by any member.

## Rebuild before this run
- 157 navigable pages in 13 groups; 15 bespoke screens (dashboard, my shifts,
  notifications, participants, workers, roster, incidents, organisations, hubs,
  AI, design, API, participant/worker/incident detail); rest rendered by a
  data-driven GenericPage over 25 demo datasets.
- Real Supabase wiring: auth, organisations, memberships/invites, participants,
  shifts, incidents, notifications, audit, clock in/out (migrations 0001–0004,
  17 tables). Demo mode clearly badged; demo data never mixed into a live org.
- Forge AI gateway: same-origin `/api/ai`, Cloudflare Workers AI → Groq → Gemini,
  keys only as encrypted Pages env vars, aggregate-only context, knowledge brain.
- Gaps found: no PWA/offline; generic pages mostly read-only; no claims/payroll
  export; no explainable roster matching or SCHADS flags; eMAR/behaviour/CRM/
  recruitment/quality were descriptive pages, not working tools; participants/
  shifts RLS read was any-member (family/participant too broad); no accessibility
  settings; integrations were copy, not a centre; bundle 873 kB (code-split later).

## Added in this run (19 Dec 2026)
Pages 157 → 168. New working Care Command modules (`src/pages/CareCommand.tsx`)
powered by a pure logic engine (`src/lib/careEngine.ts`):
1. **Roster Optimiser** — explainable worker matching (hard credential/clash
   blocks, familiarity, load), SCHADS/fatigue flags (overlap, <8h turnaround,
   long stretch, short engagement, >38h), indicative shift costing.
2. **NDIS Claims Centre** — claim-line validation (duplicates, price cap, dates,
   hours, support-item format), bulk-claim CSV download, funding runway forecast.
3. **Payroll Export Centre** — indicative penalty interpretation, CSV exports
   formatted for Employment Hero / KeyPay / Xero / MYOB.
4. **Behaviour Support Centre** — reportable-incident triage, restrictive
   practice authorisation/reduction tracking.
5. **Medication eMAR** — round sign-off persisted on device, missed/refused
   workflow, low-stock alerts. Demo charts only; never prescribes.
6. **CRM & Referrals, Recruitment Pipeline, Quality & Safeguarding** — working
   stage boards (advance stages; demo data labelled).
7. **Offline Worker Mode** — installable PWA (manifest + service worker, app
   shell cached, API/auth never cached), offline action queue with sync status.
8. **Accessibility Centre** — text scaling + reduced motion persisted and
   applied pre-paint, visible focus, 44px touch targets, Easy Read/consent copy.
9. **Integrations Centre** — Xero/MYOB, payroll, NDIA myplace/PACE, Services
   Australia, e-sign, SMS/email, M365/Google, open API/webhooks (placeholders
   labelled; nothing connects or sends without admin action).
10. **Supabase migration 0005** — 14 new tables (participant_access, referrals,
    service_agreements, funding_plans, claims, invoices, behaviour support
    plans, restrictive practices, medication charts/administrations, recruitment,
    complaints, consent records, form submissions) with organisation-scoped RLS;
    participants/shifts reads tightened: staff roles + per-participant consent
    grants only. No cross-org admin anywhere.

## Verified vs demo/unverified
- Verified: TypeScript + Vite production build green; PWA assets in `dist`;
  no secrets/hard-coded keys in frontend (grep); demo data badged on new pages;
  CSV downloads generated client-side; offline queue persists in localStorage.
- Demo/local only: Care Command boards and eMAR operate on labelled demo data /
  device storage until migration 0005 is applied and pages are wired to live
  tables. Generic pages remain largely read-only previews.
- Unverified: live Supabase RLS behaviour of 0005 (not applied — needs Michael
  to run it in the SQL Editor or grant access); first-user live path (sign-up →
  create org → invite → shift → clock) still needs Michael's account test;
  SCHADS/NDIS figures are indicative flags, not payroll/claiming advice;
  direct NDIA PACE/API claiming requires NDIA approval — CSV path provided.

## Market position (research 19 Dec 2026)
Competitors (ShiftCare, Splose, Lumary, Brevity, CareMaster, Visualcare, MYP,
FlowLogic, AlayaCare, Deputy) gate SCHADS tools, direct claims, family portal,
care plans and eMAR behind premium tiers/add-ons. ForgeSync's wedge: SCHADS-aware
rostering + hard compliance blocks + funding checks + offline worker app + eMAR/
incidents/restrictive practices + family portal + bulk claiming + explainable AI,
in one base product on a free stack. Next: apply 0005, wire Care Command to live
tables, code-split bundle, Support at Home/CHSP claiming, ISO 27001 pathway.
