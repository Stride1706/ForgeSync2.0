# Tenant isolation, organisation details, dedupe, Code Studio, Layout Builder, depth pass — 2026-12-23

Michael's directions: each org has its own info/data with no cross-contamination;
more information areas/features app-wide + restructure; more organisation
details, filled-in components; remove duplications; Code Studio full control;
add/remove/move components; deeply expand all areas in detail.

Result: **179 pages** (180 → +6 new information areas → −8 duplicates merged →
+1 Code Studio), 11 groups. Role nav: developer/org_admin 179, coordinator 140,
support_worker 49, family 10, participant 10. Build green; both smoke scripts pass.
Not pushed/deployed; migration 0015 not applied (parent does both).

## A. Isolation audit (path → scope mechanism → verdict)

| Path | Mechanism | Verdict |
|---|---|---|
| App loads participants/members/shifts/incidents/audit/clocks/invites | `.eq('organisation_id', currentOrg.id)` + memos re-filtered by current org | Fixed: stale previous-org rows can no longer render after switch |
| Notifications | user_id + organisation filter (null-org allowed) | Fixed |
| `livePageData.fetchLiveRows` | org-scoped (organisations by id) | OK |
| `livePageData.insertLiveRow` | **Was:** trusted caller org. **Now:** requires orgId, refuses mismatch, stamps selected org, refuses generic organisations creation | Fixed |
| `livePageData.updateLiveRow` | **Was:** by id only, patch could move row between orgs. **Now:** strips id/organisation_id, scopes id+organisation_id, refuses unscoped | Fixed |
| `careStore` fetch/updateStage/insertRecord | org-scoped; updateStage strips id/org, requires orgId; insertRecord requires organisation_id | Fixed |
| AddAll liveInsert | **Was:** `{organisation_id: ctx.orgId, ...row}` (row could override). **Now:** `{...row, organisation_id: ctx.orgId}` | Fixed |
| AddAll Customisation Studio | **Was:** upserted whole settings (would clobber profile). **Now:** read-merge-upsert | Fixed |
| App writes (membership, invite, shift, incident, clock, notifications) | **Were:** several by id only. **Now:** org- or user-scoped | Fixed |
| Org switch | `resetOrgScopedState()`: selections, searches, palette, drawer, modal, preview, liveEco, live arrays, AI chat cleared; loadOrgData discards stale-org responses | Fixed |
| Sign-out | `clearOrgScopedDeviceData()`: page/expansion/addall/forms/offline/eMAR/org-profile/integration/ultimate/custom-code/layout caches + fs-org/fs-invite removed; theme/pinned/recent/accessibility kept | Fixed |
| GenericPage / ExpansionPanel / pageStore / FormLibrary / AddAll stores | Keys include orgId (+demo/live, +user where relevant); live fetch org-scoped; support-worker row scoping | OK, org-context banner added |
| CareCommand queues/eMAR | person scope = org:user | OK |
| Integrations checklist | **Was:** global key. **Now:** `fs-integration-checklist:<orgId>` | Fixed |
| UltimateElite backup export/restore | **Was:** all `fs-` keys (other orgs' device data in a backup labelled for one org). **Now:** only current-org keys + global prefs, both directions | Fixed |
| Exports | Filename now includes organisation name; rows already org-scoped | Fixed |
| AI context | Aggregates only (counts, org name/sector), no participant names; chat cleared on org switch | OK |
| Billing | organisation_id from ctx on every call | OK |
| Search palette | Entities derive from org-filtered state; cleared on switch | OK |
| Service worker | Shell/assets only; never `/api/` or Supabase; push de-identified, same-origin clicks only | OK |
| Demo vs live | Demo org profiles/code/layouts device-keyed per org, labelled; Live Dream separate | OK |
| access_requests load | Relies on RLS (owner/admin policies); documented, no client widening | Noted |
| Storage uploads | 0009 path-segment org policies (participant-documents private; org-branding public — logos only) | OK, caveat in 0015 §7 |

Grep evidence: `scripts/smoke-isolation.mjs` asserts every `src/lib` update/delete/
upsert is org/user-scoped and every insert enforces organisation_id — all scoped.

### Migration 0015 (`supabase/migrations/0015_tenant_isolation.sql`, NOT applied)
Live audit input (2026-12-23): 68 tables, RLS on all; 67 with policies, only
`stripe_webhook_events` none (intended); anon held DML grants on 17 tables +
REFERENCES/TRIGGER/TRUNCATE on 17 more — RLS was the only gate.
0015 (idempotent, no seeds/deletes): RLS on every public table (dynamic loop);
revoke ALL anon/PUBLIC on tables, views, sequences and functions (no pre-auth
exception — all app RPCs are authenticated-only, invites accepted after sign-in;
execute re-granted to authenticated so RLS helpers/RPCs keep working);
authenticated loses TRUNCATE/REFERENCES/TRIGGER; `stripe_webhook_events`
service-role only (policies dropped, grants revoked); audit/activity/billing/AI
usage tables client-read-only; safety-net member policies ONLY where a table has
zero policies, with a deny-list (participants, participant_access, memberships…)
so assigned-only support-worker access can never be widened by permissive-policy
OR-ing; grants reset to exactly policy-gated commands; `prevent_organisation_change`
trigger on every organisation_id table (access_requests null→approved-org once);
composite unique (id, organisation_id) anchors; verification queries §8.
Apply: Supabase SQL Editor (project forgesync-rebuild / qkiecitmzdwyxtjfkerh),
paste whole file, run, then run §8 queries (expect: 0 tables without RLS; only
stripe_webhook_events policy-less; 0 safety-net policies; 0 anon/PUBLIC privileges;
64 immutability triggers; mismatch counts 0).

### Data API exposure needed (parent exposes ONLY these after 0015)
Currently 17/69 tables, 3/44 functions, auto-expose OFF. Expose:
- **Org profile / Code Studio / Layout save:** `organisation_settings`, `organisations`
- **Core app:** `memberships`, `profiles`, `participants`, `shifts`, `incidents`,
  `notifications`, `audit_log`, `invitations`, `shift_clocks`, `access_requests`
- **Generic live pages:** `activity_events`, `announcements`, `behaviour_support_plans`,
  `claims`, `complaints`, `consent_records`, `credentials`, `custom_forms`,
  `document_templates`, `documents`, `emergency_plans`, `expense_claims`,
  `first_aid_assets`, `funding_plans`, `invoices`, `leave_requests`, `locations`,
  `medication_charts`, `medication_administrations`, `organisation_onboarding`,
  `organisation_subscriptions`, `participant_goals`, `payroll_approvals`, `policies`,
  `progress_notes`, `recruitment_candidates`, `referrals`, `restrictive_practices`,
  `service_agreements`, `tasks`, `training_courses`, `worker_messages`, `form_submissions`
- **Functions:** `create_organisation`, `request_organisation`, `request_access`,
  `decide_access_request`, `get_invitation`, `accept_invitation`, `log_audit`
- Never expose: `stripe_webhook_events` (service-role only).

## B. Organisation details (field map)
Shared components `src/components/organisation.tsx` (OrgSummaryCard,
OrgDetailSections, OrgProfileForm, completeness) used by Management, Selector,
Profile and Settings — one form, no divergence.
- `organisations` table: name, sector, status (+ slug, created_at shown).
- `organisation_settings.settings.profile` (merge, preserves customisation/
  customCode/layout): legal/trading name, ABN (ATO checksum validated), contact
  email/phone/website, street/suburb/state/postcode, brand colour, logo text,
  terminology, timezone (default Australia/Hobart), currency AUD, roster/payroll/
  claiming defaults, NDIS provider number, registration groups, insurance
  provider/policy/expiry, policy review date, services, sites summary, modules.
- Management: cards + detail (snapshot, counts, members/roles, invites, billing
  plan, recent audit, completeness meter with missing items) + edit form.
- Create modal (still only in Management): + ABN, contact, suburb/state, services;
  profile saved after RPC; partial failure reported, org not silently rolled back.
- Selector: enriched cards (sector/role/status/counts/completeness), no create.
- New Administration order: Management → Selector → Profile → Settings →
  Customisation Studio → My Settings → Roles → Access Matrix → Access Reviews → …
- Demo: same UI, `fs-org-profile:<orgId>`, labelled demo/device. Live save errors
  honestly if organisation_settings is not Data-API-exposed yet.

## C. New information areas (+6, then dedupe −8, Code Studio +1 = 179)
Added: Organisation Profile (Administration, bespoke), Asset & Equipment Register,
External Providers & Contacts, Services Catalogue, Grants & Contracts, and
Sites & Locations — the last was then merged into Sites, Properties & Locations
(same live `locations` table; two lenses on one table was duplication).
Skipped as duplicates: Compliance Register (existing Compliance page renamed to
Compliance Register), Quality & Safeguarding (exists), Organisation Snapshot
(dashboards + profile cover it). Assets/providers/services/grants are labelled
device/demo until org-scoped tables are migrated; sites/properties live on
`locations` (coordinator insert may be RLS-rejected — locations_write_admin;
same pre-existing behaviour, decision for parent).
Dashboard gained an organisation snapshot strip (workforce, quality, compliance
due, completeness); GenericPage gained an org-context banner; detail/related/
history/attachments/export/print already existed and were kept.

## Dedupe (Michael: "remove duplications of features")
Merged/removed (8), each aliasing old ids via `PAGE_ALIASES` in registry.ts,
resolved in `go()`; smoke asserts targets exist and removed ids are unreferenced
outside the alias map. No merge widens role access:
IntegrationsHub→IntegrationsCentre, SecurityAuditLogs→AuditLogs,
ShiftSwaps→AvailabilitySwaps, MyForgeAI→ForgeAI, AgentChat→ForgeAI (all three
were the same bespoke AI screen), SitesLocations→PropertyManagement (renamed
Sites, Properties & Locations, site fields merged into properties dataset),
ParticipantProfile→Participants, WorkerProfile→Workers (generic lists duplicating
bespoke lists; bespoke Participant/Worker Record detail pages kept).
Kept-but-clarified (different jobs/roles, labels/blurbs now say so):
Messages vs Broadcast Messaging; Report Catalogue vs Reporting & Analytics vs
Advanced Reports vs Printable Plans & Reports; Family Portal vs Family Portal
Admin vs My Family; Access Matrix vs Access Reviews; Notifications vs Shift &
Credential Alerts; My & Team Tasks vs Task Command Centre; Photos & Documents vs
Secure Documents; Compliance Register vs Compliance Dashboard vs Security
Compliance Centre; Workers vs Staff Directory; Home (my day, selected org only —
blurb fixed from "across every organisation") vs role dashboards; training
sub-pages; Organisation Management/Profile/Settings/Customisation/Code Studio.
Intentionally in two places: First Aid Hub (support portal + training area —
frontline access), Forge AI entry points in nav/dashboard quick actions.

## D. Code Studio (Developer Tools, Org Admin/platform owner only)
Plain steps: Developer Tools → Code Studio → pick a tab → write/paste code or
insert a template → Save & apply. It applies to the selected organisation only.
Tabs: Custom CSS (live `<style id="fs-custom-css">`, removed on switch/sign-out),
HTML banner/footer (sanitised: no script/event handlers/javascript: URLs),
Custom JS (sandboxed iframe, `sandbox="allow-scripts"`, no same-origin; bridge
`window.FORGE` = orgName/sector/role/theme/navigate/toast), App Config JSON
(validated: maintenance, announcement, featureFlags, modules, terminology,
navLabels, hidePages, dashboardWidgets, landingPageByRole; unknown keys rejected,
shell falls back to defaults), Custom Pages (title/group/icon/roles/HTML/CSS/JS,
appear in nav for chosen roles, sandboxed, org-scoped), Full Control (status,
/api/status, permission matrix + Customisation links, GitHub/VS Code guidance,
export/import bundle, reset-to-defaults). Editor: line numbers, Tab handling,
find with match count, word-wrap toggle, Format JSON, unsaved guard, save/revert,
version history (last 10, restore), copy, templates (rebrand, bigger text, hide
pages, print, announcement, widget, terminology, page starter).
Storage: `organisation_settings.settings.customCode` merged; demo device-only
labelled. Audit: `log_audit` RPC on save (best-effort). Escape hatch:
`?safe-mode=1` disables all custom code + layouts for that visit.
**Trusted main-thread JS: deliberately NOT shipped.** Sandboxed-only this pass;
trusted mode is a follow-up decision for Michael (it would run with full app
session access — too risky to ship silently in a care-data app).
CSP: no `_headers`/CSP exists in public/ or functions, so style injection and
iframe srcdoc are not blocked; nothing changed. If CSP is added later it must
allow `style-src 'unsafe-inline'` and `frame-src 'self' data:`/srcdoc.

## E. Layout Builder (add / remove / move components)
Plain steps: open Dashboard, Organisation Management or Organisation Selector →
**Customise layout** → tap library components to add; ↑↓ or drag to move;
Remove hides (Restore in edit mode), Duplicate, Half/Full width → choose
Organisation default (admins, per role) or My personal layout → Save layout.
Reset to default always available; hiding never deletes data; safe mode shows
the default layout. Library (17): stat cards (participants/workers/shifts/
incidents/compliance/funding-labelled), lists (incidents/shifts/announcements/
tasks), chart, quick actions, rich text, custom HTML/JS widget (sandboxed),
page shortcuts, org snapshot, completeness meter. Role-aware: widgets a role
cannot access never render (support worker cannot gain admin widgets).
Storage: `organisation_settings.settings.layout[pageKey][role]` merged;
personal override device-local labelled; audit-logged saves. Nav hide/label
control is the same mechanism as Code Studio config (hidePages/navLabels) —
UI here via config, JSON there; device pin/unpin unchanged. GenericPage section
reordering not done this pass (dashboard/Home/Org Management/Selector are fully
component-controlled, per brief minimum).

## F. Depth pass (every area, systematic)
Audit: 30 datasets already carried 8–17 domain fields, 5–7 workflow stages,
5–10 checklist items, 4–7 insights; GenericPage already had filters/search/sort,
bulk actions, detail+related+history+attachments, export/print, empty states.
Thin spots were cross-cutting accountability, not per-page fields. Added via
shared config (`expansionFor`): every page now also has accountable owner,
review/due date, next action, evidence link, sector context (disability/aged/
mental health/youth/family/security — no NDIS-only hard-coding) and notes fields,
plus a per-group depth checklist (People consent/contacts; Operations fatigue/
award indicative; Safety incident→follow-up→corrective→close; Money plan/
utilisation/claim matching; Training matrix/expiry; Comms versions/acknowledgement;
Forge AI org/role context; Admin roles/audit; Dev versioned/reversible; Today
shift→clock→timesheet→approval). Before/after per group: all groups gain the
6 depth fields + group checklist on every generic page; bespoke domain screens
(participant/worker records, roster, incidents, eMAR, claims, compliance,
training, documents, AI, admin, dev) were already the deep single implementation
and were deepened by dedupe rather than duplicated.
Remaining for follow-up (not claimed): live tables for assets/providers/services/
grants; GenericPage section reordering; dashboard widget-order/landing-page
config application; funding live totals; trusted JS decision.

## Verification
- `npm run build` green. `node scripts/smoke-modernisation.mjs` ALL PASS
  (179 pages, unique ids/labels, role counts, single create-org, 8 dedupe aliases).
- `node scripts/smoke-isolation.mjs` ALL PASS (unscoped writes none in src/lib,
  org-keyed stores, migration 0015 coverage, Code Studio gating/sandbox/safe-mode,
  Layout Builder gating/library/safe-mode, depth fields).
- Untested: live two-org proof, migration application, Data API exposure, deploy,
  phone visual/fluidity — parent/Michael steps.

## Exact live-retest steps (parent)
1. Apply migration 0015; run §8 verification queries.
2. Expose only the Data API tables/functions listed above.
3. Push/deploy; hard-refresh forgesync.pages.dev as aylett1706@gmail.com.
4. BroCare: Organisation Management shows detail + completeness; edit ABN/contact,
   save, reload — persists. Switch to ForgeSync Test Organisation — profile blank/
   separate, no BroCare participants/members/code/layout. Switch back — intact.
5. Create-organisation modal still only in Management (Selector/palette/generic
   pages have none); do not submit unless Michael approves a test org.
6. Code Studio (Developer Tools): add CSS rebrand + announcement, save — applies
   in BroCare only; switch org — gone; `?safe-mode=1` — disabled. Add a custom
   page for org_admin — appears in nav; support-worker preview cannot see
   Code Studio or admin widgets.
7. Layout: Customise layout on Dashboard — add/move/hide/resize, save org
   default, reload persists; other org unchanged; reset works.
8. Dedupe: nav has no Integrations Hub/Security Audit Logs/Shift Swaps/My Forge
   AI/Agent Chat/Sites & Locations/Participant Profile/Worker Profile; old pinned
   ids resolve to canonical pages.
9. Phone check by Michael (bottom nav, Code Studio editor, layout edit buttons).

## G. Appearance — colours, section symbols, logo & photos (2026-12-23, later)

Michael: "can we have the option to change the colour and add some symbols in
the sub sections/tabs also i want to add in picture, logo uploading and
saving and customising" (with phone screenshot of the sidebar groups).

### Where Michael changes things (plain steps)
- **Organisation colours / symbols / logo:** Organisation Settings (or
  Organisation Profile, or Customisation Studio → Appearance tab) →
  Appearance panel. Pick a theme preset (Forge blue, Teal, Purple, Charcoal,
  Forest, Burgundy, Sunset, Light) or custom colours with picker + hex for
  sidebar top/bottom, header left/right and accent. Changes preview live on
  the real sidebar/header; **Save appearance** keeps them for everyone in
  that organisation. Contrast warning shows if white text would be hard to
  read; sidebar/header text auto-switches light/dark.
- **Section symbols:** same panel → Section symbols. Every menu section now
  has a symbol by default (Home 🏠-style lucide set: Home, Today, People,
  Operations, Safety & Compliance, Money & Funding, Learning & Training,
  Communication & Documents, Forge AI, Administration, Developer Tools, plus
  support-worker groups and Pinned/Recent). Tap a section, choose an icon or
  emoji. Page icons inside sections stay as designed (noted in UI). Tabs in
  Customisation Studio, Code Studio, participant and worker records also
  carry icons now.
- **Logo:** same panel → Organisation logo → Upload picture (or drag & drop).
  Shape (rounded/square/circle), size, padding and background are adjustable;
  preview shows sidebar/header/cards. Remove returns to initials.
- **My colours (personal):** Account & Security (or Organisation Settings)
  → My colours. Device-local override for that user + organisation only;
  logo/symbols always follow the organisation.
- **My profile picture:** Account & Security → My profile picture. Shows in
  header and team lists.
- **Participant photo:** Add participant modal, or participant record →
  Overview → Participant photo. Worker photos are each worker's own profile
  picture (admins cannot set someone else's).

### Storage & isolation
- Colours/symbols/logo settings: `organisation_settings.settings.appearance`,
  read-merge on save (profile/customCode/layout/customisation keys preserved),
  applied only while that organisation is selected. Org switch, sign-out and
  `?safe-mode=1` remove the CSS variables and fall back to ForgeSync blue.
  Support workers/family see the branding; only Org Admin/platform owner can
  edit it. Demo mode saves device-local per org, labelled demo.
- Logo file: Supabase Storage **org-branding** bucket (0009: public-read,
  org-admin write), path `<organisation-id>/logo.png`, cache-busted URL in
  settings with `logoSource: 'storage'`. If the upload fails (bucket/Data API
  not ready), the compressed PNG (max 512px) is stored as a data URL in
  settings with `logoSource: 'data'` — the panel labels which path saved.
  Logos are public branding only; participant/staff photos never go in that
  bucket. Login page deliberately does not show an org logo: appearance is
  removed on sign-out, so no organisation branding leaks to the signed-out
  screen.
- Profile picture: `user_preferences.preferences.avatar` (own-row) now, plus
  `profiles.avatar_url` mirror after migration 0016. Participant photo:
  `participants.photo_url` (migration 0016); before it is applied, adding a
  participant still saves and reports the photo needs 0016, and photo save on
  the record reports the same. Worker list/detail read `profiles.avatar_url`
  in a separate query so a pre-0016 database never breaks the team list.
- Upload validation (shared ImageUploadField): PNG/JPEG/WebP/GIF/SVG only,
  max 10 MB original, SVG containing script/handlers/javascript: rejected,
  clean SVG rasterised to PNG (no SVG markup stored), EXIF orientation
  honoured, resized/compressed in-browser (logo ≤512px PNG, photos ≤512px
  JPEG, avatar ≤384px JPEG), aspect kept.
- Completeness meter now also counts "Organisation logo" and "Brand colours
  chosen". Appearance export/import JSON is in the panel (draft until saved).
  Code Studio → Full Control links to Appearance; safe-mode banner covers it.

### Migration 0016 (parent applies)
`supabase/migrations/0016_appearance_photos.sql` — idempotent, adds
`profiles.avatar_url` and `participants.photo_url` only. No policy changes
(existing RLS governs), no data touched. Apply after 0015; verification
query is in the file. Data API exposure needed for live saves (already on
the 0015 list): `organisation_settings`, `user_preferences`, `profiles`,
`participants`; storage bucket `org-branding` from 0009.

### Live retest (parent, after push + 0015 + 0016)
1. Sign in as owner, select **ForgeSync Test Organisation** → Organisation
   Settings → Appearance: pick Sunset preset, change People symbol to 🤝,
   upload a test logo, Save. Sidebar/header/cards show new colours, symbol
   and logo; note whether logo saved as storage or settings image.
2. Switch to **BroCare**: colours, People symbol and logo must be BroCare's
   own (default blue, default symbol, no test logo) — nothing carries over.
   Switch back: Test Organisation look returns.
3. Account & Security: set personal colours + profile picture; header avatar
   updates; personal colours affect only this device/user.
4. Add a labelled TEST participant with a photo in Test Organisation; photo
   shows on card + record; BroCare participant list does not show them.
5. Open with `?safe-mode=1`: default blue, no custom logo/symbols.
6. Clean up: remove test logo (Appearance → Remove → Save), reset colours,
   remove TEST participant/photo per parent decision. End on BroCare.

## Fix 2026-12-23 (live retest): appearance persistence + participant delete/archive

Root cause confirmed in code: Customisation Studio had TWO save buttons.
The studio-level Save (toast "Customisation saved live…") saved only the
customisation object and never the AppearancePanel draft, so Sunset previewed
but was never written to settings.appearance. Separately, the old branding
helper set --primary/--cyan on mount and reset them to defaults on unmount,
fighting the saved appearance. Trading name persisted because profile save
was a single path.

Fixes:
- Appearance tab: studio-level Save hidden; the one save path is
  "Save appearance for <org>" (settings.appearance, read-merge). Unsaved-
  changes badge on the panel. Preview clears on unmount to the SAVED
  appearance, not default blue.
- Branding primary/accent colour fields + preset row removed (duplicate of
  Appearance — dedupe); preview gradient reads saved appearance. Branding
  helper deleted entirely; no mount/unmount colour side-effects.
- Studio save strips reserved keys (appearance/profile/customCode/layout)
  from its spread so it can never clobber them.
- Group symbols + logo live in the same settings.appearance object and
  save/load through the same path (smoke-asserted).
- Participant Record + Participants list: Archive/Restore + Delete,
  Org Admin/coordinator/developer only (canWrite; support workers excluded,
  RLS participants_write enforces the same). Confirm dialogue names the
  participant + organisation, offers Archive instead, warns linked
  shifts/incidents block delete (FK), goals/plans cascade. Live delete is
  org-scoped (id + organisation_id) with row-count check and honest RLS/FK
  errors; audit log best-effort; demo labelled device-only.
- Archive needs participants.status — new migration
  0017_participant_status.sql (idempotent, default 'active', check
  active/review/archived). Apply before retesting Archive; Delete works
  without it. Archive error message says so honestly if 0017 is missing.
- Worker Record: "Remove from <organisation>" (admin, not self) reusing the
  existing remove-member confirm/flow.

Live retest (parent, after push + applying 0017):
1. Test org → Customisation Studio → Appearance → Sunset → Save appearance
   (toast "Appearance saved live for ForgeSync Test Organisation only").
2. Navigate to Organisation Profile — sidebar stays sunset, preset shows Sunset.
3. Switch to BroCare — blue. Back to Test org — sunset. Reload — sunset.
4. Reset colours & symbols → Save → back to Forge blue; BroCare still blue.
5. Test org → Participants → TEST Isolation Participant → Delete participant
   → confirm names participant + ForgeSync Test Organisation → deleted;
   list empty. BroCare participants still 0. (Archive check optional on a
   fresh TEST record: Archive → badge Archived → Restore → Active.)

## H. Code Studio actually changes the app (2026-12-23, Michael: "ensure the code studio can actually change things within the app")

Audit gaps found and fixed:
- App Config `featureFlags`, `modules`, `terminology`, `dashboardWidgets`,
  `landingPageByRole` were parsed/validated but never applied. Now wired:
  terminology renames nav labels/breadcrumbs (Participant→Client, pluralised);
  `modules: {"Money & Funding": false}` hides that nav group (Code Studio +
  Organisation Management always reachable to undo); feature flags
  `aiAssistant` (hides Forge AI group), `layoutBuilder` (hides Customise
  layout), `customPages`, `customJsPanel`, `announcements` — default on,
  unknown flag/module keys show a warning in the editor instead of silently
  pretending; `dashboardWidgets` orders/filters the Home layout when no org
  layout is saved; `landingPageByRole` opens that page once after sign-in.
- CSS templates targeted `.sidebar` (does not exist). Shell now has stable
  hooks `.fs-sidebar`, `.fs-header`, `.fs-main`, `.fs-bottom-nav` (plus
  `.btn-primary`, `.card`, `.nav-item`, `:root --primary/--cyan`); templates
  fixed to real selectors and real registry ids.
- JS tab alone previously showed nothing unless a Layout Builder widget was
  added by hand. Saved JS now renders as a sandboxed "Custom JS — <org>"
  panel on Home (bridge navigate/toast handlers in App), plus the widget.
- CSS/banner/footer draft previews live while editing in Code Studio;
  leaving without saving reverts to the saved bundle.
- Full Control switches are real: maintenance/announcement text+toggles,
  feature-flag and module toggles edit the config JSON; Save & apply makes
  them live. Applied-state strip shows what is currently active per org.
- ▶ Test change templates per tab (purple buttons, banner, footer, JS
  panel, announcement+rename+hide) so Michael can prove each tab himself.

### Live test script (parent, ForgeSync Test Organisation)
1. Code Studio → Templates → "▶ Test change: purple buttons" → Save &
   apply. Primary buttons purple, sidebar gold outline. Navigate to
   Participants and back: still purple. Switch to BroCare: normal blue,
   no outline. Back to Test org: purple again. Reload: still purple.
2. HTML banner tab → "▶ Test change: banner" → Save: purple TEST BANNER
   under header on every page in Test org; BroCare has no banner.
3. App Config tab → "▶ Test change: announcement + rename" → Save:
   announcement bar visible, nav "Participants" now reads "Clients",
   Event Simulator hidden from Developer Tools. BroCare unchanged.
4. Custom JS tab → "▶ Test change: JS panel" → Save → Home: Custom JS
   panel shows, Test toast button toasts, Open Participants navigates.
5. Custom Pages → Add custom page, title "TEST Page", group Home, JS
   button using FORGE.toast → Save: TEST Page appears in nav, opens
   sandboxed, button works. BroCare nav has no TEST Page.
6. Full Control: toggle Maintenance on with text → Save: maintenance bar
   shows in Test org only. Toggle off → Save: gone.
7. Append ?safe-mode=1: purple/banner/announcement/rename/custom page/JS
   panel all disabled, safe-mode notice shows. Remove param: back.
8. Cleanup: Code Studio → Full Control → Reset to defaults → Save & apply.
   Verify Test org back to normal (blue buttons, Participants label, no
   banner/panel/custom page), switch to BroCare default, end BroCare
   Org Admin.

## Code Studio live-proof fixes (2026-12-23, second pass)

Live proof passed CSS/banner/footer/config effects/custom pages/maintenance/
safe-mode, but found four faults, all fixed:

1. **Config template appended a second JSON object** → invalid JSON. Template
   insertion now merges config keys (`mergeConfigTemplate`: template wins,
   nested objects merge, arrays union) and dedupes repeat inserts on every
   tab with a notice (`insertTemplateCode`).
2. **Custom JS iframe blank** — root cause: app CSP `script-src 'self'` is
   inherited by `srcdoc` documents, blocking their inline scripts/onclick.
   Replaced srcDoc everywhere (Home JS panel, custom pages, Layout Builder
   widget, Code Studio previews) with `SandboxFrame` loading
   `/sandbox.html` — served by the worker with its own CSP
   (`script-src 'unsafe-inline' 'unsafe-eval'`, connect/form/base none,
   frame-ancestors self) — embedded `sandbox="allow-scripts"` (opaque
   origin, no same-origin), code delivered by postMessage, `window.FORGE`
   bridge unchanged, errors surfaced under the frame (`fs-custom-error`),
   load timeout reported instead of silent blank. App CSP unchanged.
3. **Custom page duplication** — "+ Add custom page" selects the new page
   (highlighted "Selected"); an untouched waiting "New custom page" is
   re-selected instead of duplicated; "Custom page starter" fills the
   selected/waiting page, or selects the page already containing it.
4. **Reset confirm** — `window.confirm` replaced with in-app `Dialogue`
   (Cancel / Reset to defaults, names the organisation, Save & apply still
   required to go live).

Retest: (a) Code Studio → ▶ Test change: announcement + rename template →
JSON valid in one click, Save & apply, announcement + Clients rename live;
insert again → "already merged" notice, no duplicate. (b) ▶ Test change:
JS panel template → Save → Home shows purple heading + Test toast button
(toast appears) + Open Participants button (navigates); repeat insert →
not duplicated. (c) Custom Pages: Add → one selected page; starter
template → same single page filled, no second page. (d) Full Control →
Reset to defaults → in-app dialogue → confirm → Save & apply → Test org
normal. Cleanup end on BroCare, Org Admin, default blue.
