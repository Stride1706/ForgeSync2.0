# Agreements by category, funding warnings & bundles — 30 Dec 2026

Michael asked: load service agreements by category, warn before funding runs
out, organise shift notes/invoices/plans and other things like bundling.

## Built
- **Service Agreements** (Money & Funding, bespoke centre): load PDF/TXT/MD/
  CSV/JSON — file metadata + SHA-256 + in-browser embedded-text extraction
  (scanned PDFs labelled, no OCR claim), auto-guessed category/total/rate/
  units/dates/signed for checking. Categories: Core, Capacity Building,
  Capital, SIL, SDA, Support Coordination, Plan Management, Therapy,
  Transport, Respite, Employment, Other/custom. Participant, provider,
  dates, rate/unit/hours, total, spent/committed, status, signed-by/date,
  notes. Category summary cards, search/filter/sort, detail, edit, archive,
  CSV export, print. Unsigned/expiry (60/30d) alerts.
- **Funding Tracker → Funding warnings**: per participant/category from
  funding plans + valued agreements. Budget vs spent + committed + rostered
  forecast (future shift hours × agreement rate, labelled estimate), burn
  rate/day, projected run-out date, run-out-before-plan-end flag, days
  remaining, configurable % -used thresholds (default 90/75/50/25/10),
  warning levels, CSV/print. Admin dashboard warning strip (top 5).
  Warning tool only — reconcile with PACE/plan manager.
- **Record Bundles** (new page, Communication & Documents; 180 pages):
  catalogue from shift notes, invoices, care plans, agreements, incidents,
  documents, claims. Filter participant/category/type/date, tick items,
  named bundles, auto-suggest Monthly/Invoice/Audit/Plan-review packs,
  completeness checks (notes/invoice/plan/signed agreement), manifest CSV,
  ZIP of text extracts (in-browser stored ZIP), print/PDF. Sharing manual.
- Role-safe: coordinator/admin only in UI; support workers excluded by
  registry roles + support allowlist. No sends/invites/real records created.

## Data / migration
- `supabase/migrations/0023_agreements_funding_bundles.sql` written and applied (banner updated 2026-12-30): extends `service_agreements` + `funding_plans`,
  creates `record_bundles` + `record_bundle_items`, manager-only RLS on all
  four (drops legacy broad policies), anon revoked, org immutable triggers.
  Parent to apply in Supabase, then expose new tables to authenticated only
  (never anon; do not let Data API UI override grants).
- Live tables in place; agreement/bundle saves fall back to device-local
  storage labelled LOCAL only if a live save fails. File itself is not uploaded
  by the loader (metadata + extracted text only) — store originals in
  Photos & Documents / Secure Documents.
- Backup export includes record_bundles + record_bundle_items.

## Verification
Build green (AgreementsFundingBundles chunk code-split).
test-agreements-funding-bundles (17 checks), smoke-isolation,
smoke-modernisation (180 pages), test-worker-pure, test-competitor-gaps,
test-depth/global/region all pass.

## Fixes 2026-12-30
- Each page defaults to its relevant tab (keyed remount + initial sync).
- Bundles: archive/restore/delete (live items deleted first, source records kept), item remove live/local, show-archived toggle.
- Category summary excludes archived/ended agreements.
- Loading states shown instead of misleading empty states.
