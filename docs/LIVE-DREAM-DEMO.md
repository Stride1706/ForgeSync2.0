# Live Dream demo organisation

One tap: signed-out screen → **🌙 Create Live Dream demo organisation (all mock data)**,
or in demo mode use the sidebar **🌙 Live Dream demo** button. It opens the
Live Dream organisation in demo mode (persisted on this device), clearly badged
**DEMO DATA**. All people/records are fictional; no real organisation, account,
message or invite is created, and live Supabase data is never touched.

Seeded across modules: participants, workers/roles, credentials, roster shifts
(incl. cover-needed), incidents, goals, risks, medication/eMAR, documents,
agreements, funding plans, invoices/claims, tasks, announcements, training,
family messages/updates, policies, properties/fleet, leave, activity/audit,
CRM referrals, recruitment, behaviour plans, first-aid kits/AED and alerts
(counts exported as `liveDreamCounts` / `liveDreamTotal` in
`src/data/liveDream.ts`).

Optional live seed: `supabase/seeds/live-dream-demo.sql` — idempotent,
tenant-scoped to slug `live-dream-demo`, **not executed**. Run only after
migrations 0001–0009, optionally setting your auth UUID as owner.
