# ForgeSync modernisation — 23 December 2026

Owner direction (Michael, 2026-12-23): *"i only want to have one place to
create the organisation which is organisation management also can we
modernise the app and restructure and organnise the app"*

Committed locally only — parent agent pushes to GitHub, Cloudflare deploys,
then live-retests. No database/schema/RLS/auth changes, no migrations, no
real records created.

## 1. One place to create an organisation: Organisation Management

- **Organisation Management** (Administration group, bespoke
  `OrganisationsPage`) is the sole creation entry point. Its hero CTA is the
  only `setModal('org')` call site in the codebase (grep-proven, smoke
  script asserts it and that it sits inside `OrganisationsPage`).
- **Organisation Selector** is now a bespoke switch/manage page
  (`organisation-selector`): lists your organisations with your role,
  switches between them, and links admins to Organisation Management. It
  has no create button and no generic device-only create modal. Its role
  list is now explicit `COORD` (developer/org_admin/coordinator) — the
  same effective audience as before (support workers and family were
  already default-denied).
- **Generic pages can never create organisations**: the `organisations`
  dataset in `src/lib/pageExpansion.ts` now carries `canCreate: false`
  (propagated through `expansionFor`, cannot be patched back on), its
  `createLabel` is "Organisation details", and `GenericPage` suppresses
  create for the organisations dataset everywhere — Selector, Employers,
  hub/admin/settings pages, expansion panels under bespoke pages, and
  form-kind pages (`formBlocked`).
- **No-organisation screen**: the platform owner no longer gets a direct
  create form there — one button, "Open Organisation Management". The
  owner can always reach Organisation Management even with zero
  memberships (`roleAllowed` bypass for that page only, direct-nav guard
  bypass, render exception, and a menu containing just that page).
  Non-owners keep the request flow, relabelled "Request a new
  organisation" / "Request organisation approval" with copy stating it is
  a request, not a creation. Approvals still happen in Organisation
  Management's queue (Workers page pending queue unchanged).
- **Demo mode**: creation only via Organisation Management too (same CTA,
  same modal; demo orgs still labelled DEMO DATA).
- Onboarding Wizard copy now states new organisations are created only in
  Organisation Management; the wizard configures an existing one.
- Proof: `node scripts/smoke-modernisation.mjs` — single `setModal('org')`,
  no `createLabel: 'Create organisation'`, "Create organisation" text only
  in `src/App.tsx` (Organisation Management CTA + modal title/button), no
  "Create organisation directly" button anywhere.

## 2. Information architecture: 13 groups → 11, job-ordered

Page ids unchanged (verified set-equal against HEAD), so deep links,
search, bespoke aliases and the support-worker allowlist keep working.
Role lists unchanged except Organisation Selector (above). Support-worker
and family default-deny preserved exactly.

| Before (13) | Pages | After (11) | Pages |
|---|---:|---|---:|
| Dashboards | 11 | Home (incl. Account & Security, Accessibility) | 13 |
| Today | 17 | Today | 17 |
| People | 24 | People (+ Family Portal) | 25 |
| Operations | 16 | Operations (+ 5 sector hubs, Ultimate Elite, Offline Sync Queue) | 23 |
| Safety & Compliance | 22 | Safety & Compliance | 22 |
| Money | 14 | Money & Funding | 14 |
| Training | 12 | Learning & Training | 12 |
| Hubs | 11 | — dissolved into People / Operations / Administration | 0 |
| AI | 7 | Forge AI | 7 |
| Comms & Documents | 11 | Communication & Documents | 11 |
| Admin | 17 | Administration (+ System, hub/sector management) | 23 |
| Developer | 14 | Developer Tools | 13 |
| System | 4 | — merged into Administration / Home / Operations | 0 |
| **Total** | **180** | **Total** | **180** |

Label clarifications (ids unchanged): Participant Detail → Participant
Record, Worker Detail → Worker Record, Settings → My Settings, Admin
Settings → Organisation Settings, Messaging Hub → Broadcast Messaging,
Training → Training Home. Group-keyed workflow/insight maps in
`ExpansionPanel` and `pageExpansion` renamed and de-duplicated; expansion
panel group checks updated. Old group names grep to zero as group values
(remaining hits are unrelated words like actor "System").

