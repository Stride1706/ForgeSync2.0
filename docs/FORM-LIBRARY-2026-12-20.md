# ForgeSync Form Template Library — 20 Dec 2026

Michael: original Base44 ForgeSync has 991 fillable form templates; every page/feature usable.

## Built
- **1,092 templates** (26 categories × 14 topics × 3 form types), generated in
  `src/lib/formTemplates.ts`, shown with live count in the UI.
- Categories: NDIS Plans & Funding, Participant Intake & Onboarding, Care Plans &
  Reviews, Risk Assessments, Incidents & Safety, Medication, Behaviour Support,
  Health & Clinical, Aged Care, Mental Health, Youth & Family, Home & Community,
  Supported Living (SIL/SDA), Rostering & Shifts, HR & Recruitment, Worker
  Onboarding & Compliance, Training & Development, Quality & Compliance, Finance &
  Billing, Security Operations, Assessments & Screening, Goals/Outcomes/Employment,
  Communication & Family, Property/Fleet/Assets, Governance & Management,
  Digital/Privacy/Records.
- Page: Comms & Documents → **Form Template Library** (`Forms` registry id,
  bespoke `form-library`, support-worker allowlisted).
- Search, category/sector/audience filters, favourites, recent, paged grid,
  empty state with clear-filters action.
- Each template: domain fields + common fields + declaration, required-field
  validation, assign to participant/worker/organisation, save draft, submit,
  duplicate, print/PDF-print, CSV/JSON export, version + code, status workflow
  (draft → submitted → in-review → approved/returned → archived) with history.
- Role scoping: HR/Finance/Governance (admin-only) templates hidden from support
  workers; workers assign only to their assigned participants.
- Persistence: org+user keyed device storage, labelled; live submit inserts into
  Supabase `form_submissions` (payload jsonb) and only claims success on success —
  failure keeps a device draft and shows the error. No fake submit.
- Migration `0012_form_library.sql`: status/assigned_to/updated_at columns +
  staff insert-own / read-own-or-assigned RLS (previously coordinator+ only, so
  support workers could not submit live). **Not yet applied** — run after 0011.

## Live vs local
- Live (after push/deploy + 0012): submitted forms in `form_submissions`.
- Local/device: drafts, favourites, recent, demo submissions, status changes
  (status is in payload; column sync needs 0012 + follow-up wiring).
