# ForgeSync original — design spec (inspected 2026-12-13)

Source: https://qrco.app/52rS → https://forgesync.base44.app/ (~45 screens clicked, dark mode checked, create-forms inspected). Mock data created in original: 1 record — Policies (Live Dream): 'TEST Policy - Mock Design Review', Draft. Fleet mock silently failed to submit. No real records edited/deleted, nothing sent.

## Identity to keep
- Inter font. Primary #3b82f6, Secondary #06b6d4, Accent amber #F59E0B, Background #F0F4F8, white cards, faint blueprint grid background.
- Blue→cyan gradient header (~64px) + floating rounded blue-gradient sidebar (~260px), white text, uppercase group headers, active item lighter cyan pill.
- Signature: full-width rounded-3xl gradient hero per module (title/subtitle left, translucent stat tiles + white CTA right), colour-coded: navy→blue dashboards, red→orange incidents, purple→indigo training/community, teal→green funding, dark slate AI/developer.
- White cards radius 16–24, slate-100 border, soft shadow, gradient top border; pastel icon chips (#dbeafe #dcfce7 #fef3c7 #fee2e2 #ede9fe); pill filter tabs; pastel status badges; friendly empty states.
- Admin Dashboard most polished: greeting hero + setup ring, 4 KPI cards, Quick Actions grid, charts, upcoming shifts/recent incidents.
- Rostering: week picker, 7-day board, colour-coded shift cards, unassigned pool.
- Forge AI: dark hero, sparkle, capability cards, suggested prompts.

## Flaws to fix ("but better")
1. Nav order: dev tools above daily work; 92 pages/82 roles. Reorder by job: Today, People, Roster, Safety, Money, Admin; dev tools in Developer section; Ctrl-K search, favourites.
2. Duplicated stats (hero + cards repeat), flickering/inconsistent counts, bell badge 8 vs empty notifications, false 100% compliance. One stat row, skeletons, single source of truth.
3. Contrast 3.7:1 fails WCAG AA; truncated labels; clipped buttons/charts ~1121px. Darken primary for text, wrap labels, responsive.
4. Privacy: participant/worker cards print phone/address/NDIS; API Explorer raw JSON. Mask on cards.
5. AU English consistency (Organisation, NDIS), one icon set (Lucide-style), one badge system, remove US HIPAA/SSN items.
6. Modals overflow, silent submit failures. Inline validation, toasts, sticky footers, capped modal height.
7. Demo data leaking into live org. Separate clearly-badged demo mode.
8. Dark mode half-finished (bright chrome, cream banner, washed buttons). Proper token dark theme. Developer banner → slim dismissible strip. Remove Base44 badge.

## Navigation map (original sidebar order)
Dashboards: Dev, Admin, Hubs. Advanced: API Explorer, Design System, Roles & Permissions, Demo Data, Feature Flags, Event Simulator, Organisations, Org Details, User/System Analytics, Compliance Monitoring, Reports, AI Diagnostics, Settings, My Forge AI, PACE/PRODA, Worker Experience, Outcomes, Integrations, Sector Hub, AI Insights. Safety: Readiness, Audit Logs, Incidents, Risk Engine/Assessments, Forensic, Compliance AI, Emergency Plans, First Aid, Incident Analytics, Restrictive Practices, Policies, Security Audit, Data Security, Security Centre, Clinical/Mental Health/Security/Education hubs, Governance, Compliance, NDIS Hub, Handover. Training: Enrollments, Analytics, Activity, Teams, Certificates, Modules, Attendance, Debrief, Program Builder. Resources: Evidence, Forms, QR/NFC, Documents, Notifications, Messages, Resources, Family Portal. Specialised: SIL, Properties, Community Access, Fleet, Transport, Supported Employment, Employers, Placements, Advertising, Medications. Operations: Cases, Tasks, Rostering, Leave, Timesheets. Finance: Funding Tracker/Forecast, NDIS Plans, Service Agreements, Payroll, Billing, Invoicing. People: Participants, Workers, Appraisals, Credentials.
