# ForgeSync — Expand All Pages Audit (2026-12-20)

Generated programmatically from `src/pages/registry.ts` (one registry entry per line; parsed
id/label/group/kind/dataset/bespoke/roles) so every count below is exact, not hand-tallied.
Michael's brief: *"Needs to be in-depth everything ultimate elite."*

## Summary counts

| Measure | Count |
|---|---:|
| Registry pages total | **179** |
| Bespoke-flagged registry pages | **43** |
| Unique bespoke screens (aliases share a screen) | **39** |
| GenericPage pages | **136** |
| Pages with an explicit registry role restriction | **142** |
| Pages open to all roles in the registry* | **37** |
| Page groups | **13** |
| Datasets referenced | **26** |

\* "All roles" means no `roles` array in the registry. Menu visibility, the direct-navigation
guard in `App.tsx` (`coreAllowed` / `roleAllowed` / `supportWorkerCanOpen`), plan gating and
read-only preview still apply on top — support workers in particular never see Money/Admin/
Developer modules in navigation or in the panel's related-module cards.

### Pages by group

| Group | Pages | Bespoke | Generic |
|---|---:|---:|---:|
| Dashboards | 11 | 2 | 9 |
| Today | 17 | 7 | 10 |
| People | 24 | 4 | 20 |
| Operations | 16 | 4 | 12 |
| Safety & Compliance | 22 | 5 | 17 |
| Money | 14 | 5 | 9 |
| Training | 12 | 1 | 11 |
| Hubs | 11 | 1 | 10 |
| AI | 7 | 3 | 4 |
| Comms & Documents | 11 | 2 | 9 |
| Admin | 17 | 4 | 13 |
| Developer | 14 | 2 | 12 |
| System | 3 | 3 | 0 |

### Pages by kind

| Kind | Pages |
|---|---:|
| list | 38 |
| centre | 35 |
| hub | 21 |
| board | 19 |
| dashboard | 14 |
| table | 12 |
| form | 11 |
| chart | 11 |
| detail | 7 |
| settings | 7 |
| chat | 4 |

### Pages by dataset

| Dataset | Pages |
|---|---:|
| organisations | 21 |
| participants | 18 |
| documents | 17 |
| shifts | 14 |
| audit | 10 |
| activity | 9 |
| clocks | 9 |
| workers | 9 |
| training | 9 |
| policies | 8 |
| messages | 6 |
| incidents | 6 |
| invoices | 6 |
| funding | 5 |
| properties | 5 |
| tasks | 4 |
| credentials | 4 |
| goals | 3 |
| notifications | 3 |
| risks | 3 |
| medications | 3 |
| fleet | 2 |
| — | 1 |
| announcements | 1 |
| leave | 1 |
| agreements | 1 |
| invites | 1 |

## What was built in this workstream (bespoke expansion)

- **`src/components/ExpansionPanel.tsx`** (new, self-contained — no `lib/pageExpansion`
  dependency, so it cannot clash with the parallel GenericPage work): an elite-depth
  command panel mounted **under bespoke screen content only**.
- **`src/App.tsx`** (minimal): lazy-imports the panel, resolves the current registry def
  (`pageById(page)` when `page` is a registry id with a bespoke flag, otherwise the first
  registry entry whose `bespoke` key equals `page` — aliases `dashboard`/`ai`/`my-shifts`
  share a screen and therefore a panel), and mounts it inside the signed-in `<main>`
  Suspense block after `renderPage()`. It is **not** mounted under GenericPage pages,
  **not** on Pricing (`Pricing`/`pricing`), **not** signed-out, and not when the user has
  no organisation (invite / access-request states). Support workers don't get the panel on
  Money/Admin/Developer-group screens (except their own Mileage & Expenses), and
  participant/family roles don't get it on Money/Admin/Developer/System screens.
  `ParticipantDetail`/`WorkerDetail`/`IncidentDetail` are hand-built screens without a
  registry bespoke flag, so they are included explicitly. The `hubs` screen has no registry
  def and gets no panel.
