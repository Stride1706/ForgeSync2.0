# Current ForgeSync inventory (read-only, 13 Dec 2026)

Source: GitHub `Stride1706/forgesync` read-only listing + known Base44 context. Nothing modified.

## Shape of the current app
- React/Vite/Tailwind frontend on Base44; `base44/` holds entities, functions, agents, workflows, MCP config.
- **~130 pages** in `src/pages`, including: Admin/Coordinator/Worker/Executive/Family dashboards, Developer Command Centre pages (AppDeveloperDashboard, DevRolesMatrix, DevSystemAnalytics, DevFeatureFlags, DevAPIExplorer), Rostering, MyShifts, AvailableShifts, ShiftSwaps, ClockInOut, Timesheets, Payroll, Participants, ParticipantPortal/Profile, Incidents, IncidentAnalytics, Compliance/ComplianceDashboard, AuditLogs, SecurityAuditLogs, NotificationsCenter, Messages/MessagingHub, ForgeAI, MyForgeAI, AgentChat, Training suite, MedicationManagement, CaseManagement, NDISPlanManagement, FundingTracker/Forecast, Billing, Invoicing, ServiceAgreements, RiskRegister/RiskEngine, RestrictivePractices, EmergencyPlans, DuressAlarm, Fleet/Property/Maintenance, SecurityOperations/MobilePatrol, sector hubs (DisabilityNDIS, ClinicalAgedCare, MentalHealth, EducationYouth, FamilyPortal, SectorExpansion).
- **~150 entities** in `base44/entities`, including: Organization, User, Participant, Shift, ShiftClock, ShiftNote, ShiftSwap, Incident, AuditLog, Notification, Message/Conversation, Document/SecureDocument, Policy, Risk, ComplianceCheck, Medication/MAR, SupportPlan, BehaviourSupportPlan, ServiceAgreement, Invoice, Claim, Payroll, Timesheet, Training/Certificate, WorkerCredential, FamilyInvitation, Hub, Program, Goal, Outcome, SecuritySite/Patrol/Checkpoint, Vehicle, Property, plus sector-specific clinical/NDIS/aged-care/mental-health records.
- **48 backend functions**, including auditLogger/auditEntityChange, enforceDataAccess, notifyIncidentReported, notifyShiftReminder, automatedNotifications, inviteWorker/linkWorker/addWorker, listOrganizationParticipants, runComplianceAudit, fundingForecast, aiSmartLinker, draftComplianceNote, sendUrgentAlert, dexExport, seedSunshineDemoData.
- **2 AI agents:** care_ops_assistant, form_quality_monitor. Forge AI chat; settings showed OpenAI gpt-4o-mini.
- **Organisations seen:** BroCare, Live Dream, Sunshine Support Services, LoveCare. Sectors: disability, aged/home care, mental health, youth, family, security.
- Roles implied: developer/admin_officer, org admin, coordinator, support worker, participant, family.

## Rebuild principle
Do not clone 130 pages. Rebuild the powerful core properly (multi-org, RLS, roster, incidents, audit, notifications, AI), then add sector modules as plugins/tables only when needed.

# Roadmap
1. **MVP (scaffolded):** shell, mock data, schema+RLS, AI function placeholder. Next: Supabase project + auth + real CRUD for orgs/participants.
2. **Roster/shift management:** shift create/edit, worker availability, clock in/out, shift notes, swaps, cover-needed alerts, timesheet export.
3. **Incidents/compliance:** incident workflow, severity/review, restrictive practices log, policy acknowledgements, credential expiry, audit trail on every write (DB triggers), compliance dashboard.
4. **AI features:** shared AI API (provider-agnostic, server-side keys, per-app keys for Michael's other apps), roster-gap suggestions, incident summarisation, compliance note drafting — with care-data minimisation (send only needed fields, no participant identifiers by default).
5. **Migration/import (optional):** export from Base44 (entities to CSV/JSON), map Organization/User/Participant/Shift/Incident first, import via SQL/scripts, verify counts, keep original app untouched as reference/archive.
6. **Hardening before real participant data:** backups, RLS tests, privacy review (Australian Privacy Principles, NDIS practice standards), audit retention, incident notification rules.