Role nav counts (smoke script, mirrors `roleAllowed`): developer 180,
org_admin 180, coordinator 140, support_worker 50 (allowlist; no
Administration, no Developer Tools, Money & Funding only My Timesheets +
Mileage & Expenses), family 10, participant 10.

## 3. App shell modernisation

- Sidebar: Pinned (★ toggle on every nav row, persisted on device) and
  Recent (last 4 visited, excluding pinned/current) sections above the
  groups; 44px nav rows; `aria-current` on the active page; group counts
  kept; production naming ("CARE OPERATIONS", "180 pages · organised by
  job") — "REBUILD" and "Wave 1 ecosystem" removed everywhere including
  the HTML title and footer.
- Header: breadcrumb `Group › Page · Sector` under the organisation
  name, so context survives deep navigation; search palette, notifications,
  theme and account controls unchanged in behaviour.
- Mobile: existing thumb-friendly bottom nav kept, safe-area inset added;
  sidebar scrim/drawer unchanged; closed overlays forced out of paint.
- Design system (`src/index.css`): tokens for colour, radius, shadow and
  spacing; consistent 44px buttons/inputs; visible focus rings; dark-mode
  badge parity; reduced-motion respected; blue/cyan identity kept.

## 4. Code organisation

- `src/components/ui.tsx` (new): LogoMark, Hero, Kpi, Badge, Modal, Field,
  Empty, Toasts, HEROES and tone helpers extracted from App.tsx
  (4,006 → ~3,890 lines). Presentational only.
- `src/lib/navigation.ts` (new): support-worker menu grouping, core-page
  labels/breadcrumb map, pinned/recent device storage. No access
  decisions — those stay in App.tsx + `lib/supportAccess.ts`.
- Lazy loading untouched; bundle splitting preserved (see build output).

## 5. Verification

- `npm run build` green (tsc + vite). Main chunk `index` 595.5 kB
  (gzip 169.2 kB) — pre-existing >500 kB warning, unchanged in nature;
  GenericPage 201.2 kB, supabase 232.0 kB, CSS 61.6 kB (gzip 12.8 kB).
  Lazy chunks intact (GenericPage, FormLibrary, UltimateElite, AddAll,
  CareCommand, FirstAid, MedicationReference, Billing, ExpansionPanel).
- `node scripts/smoke-modernisation.mjs` — all checks pass (180 pages,
  unique ids/labels, groups, role counts, single-create assertions).
- `vite preview` served the shell: HTTP 200, title "ForgeSync — Care
  Operations". No headless browser is installed in this environment, so
  no screenshots were taken; visual/phone-fluidity checks are NOT proven
  here and need the live retest on a real phone.

## 6. Known remaining issues / untested

- Live behaviour untested until deploy: owner sign-in, Organisation
  Management create modal, Selector switch, pinned/recent persistence,
  breadcrumb, mobile bottom nav + drawer, dark mode, demo mode create.
- Main bundle still >500 kB (App.tsx monolith); further extraction
  (shell component, page components) is future work, deliberately not
  rushed inside this change.
- Data API exposure (17/69 tables) untouched — separate parent task.
- Transient "No organisation · Member" sidebar flash after sign-in
  (pre-existing) not addressed here.

## 7. Live retest steps for the parent

1. Push, wait for Cloudflare deploy, hard-refresh forgesync.pages.dev.
2. Sign in as aylett1706@gmail.com: sidebar shows 11 groups
   (Home…Developer Tools), breadcrumb reads e.g.
   "Administration › Organisation Management", no REBUILD/Wave 1 text.
3. Administration → Organisation Management: "Create organisation" CTA
   opens the modal ("Created directly — you are the platform owner").
   Do not submit unless a further test org is wanted.
4. Administration → Organisation Selector: BroCare + ForgeSync Test
   Organisation listed with roles, Switch works, NO create button;
   "Open Organisation Management" link present.
5. Search palette for "create organisation" / check Employers and a hub
   page: no create-organisation button anywhere else.
6. Pin a page with ★, navigate away and back: Pinned + Recent sections
   appear; unpin works. Reload: pins persist.
7. Phone width: bottom nav thumb-reachable, drawer opens/closes cleanly,
   no overlap/clipping, modal full-screen with sticky actions; dark mode
   toggle: no white-on-white.
8. Demo mode: create organisation only from Organisation Management;
   Selector in demo has no create.