- **Login badge overlap fix**: verified in HEAD — commit `f1e155f`
  ("Fix login floating badge overlap with hero text", `src/index.css` only) is the current
  HEAD of this repo. Nothing in this workstream touches `src/index.css`.

### Elite depth in every bespoke panel

1. **KPI / readiness score ring** — weighted: checklist 60% + workflow stage 25% +
   handover note present 15%, with counts underneath.
2. **Workflow tracker** — six stages tailored by dataset first (incidents, shifts, funding,
   medications, credentials, …), then by group; per-stage capability counts derived from
   checklist progress; advance/reset; **a persisted note per stage**.
3. **Categorised module checklist** — built from the registry `features`, auto-categorised
   (Safety & compliance / Money / Scheduling / Documents & evidence / AI & automation /
   Communication / People / General), persisted ticks, overall progress bar, **bulk
   tick-all / reset**.
4. **Quick note / handover log** — validated add form (3–500 chars, counter, inline error),
   **pinning**, delete, author role + timestamp, pinned-first ordering.
5. **Attachments metadata list** — record name/kind manually or pick files to capture
   name/type/size only. **No file content is read, stored or uploaded**; the panel says so
   and points at Photos & Documents for the real file.
6. **Persisted activity log** — stage moves, ticks, notes, pins, attachments, exports and
   prints (last 50 kept, 8 shown).
7. **Insights / next steps** — 8 per module: 4 generated from live panel state (next
   unticked capability, current stage, handover state, demo/live honesty) + 4 tailored to
   the module's group. Generated on-device; no data leaves the browser.
8. **Related modules** — same-group registry pages as navigation cards, role-filtered
   (registry `roles` honoured; support workers never see Money/Admin/Developer;
   participant/family also never see System), navigating via the bespoke alias mapping.
9. **Export module summary CSV** (checklist + categories, stages + stage notes, handover
   notes, attachment metadata, activity) via blob download, DEMO-suffixed filename in demo
   mode; **print summary** in a clean print window (blocked pop-ups get an honest error
   toast pointing at the CSV).
10. **Keyboard shortcut hints** — Alt+E export, Alt+N jump to handover note (both wired),
    plus Tab/Enter guidance shown in the header.
11. **Honesty labels** — DEMO DATA badge in demo mode; read-only preview blocks every
    mutation (inputs/buttons disabled + guard toast) while still allowing export/print;
    copy states plainly that panel state is a local working aid, not the official record.
12. **Layout** — 44px minimum touch targets, wrapping flex/grid, `min-w-0`/break-words
    throughout, no absolute positioning: no overlap on phone or desktop.

### Persistence & isolation

State lives in `localStorage` under `fs-expansion-v1:{orgId}:{demo|live}:{pageId}` — keyed by
organisation **and** page **and** mode, so demo state can never mix with live state and one
organisation's panel never shows under another. Corrupt/missing storage falls back to an
empty panel; storage-full errors are swallowed so the panel stays usable in-session.

## What's live vs demo/local

| Layer | Reality |
|---|---|
| Bespoke screens above the panel | Existing behaviour unchanged (live Supabase data when signed in, labelled demo data otherwise) |
| ExpansionPanel state | **Local only** (this browser/device), per org + page + demo/live. Not synced, not shared with teammates, not an audit record |
| Panel insights / readiness | Computed on-device from registry features + local panel state |
| Attachment entries | Metadata only — no upload, no storage bucket, no file bytes anywhere |
| CSV / print summary | Generated on-device from local panel state; DEMO labelled in demo mode |
| GenericPage pages (136) | Expanded by the parallel GenericPage workstream (generic CRUD / live / local); not touched here |

## Full page audit (179 pages)

