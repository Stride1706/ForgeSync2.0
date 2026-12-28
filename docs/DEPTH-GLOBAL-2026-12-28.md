# ForgeSync depth + global completion — 28 Dec 2026

Michael: add all remaining depth, best-on-market within no
credentials/approvals/sends, and take ForgeSync global. Pricing unchanged
($499 founding / $999 standard setup + $300/month per 10 workers, AUD, no
GST added while not registered, not tiered). Contact
forgesync.pro@outlook.com. BroCare untouched; no real records, invites,
sends or credentials. **Migration 0022 is written but NOT applied** —
parent applies it in Supabase (project forgesync-rebuild, ref
qkiecitmzdwyxtjfkerh) and exposes the 6 tables in Data API settings to
authenticated only. Until then the four pages honestly fall back to
device/demo-labelled rows.

## Live tables (migration 0022)

| Table | Who (RLS) | Depth |
|---|---|---|
| assets | coordinator+ | Maintenance interval/provider/history, depreciation (cost/residual/life/method), insurance, disposal |
| external_providers | coordinator+ | ABN, registration, compliance status, insurance/qualification/screening verification + expiry, review dates |
| services_catalogue | coordinator+ | NDIS code, price vs cap (DB-enforced price ≤ cap), GST treatment, ratio, delivery mode, publish status |
| grants_contracts | coordinator+ | Received/spent, milestones, reporting frequency, acquittal status |
| integration_connections | org admin+ | OAuth-ready: provider, status, scopes, mapping, sync entities; **token_ref only — no tokens in DB/browser** |
| integration_sync_log | org admin+ | Queue/log: direction, entity, status, counts, retry, idempotency key, payload hash only |

All: org-scoped, RLS, anon/PUBLIC revoked, authenticated CRUD only (no
truncate/references/trigger), organisation_id immutable, indexes.
Support workers/participants/family: no access. Pages wired via
livePageData (create/edit/status live; empty live table now counts as live
so the first record saves live). Backup export includes the four depth
tables; integration tables excluded with reasons.

## Integrations beyond CSV (fail-closed)

- `src/lib/integrations.ts`: provider specs (Xero/MYOB/Employment Hero
  OAuth endpoints + scopes; KeyPay/PRODA partner-gated, no fake OAuth),
  authorize-URL builder that returns null without server client ID,
  mapping validation (rejects secrets in mapping), sync queue items with
  idempotency keys, retry backoff, book-value/expiry helpers.
- UI: connection panel per system — live status from
  integration_connections, Request OAuth (sets oauth_requested only),
  Queue sync (log row only, no sender until connected), sync log table.
- Worker: `GET /api/integrations/status`, `POST
  /api/integrations/webhook/:provider` labelled stub returning 501 and
  storing nothing until INTEGRATION_WEBHOOK_SECRET + verification exist.
  `/api/status` reports integrations oauthReady, connected:false.

## Best-on-market pack

- PWA: manifest id, display_override, shortcuts (Today/Note/First Aid),
  share target, categories. Native store apps remain roadmap.
- Remittance import + reconciliation (paid/part/rejected/unmatched/
  overpaid) with export; PACE/PRODA readiness checklist.
- Trust centre gates table (isolation passed; migration, backup drill,
  legal, CPA, Stripe, keys, OAuth, PRODA, pilot — owners/evidence/blocks).
- Pilot onboarding wizard (9 steps, fake-data first) + backup-bundle
  verify tool (tables/rows/checksum/secret-table guard). Live restore
  stays preview-only by design.
- Performance/a11y: Supabase preconnect; existing skip links, table-fit
  CSS and contrast work retained.

## Global layer

- i18n framework: en-AU/en-GB/en-US/en-NZ + es/fr/de/ar starter shell
  dictionaries, language picker per organisation/device, RTL (Arabic)
  sets document dir/lang. Full-app localisation is roadmap.
- Country packs AU/NZ/UK/US/CA/IE: person/worker terminology, funding and
  claiming labels, tax label, emergency number (000/111/999/911/911/112),
  timezone defaults, per-country compliance notes (no fake claims —
  HIPAA/CQC/HIQA/GDPR assessments required before those launches).
- Locale date/number/currency formatting (Intl); multi-currency pricing
  display indicative only, billing AUD.
- Data residency: Sydney live now; other regions roadmap, honestly
  labelled. Global landing section added to signed-out page.

## Verification

Build green; smoke-isolation, smoke-modernisation, test-worker-pure,
test-competitor-gaps, new test-depth (incl. global) all pass. Push SHA and
live curl recorded in final report. Parent must: apply 0022, expose 6
tables authenticated-only, verify in Test Organisation (create asset/
provider/service/grant, request OAuth, queue sync, remittance, global
picker), confirm BroCare unchanged, phone check.

## Region compliance packs (auto-load on region select)

Organisation Settings/Profile now has a Region select (AU/NZ/UK/US/CA/IE).
Picking a region auto-applies timezone, currency, terminology and claiming
defaults to the org profile, and the Global tab auto-loads that region's
compliance pack: privacy law, care regulator/standards, worker screening,
incident/reportable rules, medication, employment/award, tax,
emergency/poisons numbers, record retention, policy-template checklist
with 12-month review dates, and procedure library. Region change shows a
preview and writes an audit note. AU is deepest (NDIS Practice Standards,
reportable incidents 24h/5-day, worker screening/RWVP, Privacy Act APPs,
SCHADS). Every pack entry carries an official source name + URL checked
28 Dec 2026 (NDIS Commission, OAIC, Fair Work Ombudsman, NZ Privacy
Commissioner/DSS, CQC, GOV.UK DBS, ICO, HHS HIPAA, IPC Ontario PHIPA,
HIQA, Ireland DPC); uncertain items are marked "verify locally". Draft
guidance only, not legal advice; local review gate stays in Trust tab.
