# Support-worker portal, app-wide dialogues, Stripe billing — 19 Dec 2026

## Support-worker dashboard / portal

Support workers get the usual portal, scoped to **assigned participants and
shifts only** (assignment window: non-cancelled shifts ending no earlier than
30 days ago and starting no later than 180 days ahead, or an explicit
participant-access grant):

- Dashboard with next shift, clock state, unread alerts and quick actions
- My shifts / roster / calendar export, directions links, GPS clock in/out
  (permission-based; denied GPS is never faked, accuracy is shown)
- My participants: care/support needs, communication, goals, risks/controls,
  behaviour strategies, authorised medication/eMAR, allergies, emergency
  plan, handover/progress notes, assigned shifts/incidents/documents
- Progress/voice notes, incidents (own/assigned), tasks, handover, messages
- Availability, leave, shift-swap requests (coordinator approval)
- Timesheets (own hours/status, no payroll rates), mileage/expenses (own)
- Training and credentials (own), policies/forms, First Aid Hub,
  Medication Reference, offline queue, notifications, profile/logout

No admin, no finance, no unassigned participants/shifts/records. Support
workers cannot create participants, workers, organisations, invites, roles,
approvals or finance records. Navigation, direct routing, command palette,
generic datasets and child centres all use the same allowlist/scoped data.
Read-only admin preview (role or person) shows exactly this scoped portal
for that worker and blocks mutations; the banner keeps the actual admin
identity visible.

Live enforcement is migration `0010_support_worker_portal.sql` (apply after
0005–0009): assigned-only RLS for participants/shifts/incidents/clocks/goals/
behaviour/medication/notes/documents/emergency plans/tasks/follow-ups,
GPS clock columns, care/allergy/behaviour fields, authorised-medication
fields, handover/worker-message/training/policy tables. UI scoping alone
is not claimed as live security until migrations are applied and tested
with real accounts.

## Dialogues / structure (app-wide)

Every dialogue uses one shared `Dialogue` component (legacy `Drawer` wraps
it): full-screen by default on phone/tablet, viewport-capped on desktop,
**expand full-screen / restore toggle on every dialogue**, sticky header
and actions, one scroll region, plain titles, unsaved-changes warning
(keep editing / discard), focus trap + focus restore, Escape/backdrop
close, body scroll lock, safe-area padding, 44px controls, reduced-motion
support. Command palette and all modals/drawers use it. Cleaner hierarchy:
role-specific dashboards and navigation (support: Today, My work, People I
support, Safety, Learning, Account), support bottom nav
Home / My shifts / Participants / First Aid / Alerts.

## Stripe billing (paid app)

Plans per organisation (implementation defaults — Michael to confirm):
Starter $49/mo or $490/yr, Growth $149/mo or $1,490/yr,
Scale $349/mo or $3,490/yr, all AUD + GST. 14-day trial, 7-day grace
period after payment failure, then read-only except safety tools
(clock in/out, incidents, First Aid, Medication Reference).

- Pricing page (signed-out + admin), Billing page with setup screen,
  current subscription, plan cards, invoices, Stripe Customer Portal
- Cloudflare worker routes in `public/_worker.js`:
  `GET /api/billing/status`, `POST /api/billing/checkout`,
  `POST /api/billing/portal`, `GET /api/billing/revenue` (platform owner),
  `POST /api/billing/webhook` (raw-body HMAC signature verification,
  5-minute tolerance, idempotent by Stripe event ID)
- Checkout/portal are server-side only; the worker verifies the Supabase
  user is developer/org_admin of that organisation before creating sessions
- Webhooks handle checkout completion, subscription create/update/delete,
  invoice paid/failed/finalised/voided; past-due sets the grace end
- Plan gating only applies to a connected live subscription; demo/setup
  mode never gates and never charges
- Owner revenue dashboard: MRR, active/trialing/past-due/cancelled,
  paid revenue, paid last 30 days, plan mix, recent invoices/events —
  real stored data only, no fake revenue
- Migration `0011_stripe_billing.sql`: billing_customers,
  organisation_subscriptions, billing_invoices, stripe_webhook_events.
  RLS: org developer/admin read own org; no client writes; support
  workers/coordinators/family/participants read nothing

### Michael's setup (keys never in chat or code)

1. Create/connect the Stripe account himself; create Starter/Growth/Scale
   products with monthly + annual AUD prices.
2. Apply migrations 0005 → 0011 in Supabase SQL Editor in order; expose
   new tables in Data API settings.
3. Add encrypted Cloudflare Pages secrets (names only):
   `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
   `STRIPE_PRICE_STARTER_MONTHLY`, `STRIPE_PRICE_STARTER_ANNUAL`,
   `STRIPE_PRICE_GROWTH_MONTHLY`, `STRIPE_PRICE_GROWTH_ANNUAL`,
   `STRIPE_PRICE_SCALE_MONTHLY`, `STRIPE_PRICE_SCALE_ANNUAL`,
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
4. In Stripe, add webhook endpoint `https://forgesync-rebuild.pages.dev/api/billing/webhook`
   for checkout.session.completed, customer.subscription.* and invoice.*
   events; put its signing secret in `STRIPE_WEBHOOK_SECRET`.
5. Until then Billing/Pricing clearly show **Stripe not connected** and no
   checkout, portal session or charge is attempted.

Billing never appears in the support-worker portal.