| # | Id | Label | Group | Kind | Dataset | Bespoke or generic | Expansion applied | Elite depth | Role restriction |
|---:|---|---|---|---|---|---|---|---|---|
| 1 | `Home` | Home | Dashboards | dashboard | activity | Bespoke (`dashboard`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | All roles (no registry restriction*) |
| 2 | `AdminDashboard` | Admin Dashboard | Dashboards | dashboard | activity | Bespoke (`dashboard`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 3 | `CoordinatorDashboard` | Coordinator Dashboard | Dashboards | dashboard | shifts | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 4 | `ExecutiveDashboard` | Executive Dashboard | Dashboards | dashboard | funding | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 5 | `WorkerDashboard` | Worker Dashboard | Dashboards | dashboard | shifts | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 6 | `FamilyDashboard` | Family Dashboard | Dashboards | dashboard | shifts | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, family, participant |
| 7 | `ComplianceDashboard` | Compliance Dashboard | Dashboards | dashboard | policies | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 8 | `MaintenanceDashboard` | Maintenance Dashboard | Dashboards | dashboard | properties | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 9 | `MobilePatrolDashboard` | Mobile Patrol Dashboard | Dashboards | dashboard | clocks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 10 | `MyImpact` | My Impact | Dashboards | dashboard | goals | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 11 | `WhyForgeSync` | Why ForgeSync | Dashboards | hub | — | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 12 | `MyShifts` | My Shifts | Today | list | shifts | Bespoke (`my-shifts`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |
| 13 | `ClockInOutPage` | Clock In / Out | Today | form | clocks | Bespoke (`my-shifts`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |
| 14 | `AvailableShifts` | Available Shifts | Today | board | shifts | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 15 | `CoverNeededBoard` | Cover Needed Board | Today | board | shifts | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 16 | `ShiftDetails` | Shift Details | Today | detail | shifts | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 17 | `ShiftNotes` | Shift Notes | Today | list | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 18 | `ShiftSwaps` | Shift Swaps | Today | board | shifts | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 19 | `TaskManagement` | Tasks | Today | board | tasks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 20 | `EnhancedTaskManagement` | Task Command Centre | Today | board | tasks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 21 | `NotificationsCenter` | Notifications | Today | centre | notifications | Bespoke (`notifications`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | All roles (no registry restriction*) |
| 22 | `ActivityFeed` | Activity Feed | Today | list | activity | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 23 | `Announcements` | Announcements | Today | list | announcements | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 24 | `GlobalSearch` | Global Search | Today | centre | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 25 | `Participants` | Participants | People | list | participants | Bespoke (`participants`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | All roles (no registry restriction*) |
| 26 | `ParticipantProfile` | Participant Profile | People | detail | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 27 | `ParticipantDetail` | Participant Detail | People | detail | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 28 | `ParticipantPortal` | Participant Portal | People | hub | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, family, participant |
| 29 | `Workers` | Workers | People | list | workers | Bespoke (`workers`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 30 | `WorkerProfile` | Worker Profile | People | detail | workers | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 31 | `WorkerDetail` | Worker Detail | People | detail | workers | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 32 | `WorkerParticipants` | My Participants | People | list | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 33 | `WorkerExperience` | Worker Experience | People | dashboard | workers | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 34 | `EmployeeDirectory` | Employee Directory | People | list | workers | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 35 | `Employers` | Employers | People | list | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 36 | `MyFamily` | My Family | People | list | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, family, participant |
| 37 | `CaseManagement` | Case Management | People | board | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 38 | `GoalsTracking` | Goals Tracking | People | board | goals | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 39 | `SupportAssessments` | Support Assessments | People | list | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 40 | `OutcomeMeasurement` | Outcome Measurement | People | chart | goals | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 41 | `CommunityAccessPage` | Community Access | People | board | shifts | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 42 | `SILManagement` | SIL Management | People | hub | properties | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 43 | `SupportedEmployment` | Supported Employment | People | hub | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 44 | `JobPlacements` | Job Placements | People | board | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 45 | `JobAdvertising` | Job Advertising | People | list | workers | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 46 | `StaffAppraisals` | Staff Appraisals | People | list | workers | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 47 | `Rostering` | Rostering | Operations | board | shifts | Bespoke (`roster`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 48 | `LeaveRequests` | Leave Requests | Operations | list | leave | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 49 | `TransportBookings` | Transport Bookings | Operations | board | fleet | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 50 | `FleetManagement` | Fleet Management | Operations | list | fleet | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 51 | `PropertyManagement` | Property Management | Operations | list | properties | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 52 | `Maintenance` | Maintenance | Operations | board | properties | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 53 | `PhysicalTags` | Physical Tags | Operations | list | properties | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 54 | `PhysicalTagScan` | Tag Scan | Operations | form | clocks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 55 | `MobileWorkerApp` | Mobile Worker App | Operations | hub | shifts | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 56 | `ProgramManagement` | Program Management | Operations | list | tasks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 57 | `ProgramEditor` | Program Editor | Operations | form | tasks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 58 | `Telehealth` | Telehealth | Operations | hub | messages | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 59 | `DuressAlarm` | Duress Alarm | Operations | centre | clocks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 60 | `Incidents` | Incidents | Safety & Compliance | list | incidents | Bespoke (`incidents`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | All roles (no registry restriction*) |
| 61 | `IncidentDetail` | Incident Detail | Safety & Compliance | detail | incidents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 62 | `IncidentAnalytics` | Incident Analytics | Safety & Compliance | chart | incidents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 63 | `WorkerIncidents` | My Incident Reports | Safety & Compliance | list | incidents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 64 | `Compliance` | Compliance | Safety & Compliance | centre | policies | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 65 | `RiskAssessments` | Risk Assessments | Safety & Compliance | list | risks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 66 | `RiskRegister` | Risk Register | Safety & Compliance | table | risks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 67 | `RiskEngine` | Risk Engine | Safety & Compliance | chart | risks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 68 | `RestrictivePractices` | Restrictive Practices | Safety & Compliance | list | incidents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 69 | `EmergencyPlans` | Emergency Plans | Safety & Compliance | list | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 70 | `MedicationManagement` | Medication Management | Safety & Compliance | board | medications | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 71 | `EvidencePack` | Evidence Pack | Safety & Compliance | centre | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 72 | `ForensicFiles` | Forensic Files | Safety & Compliance | list | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 73 | `WorkerCredentials` | My Credentials | Safety & Compliance | table | credentials | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 74 | `CredentialExpiryCentre` | Credential Expiry Centre | Safety & Compliance | centre | credentials | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 75 | `SecurityOperations` | Security Operations | Safety & Compliance | dashboard | clocks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 76 | `SecurityComplianceCentre` | Security Compliance Centre | Safety & Compliance | centre | policies | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 77 | `SecurityAuditLogs` | Security Audit Logs | Safety & Compliance | table | audit | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 78 | `FundingTracker` | Funding Tracker | Money | chart | funding | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 79 | `FundingForecast` | Funding Forecast | Money | chart | funding | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 80 | `NDISPlanManagement` | NDIS Plan Management | Money | hub | funding | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 81 | `PACEIntegration` | PACE Integration | Money | centre | invoices | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 82 | `Billing` | Billing | Money | centre | invoices | Bespoke (`billing`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin |
| 83 | `Invoicing` | Invoicing | Money | list | invoices | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 84 | `ServiceAgreements` | Service Agreements | Money | list | agreements | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 85 | `Timesheets` | My Timesheets | Money | table | clocks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 86 | `Payroll` | Payroll | Money | centre | workers | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 87 | `AdvancedReports` | Advanced Reports | Money | chart | funding | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 88 | `Training` | Training | Training | hub | training | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 89 | `TrainingEnrollments` | Training Enrolments | Training | list | training | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 90 | `TrainingModuleTracking` | Module Tracking | Training | table | training | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 91 | `TrainingAttendance` | Training Attendance | Training | list | training | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 92 | `TrainingCertificates` | Training Certificates | Training | list | credentials | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 93 | `TrainingActivityLog` | Training Activity Log | Training | table | training | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 94 | `TrainingAnalytics` | Training Analytics | Training | chart | training | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 95 | `TrainingDebrief` | Training Debrief | Training | form | training | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 96 | `TrainingTeams` | Training Teams | Training | list | training | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 97 | `WorkerInduction` | Worker Induction | Training | form | training | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 98 | `WorkerOnboarding` | Worker Onboarding | Training | board | invites | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 99 | `OnboardingWizard` | Onboarding Wizard | Training | form | organisations | Bespoke (`onboarding-wizard`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin |
| 100 | `DisabilityNDISHub` | Disability / NDIS Hub | Hubs | hub | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 101 | `ClinicalAgedCareHub` | Clinical Aged Care Hub | Hubs | hub | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 102 | `ClinicalHospitalHandoverHub` | Hospital Handover Hub | Hubs | hub | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 103 | `MentalHealthHub` | Mental Health Hub | Hubs | hub | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 104 | `EducationYouthHub` | Education & Youth Hub | Hubs | hub | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 105 | `FirstAidHub` | First Aid Hub | Today | hub | credentials | Bespoke (`first-aid-hub`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker, participant, family |
| 106 | `FamilyPortalHub` | Family Portal Hub | Hubs | hub | participants | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 107 | `FamilyPortal` | Family Portal | Hubs | hub | participants | Bespoke (`family-portal`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, family, participant |
| 108 | `HubManagement` | Hub Management | Hubs | settings | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 109 | `IntegrationsHub` | Integrations Hub | Hubs | hub | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 110 | `SectorExpansionHub` | Sector Expansion Hub | Hubs | hub | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 111 | `SectorExperienceUpgradeHub` | Sector Experience Upgrades | Hubs | hub | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 112 | `ForgeAI` | Forge AI | AI | chat | messages | Bespoke (`ai`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | All roles (no registry restriction*) |
| 113 | `MyForgeAI` | My Forge AI | AI | chat | messages | Bespoke (`ai`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | All roles (no registry restriction*) |
| 114 | `AgentChat` | Agent Chat | AI | chat | messages | Bespoke (`ai`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | All roles (no registry restriction*) |
| 115 | `ComplianceDraftAssistant` | Compliance Draft Assistant | AI | form | policies | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 116 | `PredictiveInsights` | Predictive Insights | AI | chart | activity | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 117 | `AIDiagnostics` | AI Diagnostics | AI | centre | audit | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 118 | `AIQuotaBYOKSettings` | AI Quota & BYOK Settings | AI | settings | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 119 | `Messages` | Messages | Comms & Documents | chat | messages | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 120 | `MessagingHub` | Messaging Hub | Comms & Documents | hub | messages | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 121 | `DocumentManagement` | Photos & Documents | Comms & Documents | list | documents | Bespoke (`uploads`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | All roles (no registry restriction*) |
| 122 | `SecureDocuments` | Secure Documents | Comms & Documents | list | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 123 | `DocumentCreator` | Document Creator | Comms & Documents | form | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 124 | `Forms` | Forms | Comms & Documents | list | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 125 | `Policies` | Policies | Comms & Documents | list | policies | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 126 | `ResourceLibrary` | Resource Library | Comms & Documents | list | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 127 | `ReportingAnalytics` | Reporting & Analytics | Comms & Documents | chart | activity | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 128 | `Reports` | Reports | Comms & Documents | list | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 129 | `OrganizationManagement` | Organisation Management | Admin | list | organisations | Bespoke (`organisations`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin |
| 130 | `OrganizationSelector` | Organisation Selector | Admin | centre | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 131 | `AdminSettings` | Admin Settings | Admin | settings | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 132 | `Settings` | Settings | Admin | settings | notifications | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | All roles (no registry restriction*) |
| 133 | `RolesPermissions` | Roles & Permissions | Admin | table | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 134 | `AccessPermissionsOverview` | Access Permissions Overview | Admin | centre | audit | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 135 | `DataSecuritySettings` | Data Security Settings | Admin | settings | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 136 | `GlobalGovernanceSettings` | Global Governance Settings | Admin | settings | policies | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 137 | `GlobalCompletionCentre` | Global Completion Centre | Admin | centre | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 138 | `GlobalReadiness` | Global Readiness | Admin | dashboard | policies | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 139 | `OAuthConsent` | OAuth Consent | Admin | form | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 140 | `PrivacyConsentRegister` | Privacy & Consent Register | Admin | table | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator |
| 141 | `DataExportCentre` | Data Export Centre | Admin | centre | documents | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 142 | `BackupRestoreStatus` | Backup & Restore Status | Admin | centre | audit | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 143 | `AppDeveloperDashboard` | App Developer Dashboard | Developer | dashboard | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 144 | `DevAPIExplorer` | API Explorer | Developer | centre | audit | Bespoke (`api`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin |
| 145 | `DevDesignSystem` | Design System | Developer | hub | documents | Bespoke (`design`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin |
| 146 | `DevFeatureFlags` | Feature Flags | Developer | table | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 147 | `DevEventSimulator` | Event Simulator | Developer | form | activity | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 148 | `DevSystemAnalytics` | System Analytics | Developer | chart | activity | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 149 | `DevUserAnalytics` | User Analytics | Developer | chart | activity | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 150 | `DevOrgDetails` | Organisation Details (Dev) | Developer | detail | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 151 | `DevRolesMatrix` | Roles Matrix (Dev) | Developer | table | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 152 | `DevComplianceMonitoring` | Compliance Monitoring (Dev) | Developer | centre | audit | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 153 | `DemoDataManager` | Demo Data Manager | Developer | centre | organisations | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 154 | `SystemDiagnostics` | System Diagnostics | Developer | centre | audit | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 155 | `SyncStatus` | Sync Status | Developer | centre | activity | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin |
| 156 | `OfflineSyncQueue` | Offline Sync Queue | Developer | list | clocks | Generic | GenericPage expansion (generic CRUD / live / local — parallel workstream) | Generic expansion — verify elite depth in GenericPage workstream | developer, org_admin, coordinator, support_worker |
| 157 | `AuditLogs` | Audit Logs | System | table | audit | Bespoke (`audit`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin |
| 158 | `RosterOptimiser` | Roster Optimiser | Operations | centre | shifts | Bespoke (`roster-optimiser`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 159 | `NDISClaimsCentre` | NDIS Claims Centre | Money | centre | invoices | Bespoke (`claims-centre`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 160 | `PayrollExportCentre` | Payroll Export Centre | Money | centre | clocks | Bespoke (`payroll-centre`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 161 | `BehaviourSupportCentre` | Behaviour Support | Safety & Compliance | centre | incidents | Bespoke (`behaviour-centre`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |
| 162 | `MedicationEMAR` | Medication eMAR | Safety & Compliance | board | medications | Bespoke (`emar`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |
| 163 | `CRMReferrals` | CRM & Referrals | People | board | participants | Bespoke (`crm`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 164 | `RecruitmentPipeline` | Recruitment Pipeline | People | board | workers | Bespoke (`recruitment`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 165 | `QualitySafeguarding` | Quality & Safeguarding | Safety & Compliance | board | policies | Bespoke (`quality`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 166 | `OfflineWorkerMode` | Offline Worker Mode | Operations | centre | clocks | Bespoke (`offline`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |
| 167 | `AccessibilityCentre` | Accessibility Centre | System | centre | documents | Bespoke (`accessibility`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | All roles (no registry restriction*) |
| 168 | `IntegrationsCentre` | Integrations Centre | Admin | centre | organisations | Bespoke (`integrations`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin |
| 169 | `AlertsCentre` | Alerts Centre | Today | centre | notifications | Bespoke (`alerts-centre`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |
| 170 | `VoiceNotes` | Voice Progress Notes | Today | form | documents | Bespoke (`voice-notes`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |
| 171 | `CalendarSync` | Calendar Sync | Today | centre | shifts | Bespoke (`calendar-sync`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker, participant, family |
| 172 | `AvailabilitySwaps` | Availability & Swaps | Operations | board | shifts | Bespoke (`availability-swaps`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |
| 173 | `MileageExpenses` | Mileage & Expenses | Money | centre | invoices | Bespoke (`mileage-expenses`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |
| 174 | `PrintableReports` | Printable Plans & Reports | Comms & Documents | centre | documents | Bespoke (`printable-reports`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator |
| 175 | `SecurityCentre` | Account & Security | System | settings | audit | Bespoke (`security-centre`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker, participant, family |
| 176 | `CustomisationStudio` | Customisation Studio | Admin | centre | organisations | Bespoke (`customisation-studio`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin |
| 177 | `AccessMatrix` | Access Matrix | Admin | table | audit | Bespoke (`access-matrix`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin |
| 178 | `Pricing` | Pricing | Money | centre | invoices | Bespoke (`pricing`) | Bespoke screen; ExpansionPanel deliberately excluded on Pricing | Bespoke pricing screen (no panel) | developer, org_admin |
| 179 | `MedicationReference` | Medication Reference | Safety & Compliance | centre | medications | Bespoke (`medication-reference`) | Elite — bespoke screen + ExpansionPanel | Elite panel (KPI ring, workflow + stage notes, categorised checklist, pinned handover, attachment metadata, activity log, 8 insights, related modules, CSV + print) | developer, org_admin, coordinator, support_worker |

## Verification checklist

- [ ] `npx tsc --noEmit` clean (or failures traced to parallel edits only).
- [ ] `npm run build` green.
- [ ] Signed in as developer/org_admin: open a bespoke screen (e.g. Rostering, Incidents,
      First Aid Hub) — panel appears below content with readiness ring, workflow,
      categorised checklist, handover log, attachments, activity, 8 insights, related cards.
- [ ] Open a GenericPage page (e.g. Leave Requests) — **no** ExpansionPanel (GenericPage
      carries its own expansion).
- [ ] Open Pricing signed-in and signed-out — no panel either way.
- [ ] Tick checklist items, advance the workflow, save a stage note, add + pin a handover
      note, record attachment metadata — reload: everything persists; switch organisation:
      panel state is separate; switch demo/live: state is separate and DEMO badge shows.
- [ ] Bulk tick-all and reset; advance at final stage shows the honest error toast.
- [ ] Handover validation: under 3 chars and over 500 chars are rejected inline.
- [ ] Export CSV downloads with checklist/stages/notes/attachments/activity; print summary
      opens a clean print view (or the blocked-pop-up toast if pop-ups are off).
- [ ] Alt+E exports, Alt+N focuses the handover box.
- [ ] Read-only preview (view-as): every panel mutation is disabled/blocked with the
      read-only label; export/print still work.
- [ ] Support-worker role: related cards never include Money/Admin/Developer modules;
      no panel on Money/Admin/Developer screens (Mileage & Expenses excepted).
- [ ] Participant/family role: no Money/Admin/Developer/System related cards.
- [ ] Phone width (~390px) and desktop: no overlapping text, all targets ≥44px, related
      cards stack cleanly.
- [ ] Login page: floating badges do not overlap hero text (fix `f1e155f` in HEAD).

## Known limits

- Panel state is **per browser/device** — it does not sync between phone and desktop or
  between teammates, and clearing site data clears it. It is deliberately not presented as
  a care record; anything the team must see belongs in the module itself. A future step
  could back it with a Supabase table (org-scoped, RLS) if Michael wants shared state.
- Shared-alias screens (`dashboard` = Home/Admin Dashboard, `ai` = Forge AI/My Forge AI/
  Agent Chat, `my-shifts` = My Shifts/Clock In-Out) share one panel keyed to the first
  registry def for that alias, so their checklist wording follows that def.
- The `hubs` screen has no registry entry, so it gets no panel until it is registered.
- Attachment entries are metadata only by design — no upload path was added here.
- Readiness/insights are heuristics from registry features and local progress, not
  clinical, financial or compliance judgements.
- GenericPage elite depth is owned by the parallel workstream; rows above mark it
  "verify" rather than claiming it here.
