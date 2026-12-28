// ForgeSync page expansion — deep, domain-specific scaffolding for every
// registry page (src/pages/registry.ts, 179 pages).
//
// expansionFor(def) returns the workflow stages, create/edit form fields,
// readiness checklist, insight prompts, KPI labels, bulk actions and
// keyboard shortcuts for a page, tailored first by dataset (participants,
// incidents, invoices…), then by group/kind, then by page-id/label/feature
// keywords (sleepover, duress, telehealth, SIL, claims…).
//
// Live mapping: `liveTable` is set only where a real Supabase table exists
// for the dataset (supabase/migrations/*.sql) and an organisation-scoped
// select is safe under RLS. `liveInsertFields` lists columns that definitely
// exist and can be inserted from a generic form — the caller adds
// `organisation_id`. It is deliberately ABSENT (read-only live) where an
// insert would fail on a NOT NULL foreign key with no default (e.g.
// participant_id on goals/funding/documents, worker_id on credentials/leave,
// shift_id+worker_id on shift_clocks), where the table is system-generated
// (audit_log, activity_events), Stripe-managed (organisation_subscriptions),
// or where creating a row has side effects a generic form must not trigger
// (invitations mint a real invite token; organisations needs a unique slug
// and has no organisation_id column for the caller to add).
// Select-field options for insertable columns match the database CHECK
// constraints / enums exactly, so a form submission cannot violate them.

export type ExpansionField = {
  key: string
  label: string
  type: 'text' | 'textarea' | 'select' | 'date' | 'number' | 'email' | 'tel'
  required?: boolean
  options?: string[]
  help?: string
  placeholder?: string
}

export interface PageExpansion {
  workflow: string[]
  fields: ExpansionField[]
  checklist: string[]
  insights: string[]
  liveTable?: string
  liveTitleField?: string
  liveStatusField?: string
  liveInsertFields?: string[]
  emptyTitle: string
  emptySub: string
  createLabel: string
  /** False = this dataset is never created from a generic page. Organisations
   *  are created only in Organisation Management (owner direction 2026-12-23). */
  canCreate?: boolean
  /** Extra depth (other agents may ignore): headline measures for this page. */
  kpiLabels: string[]
  /** Roadmap bulk actions for a multi-selected row set — NOT wired yet;
   *  GenericPage labels them as roadmap. Wired bulk actions are advance
   *  status, mark reviewed, export selected and delete/hide selected. */
  bulkActions: string[]
  /** Extra depth: suggested keyboard shortcuts for this page. */
  shortcuts: { keys: string; action: string }[]
  /** Extra depth: heading used when printing/exporting this page. */
  printTitle?: string
}

// ── Field builders ──────────────────────────────────────────────────────────
type Opts = Partial<Omit<ExpansionField, 'key' | 'label' | 'type'>>
const tx = (key: string, label: string, o: Opts = {}): ExpansionField => ({ key, label, type: 'text', ...o })
const ta = (key: string, label: string, o: Opts = {}): ExpansionField => ({ key, label, type: 'textarea', ...o })
const sel = (key: string, label: string, options: string[], o: Opts = {}): ExpansionField =>
  ({ key, label, type: 'select', options, ...o })
const dt = (key: string, label: string, o: Opts = {}): ExpansionField => ({ key, label, type: 'date', ...o })
const num = (key: string, label: string, o: Opts = {}): ExpansionField => ({ key, label, type: 'number', ...o })
const em = (key: string, label: string, o: Opts = {}): ExpansionField => ({ key, label, type: 'email', ...o })
const tel = (key: string, label: string, o: Opts = {}): ExpansionField => ({ key, label, type: 'tel', ...o })

const SECTORS = ['disability', 'aged_home_care', 'mental_health', 'youth', 'family', 'security', 'other']
const ROLES = ['developer', 'org_admin', 'coordinator', 'support_worker', 'participant', 'family']
const PRIORITIES = ['low', 'normal', 'high', 'urgent']

interface ModuleSpec {
  workflow: string[]
  fields: ExpansionField[]
  checklist: string[]
  insights: string[]
  kpiLabels: string[]
  bulkActions: string[]
  liveTable?: string
  liveTitleField?: string
  liveStatusField?: string
  liveInsertFields?: string[]
  emptyTitle: string
  emptySub: string
  createLabel: string
  canCreate?: boolean
}

// ── Per-dataset modules ─────────────────────────────────────────────────────
const MODULES: Record<string, ModuleSpec> = {
  participants: {
    workflow: ['Referral received', 'Intake & assessment', 'Agreement signed', 'Active supports', 'Plan review', 'Transition / exit'],
    fields: [
      tx('display_name', 'Display name', { required: true, placeholder: 'e.g. Alex M.', help: 'Name staff and family use day to day. Must not be blank.' }),
      sel('sector', 'Sector', SECTORS, { required: true, help: 'Drives terminology, templates and reporting for this person.' }),
      sel('risk_level', 'Risk level', ['low', 'medium', 'high', 'critical'], { help: 'Highest current risk across health, behaviour and environment. Review after every incident.' }),
      ta('support_needs', 'Support needs', { placeholder: 'Mobility, personal care, community access, overnight support…' }),
      ta('communication', 'Communication needs', { placeholder: 'How they communicate, aids used, easy-read or interpreter needs…' }),
      ta('allergies', 'Allergies & medical alerts', { help: 'Shown on shift cards and emergency plans. Write “NKDA” if none known.' }),
      tx('emergency_contact_role', 'Emergency contact (role)', { placeholder: 'e.g. Mother — first call', help: 'Role only here; phone numbers belong in the contacts record.' }),
      ta('behaviour_strategies', 'Behaviour support strategies', { placeholder: 'What works, early signs, de-escalation steps…' }),
      tx('ndis_number', 'NDIS number', { help: '9 digits. Stored on the participant record only — never in notes or exports by default.' }),
      dt('plan_end', 'Plan end date', { help: 'Review preparation should start 90 days before this date.' }),
      tx('coordinator', 'Coordinator', { placeholder: 'Named coordinator responsible for reviews' }),
      ta('notes', 'Notes', { placeholder: 'Anything the team must know that does not fit above…' }),
    ],
    checklist: [
      'Consent and privacy forms signed and filed',
      'Service agreement signed before first billable shift',
      'Emergency plan and medical alerts verified with family/guardian',
      'Risk assessment current (reviewed within 12 months or after last incident)',
      'Behaviour support plan in place if restrictive practices are used',
      'Funding buckets loaded and matched to the plan document',
      'Key contacts, guardian/nominee and decision-makers recorded',
      'First roster published with workers briefed on alerts',
    ],
    insights: [
      'Whose plan ends in the next 90 days without a review booked?',
      'Which participants have funding burning faster than the plan period allows?',
      'Who has had 3+ incidents this quarter — is the support plan keeping up?',
      'Which participants have no goal progress evidence in 30 days?',
      'Where are restrictive practices used without a current authorisation?',
      'Which houses carry the highest combined risk level tonight?',
      'Who is waitlisted longest, and what capacity would unblock them?',
    ],
    kpiLabels: ['Active participants', 'Plans ending ≤90 days', 'High/critical risk', 'Funding remaining %', 'Reviews overdue', 'Waitlist'],
    bulkActions: ['Export selected for audit', 'Assign coordinator', 'Tag for plan review', 'Print emergency profiles', 'Archive exited participants'],
    liveTable: 'participants', liveTitleField: 'display_name', liveStatusField: 'risk_level',
    liveInsertFields: ['display_name', 'sector', 'risk_level', 'support_needs', 'communication', 'allergies', 'emergency_contact_role', 'behaviour_strategies', 'notes'],
    emptyTitle: 'No participants yet',
    emptySub: 'Add your first participant to start rostering, goals and funding tracking. Demo people are labelled and never mix with real records.',
    createLabel: 'Add participant',
  },

  workers: {
    workflow: ['Applied', 'Screening & checks', 'Induction', 'Buddy shifts', 'First solo shift', 'Ongoing supervision', 'Exit / alumni'],
    fields: [
      tx('full_name', 'Full name', { required: true }),
      em('email', 'Email', { required: true, help: 'Used for the invite and roster notifications. Must be unique per worker.' }),
      tel('phone', 'Mobile', { placeholder: '04xx xxx xxx', help: 'For cover broadcasts and duress escalation.' }),
      sel('role', 'Role', ROLES, { required: true, help: 'Controls exactly what this person can see. Support workers see assigned participants only.' }),
      tx('classification', 'Award classification', { placeholder: 'e.g. SCHADS Level 2.1', help: 'Drives pay interpretation — confirm against the current award.' }),
      tx('base_location', 'Base location / house', { placeholder: 'e.g. Devonport SIL house' }),
      num('travel_radius_km', 'Travel radius (km)', { help: 'Used to rank cover offers; 0 means base location only.' }),
      num('contracted_hours', 'Contracted hours per fortnight'),
      dt('screening_expiry', 'NDIS Worker Screening expiry', { help: 'Rostering blocks automatically once this lapses.' }),
      dt('wwcc_expiry', 'WWCC / WWVP expiry'),
      dt('first_aid_expiry', 'First aid / CPR expiry'),
      ta('availability_notes', 'Availability notes', { placeholder: 'School hours only, no sleepovers, alternate weekends…' }),
      ta('skills', 'Skills & languages', { placeholder: 'Manual handling, PEG, Auslan, behaviour support…' }),
    ],
    checklist: [
      'NDIS Worker Screening verified (not just sighted) and expiry recorded',
      'WWCC/WWVP current for the state of work',
      'First aid and CPR within date for the role',
      'Induction checklist signed off by manager before solo shifts',
      'Medication competency assessed if administering medication',
      'Bank, super and tax details collected via payroll — never in chat or email',
      'Buddy shifts completed with the participants they will support',
      'Emergency contact and next of kin recorded',
    ],
    insights: [
      'Whose screening, WWCC or first aid expires in the next 30 days?',
      'Which workers are consistently over contracted hours (fatigue + cost)?',
      'Who has not had supervision in 90 days?',
      'Which houses depend on one worker for cover (single point of failure)?',
      'New starters: who is stuck in onboarding longest, and on what step?',
      'Who has the skills match for upcoming complex shifts but is under-used?',
      'Turnover and exit reasons by team this quarter — what pattern shows?',
    ],
    kpiLabels: ['Active workers', 'Credentials expiring ≤30 days', 'Hours vs contract %', 'Vacancies', 'Induction in progress', 'Turnover %'],
    bulkActions: ['Invite selected', 'Assign training', 'Export credential register', 'Broadcast cover request', 'Deactivate leavers'],
    // No live table: workers are profiles + memberships. profiles has no
    // organisation_id (self/co-member RLS) and memberships has no name or
    // created_at, so an org-scoped generic select would mislead.
    emptyTitle: 'No workers yet',
    emptySub: 'Invite your team — each person gets a role, and support workers only ever see their assigned participants.',
    createLabel: 'Invite worker',
  },

  shifts: {
    workflow: ['Draft roster', 'Published', 'Worker confirmed', 'In progress (clocked in)', 'Completed & notes written', 'Approved for payroll/claims'],
    fields: [
      tx('title', 'Shift title', { required: true, placeholder: 'e.g. Morning support — Alex M.' }),
      dt('starts_at', 'Start date', { required: true, help: 'Exact start/end times are set in Rostering; a date-only shift cannot be saved live.' }),
      dt('ends_at', 'End date', { required: true, help: 'Must be after the start. Sleepovers span two dates.' }),
      tx('location', 'Location', { placeholder: 'House, address or meeting point' }),
      sel('status', 'Status', ['scheduled', 'confirmed', 'in_progress', 'completed', 'cancelled', 'unfilled']),
      tx('participant', 'Participant', { placeholder: 'Who is being supported' }),
      tx('worker', 'Worker', { placeholder: 'Leave blank to publish as available' }),
      sel('shift_type', 'Shift type', ['standard', 'sleepover', 'active_overnight', 'broken', 'community_access', 'transport', 'group_program', 'patrol']),
      num('ratio', 'Staff ratio (workers per participant)', { placeholder: '1', help: '1 = 1:1, 0.5 = 1:2 shared support.' }),
      ta('tasks', 'Shift tasks', { placeholder: 'Personal care, meal prep, medication prompt, outing…' }),
      ta('handover', 'Handover notes', { placeholder: 'What the previous worker flagged…' }),
      num('km_estimate', 'Estimated travel (km)'),
    ],
    checklist: [
      'Worker credentialed for this participant (screening, medication, behaviour plan)',
      'Fatigue rules checked — breaks, span of hours, sleepover rest',
      'Ratio matches the roster of care / funding',
      'Participant alerts and behaviour strategies briefed',
      'Travel time and kilometres realistic between shifts',
      'Cover plan if the worker calls in sick',
      'Shift notes template linked to participant goals',
    ],
    insights: [
      'Which shifts in the next 72 hours are still unfilled, ranked by risk?',
      'Where is overtime/agency use creeping up, and why?',
      'Which workers are approaching fatigue limits this fortnight?',
      'Fill rate by house and day of week — where does the roster break?',
      'Shifts completed without notes after 24 hours (claiming risk)?',
      'Sleepover disturbances trending up for any participant?',
      'Rostered hours vs funded hours — who is over or under-serviced?',
    ],
    kpiLabels: ['Fill rate %', 'Unfilled ≤72h', 'Overtime hours', 'Agency hours', 'Notes outstanding', 'Clock variance'],
    bulkActions: ['Publish selected', 'Broadcast for cover', 'Copy to next fortnight', 'Export roster PDF', 'Cancel selected'],
    liveTable: 'shifts', liveTitleField: 'location', liveStatusField: 'status',
    // Read-only live: starts_at/ends_at are NOT NULL timestamptz with a
    // check (ends_at > starts_at); a generic date-only form cannot set
    // times safely. Shifts are created in Rostering.
    emptyTitle: 'No shifts here yet',
    emptySub: 'Build the roster or publish available shifts — workers only see shifts they are credentialed for.',
    createLabel: 'Create shift',
  },

  incidents: {
    workflow: ['Logged', 'Triaged', 'Investigating', 'Actions in progress', 'Family/guardian notified', 'Closed with lessons learned'],
    fields: [
      tx('title', 'Incident title', { required: true, placeholder: 'e.g. Fall in bathroom, no injury', help: 'Factual and specific — this title appears in board reporting.' }),
      ta('description', 'What happened', { required: true, placeholder: 'Who, what, when, where. Facts only — opinions go in the investigation.', help: 'Write it as if the Commission, family and a coroner will read it. One day they may.' }),
      sel('severity', 'Severity', ['low', 'medium', 'high', 'critical'], { required: true, help: 'Critical = death, serious injury, abuse/neglect allegation or police involvement.' }),
      sel('status', 'Status', ['open', 'triaged', 'investigating', 'actions_pending', 'closed']),
      sel('category', 'Category', ['fall', 'medication_error', 'behaviour', 'restrictive_practice', 'abuse_neglect_allegation', 'injury', 'property_damage', 'absconding', 'medical_emergency', 'whs', 'near_miss', 'other']),
      dt('occurred_at', 'Date it occurred', { required: true, help: 'Reportable-incident clocks run from awareness, not from when you log it.' }),
      tx('participant', 'Participant involved'),
      tx('location', 'Location', { placeholder: 'House / site / community venue' }),
      ta('immediate_actions', 'Immediate actions taken', { placeholder: 'First aid, 000 called, area made safe, supervisor notified…' }),
      ta('witnesses', 'Witnesses', { placeholder: 'Names and roles of everyone present' }),
      sel('reportable', 'NDIS reportable?', ['unknown', 'no', 'yes_24h', 'yes_5day'], { help: 'If unsure, treat as reportable and escalate — late notification is itself a breach.' }),
      tx('owner', 'Investigation owner'),
      dt('actions_due', 'Corrective actions due'),
    ],
    checklist: [
      'Everyone safe; first aid / 000 / police as needed',
      'Supervisor and on-call notified immediately for high/critical',
      'Reportable-incident assessment done (24-hour and 5-day clocks)',
      'Family/guardian notified (or documented why not yet)',
      'Evidence preserved — photos, charts, rosters, CCTV noted',
      'Witness statements collected while memory is fresh',
      'Restrictive practice use logged and authorised, if applicable',
      'Corrective actions assigned with owners and due dates',
      'Debrief offered to participant and workers involved',
      'Risk assessment and support plan reviewed after closure',
    ],
    insights: [
      'Incident trend by type, house and time of day — where is the pattern?',
      'Repeat incidents for the same participant: is the plan working?',
      'Reportable notifications lodged late this quarter — why?',
      'Corrective actions overdue, and who owns them?',
      'Medication errors by round/time — is it a rostering problem?',
      'Near misses logged vs incidents — is reporting culture healthy?',
      'Time from incident to family notification, by severity?',
    ],
    kpiLabels: ['Open incidents', 'High/critical open', 'Reportable due ≤24h', 'Actions overdue', 'Avg days to close', 'Repeat participants'],
    bulkActions: ['Assign investigator', 'Export for Commission', 'Mark family notified', 'Close with actions complete', 'Print incident pack'],
    liveTable: 'incidents', liveTitleField: 'title', liveStatusField: 'status',
    liveInsertFields: ['title', 'description', 'severity', 'status'],
    emptyTitle: 'No incidents recorded',
    emptySub: 'Log incidents and near misses here. A quiet register usually means under-reporting, not perfect safety.',
    createLabel: 'Log incident',
  },

  tasks: {
    workflow: ['To do', 'In progress', 'Blocked', 'In review', 'Done'],
    fields: [
      tx('title', 'Task title', { required: true, placeholder: 'e.g. Book Alex’s plan-review meeting' }),
      ta('description', 'Details', { placeholder: 'What done looks like, links, context…' }),
      sel('priority', 'Priority', PRIORITIES, { required: true }),
      sel('status', 'Status', ['todo', 'in_progress', 'done', 'cancelled']),
      dt('due_at', 'Due date', { help: 'Tasks without a due date are wishes. Set one.' }),
      tx('assignee', 'Assignee', { placeholder: 'One owner — shared ownership means no ownership' }),
      tx('participant', 'Linked participant'),
      sel('category', 'Category', ['review', 'audit', 'house_check', 'follow_up', 'admin', 'maintenance', 'training', 'family', 'other']),
      sel('recurrence', 'Recurrence', ['once', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'annually']),
      ta('evidence', 'Evidence / outcome', { placeholder: 'How completion will be proven…' }),
    ],
    checklist: [
      'One named owner and a real due date',
      'Linked to the participant, incident or property it belongs to',
      'Priority reflects risk, not who shouted loudest',
      'Recurring compliance tasks set to repeat automatically',
      'Blocked tasks escalated, not left to age quietly',
      'Completion evidence attached before closing audit tasks',
    ],
    insights: [
      'Overdue tasks by owner — who is overloaded?',
      'Ageing tasks older than 30 days: still relevant?',
      'Which automation rules create the most follow-ups?',
      'SLA breaches by category this month?',
      'Tasks created from incidents — are corrective actions closing?',
      'Workload balance across coordinators before leave periods?',
    ],
    kpiLabels: ['Open tasks', 'Overdue', 'Due this week', 'Blocked', 'Completed this week', 'Avg age (days)'],
    bulkActions: ['Reassign selected', 'Set due date', 'Mark done', 'Export task list', 'Archive cancelled'],
    liveTable: 'tasks', liveTitleField: 'title', liveStatusField: 'status',
    liveInsertFields: ['title', 'description', 'priority', 'status', 'due_at'],
    emptyTitle: 'No tasks yet',
    emptySub: 'Capture follow-ups here so reviews, audits and house checks never live in someone’s head.',
    createLabel: 'Add task',
  },

  documents: {
    workflow: ['Uploaded', 'Categorised & permissioned', 'Under review', 'Approved / current', 'Superseded', 'Archived (retention)'],
    fields: [
      tx('title', 'Document title', { required: true, placeholder: 'e.g. OT assessment — Alex M. — Mar 2026' }),
      sel('category', 'Category', ['assessment', 'support_plan', 'behaviour_plan', 'medical', 'consent', 'agreement', 'report', 'photo', 'certificate', 'policy_evidence', 'legal', 'other']),
      tx('participant', 'Participant', { help: 'Participant documents are permissioned to assigned staff and family scope.' }),
      sel('visibility', 'Visibility', ['staff_only', 'family', 'shared'], { help: 'Family/shared visibility publishes to the portal — double-check before saving.' }),
      sel('status', 'Status', ['active', 'archived']),
      dt('review_at', 'Review / expiry date', { help: 'Assessments and plans should be reviewed before the plan end date.' }),
      tx('author', 'Author / source', { placeholder: 'e.g. Dr Smith, OT — or “family supplied”' }),
      ta('summary', 'Summary', { placeholder: 'Key findings and recommendations in plain English…' }),
      sel('sensitivity', 'Sensitivity', ['standard', 'sensitive', 'legal_hold'], { help: 'Legal hold prevents deletion and export without approval.' }),
      tx('folder', 'Folder', { placeholder: 'e.g. Participants / Alex M. / Assessments' }),
    ],
    checklist: [
      'Correct participant/worker/house folder — misfiled records are privacy breaches',
      'Visibility set deliberately (staff-only is the safe default)',
      'Review/expiry date set for assessments, plans and consents',
      'Recommendations extracted into tasks or the support plan',
      'Scanned documents OCR-searchable and legible',
      'Retention period known; legal holds flagged',
      'Superseded versions archived, not deleted',
    ],
    insights: [
      'Documents expiring or due for review in 30 days?',
      'Participants missing a current support plan or emergency plan?',
      'Assessments whose recommendations never became tasks?',
      'Family-visible documents awaiting approval?',
      'Largest storage users and duplicate uploads?',
      'Evidence gaps by Practice Standard before audit?',
    ],
    kpiLabels: ['Documents', 'Due for review', 'Family-visible', 'Legal holds', 'Uploaded this week', 'Storage used'],
    bulkActions: ['Move to folder', 'Set visibility', 'Export evidence pack', 'Archive superseded', 'Request review'],
    liveTable: 'documents', liveTitleField: 'title', liveStatusField: 'status',
    // Read-only live: participant_id and storage_path are NOT NULL (storage_path
    // unique) — real documents arrive via the upload flow, not a generic form.
    emptyTitle: 'No documents yet',
    emptySub: 'Upload assessments, plans, photos and evidence into the permissioned vault. Tenant isolation is enforced server-side.',
    createLabel: 'Add document',
  },

  policies: {
    workflow: ['Draft', 'Consultation', 'Approved', 'Published', 'Staff acknowledged', 'Under review', 'Superseded'],
    fields: [
      tx('title', 'Policy title', { required: true, placeholder: 'e.g. Medication Management Policy' }),
      tx('category', 'Category', { placeholder: 'e.g. Quality & Safeguarding' }),
      ta('body', 'Policy body / summary', { placeholder: 'Purpose, scope, procedure, responsibilities…', help: 'Plain English first; legal references in an appendix.' }),
      sel('status', 'Status', ['draft', 'published', 'under_review', 'archived'], { required: true }),
      tx('owner', 'Policy owner', { placeholder: 'Role accountable for review' }),
      dt('review_date', 'Next review date', { help: 'At least annually, or sooner after incidents/standard changes.' }),
      tx('standard_clause', 'Practice Standard clause', { placeholder: 'e.g. Core Module — Medication management' }),
      sel('acknowledgement', 'Staff acknowledgement', ['required', 'optional'], { help: 'Required policies block induction sign-off until read.' }),
      ta('change_summary', 'What changed', { placeholder: 'Plain-English summary staff see when re-acknowledging…' }),
      tx('version', 'Version', { placeholder: 'e.g. 3.1' }),
    ],
    checklist: [
      'Mapped to the Practice Standard / regulation it satisfies',
      'Owner and review date set; overdue reviews escalated',
      'Plain-English change summary written for staff',
      'Acknowledgement tracking on for mandatory policies',
      'Related procedures, forms and training updated together',
      'Superseded version archived with approval record',
      'Board/executive approval recorded where required',
    ],
    insights: [
      'Policies overdue for review, by risk?',
      'Acknowledgement completion by team — who has not read the update?',
      'Standards with no current policy coverage?',
      'Policies changed after incidents — was the lesson embedded?',
      'Most-searched policies (staff are telling you what is unclear)?',
      'Audit evidence: can you prove who read which version, when?',
    ],
    kpiLabels: ['Published policies', 'Reviews overdue', 'Acknowledgement %', 'Drafts in consultation', 'Standards covered', 'Due ≤90 days'],
    bulkActions: ['Request acknowledgement', 'Export policy register', 'Assign owner', 'Archive superseded', 'Print for audit'],
    liveTable: 'policies', liveTitleField: 'title', liveStatusField: 'status',
    liveInsertFields: ['title', 'category', 'body', 'status'],
    emptyTitle: 'No policies yet',
    emptySub: 'Build the policy library mapped to Practice Standards, with staff sign-off tracked automatically.',
    createLabel: 'Add policy',
  },

  funding: {
    workflow: ['Plan approved', 'Budgets loaded', 'Supports delivered', 'Claimed / invoiced', 'Reconciled', 'Review & rollover'],
    fields: [
      tx('participant', 'Participant', { required: true }),
      sel('funding_type', 'Funding type', ['NDIS Core Supports', 'NDIS Capacity Building', 'NDIS Capital', 'Aged care (HCP)', 'CHSP', 'Youth / OOHC', 'Private', 'Other grant'], { required: true }),
      sel('management', 'Management', ['ndia', 'plan', 'self', 'aged_care', 'private'], { required: true, help: 'Determines claiming route: PACE, plan manager invoice, or participant invoice.' }),
      num('budget', 'Total budget ($)', { required: true, help: 'Must match the plan document to the cent.' }),
      num('spent', 'Spent to date ($)', { help: 'Claimed + invoiced + committed rostered supports.' }),
      dt('plan_start', 'Plan start'),
      dt('plan_end', 'Plan end', { help: 'Run-out forecasts and review prep key off this date.' }),
      tx('plan_manager', 'Plan manager / nominee', { placeholder: 'Name and contact for invoice queries' }),
      ta('stated_supports', 'Stated supports', { placeholder: 'Funding that can only be spent as stated…' }),
      ta('notes', 'Notes', { placeholder: 'Quarantined amounts, irregular payments, review evidence needed…' }),
    ],
    checklist: [
      'Budget reconciled to the signed plan document',
      'Stated vs flexible funding separated',
      'Price-guide caps applied to every line item',
      'Burn-rate forecast checked monthly, not at plan end',
      'Underspend evidence ready for plan review',
      'Plan manager details current for invoicing',
      'Rostered hours matched to funded hours weekly',
    ],
    insights: [
      'Who runs out of funding before plan end at current burn rate?',
      'Who is underspending and risks a reduced plan next review?',
      'Core vs capacity-building utilisation by participant?',
      'Claims rejected this month — top reasons?',
      'Revenue forecast from rostered hours vs budget?',
      'Stated supports unspent while flexible funding is exhausted?',
      'Plan-managed invoices ageing beyond 14 days?',
    ],
    kpiLabels: ['Total budget', 'Utilisation %', 'Forecast run-outs', 'Underspend risk', 'Claims pending', 'Revenue this month'],
    bulkActions: ['Export funding snapshot', 'Flag for review prep', 'Reconcile selected', 'Print participant statements'],
    liveTable: 'funding_plans', liveTitleField: 'funding_type', liveStatusField: 'management',
    // Read-only live: participant_id is a NOT NULL foreign key.
    emptyTitle: 'No funding plans loaded',
    emptySub: 'Load plan budgets to track utilisation, forecast run-out dates and protect participants from funding gaps.',
    createLabel: 'Add funding plan',
  },

  invoices: {
    workflow: ['Draft', 'Validated', 'Sent', 'Part-paid', 'Paid', 'Overdue → reminder', 'Void / credited'],
    fields: [
      tx('number', 'Invoice number', { required: true, placeholder: 'e.g. INV-2026-0142', help: 'Sequential and unique — gaps invite audit questions.' }),
      tx('participant', 'Participant / payer', { required: true, help: 'Plan manager, NDIA, aged-care provider or private payer.' }),
      num('amount', 'Amount ($)', { required: true, help: 'GST treatment must match your registration — no GST if not registered.' }),
      sel('status', 'Status', ['draft', 'sent', 'paid', 'overdue', 'void'], { required: true }),
      dt('issued_at', 'Issued date'),
      dt('due_at', 'Due date', { help: 'Ageing and reminders run from this date.' }),
      sel('funding_source', 'Funding source', ['NDIS plan-managed', 'NDIS self-managed', 'NDIA (PACE)', 'Aged care', 'Private', 'Other']),
      ta('line_items', 'Line items', { placeholder: 'Support item, dates, hours × rate…' }),
      tx('reference', 'Payer reference', { placeholder: 'Claim ID / purchase order / remittance ref' }),
      ta('notes', 'Notes', { placeholder: 'Disputes, part-payment arrangements, credit notes…' }),
    ],
    checklist: [
      'Support items and rates within the current price guide',
      'Dates, hours and worker match clocked shifts',
      'No duplicate claim for the same shift/item',
      'GST treatment correct for your registration',
      'Sent to the right plan manager/payer contact',
      'Overdue reminders scheduled at 7/14/30 days',
      'Reconciled to bank feed / remittance advice',
    ],
    insights: [
      'Ageing summary: how much is 30/60/90+ days overdue?',
      'Which plan managers pay slowest?',
      'Rejected/queried invoices by reason — fix the source?',
      'Revenue recognised vs cash received this month?',
      'Invoices drafted but never sent (leaked revenue)?',
      'Average days from shift delivery to payment?',
    ],
    kpiLabels: ['Outstanding $', 'Overdue $', 'Paid this month', 'Avg days to pay', 'Drafts unsent', 'Rejections'],
    bulkActions: ['Send reminders', 'Export to Xero/MYOB', 'Mark paid (reconciled)', 'Print statements', 'Void selected'],
    liveTable: 'invoices', liveTitleField: 'number', liveStatusField: 'status',
    liveInsertFields: ['number', 'amount', 'status', 'issued_at', 'due_at'],
    emptyTitle: 'No invoices yet',
    emptySub: 'Invoices flow from delivered shifts to plan managers and funders, with ageing and reminders built in.',
    createLabel: 'Create invoice',
  },

  agreements: {
    workflow: ['Draft', 'Sent for signature', 'Signed & active', 'Variation issued', 'Expiring → renewal', 'Ended / archived'],
    fields: [
      tx('participant', 'Participant', { required: true }),
      sel('status', 'Status', ['draft', 'sent', 'signed', 'expired', 'ended'], { required: true }),
      dt('starts_on', 'Starts', { required: true }),
      dt('ends_on', 'Ends', { help: 'Align with plan end; renewal alerts fire 60/30 days before.' }),
      ta('schedule', 'Schedule of supports', { placeholder: 'Supports, frequency, ratios, rates and travel rules…' }),
      tx('signatory', 'Signatory', { placeholder: 'Participant, nominee or guardian — and their authority' }),
      dt('signed_at', 'Signed date'),
      sel('price_basis', 'Price basis', ['NDIS price guide (current)', 'NDIS price guide (at signing)', 'Quoted / private', 'Aged-care schedule']),
      ta('cancellation_terms', 'Cancellation terms', { placeholder: 'Notice period and short-notice cancellation rules…' }),
      ta('notes', 'Notes', { placeholder: 'Variations, price-change letters sent, disputes…' }),
    ],
    checklist: [
      'Signed before billable supports commence',
      'Schedule of supports matches the funded plan',
      'Cancellation and travel terms in plain English',
      'Signatory authority verified (nominee/guardian orders sighted)',
      'Price-change variation process explained',
      'Expiry aligned to plan end with renewal owner assigned',
      'Copy given to participant/family in their format',
    ],
    insights: [
      'Agreements expiring in 60 days without renewal underway?',
      'Active participants with no signed agreement (unbillable risk)?',
      'Variations pending signature longest?',
      'Agreements whose rates lag the current price guide?',
      'Ended agreements with outstanding invoices?',
    ],
    kpiLabels: ['Active agreements', 'Expiring ≤60 days', 'Awaiting signature', 'Unsigned active supports', 'Variations pending'],
    bulkActions: ['Send renewal reminders', 'Bulk price-variation letters', 'Export agreement register', 'Archive ended'],
    liveTable: 'service_agreements', liveStatusField: 'status',
    // Read-only live: participant_id is a NOT NULL foreign key; no title column.
    emptyTitle: 'No service agreements yet',
    emptySub: 'Agreements protect participants and the organisation — signed, scheduled and renewed before funding gaps open.',
    createLabel: 'Create agreement',
  },

  medications: {
    workflow: ['Prescribed & charted', 'Pharmacy supplied', 'Round due', 'Administered & signed', 'Missed/refused escalated', 'Chart reviewed'],
    fields: [
      tx('medication', 'Medication', { required: true, placeholder: 'Generic + brand, e.g. Paracetamol (Panadol)' }),
      tx('participant', 'Participant', { required: true }),
      tx('dose', 'Dose', { required: true, placeholder: 'e.g. 500mg × 2 tablets', help: 'Exactly as charted by the prescriber — never interpret.' }),
      sel('route', 'Route', ['oral', 'topical', 'inhaled', 'eye_drops', 'ear_drops', 'injection', 'patch', 'prn', 'other']),
      tx('times', 'Administration times', { placeholder: 'e.g. 08:00, 20:00 — or PRN with protocol' }),
      ta('instructions', 'Instructions', { placeholder: 'With food, crushable?, storage, PRN maximum in 24h…' }),
      tx('prescriber', 'Prescriber', { placeholder: 'GP / psychiatrist name' }),
      num('stock_days', 'Days of stock remaining', { help: 'Reorder alerts fire under 7 days.' }),
      dt('chart_review', 'Chart review date', { help: 'Charts reviewed at least every 6 months or after hospital discharge.' }),
      ta('side_effects_watch', 'Watch for', { placeholder: 'Side effects and what to do if seen…' }),
      sel('authority', 'Authority', ['self_administer', 'prompt_only', 'administer', 'nurse_only'], { help: 'Only competency-assessed, authorised workers may administer.' }),
    ],
    checklist: [
      'Chart signed by prescriber and current (post-discharge reconciliation done)',
      'Five rights checked every round: person, medication, dose, route, time',
      'PRN protocol states indication, max dose and effect recording',
      'Webster-pack / stock reconciled with pharmacy',
      'Missed, refused and withheld doses escalated same shift',
      'Only authorised, competency-assessed workers on the round',
      'Errors logged as incidents, not quietly corrected',
      'Storage secure, temperature-checked, expired stock removed',
    ],
    insights: [
      'Missed/refused doses by time of day — rostering or behaviour pattern?',
      'PRN use trending up for any participant (review trigger)?',
      'Stock under 7 days across houses?',
      'Charts overdue for prescriber review?',
      'Medication errors by type this quarter?',
      'Rounds signed late or retrospectively — audit risk?',
    ],
    kpiLabels: ['Rounds due today', 'Missed/refused (7d)', 'PRN administrations', 'Low stock', 'Charts review due', 'Errors (30d)'],
    bulkActions: ['Print medication charts', 'Export administration record', 'Flag low stock to pharmacy', 'Assign round'],
    liveTable: 'medication_charts', liveTitleField: 'medication',
    // Read-only live: participant_id is a NOT NULL foreign key. Administration
    // outcomes are recorded in the eMAR flow, never via a generic form.
    emptyTitle: 'No medication charts yet',
    emptySub: 'Charts, rounds and PRN protocols live here — signed on device, escalated when missed.',
    createLabel: 'Add medication chart',
  },

  goals: {
    workflow: ['Goal set with participant', 'Baseline measured', 'Active — evidence gathering', 'Progress reviewed', 'Achieved / revised', 'Reported at plan review'],
    fields: [
      tx('title', 'Goal', { required: true, placeholder: 'In the participant’s words, e.g. “Cook dinner by myself”' }),
      tx('participant', 'Participant', { required: true }),
      ta('description', 'What success looks like', { placeholder: 'SMART detail: specific, measurable, and why it matters to them…' }),
      tx('category', 'Category', { placeholder: 'e.g. Daily living, Community, Employment, Health' }),
      sel('status', 'Status', ['active', 'achieved', 'paused', 'cancelled'], { required: true }),
      num('progress_percent', 'Progress %', { help: '0–100, backed by evidence — not optimism.' }),
      dt('target_date', 'Target date'),
      ta('baseline', 'Baseline', { placeholder: 'Where things stand today, measured how…' }),
      ta('strategies', 'Strategies & supports', { placeholder: 'Who does what, how often, with what equipment…' }),
      ta('evidence', 'Evidence so far', { placeholder: 'Notes, photos, measures that prove progress…' }),
      tx('ndis_outcome', 'NDIS outcome domain', { placeholder: 'e.g. Daily living; Social & community participation' }),
    ],
    checklist: [
      'Goal written in the participant’s own words',
      'Baseline measured before supports start',
      'Linked to the NDIS plan outcome it evidences',
      'Shift-note templates prompt for goal evidence',
      'Progress reviewed with participant at least quarterly',
      'Stalled goals discussed with the team, not left to drift',
      'Achievement celebrated and reported at plan review',
    ],
    insights: [
      'Goals with no evidence in 30 days?',
      'Progress by outcome domain across the service?',
      'Goals achieved early — ready to stretch?',
      'Participants with no active goal (plan-review risk)?',
      'Which strategies correlate with fastest progress?',
      'Goal attainment scaling summary for the board/funder?',
    ],
    kpiLabels: ['Active goals', 'Achieved this quarter', 'Stalled >30d', 'Avg progress %', 'Reviews due', 'No-goal participants'],
    bulkActions: ['Export goal evidence pack', 'Flag stalled goals', 'Print participant goal sheet', 'Archive achieved'],
    liveTable: 'participant_goals', liveTitleField: 'title', liveStatusField: 'status',
    // Read-only live: participant_id is a NOT NULL foreign key.
    emptyTitle: 'No goals tracked yet',
    emptySub: 'Participant goals with real evidence — the difference between a plan review that argues and one that proves.',
    createLabel: 'Add goal',
  },

  risks: {
    workflow: ['Identified', 'Assessed (likelihood × consequence)', 'Controls in place', 'Residual risk accepted', 'Monitored', 'Reviewed / closed'],
    fields: [
      tx('title', 'Risk title', { required: true, placeholder: 'e.g. Falls during night-time toileting' }),
      sel('category', 'Category', ['participant_safety', 'clinical', 'behaviour', 'whs', 'financial', 'compliance', 'workforce', 'property', 'reputation', 'strategic'], { required: true }),
      ta('description', 'Risk description', { placeholder: 'Cause → event → consequence, in plain English…' }),
      sel('likelihood', 'Likelihood', ['rare', 'unlikely', 'possible', 'likely', 'almost_certain'], { required: true }),
      sel('consequence', 'Consequence', ['insignificant', 'minor', 'moderate', 'major', 'catastrophic'], { required: true }),
      sel('residual_rating', 'Residual rating (after controls)', ['low', 'medium', 'high', 'extreme']),
      ta('controls', 'Controls in place', { placeholder: 'Equipment, staffing, training, checks — and how you know they work…' }),
      tx('owner', 'Risk owner', { placeholder: 'Role accountable for monitoring' }),
      dt('review_date', 'Review date', { help: 'Sooner after any related incident.' }),
      ta('triggers', 'Review triggers', { placeholder: 'Incident, plan change, new medication, staffing change…' }),
      sel('status', 'Status', ['open', 'monitoring', 'accepted', 'closed']),
    ],
    checklist: [
      'Scored with the same matrix across the organisation',
      'Controls are specific, owned and testable — not “staff to be careful”',
      'Residual rating within risk appetite or escalated to board',
      'Workers who carry the risk have read and signed the assessment',
      'Review triggers wired to incidents and plan changes',
      'Extreme/high risks reported to executives monthly',
    ],
    insights: [
      'High/extreme residual risks by category and owner?',
      'Risks whose controls failed in recent incidents?',
      'Assessments overdue for review?',
      'New risks emerging from incident trends?',
      'Risk appetite breaches needing board decisions?',
      'Houses/participants with compounding risk signals?',
    ],
    kpiLabels: ['Open risks', 'High/extreme residual', 'Reviews overdue', 'Controls tested', 'Appetite breaches'],
    bulkActions: ['Export risk register', 'Assign owners', 'Schedule reviews', 'Print board summary'],
    // No live table: there is no risks/risk_assessments table in the migrations.
    emptyTitle: 'No risks registered',
    emptySub: 'Register participant, WHS and organisational risks with controls that can actually be tested.',
    createLabel: 'Add risk',
  },

  training: {
    workflow: ['Assigned', 'In progress', 'Completed & assessed', 'Certificate filed', 'Refresher due', 'Expired → roster block'],
    fields: [
      tx('title', 'Course / module title', { required: true, placeholder: 'e.g. NDIS Worker Orientation Module' }),
      tx('category', 'Category', { placeholder: 'e.g. Mandatory, Clinical, Behaviour, WHS' }),
      sel('mandatory', 'Mandatory?', ['mandatory', 'elective'], { help: 'Mandatory modules map to Practice Standards and block solo shifts.' }),
      num('due_days', 'Complete within (days of assignment)'),
      sel('delivery', 'Delivery', ['online', 'face_to_face', 'blended', 'workplace_assessment']),
      num('duration_hours', 'Duration (hours)'),
      num('refresher_months', 'Refresher cycle (months)', { help: '0 = once only. CPR is typically 12, first aid 36.' }),
      tx('provider', 'Provider', { placeholder: 'Internal, TAFE, St John, e-learning vendor…' }),
      ta('competencies', 'Competencies assessed', { placeholder: 'What the worker must demonstrate, not just watch…' }),
      sel('audience', 'Audience', ['all_staff', 'support_workers', 'coordinators', 'managers', 'new_starters', 'specific_house']),
      ta('notes', 'Notes', { placeholder: 'Booking links, cost, prerequisites…' }),
    ],
    checklist: [
      'Mandatory modules mapped to Practice Standards clauses',
      'Assigned automatically by role on day one',
      'Completion evidence filed to the credential record',
      'Overdue training escalates to team leader, then roster block',
      'Face-to-face sessions have capacity and waitlist managed',
      'Refresher cycles set so expiries never surprise anyone',
      'Content reviewed after incidents and standard changes',
    ],
    insights: [
      'Completion % by team and module — where are the gaps?',
      'Overdue mandatory training and roster impact?',
      'Time-to-competency for new starters?',
      'Training vs incident correlation (does it work)?',
      'Refresher demand forecast next quarter (book rooms/trainers)?',
      'No-shows by session type and team?',
    ],
    kpiLabels: ['Compliance %', 'Overdue learners', 'Due ≤30 days', 'Completions this month', 'Avg quiz score', 'Sessions booked'],
    bulkActions: ['Assign to team', 'Send reminders', 'Export completion matrix', 'Book session', 'Issue certificates'],
    liveTable: 'training_courses', liveTitleField: 'title',
    liveInsertFields: ['title', 'category', 'due_days'],
    emptyTitle: 'No training catalogue yet',
    emptySub: 'Mandatory and elective learning assigned by role, with certificates flowing into credential records.',
    createLabel: 'Add course',
  },

  credentials: {
    workflow: ['Uploaded', 'Verified against source', 'Current', 'Expiring (90/30/7-day alerts)', 'Renewed', 'Expired → roster block'],
    fields: [
      tx('worker', 'Worker', { required: true }),
      tx('type', 'Credential type', { required: true, placeholder: 'e.g. NDIS Worker Screening, WWVP, HLTAID011 First Aid, CPR' }),
      dt('issued_at', 'Issued'),
      dt('expires_at', 'Expires', { required: true, help: 'Alerts fire at 90, 30 and 7 days. Mandatory credentials block rostering once lapsed.' }),
      sel('status', 'Status', ['pending', 'verified', 'expired', 'revoked']),
      tx('credential_number', 'Credential / card number', { help: 'Verify against the issuing register, not just the card photo.' }),
      tx('verified_by', 'Verified by', { placeholder: 'Name of verifier — never the worker themselves' }),
      ta('notes', 'Notes', { placeholder: 'Conditions, restrictions, renewal booked for…' }),
      sel('mandatory', 'Mandatory for rostering?', ['mandatory', 'role_specific', 'optional']),
    ],
    checklist: [
      'Verified against the issuing register (screening/WWCC portals)',
      'Expiry date taken from the credential, not the upload date',
      'Evidence file legible and stored in the vault',
      'Renewal reminders reaching the worker (email + SMS + in-app)',
      'Roster block tested — lapsed mandatory credential really blocks',
      'Revocations and conditions actioned same day',
    ],
    insights: [
      'Expiries in 90/30/7 days by team and credential type?',
      'Workers who will become unrosterable this month?',
      'Verification queue ageing — uploads waiting on managers?',
      'Credential compliance % for audit, by house?',
      'Renewal completion rate after first reminder?',
    ],
    kpiLabels: ['Compliance %', 'Expiring ≤30 days', 'Expired', 'Pending verification', 'Roster blocks active'],
    bulkActions: ['Send renewal reminders', 'Export credential register', 'Verify selected', 'Print audit evidence'],
    liveTable: 'credentials', liveTitleField: 'type', liveStatusField: 'status',
    // Read-only live: worker_id is a NOT NULL foreign key to profiles.
    emptyTitle: 'No credentials recorded',
    emptySub: 'Screening, WWCC/WWVP, first aid and qualifications — verified, expiry-tracked and roster-blocking when lapsed.',
    createLabel: 'Add credential',
  },

  leave: {
    workflow: ['Requested', 'Balance & roster impact checked', 'Approved / declined', 'Cover arranged', 'On leave', 'Returned & handed over'],
    fields: [
      tx('worker', 'Worker', { required: true }),
      sel('leave_type', 'Leave type', ['annual', 'sick_personal', 'long_service', 'parental', 'compassionate', 'unpaid', 'time_in_lieu', 'other'], { required: true }),
      dt('starts_at', 'First day', { required: true }),
      dt('ends_at', 'Last day', { required: true, help: 'Must be on/after the first day.' }),
      sel('status', 'Status', ['pending', 'approved', 'declined', 'cancelled']),
      ta('reason', 'Reason / notes', { placeholder: 'Certificate attached for sick leave over the threshold…' }),
      num('hours', 'Hours requested', { help: 'Checked against accrued balance before approval.' }),
      tx('cover_plan', 'Cover plan', { placeholder: 'Who covers their regular participants?' }),
      tx('reviewed_by', 'Reviewed by'),
    ],
    checklist: [
      'Balance sufficient (or unpaid leave agreed in writing)',
      'Roster impact previewed — regular participants covered by familiar workers',
      'Team leave calendar checked for clashes',
      'Medical certificate collected where the award/policy requires',
      'Payroll notified of leave type and hours',
      'Return-to-work handover booked for long absences',
    ],
    insights: [
      'Leave liability and balances over threshold?',
      'Unplanned absence rate by team and day of week?',
      'Approvals waiting longest — decision bottleneck?',
      'Leave clashes with school holidays / peak demand?',
      'Cover cost (overtime/agency) per leave episode?',
    ],
    kpiLabels: ['Pending requests', 'On leave today', 'Balance liability $', 'Unplanned absence %', 'Avg approval time'],
    bulkActions: ['Approve selected', 'Export leave calendar', 'Notify payroll', 'Broadcast cover needs'],
    liveTable: 'leave_requests', liveTitleField: 'leave_type', liveStatusField: 'status',
    // Read-only live: worker_id is a NOT NULL foreign key (and starts/ends are
    // timestamptz). Leave is requested from the worker's own account.
    emptyTitle: 'No leave requests',
    emptySub: 'Annual, sick and personal leave with balances, roster impact and cover planning in one place.',
    createLabel: 'Request leave',
  },

  clocks: {
    workflow: ['Shift starts', 'Clocked in (GPS checked)', 'On shift', 'Clocked out with notes', 'Variance reviewed', 'Approved for pay'],
    fields: [
      tx('worker', 'Worker', { required: true }),
      tx('shift', 'Shift', { required: true, placeholder: 'Rostered shift this clock belongs to' }),
      dt('clock_in_date', 'Clock-in date', { required: true }),
      tx('clock_in_note', 'Clock-in note', { placeholder: 'Late-start reason, participant presentation on arrival…' }),
      tx('clock_out_note', 'Clock-out note', { placeholder: 'Handover, incidents, kilometres driven…' }),
      num('km', 'Kilometres driven', { help: 'Feeds mileage claims and NDIS transport billing.' }),
      sel('variance', 'Variance', ['none', 'late_start', 'early_finish', 'overtime', 'missed_break', 'no_show']),
      ta('notes', 'Notes', { placeholder: 'GPS denied, offline clock synced later, buddy check-in…' }),
    ],
    checklist: [
      'Clock-in within geofence or variance explained',
      'Late starts and early finishes reviewed before payroll',
      'Notes, incidents and kilometres captured at clock-out',
      'Offline clocks synced and de-duplicated',
      'Sleepover disturbances recorded for allowance/claiming',
      'Timesheet approved by coordinator before pay run',
    ],
    insights: [
      'Clock vs roster variance by worker and house?',
      'Late starts clustering on particular shifts/routes?',
      'Missed breaks (award breach risk) this fortnight?',
      'Offline clocks stuck unsynced on devices?',
      'Overtime from clock data vs rostered hours?',
    ],
    kpiLabels: ['Clocked in now', 'Variances today', 'Late starts (7d)', 'Unsynced clocks', 'Hours this fortnight'],
    bulkActions: ['Approve timesheets', 'Export to payroll', 'Flag variances', 'Print clock report'],
    liveTable: 'shift_clocks', liveTitleField: 'clock_in_note',
    // Read-only live: shift_id and worker_id are NOT NULL foreign keys.
    // Clock events are created by the clock-in flow with GPS, never a form.
    emptyTitle: 'No clock events yet',
    emptySub: 'Clock in/out with location and note capture — offline-capable, payroll-ready.',
    createLabel: 'Record clock event',
  },

  properties: {
    workflow: ['Logged', 'Triaged by priority', 'Quote / contractor assigned', 'Scheduled', 'Completed & verified', 'Resident notified / closed'],
    fields: [
      tx('name', 'Property / job name', { required: true, placeholder: 'e.g. 12 Banksia St SIL house — hot water system' }),
      tx('kind', 'Type', { placeholder: 'e.g. SIL house, Office, Hub, Respite', help: 'Free text; consistent naming keeps reporting clean.' }),
      tx('address_line', 'Street address'),
      tx('suburb', 'Suburb'),
      sel('state', 'State', ['TAS', 'VIC', 'NSW', 'QLD', 'SA', 'WA', 'NT', 'ACT']),
      tx('postcode', 'Postcode', { placeholder: '4 digits' }),
      num('capacity', 'Capacity (residents / places)'),
      sel('priority', 'Priority', PRIORITIES),
      ta('description', 'Job / property details', { placeholder: 'Fault description, access notes, photos attached…' }),
      tx('contractor', 'Contractor / landlord contact'),
      dt('due_date', 'Due / lease date', { help: 'Safety-critical jobs (hot water, locks, alarms) jump the queue.' }),
      num('cost_estimate', 'Cost estimate ($)'),
      tx('site_lead', 'Site lead', { placeholder: 'Named person accountable for this site' }),
      tx('opening_hours', 'Opening hours', { placeholder: 'e.g. Mon–Fri 8:30am–5pm; 24/7 for SIL houses' }),
      ta('accessibility', 'Accessibility & transport', { placeholder: 'Step-free entry, accessible bathroom, parking, nearest bus stop…' }),
      ta('services_offered', 'Services delivered here', { placeholder: 'Programs, clinics or supports run from this site…' }),
      sel('site_status', 'Site status', ['active', 'opening_soon', 'temporarily_closed', 'closed'], { help: 'Closed sites leave rosters and pickers — archive, do not delete, so history stays intact.' }),
    ],
    checklist: [
      'Safety-critical faults triaged same day',
      'Smoke alarms, RCDs and pool fences tested on schedule',
      'Lease, SDA enrolment and insurance dates tracked',
      'Residents notified before contractors attend',
      'Quotes approved before work starts (except emergencies)',
      'Completion verified with photo evidence',
      'Recurring maintenance scheduled, not remembered',
    ],
    insights: [
      'Open jobs by priority and age — what is stuck?',
      'Compliance checks due this month by property?',
      'Maintenance spend by house vs budget?',
      'Repeat faults signalling end-of-life assets?',
      'Vacancy and occupancy by property?',
      'Lease expiries in the next 6 months?',
    ],
    kpiLabels: ['Open jobs', 'Safety-critical open', 'Checks due ≤30d', 'Occupancy %', 'Spend vs budget', 'Avg days to close'],
    bulkActions: ['Assign contractor', 'Export property register', 'Schedule compliance checks', 'Notify residents'],
    liveTable: 'locations', liveTitleField: 'name', liveStatusField: 'kind',
    liveInsertFields: ['name', 'kind', 'address_line', 'suburb', 'state', 'postcode', 'capacity'],
    emptyTitle: 'No sites or properties yet',
    emptySub: 'Hubs, offices, SIL houses and program sites for this organisation — address, capacity, leases, compliance and maintenance in one register.',
    createLabel: 'Add site / property',
  },

  fleet: {
    workflow: ['Booked', 'Pre-start check done', 'On trip (km logged)', 'Returned & fuelled', 'Servicing / repairs', 'Off-road'],
    fields: [
      tx('vehicle', 'Vehicle', { required: true, placeholder: 'e.g. Toyota HiAce — wheelchair accessible' }),
      tx('rego', 'Registration', { required: true, placeholder: 'Plate number, exactly as on the rego label' }),
      sel('vehicle_type', 'Type', ['sedan', 'suv', 'van', 'wheelchair_accessible', 'bus', 'ute', 'other']),
      num('seats', 'Seats'),
      dt('rego_expiry', 'Registration expiry', { help: 'Driving unregistered voids insurance — alerts at 30/7 days.' }),
      dt('insurance_expiry', 'Insurance expiry'),
      dt('service_due', 'Service due', { help: 'Whichever comes first: date or odometer.' }),
      num('odometer', 'Odometer (km)'),
      tx('home_base', 'Home base', { placeholder: 'House / office where it lives' }),
      ta('notes', 'Notes', { placeholder: 'Damage, child restraints, fuel card, toll tag…' }),
      sel('status', 'Status', ['available', 'booked', 'in_service', 'off_road']),
    ],
    checklist: [
      'Registration, insurance and roadworthy current',
      'Driver licence class and expiry verified for every driver',
      'Pre-start check (tyres, lights, fluids, damage) before trips',
      'Wheelchair restraints and hoist serviced on schedule',
      'Kilometres logged for NDIS transport claims',
      'Fuel, tolls and fines allocated to the right cost centre',
      'Incident/damage reports filed same day',
    ],
    insights: [
      'Rego/insurance/service expiries in 30 days?',
      'Running cost per vehicle and per kilometre?',
      'Utilisation — which vehicles sit idle, which are fought over?',
      'Driver licence expiries blocking transport rosters?',
      'Damage/incident rate by vehicle?',
      'Transport claim revenue vs fleet cost?',
    ],
    kpiLabels: ['Vehicles available', 'Expiries ≤30d', 'Km this month', 'Cost per km', 'Bookings today', 'Off-road'],
    bulkActions: ['Export fleet register', 'Book servicing', 'Send driver reminders', 'Print vehicle logbooks'],
    // No live table: there is no fleet/vehicles table in the migrations.
    emptyTitle: 'No vehicles yet',
    emptySub: 'Vehicles, servicing, registration and driver compliance — matched to transport bookings.',
    createLabel: 'Add vehicle',
  },


  assets: {
    workflow: ['Requested / approved', 'Purchased & tagged', 'In service (located & custodian named)', 'Servicing / repair', 'Returned / reallocated', 'Written off / disposed'],
    fields: [
      tx('name', 'Asset name', { required: true, placeholder: 'e.g. Ceiling hoist — Banksia house, iPad (roster), wheelchair (participant-owned)' }),
      sel('category', 'Category', ['assistive_technology', 'medical_equipment', 'it_device', 'furniture', 'appliance', 'vehicle_equipment', 'safety_equipment', 'other'], { required: true }),
      tx('serial_number', 'Serial / asset number', { help: 'From the manufacturer plate or your own asset tag — needed for warranty and insurance claims.' }),
      tx('location_site', 'Location / site', { placeholder: 'House, hub or office where it lives' }),
      tx('custodian', 'Custodian', { placeholder: 'Named person responsible for this item' }),
      sel('ownership', 'Ownership', ['organisation', 'participant', 'leased', 'donated'], { help: 'Participant-owned equipment must never be treated as an organisation asset.' }),
      dt('purchase_date', 'Purchase date'),
      dt('warranty_expiry', 'Warranty expiry'),
      dt('service_due', 'Service / test-and-tag due', { help: 'Hoists, beds, AEDs and electrical items — overdue servicing is a safety and audit risk.' }),
      num('purchase_cost', 'Purchase cost ($)'),
      sel('status', 'Status', ['in_service', 'in_storage', 'under_repair', 'missing', 'written_off', 'disposed']),
      tx('brand', 'Brand'), tx('model', 'Model'),
      sel('condition', 'Condition', ['new', 'good', 'fair', 'poor', 'damaged']),
      dt('last_service_date', 'Last service date'),
      num('maintenance_interval_days', 'Maintenance interval (days)'),
      tx('maintenance_provider', 'Maintenance provider'),
      num('residual_value', 'Residual value ($)'),
      num('useful_life_years', 'Useful life (years)', { help: 'Drives straight-line book value for insurance and replacement planning.' }),
      sel('depreciation_method', 'Depreciation method', ['straight_line', 'diminishing_value', 'none']),
      tx('insurance_policy_ref', 'Insurance policy reference'),
      ta('maintenance_notes', 'Maintenance history / notes'),
      ta('notes', 'Notes', { placeholder: 'Condition, accessories, manuals, supplier contact…' }),
    ],
    checklist: [
      'Every asset tagged with a serial or asset number and photographed',
      'Location and named custodian recorded — no orphan equipment',
      'Service, calibration and test-and-tag dates diarised with reminders',
      'Participant-owned equipment clearly separated from organisation assets',
      'Warranty and supplier details filed before the first breakdown',
      'Transfers between houses logged, not just carried over',
      'Write-offs and disposals approved and recorded for insurance/audit',
    ],
    insights: [
      'Servicing or test-and-tag overdue — which items, at which sites?',
      'Assets with no custodian or last seen months ago (shrinkage risk)?',
      'Repair costs vs replacement value — what should be retired?',
      'Warranties expiring this quarter while faults are open?',
      'Equipment idle in storage while another house hires the same item?',
      'Total asset value by site for insurance renewal?',
    ],
    kpiLabels: ['Assets in service', 'Service overdue', 'Under repair', 'Missing / unlocated', 'Warranty expiring ≤90d', 'Register value ($)'],
    bulkActions: ['Export asset register', 'Assign custodian', 'Schedule servicing', 'Print asset labels', 'Write off selected'],
    // Live table assets (migration 0022, coordinator+ RLS). Until 0022 is
    // applied + exposed, live fetch fails honestly and rows stay
    // device/demo-labelled.
    liveTable: 'assets', liveTitleField: 'name', liveStatusField: 'status',
    liveInsertFields: ['name','category','serial_number','brand','model','location_site','custodian','ownership','condition','purchase_date','warranty_expiry','service_due','last_service_date','maintenance_interval_days','maintenance_provider','maintenance_notes','purchase_cost','residual_value','useful_life_years','depreciation_method','insurance_policy_ref','status','notes'],
    emptyTitle: 'No assets recorded yet',
    emptySub: 'Record this organisation’s equipment, assistive technology and IT devices with location, custodian, service dates and book value. Live once migration 0022 is applied; device/demo rows are labelled until then.',
    createLabel: 'Add asset',
  },

  providers: {
    workflow: ['Identified', 'Credentials & insurance checked', 'Referral pathway agreed', 'Active referrals', 'Performance reviewed', 'Inactive / removed'],
    fields: [
      tx('name', 'Provider / practice name', { required: true, placeholder: 'e.g. North West Occupational Therapy' }),
      sel('discipline', 'Discipline / type', ['occupational_therapy', 'physiotherapy', 'speech_pathology', 'psychology', 'behaviour_support', 'gp_medical', 'pharmacy', 'hospital', 'dental', 'dietetics', 'social_work', 'community_service', 'other'], { required: true }),
      tx('contact_person', 'Contact person'),
      em('email', 'Email', { help: 'Referrals and reports — confirm this inbox is monitored before sending participant information.' }),
      tel('phone', 'Phone'),
      tx('suburb', 'Suburb / service area', { placeholder: 'Where they practise, and whether they travel or do telehealth' }),
      ta('referral_pathway', 'Referral pathway', { placeholder: 'Referral form, intake email, required documents, NDIS registration status…' }),
      tx('wait_time', 'Typical wait time', { placeholder: 'e.g. 6–8 weeks; urgent slots for existing clients' }),
      ta('fees', 'Fees & billing', { placeholder: 'NDIS price-guide rates, bulk-billing, gap fees, cancellation policy…' }),
      sel('consent_sharing', 'Information-sharing consent', ['consent_on_file', 'consent_per_referral', 'no_sharing'], { help: 'Participant consent governs what can be shared — never assume blanket consent.' }),
      sel('preferred', 'Preferred provider?', ['preferred', 'approved', 'use_with_caution', 'do_not_use']),
      tx('abn', 'ABN'), tx('registration_number', 'NDIS / AHPRA registration number'),
      sel('compliance_status', 'Compliance status', ['unchecked', 'verified', 'expiring', 'expired', 'suspended']),
      dt('insurance_expiry', 'Insurance expiry', { help: 'Public liability / professional indemnity — expired insurance blocks referrals.' }),
      dt('insurance_verified_date', 'Insurance verified date'),
      dt('qualifications_verified_date', 'Qualifications verified date'),
      dt('screening_verified_date', 'Screening verified date'),
      dt('last_verified_date', 'Last verified'), dt('next_review_date', 'Next review date'),
      num('report_turnaround_days', 'Report turnaround (days)'),
      tx('languages', 'Languages'), tx('website', 'Website'),
      sel('status', 'Status', ['active', 'inactive', 'removed']),
      ta('notes', 'Notes', { placeholder: 'Report quality, turnaround, cultural or language strengths…' }),
    ],
    checklist: [
      'Registration, qualifications and insurance verified for clinical providers',
      'Referral pathway and required documents recorded before first referral',
      'Participant consent confirmed before any information is shared',
      'Fees checked against the NDIS price guide where plan-funded',
      'Report turnaround expectations agreed in writing',
      'Do-not-use providers flagged with reason so staff do not re-refer',
      'Directory reviewed at least annually — contacts and wait times go stale',
    ],
    insights: [
      'Which disciplines have the longest waits — where are participants stuck?',
      'Report turnaround by provider — who delays plan reviews?',
      'Referrals concentrated on one provider (continuity risk)?',
      'Providers never used since listing — directory clutter or hidden capacity?',
      'Regional gaps: suburbs or disciplines with no approved provider?',
    ],
    kpiLabels: ['Approved providers', 'Preferred providers', 'Avg wait (weeks)', 'Referrals this quarter', 'Reports overdue', 'Do-not-use flags'],
    bulkActions: ['Export provider directory', 'Email selected providers', 'Mark preferred', 'Archive inactive providers'],
    // Live table external_providers (migration 0022, coordinator+ RLS).
    liveTable: 'external_providers', liveTitleField: 'name', liveStatusField: 'status',
    liveInsertFields: ['name','discipline','contact_person','email','phone','suburb','website','abn','registration_number','referral_pathway','wait_time','fees','languages','consent_sharing','preferred','compliance_status','insurance_expiry','insurance_verified_date','qualifications_verified_date','screening_verified_date','last_verified_date','next_review_date','report_turnaround_days','status','notes'],
    emptyTitle: 'No external providers yet',
    emptySub: 'Build this organisation’s directory of allied health, GPs, pharmacies and community services, with referral pathways, consent and insurance expiry. Live once migration 0022 is applied; device/demo rows are labelled until then.',
    createLabel: 'Add provider',
  },

  services: {
    workflow: ['Draft service', 'Priced & capacity set', 'Published to catalogue', 'Open for referrals', 'Waitlist / paused', 'Retired'],
    fields: [
      tx('name', 'Service name', { required: true, placeholder: 'e.g. Community access 1:1, SIL — shared living, Group day program' }),
      sel('category', 'Support category', ['core_daily_living', 'core_social_community', 'capacity_building_daily', 'capacity_building_social', 'therapy', 'behaviour_support', 'support_coordination', 'plan_management', 'aged_home_care', 'youth_mentoring', 'security_services', 'other'], { required: true, help: 'Map to the funder category so quotes, agreements and claims line up.' }),
      tx('line_item', 'NDIS line item / code', { placeholder: 'Support item number, if claiming through the NDIS' }),
      sel('unit', 'Unit', ['hour', 'session', 'day', 'week', 'km', 'item', 'each'], { required: true }),
      num('price', 'Price per unit ($)', { help: 'Check against the current price-guide cap before publishing. If this organisation is not GST-registered, do not add GST.' }),
      num('capacity', 'Capacity (places)', { help: 'Places available across all delivery sites.' }),
      num('waitlist', 'Current waitlist (people)'),
      tx('delivery_sites', 'Delivery sites', { placeholder: 'Hubs/houses/regions where this service runs' }),
      sel('intake_status', 'Intake status', ['open', 'waitlist_only', 'closed', 'coming_soon'], { help: 'Keep this honest — families plan around it.' }),
      ta('description', 'Plain-English description', { placeholder: 'What the service is, who it suits, what a typical session looks like…' }),
      ta('eligibility', 'Eligibility & requirements', { placeholder: 'Funding type, assessments, ratios, transport, what participants bring…' }),
      tx('support_item_name', 'Support item name'),
      num('price_cap', 'Price-guide cap ($)', { help: 'A price above the cap cannot be saved live — check the current NDIS Pricing Arrangements.' }),
      dt('price_review_date', 'Price review date'),
      sel('gst_treatment', 'GST treatment', ['gst_free', 'plus_gst', 'gst_included', 'no_gst_not_registered']),
      tx('ratio', 'Staff ratio', { placeholder: 'e.g. 1:1, 1:2, 1:4' }),
      num('min_participants', 'Minimum participants'), num('max_participants', 'Maximum participants'),
      sel('delivery_mode', 'Delivery mode', ['in_person', 'telehealth', 'hybrid', 'community']),
      sel('status', 'Catalogue status', ['draft', 'published', 'paused', 'retired']),
      ta('exclusions', 'Exclusions', { placeholder: 'What this service does not cover…' }),
    ],
    checklist: [
      'Price checked against the current NDIS price guide (or funder schedule)',
      'GST treatment correct for this organisation’s registration status',
      'Capacity and waitlist numbers match rostering reality',
      'Delivery sites named and staffed before intake opens',
      'Description written in plain English families can act on',
      'Quotes and service agreements pull from this catalogue, not old files',
      'Retired services archived so they cannot be quoted or claimed',
    ],
    insights: [
      'Which services run waitlists while others sit under capacity?',
      'Margin by service after labour cost — what subsidises what?',
      'Prices near or above price-guide caps after the latest update?',
      'Enquiries for services this organisation does not offer (growth signal)?',
      'Capacity by region vs referral demand?',
    ],
    kpiLabels: ['Services offered', 'Open for intake', 'Total capacity', 'Total waitlist', 'Avg utilisation %', 'Prices to review'],
    bulkActions: ['Export catalogue', 'Publish selected', 'Pause intake', 'Review prices'],
    // Live table services_catalogue (migration 0022, coordinator+ RLS);
    // price <= price_cap enforced in the database.
    liveTable: 'services_catalogue', liveTitleField: 'name', liveStatusField: 'intake_status',
    liveInsertFields: ['name','category','line_item','support_item_name','unit','price','price_cap','price_review_date','gst_treatment','capacity','waitlist','ratio','min_participants','max_participants','delivery_sites','delivery_mode','intake_status','status','description','eligibility','exclusions'],
    emptyTitle: 'No services in the catalogue yet',
    emptySub: 'List the supports this organisation offers, with NDIS codes, pricing against caps, capacity and delivery sites. Live once migration 0022 is applied; device/demo rows are labelled until then.',
    createLabel: 'Add service',
  },

  grants: {
    workflow: ['Opportunity identified', 'Application submitted', 'Awarded & agreement signed', 'Delivering (milestones)', 'Reporting / acquittal', 'Closed / renewed'],
    fields: [
      tx('name', 'Grant / contract name', { required: true, placeholder: 'e.g. Community Participation Grant 2026–27' }),
      tx('funder', 'Funder', { required: true, placeholder: 'Government department, council, philanthropic trust…' }),
      tx('contract_number', 'Agreement / contract number'),
      num('value', 'Total value ($)', { help: 'Whole-of-agreement value; note GST treatment in the obligations field.' }),
      dt('starts_at', 'Start date'),
      dt('ends_at', 'End date', { help: 'Renewal conversations should start 6 months before this date.' }),
      dt('reporting_due', 'Next report due'),
      dt('acquittal_due', 'Acquittal due', { help: 'Missing an acquittal can block future funding — diarise with an owner.' }),
      tx('owner', 'Owner', { placeholder: 'Named person accountable for delivery and reporting' }),
      sel('status', 'Status', ['prospect', 'applied', 'active', 'reporting', 'acquitting', 'closed', 'unsuccessful']),
      ta('obligations', 'Milestones & obligations', { placeholder: 'Outputs, KPIs, data collections (e.g. DEX), insurance, acknowledgement requirements…' }),
      ta('renewal_notes', 'Renewal / variation notes', { placeholder: 'Extension options, variation history, funder relationship notes…' }),
      tx('program', 'Program'), num('amount_received', 'Amount received ($)'),
      num('amount_spent', 'Amount spent ($)'),
      tx('reporting_frequency', 'Reporting frequency', { placeholder: 'e.g. Quarterly, 6-monthly, annual' }),
      sel('acquittal_status', 'Acquittal status', ['not_due', 'in_preparation', 'submitted', 'accepted', 'overdue']),
      tx('next_milestone', 'Next milestone'), dt('next_milestone_due', 'Next milestone due'),
      ta('variation_notes', 'Variation notes'),
    ],
    checklist: [
      'Signed agreement filed with value, dates and obligations extracted',
      'Every milestone, report and acquittal diarised with a named owner',
      'Budget tracked against actuals so underspends surface early',
      'Data collection (DEX, outputs, outcomes) running from day one, not reconstructed',
      'Variations approved in writing before scope or spend changes',
      'Acknowledgement/logo requirements met on public materials',
      'Renewal or exit plan started 6 months before the end date',
    ],
    insights: [
      'Reports and acquittals due in the next 90 days — owners ready?',
      'Funding expiring in 12 months with no renewal pipeline?',
      'Spend vs milestone progress — any grant at clawback risk?',
      'Revenue concentration: how much depends on one funder?',
      'Application success rate by funder and program area?',
    ],
    kpiLabels: ['Active agreements', 'Total value ($)', 'Reports due ≤90d', 'Acquittals outstanding', 'Expiring ≤12 months', 'Pipeline value ($)'],
    bulkActions: ['Export contract register', 'Assign owner', 'Set reporting reminders', 'Archive closed agreements'],
    // Live table grants_contracts (migration 0022, coordinator+ RLS).
    liveTable: 'grants_contracts', liveTitleField: 'name', liveStatusField: 'status',
    liveInsertFields: ['name','funder','contract_number','program','value','amount_received','amount_spent','starts_at','ends_at','reporting_due','reporting_frequency','acquittal_due','acquittal_status','next_milestone','next_milestone_due','owner','status','obligations','renewal_notes','variation_notes'],
    emptyTitle: 'No grants or contracts yet',
    emptySub: 'Register this organisation’s grant funding and service contracts with milestones, spend, acquittal dates and owners. Live once migration 0022 is applied; device/demo rows are labelled until then.',
    createLabel: 'Add grant / contract',
  },

  messages: {
    workflow: ['Draft', 'Sent', 'Delivered', 'Read', 'Replied / actioned', 'Filed to record'],
    fields: [
      tx('subject', 'Subject / thread', { required: true, placeholder: 'e.g. Weekend roster change — Banksia house' }),
      ta('body', 'Message', { required: true, placeholder: 'Plain language. No participant surnames in broadcasts.', help: 'Messages about a participant file to their record automatically.' }),
      sel('audience', 'Audience', ['team', 'house', 'coordinators', 'family', 'participant', 'all_staff']),
      sel('urgency', 'Urgency', ['normal', 'urgent', 'critical'], { help: 'Critical bypasses quiet hours — use sparingly or it stops working.' }),
      tx('participant', 'Linked participant'),
      sel('channel', 'Channel', ['in_app', 'sms', 'email', 'push']),
      dt('send_at', 'Schedule send date', { help: 'Time announcements for shift change, not midnight.' }),
      ta('template_notes', 'Template / consent notes', { placeholder: 'Opt-outs respected? Interpreter/easy-read version needed?' }),
    ],
    checklist: [
      'Right audience — no participant details to people without a need to know',
      'Consent and opt-outs respected for SMS/email broadcasts',
      'Urgent flag reserved for genuine urgency',
      'Attachments filed to the participant record',
      'After-hours escalation path stated in the message',
      'Delivery failures followed up, not ignored',
    ],
    insights: [
      'Unread critical messages older than 1 hour?',
      'Broadcast delivery/bounce rates by channel?',
      'Family response times and unanswered threads?',
      'Message volume by team — noise vs signal?',
      'Opt-out rate after campaigns?',
    ],
    kpiLabels: ['Unread', 'Urgent unacknowledged', 'Avg response time', 'Delivery rate %', 'Threads today'],
    bulkActions: ['Mark read', 'Archive threads', 'Export conversation', 'Send reminder'],
    liveTable: 'worker_messages', liveTitleField: 'body',
    // Read-only live: sender_id is a NOT NULL foreign key with no default;
    // messages are sent from the messaging flow as the signed-in user.
    emptyTitle: 'No messages yet',
    emptySub: 'Secure messaging between workers, coordinators and families — filed to the record, not lost in SMS threads.',
    createLabel: 'New message',
  },

  announcements: {
    workflow: ['Draft', 'Scheduled', 'Published', 'Read receipts coming in', 'Pinned while urgent', 'Archived'],
    fields: [
      tx('title', 'Announcement title', { required: true, placeholder: 'e.g. Banksia house closed for maintenance Friday' }),
      ta('body', 'Announcement', { required: true, placeholder: 'What, who it affects, what to do, by when…' }),
      sel('audience', 'Audience', ['all', 'staff', 'managers'], { required: true }),
      dt('expires_at', 'Expires', { help: 'Expired announcements archive themselves instead of cluttering the feed.' }),
      sel('pinned', 'Pin to top?', ['no', 'yes'], { help: 'Reserve pinning for safety/closure notices.' }),
      tx('author', 'Author / team'),
      ta('action_required', 'Action required', { placeholder: 'e.g. Confirm you have read this before your next shift' }),
      sel('channel', 'Channel', ['in_app', 'push', 'sms', 'email']),
      dt('publish_at', 'Publish date', { help: 'Schedule for shift change so night staff see it first, not last.' }),
    ],
    checklist: [
      'Audience is the smallest group that needs it',
      'One clear action with a deadline, if action is needed',
      'Timed for shift change, not overnight',
      'Read receipts monitored; non-readers chased personally',
      'Expiry set so stale notices disappear',
      'Easy-read / translated version where families are the audience',
    ],
    insights: [
      'Read rate by announcement and team?',
      'Who consistently misses announcements (access problem)?',
      'Pinned notices older than a week — still urgent?',
      'Announcement volume vs engagement trend?',
      'Safety notices acknowledged by 100% of rostered staff?',
      'Expired announcements still being acted on?',
    ],
    kpiLabels: ['Published', 'Read rate %', 'Pinned', 'Expiring this week', 'Unread by staff'],
    bulkActions: ['Pin / unpin', 'Chase non-readers', 'Archive expired', 'Republish'],
    liveTable: 'announcements', liveTitleField: 'title', liveStatusField: 'audience',
    liveInsertFields: ['title', 'body', 'audience', 'expires_at'],
    emptyTitle: 'No announcements yet',
    emptySub: 'Organisation-wide notices with read receipts, so managers know who actually saw it.',
    createLabel: 'Publish announcement',
  },

  notifications: {
    workflow: ['Triggered', 'Delivered', 'Seen', 'Actioned', 'Snoozed', 'Escalated if ignored'],
    fields: [
      tx('title', 'Notification title', { required: true }),
      ta('body', 'Detail', { placeholder: 'What happened and what to do next…' }),
      sel('category', 'Category', ['roster', 'incident', 'approval', 'credential', 'funding', 'message', 'system']),
      sel('urgency', 'Urgency', ['normal', 'urgent', 'critical'], { help: 'Critical bypasses quiet hours.' }),
      tx('recipient', 'Recipient / role'),
      tx('link', 'Links to', { placeholder: 'Record this notification opens' }),
      dt('snooze_until', 'Snooze until'),
      sel('channel', 'Channel', ['in_app', 'push', 'sms', 'email']),
      tx('escalates_to', 'Escalates to if ignored', { placeholder: 'e.g. On-call coordinator after 30 minutes' }),
    ],
    checklist: [
      'Every notification links straight to the record',
      'Critical alerts bypass quiet hours; routine ones respect them',
      'Duplicate alerts de-duplicated before they train people to ignore them',
      'Approvals actioned from the notification where safe',
      'Preferences reviewed when roles change',
    ],
    insights: [
      'Notifications ignored longest, by category?',
      'Alert volume per worker per week — fatigue risk?',
      'Critical alerts acknowledged within target?',
      'Categories generating noise without action?',
      'Escalations triggered this week — did the first alert reach the right person?',
      'Quiet-hours breaches by category?',
    ],
    kpiLabels: ['Unread', 'Critical unacked', 'Avg ack time', 'Snoozed', 'Alerts today'],
    bulkActions: ['Mark all read', 'Snooze selected', 'Export alert log'],
    liveTable: 'notifications', liveTitleField: 'title',
    // Read-only live: RLS is own-notifications only with no generic insert
    // policy; notifications are generated by system events.
    emptyTitle: 'All caught up',
    emptySub: 'Roster changes, incident alerts and approval requests land here — critical ones bypass quiet hours.',
    createLabel: 'Create notification',
  },

  organisations: {
    workflow: ['Created', 'Sectors & modules configured', 'Team invited', 'Data imported', 'Live', 'Reviewed / archived'],
    fields: [
      tx('name', 'Organisation name', { required: true, placeholder: 'Legal or trading name shown to staff and families' }),
      tx('slug', 'Workspace slug', { required: true, placeholder: 'e.g. banksia-care', help: 'Unique, lowercase, hyphens only. Hard to change later.' }),
      sel('sector', 'Primary sector', SECTORS, { required: true, help: 'Tailors terminology, hubs and templates.' }),
      sel('status', 'Status', ['active', 'trial', 'suspended', 'archived']),
      em('admin_email', 'Owner / admin email', { help: 'The owner approves every new member — nobody self-joins.' }),
      tx('abn', 'ABN', { placeholder: '11 digits', help: 'Shown on invoices; GST status drives invoice wording.' }),
      sel('gst_registered', 'GST registered?', ['no', 'yes'], { help: 'If no, invoices must not show GST or “+ GST”.' }),
      tx('timezone', 'Timezone', { placeholder: 'e.g. Australia/Hobart' }),
      ta('branding_notes', 'Branding notes', { placeholder: 'Logo, colours, email sender identity…' }),
      ta('modules', 'Modules enabled', { placeholder: 'Rostering, incidents, medication, claims, training…' }),
    ],
    checklist: [
      'Owner assigned; member approvals enforced (no open sign-up)',
      'Sector terminology and hubs configured',
      'Roles reviewed — support workers assigned-only by default',
      'Branding and email sender identity set',
      'Participants/workers imported and spot-checked',
      'Billing plan and trial dates understood',
      'Data export tested — records are always yours',
    ],
    insights: [
      'Member growth and dormant accounts by organisation?',
      'Setup completeness — what blocks billing or rostering?',
      'Module adoption by team?',
      'Pending access requests ageing?',
      'Storage and record growth trend?',
    ],
    kpiLabels: ['Members', 'Active today', 'Pending approvals', 'Setup completeness %', 'Records', 'Plan / trial days left'],
    bulkActions: ['Invite members', 'Export organisation data', 'Review access', 'Archive organisation'],
    liveTable: 'organisations', liveTitleField: 'name', liveStatusField: 'status',
    // Read-only live: organisations has no organisation_id column for the
    // caller to add, slug is unique+required, and creation runs through the
    // owner-approval onboarding flow.
    emptyTitle: 'No organisations yet',
    emptySub: 'Organisations are created only in Organisation Management. From there the owner sets the sector and invites the team — every record stays tenant-isolated.',
    createLabel: 'Organisation details',
    canCreate: false,
  },

  invites: {
    workflow: ['Invited', 'Email sent', 'Accepted & account created', 'Role approved by owner', 'Induction started', 'Expired / revoked'],
    fields: [
      em('email', 'Invitee email', { required: true, help: 'The invite link is a credential — treat it like a password and revoke if leaked.' }),
      tx('full_name', 'Full name'),
      sel('role', 'Role on acceptance', ROLES, { required: true, help: 'Least privilege first; roles can be raised later with audit.' }),
      sel('status', 'Status', ['pending', 'accepted', 'revoked', 'expired']),
      dt('expires_at', 'Invite expires', { help: 'Default 14 days. Shorter for admin roles.' }),
      tx('invited_by', 'Invited by'),
      ta('welcome_note', 'Welcome note', { placeholder: 'Team, house, first shift, buddy name…' }),
      sel('onboarding_track', 'Onboarding track', ['support_worker', 'coordinator', 'admin', 'family', 'participant']),
    ],
    checklist: [
      'Role is least-privilege for the job',
      'Invite sent to a verified personal/work email',
      'Expiry set; stale invites revoked',
      'Owner approval required before access activates',
      'Screening/WWCC collected before first shift, not after',
      'Buddy and induction booked before day one',
    ],
    insights: [
      'Invites pending longest — candidates going cold?',
      'Acceptance rate by role and source?',
      'Time from invite to first solo shift?',
      'Expired invites never re-sent?',
    ],
    kpiLabels: ['Pending invites', 'Accepted this week', 'Expired', 'Avg days to accept', 'Awaiting owner approval'],
    bulkActions: ['Resend invites', 'Revoke selected', 'Export onboarding pipeline'],
    liveTable: 'invitations', liveTitleField: 'email', liveStatusField: 'status',
    // Read-only live: inserting an invitation mints a real invite token.
    // Invites are sent from the member-management flow, not a generic form.
    emptyTitle: 'No invitations yet',
    emptySub: 'Invite workers, coordinators and family with a role and expiry — the owner approves every join.',
    createLabel: 'Send invitation',
  },

  activity: {
    workflow: ['Event occurs', 'Recorded to feed', 'Filtered / digested', 'Mentioned users notified', 'Reviewed', 'Archived'],
    fields: [
      tx('summary', 'Event summary', { required: true, placeholder: 'e.g. Shift filled — Banksia house, Saturday night' }),
      tx('verb', 'Event type', { placeholder: 'e.g. shift.filled, incident.logged, note.submitted' }),
      tx('entity', 'Record type', { placeholder: 'e.g. shifts, incidents, participants' }),
      sel('importance', 'Importance', ['routine', 'notable', 'critical']),
      tx('actor', 'Actor', { placeholder: 'Who did it (or “system”)' }),
      ta('detail', 'Detail', { placeholder: 'Context a coordinator needs at a glance…' }),
      dt('occurred_at', 'Date'),
      tx('team', 'Team / house'),
      sel('follow_up', 'Follow-up needed', ['none', 'review', 'action', 'escalate']),
    ],
    checklist: [
      'Feed respects role permissions — no leaking records via activity',
      'Mentions surface first for the mentioned user',
      'Critical events also notify, not just appear in the feed',
      'Daily digest available instead of real-time noise',
      'Participant content minimised in summaries',
    ],
    insights: [
      'Busiest houses/teams by event volume?',
      'After-hours activity spikes worth reviewing?',
      'Events nobody actioned (mentions without reply)?',
      'System vs human event ratio?',
      'Houses with no activity logged — quiet, or not recording?',
      'Incident/note events spiking after roster changes?',
    ],
    kpiLabels: ['Events today', 'Mentions of you', 'Critical events', 'Active users', 'Unacknowledged'],
    bulkActions: ['Mark mentions read', 'Export activity log', 'Switch to daily digest'],
    liveTable: 'activity_events', liveTitleField: 'summary', liveStatusField: 'verb',
    // Read-only live: activity is system-generated (verb/entity NOT NULL).
    emptyTitle: 'Nothing has happened yet',
    emptySub: 'Shift fills, notes, incidents and approvals stream here as they happen, filtered to what you may see.',
    createLabel: 'Record activity',
  },

  audit: {
    workflow: ['Action performed', 'Logged immutably', 'Monitored for anomalies', 'Reviewed', 'Exported for investigators', 'Retained per policy'],
    fields: [
      tx('action', 'Action', { required: true, placeholder: 'e.g. record.export, login, role.change' }),
      tx('entity', 'Record type'),
      tx('actor', 'Actor', { placeholder: 'User, role, IP/device where relevant' }),
      sel('risk', 'Risk', ['normal', 'elevated', 'high', 'critical']),
      ta('detail', 'Detail', { placeholder: 'Before/after values for changed fields…' }),
      dt('occurred_at', 'Date'),
      tx('reason', 'Reason given', { placeholder: 'Required for break-glass and permission changes' }),
      tx('ip_device', 'IP / device'),
      sel('review_status', 'Review status', ['unreviewed', 'reviewed_ok', 'investigating', 'closed']),
    ],
    checklist: [
      'Audit log is append-only — nobody edits history',
      'Bulk exports and impossible-travel logins alert admins',
      'Break-glass access always carries a reason',
      'Permission changes audited with before/after',
      'Exports for auditors are reproducible and timestamped',
      'Retention meets privacy and funding requirements',
    ],
    insights: [
      'Bulk exports or unusual access patterns this week?',
      'Dormant admin accounts still enabled?',
      'Failed logins by account/IP?',
      'Break-glass uses awaiting review?',
      'Records accessed by staff with no assignment link?',
    ],
    kpiLabels: ['Events today', 'High-risk events', 'Exports', 'Failed logins', 'Break-glass uses', 'Admin accounts'],
    bulkActions: ['Export audit trail', 'Flag for investigation', 'Print access review'],
    liveTable: 'audit_log', liveTitleField: 'action', liveStatusField: 'risk',
    // Read-only live, always: audit entries are written by the system and
    // read under developer/org_admin RLS only.
    emptyTitle: 'No audit events',
    emptySub: 'Every create, update, delete, login and export — who did it, when, and what changed.',
    createLabel: 'Record audit event',
  },
}

const GENERIC: ModuleSpec = {
  workflow: ['Draft', 'In progress', 'In review', 'Approved', 'Active', 'Archived'],
  fields: [
    tx('title', 'Title', { required: true }),
    ta('description', 'Description', { placeholder: 'What this is and why it matters…' }),
    sel('status', 'Status', ['draft', 'in_progress', 'in_review', 'approved', 'active', 'archived'], { required: true }),
    sel('priority', 'Priority', PRIORITIES),
    tx('owner', 'Owner', { placeholder: 'One named owner' }),
    dt('due_date', 'Due date'),
    tx('participant', 'Linked participant'),
    tx('location', 'Location'),
    ta('notes', 'Notes'),
    ta('evidence', 'Evidence / outcome', { placeholder: 'How completion will be proven…' }),
  ],
  checklist: [
    'Owner and due date set',
    'Linked to the participant, house or record it belongs to',
    'Permissions checked — only the right roles can see it',
    'Evidence attached before marking complete',
    'Review date set so it does not go stale',
    'Archived (not deleted) when finished',
  ],
  insights: [
    'What is overdue or ageing without an owner?',
    'Where is work piling up by team or house?',
    'What changed this week that needs a decision?',
    'Which items have no evidence attached?',
    'What should be archived to keep this list honest?',
  ],
  kpiLabels: ['Open items', 'Overdue', 'Due this week', 'Completed', 'Unassigned'],
  bulkActions: ['Assign owner', 'Set due date', 'Export list', 'Archive selected'],
  emptyTitle: 'Nothing here yet',
  emptySub: 'Create the first record — it stays scoped to your organisation and role permissions.',
  createLabel: 'Create record',
}

// Group-level workflow flavour when a page has no dataset (or a generic one).
const GROUP_WORKFLOW: Record<string, string[]> = {
  'Home': ['Signals gathered', 'Exceptions highlighted', 'Decisions queued', 'Actions assigned', 'Outcomes reviewed'],
  Today: ['Planned', 'In progress', 'Handed over', 'Completed', 'Reviewed'],
  People: ['Referral received', 'Assessed', 'Active', 'Reviewed', 'Transitioned'],
  Operations: ['Planned', 'Rostered / booked', 'In progress', 'Completed', 'Reconciled'],
  'Safety & Compliance': ['Identified', 'Triaged', 'Controlled', 'Evidence filed', 'Reviewed'],
  'Money & Funding': ['Draft', 'Validated', 'Sent / claimed', 'Paid', 'Reconciled'],
  'Learning & Training': ['Assigned', 'In progress', 'Completed', 'Certificate filed', 'Refresher due'],
  'Forge AI': ['Prompt / request', 'Draft generated', 'Human review', 'Approved & filed', 'Feedback logged'],
  'Communication & Documents': ['Drafted', 'Reviewed', 'Published / sent', 'Acknowledged', 'Archived'],
  'Administration': ['Requested', 'Reviewed', 'Approved', 'Applied', 'Audited'],
  'Developer Tools': ['Designed', 'Built', 'Tested', 'Deployed', 'Monitored'],
}

// ── Page-id / keyword tailoring ─────────────────────────────────────────────
interface Patch {
  workflow?: string[]
  addFields?: ExpansionField[]
  checklist?: string[]
  insights?: string[]
  kpis?: string[]
  bulk?: string[]
  createLabel?: string
  /** liveTable: null clears the dataset live mapping for this page. */
  liveTable?: string | null
  liveTitleField?: string | null
  liveStatusField?: string | null
  liveInsertFields?: string[] | null
}

const ID_OVERRIDES: Record<string, Patch> = {
  CRMReferrals: {
    workflow: ['Enquiry', 'Triage', 'Assessment', 'Quote', 'Onboarding', 'Active', 'Waitlist / declined'],
    addFields: [
      tx('display_name', 'Person referred', { required: true }),
      tx('source', 'Referral source', { placeholder: 'Support coordinator, hospital, family, self…' }),
      sel('sector', 'Sector', SECTORS),
      sel('stage', 'Stage', ['enquiry', 'triage', 'assessment', 'quote', 'onboarding', 'active', 'declined', 'waitlist'], { required: true }),
      ta('summary', 'Summary of needs', { placeholder: 'Supports sought, urgency, funding status…' }),
      tx('next_action', 'Next action', { help: 'No family left waiting without an update — every referral has a next step and date.' }),
      dt('due_at', 'Next action due'),
    ],
    checklist: ['Acknowledged to referrer/family within 2 business days', 'Capacity honestly assessed before promising start dates', 'Waitlist position and review date communicated'],
    insights: ['Waitlist by urgency and days waiting?', 'Conversion enquiry → active, by source?', 'Referrals with no next action or overdue follow-up?'],
    kpis: ['Open referrals', 'Waitlisted', 'Avg days to onboard'],
    liveTable: 'referrals', liveTitleField: 'display_name', liveStatusField: 'stage',
    liveInsertFields: ['display_name', 'source', 'sector', 'summary', 'stage', 'next_action', 'due_at'],
    createLabel: 'Log referral',
  },
  RecruitmentPipeline: {
    workflow: ['Applied', 'Screening', 'Interview', 'Checks', 'Induction', 'First shift', 'Rejected / withdrawn'],
    addFields: [
      tx('display_name', 'Candidate name', { required: true }),
      tx('role_applied', 'Role applied for'),
      sel('stage', 'Stage', ['applied', 'screening', 'interview', 'checks', 'induction', 'first_shift', 'rejected'], { required: true }),
      sel('screening_status', 'Screening status', ['pending', 'in_progress', 'cleared', 'barred', 'not_required']),
      tx('next_action', 'Next action'),
      em('email', 'Candidate email'),
      tel('phone', 'Candidate mobile'),
    ],
    checklist: ['Screening and WWVP gates passed before rostering', 'Reference checks completed and filed', 'Induction and buddy shifts booked'],
    insights: ['Time-to-fill by role and location?', 'Candidates stuck in checks longest?', 'Drop-off stage — where do good candidates leave?'],
    kpis: ['Candidates in pipeline', 'In checks', 'Time-to-fill (days)'],
    liveTable: 'recruitment_candidates', liveTitleField: 'display_name', liveStatusField: 'stage',
    liveInsertFields: ['display_name', 'role_applied', 'stage', 'screening_status', 'next_action'],
    createLabel: 'Add candidate',
  },
  BehaviourSupportCentre: {
    workflow: ['Plan drafted by practitioner', 'Authorised', 'Strategies in use', 'Usage logged & debriefed', 'Monthly reporting', 'Plan reviewed / reduced'],
    addFields: [
      tx('participant', 'Participant', { required: true }),
      tx('practitioner', 'Behaviour support practitioner'),
      ta('strategies', 'Positive strategies', { placeholder: 'Proactive, skill-building and reactive strategies…' }),
      ta('triggers', 'Known triggers', { placeholder: 'Early signs and environmental triggers…' }),
      ta('deescalation', 'De-escalation steps', { placeholder: 'Least-restrictive first, every time…' }),
      dt('review_at', 'Plan review date'),
    ],
    checklist: ['Only assigned participants’ plans visible to support workers', 'Restrictive practices authorised and reported monthly', 'Debrief after every use, with the participant where possible'],
    insights: ['Restrictive practice use trending down per participant?', 'Plans overdue for practitioner review?', 'Incidents where strategies were not followed — training gap?'],
    liveTable: 'behaviour_support_plans', liveTitleField: null, liveStatusField: 'status', liveInsertFields: null,
    createLabel: 'Add behaviour support plan',
  },
  RestrictivePractices: {
    addFields: [
      tx('participant', 'Participant', { required: true }),
      sel('kind', 'Practice type', ['physical', 'chemical', 'mechanical', 'environmental', 'seclusion'], { required: true }),
      sel('authorised', 'Authorised?', ['yes', 'no', 'emergency_unplanned']),
      dt('authorisation_expires_at', 'Authorisation expires'),
      num('duration_minutes', 'Duration (minutes)'),
      ta('debrief', 'Debrief notes', { placeholder: 'What happened before, during, after — and what changes next time…' }),
    ],
    checklist: ['Authorisation current for this practice and participant', 'Monthly Commission reporting up to date', 'Reduction plan progress evidenced'],
    liveTable: 'restrictive_practices', liveTitleField: 'kind', liveStatusField: null, liveInsertFields: null,
    createLabel: 'Log restrictive practice use',
  },
  QualitySafeguarding: {
    workflow: ['Complaint logged', 'Acknowledged (timer running)', 'Investigating', 'Action plan', 'Review with complainant', 'Closed & learned'],
    addFields: [
      tx('display_name', 'Complainant / participant'),
      tx('category', 'Category', { placeholder: 'e.g. Service quality, Staff conduct, Communication, Billing' }),
      ta('summary', 'Complaint summary', { required: true, placeholder: 'In the complainant’s words where possible…' }),
      sel('status', 'Status', ['logged', 'acknowledged', 'investigating', 'action_plan', 'review', 'closed'], { required: true }),
      tx('next_action', 'Next action'),
      dt('due_at', 'Response due', { help: 'Acknowledgement and resolution timers are audit evidence.' }),
    ],
    checklist: ['Acknowledged within policy timeframe', 'Complainant offered advocacy and interpreter support', 'Corrective actions tracked to closure, not just promised'],
    insights: ['Complaint themes by house/service?', 'Acknowledgement/resolution times vs policy?', 'Repeat complaints — systemic fix needed?'],
    kpis: ['Open complaints', 'Ack overdue', 'Avg days to close'],
    liveTable: 'complaints', liveTitleField: 'summary', liveStatusField: 'status',
    liveInsertFields: ['display_name', 'category', 'summary', 'status', 'next_action', 'due_at'],
    createLabel: 'Log complaint',
  },
  ShiftNotes: {
    workflow: ['Draft during shift', 'Submitted at clock-out', 'Coordinator review', 'Returned for edit / approved', 'Locked & filed'],
    addFields: [
      tx('participant', 'Participant', { required: true }),
      ta('body', 'Progress note', { required: true, placeholder: 'What happened, goal progress, health/behaviour observations, handover…', help: 'Objective, respectful, written as if the participant will read it — they can.' }),
      sel('source', 'Source', ['manual', 'voice', 'voice_transcript', 'dictation', 'import', 'ai_draft'], { help: 'AI drafts are labelled and human-approved before filing.' }),
    ],
    checklist: ['Note written before clock-out, not days later', 'Goal evidence captured, not just “good shift”', 'Incidents and PRN effects cross-referenced'],
    liveTable: 'progress_notes', liveTitleField: 'body', liveStatusField: 'source', liveInsertFields: null,
    createLabel: 'Write shift note',
  },
  VoiceNotes: {
    addFields: [
      tx('participant', 'Participant', { required: true }),
      ta('body', 'Dictated note (review before saving)', { required: true, help: 'Speech is transcribed on-device in en-AU; no audio is uploaded. Always review names and medication words.' }),
      sel('source', 'Source', ['voice', 'voice_transcript', 'dictation', 'manual']),
    ],
    checklist: ['Transcript reviewed — names, doses and times checked', 'Typing fallback offered where dictation struggles'],
    liveTable: 'progress_notes', liveTitleField: 'body', liveStatusField: 'source', liveInsertFields: null,
    createLabel: 'Dictate note',
  },
  Forms: {
    addFields: [
      tx('name', 'Form name', { required: true, placeholder: 'e.g. House safety check — weekly' }),
      ta('description', 'Purpose', { placeholder: 'Who completes it, how often, where responses go…' }),
      sel('status', 'Status', ['draft', 'published', 'archived'], { required: true, help: 'Support workers only see assigned, published forms.' }),
      sel('audience', 'Assigned to', ['support_workers', 'coordinators', 'all_staff', 'families']),
    ],
    checklist: ['Form building restricted to coordinators/admins', 'Responses route to tasks/records automatically'],
    liveTable: 'custom_forms', liveTitleField: 'name', liveStatusField: 'status',
    liveInsertFields: ['name', 'description', 'status'],
    createLabel: 'Create form',
  },
  DocumentCreator: {
    addFields: [
      tx('name', 'Template name', { required: true, placeholder: 'e.g. Plan review letter' }),
      tx('kind', 'Template kind', { required: true, placeholder: 'e.g. letter, report, care_plan, agreement' }),
      ta('body', 'Template body', { placeholder: 'Merge fields like {{participant_name}} are filled from the record…' }),
      sel('status', 'Status', ['draft', 'active', 'archived'], { required: true }),
    ],
    checklist: ['Approval workflow before anything is sent', 'Sent copies filed to the record automatically'],
    liveTable: 'document_templates', liveTitleField: 'name', liveStatusField: 'status',
    liveInsertFields: ['kind', 'name', 'body', 'status'],
    createLabel: 'Create template',
  },
  EmergencyPlans: {
    addFields: [
      tx('participant', 'Participant', { required: true }),
      ta('allergies', 'Allergies'),
      ta('conditions', 'Conditions paramedics must know'),
      ta('medications', 'Current medications'),
      ta('action_plan', 'Emergency action plan', { placeholder: 'Step-by-step for seizure, anaphylaxis, evacuation…' }),
      dt('review_at', 'Review date'),
    ],
    checklist: ['Evacuation drill completed and recorded', 'Offline access tested for network outages', 'Assembly point and warden known to every worker'],
    liveTable: 'emergency_plans', liveTitleField: null, liveStatusField: null, liveInsertFields: null,
    createLabel: 'Add emergency plan',
  },
  PrivacyConsentRegister: {
    addFields: [
      tx('participant', 'Person', { required: true }),
      tx('consent_type', 'Consent type', { required: true, placeholder: 'e.g. Photos, Information sharing, Research, Telehealth recording' }),
      ta('scope', 'Scope', { placeholder: 'Exactly what was consented to, and what was not…' }),
      sel('granted', 'Granted?', ['granted', 'refused', 'withdrawn']),
      dt('expires_at', 'Expires'),
      tx('recorded_by', 'Recorded by / witness'),
    ],
    checklist: ['Guardian/nominee authority sighted where they consent for another', 'Withdrawal effects actioned downstream (portal, photos, sharing)'],
    liveTable: 'consent_records', liveTitleField: 'consent_type', liveStatusField: null, liveInsertFields: null,
    createLabel: 'Record consent',
  },
  FirstAidHub: {
    workflow: ['Kit/AED placed', 'Checked & in date', 'Used in incident', 'Restocked', 'Expiry approaching', 'Replaced'],
    addFields: [
      sel('kind', 'Asset type', ['kit', 'aed'], { required: true }),
      tx('location', 'Location', { required: true, placeholder: 'e.g. Banksia house — kitchen wall, signed' }),
      sel('status', 'Status', ['ready', 'check_due', 'expired', 'missing', 'out_of_service', 'unknown'], { required: true }),
      dt('expiry_at', 'Earliest expiry (pads/battery/contents)'),
      dt('next_check_at', 'Next check due'),
      ta('notes', 'Notes', { placeholder: 'Access code location, paediatric pads, officer coverage…' }),
    ],
    checklist: ['AED pads and battery in date; self-test light green', 'First-aid officer coverage on every shift/house', 'CPR/AED refresher due dates tracked per worker', 'Kit restocked after every use'],
    insights: ['Assets expired or check-due by house?', 'Shifts without a current first-aid officer?', 'CPR renewals due this quarter?'],
    kpis: ['Assets ready', 'Checks due', 'Expired items', 'Officers current'],
    liveTable: 'first_aid_assets', liveTitleField: 'location', liveStatusField: 'status',
    liveInsertFields: ['kind', 'location', 'status', 'expiry_at', 'next_check_at', 'notes'],
    createLabel: 'Add kit / AED',
  },
  MileageExpenses: {
    workflow: ['Trip / purchase', 'Claim drafted', 'Submitted with receipts', 'Coordinator approved', 'Exported to payroll', 'Paid'],
    addFields: [
      sel('kind', 'Claim type', ['mileage', 'travel', 'parking', 'tolls', 'meals', 'supplies', 'equipment', 'training', 'other'], { required: true }),
      tx('description', 'Description', { required: true, placeholder: 'e.g. Transport Alex to OT appointment, return' }),
      num('km', 'Kilometres', { help: 'Km × rate maths is shown before you submit.' }),
      num('rate', 'Rate ($/km)'),
      num('amount', 'Amount claimed ($)', { required: true }),
      dt('incurred_on', 'Date incurred', { required: true }),
      sel('status', 'Status', ['draft', 'submitted'], { help: 'Approval and payment happen in the review queue, not on the claim form.' }),
    ],
    checklist: ['Receipts attached (photos in documents)', 'Km matches shift/transport record', 'Approved before payroll cut-off'],
    insights: ['Mileage cost by house/participant?', 'Claims awaiting approval longest?', 'Km claimed vs rostered transport variance?'],
    kpis: ['Awaiting approval', 'Km this fortnight', 'Reimbursed $'],
    liveTable: 'expense_claims', liveTitleField: 'description', liveStatusField: 'status',
    liveInsertFields: ['kind', 'description', 'km', 'rate', 'amount', 'incurred_on', 'status'],
    createLabel: 'Add expense claim',
  },
  NDISClaimsCentre: {
    workflow: ['Shift delivered & noted', 'Claim line validated', 'Batch built', 'Submitted (PACE/myplace)', 'Paid / rejected', 'Rejection fixed & resubmitted'],
    addFields: [
      tx('support_item', 'Support item number', { required: true, placeholder: 'e.g. 01_011_0107_1_1', help: 'Validated against the current price guide and plan.' }),
      dt('service_date', 'Service date', { required: true }),
      num('hours', 'Hours / quantity', { required: true }),
      num('unit_price', 'Unit price ($)', { required: true, help: 'Must not exceed the price-guide cap for the region/day.' }),
      num('total', 'Line total ($)'),
      sel('status', 'Status', ['draft', 'validated'], { help: 'Generic entry creates drafts only — lodgement happens in the claims flow.' }),
      tx('batch_label', 'Batch label', { placeholder: 'e.g. 2026-12-FN24' }),
    ],
    checklist: ['Duplicate, cap and date checks passed', 'Shift note exists for every claimed service', 'Bulk-claim file reconciled before upload'],
    insights: ['Rejections by reason and support item?', 'Delivered-but-unclaimed revenue ageing?', 'Funding runway per participant at claim rate?'],
    kpis: ['Validated $', 'Rejected lines', 'Unclaimed delivered $'],
    liveTable: 'claims', liveTitleField: 'support_item', liveStatusField: 'status',
    liveInsertFields: ['support_item', 'service_date', 'hours', 'unit_price', 'total', 'status', 'batch_label'],
    createLabel: 'Add claim line (draft)',
  },
  PACEIntegration: {
    checklist: ['Budgets reconciled to PACE before claiming', 'Rejection lines fixed at source, not re-uploaded blind'],
    insights: ['Claim status: submitted vs paid vs rejected?', 'Budget sync differences vs PACE?'],
    liveTable: 'claims', liveTitleField: 'support_item', liveStatusField: 'status', liveInsertFields: null,
  },
  Billing: {
    workflow: ['Trial started', 'Worker blocks chosen', 'Checkout completed', 'Subscription active', 'Payment grace (7 days)', 'Renewed / cancelled'],
    checklist: ['Worker blocks match active worker count', 'Customer portal link works for the owner', 'Failed payments chased inside the grace period'],
    insights: ['Trial conversion and churn by worker blocks?', 'Past-due subscriptions at risk?'],
    kpis: ['Worker blocks', 'Trial days left', 'Next invoice'],
    liveTable: 'organisation_subscriptions', liveTitleField: 'plan', liveStatusField: 'status', liveInsertFields: null,
  },
  Pricing: {
    checklist: ['Active worker count checked before choosing blocks', 'Founding vs standard setup fee shown honestly'],
    liveTable: 'organisation_subscriptions', liveTitleField: 'plan', liveStatusField: 'status', liveInsertFields: null,
  },
  // Pages whose dataset table would mislead — no live rows.
  MedicationReference: { liveTable: null, liveInsertFields: null },
  ForgeAI: { liveTable: null, liveInsertFields: null },
  Telehealth: { liveTable: null, liveInsertFields: null },
  Employers: { liveTable: null, liveInsertFields: null },
  GlobalSearch: { liveTable: null, liveInsertFields: null },
  Settings: { liveTable: null, liveInsertFields: null },
}

interface KeywordPatch extends Patch { match: RegExp }
const KEYWORD_PATCHES: KeywordPatch[] = [
  { match: /sleepover|overnight/i,
    addFields: [num('disturbances', 'Sleepover disturbances', { help: 'Each disturbance may affect allowance and claiming — record times in notes.' }),
      sel('overnight_model', 'Overnight model', ['sleepover', 'active_overnight', 'inactive_sleepover'])],
    checklist: ['Sleepover allowance and disturbance rules briefed', 'Rest period after sleepover protected in the roster'],
    insights: ['Disturbances per participant trending up (model still right)?'] },
  { match: /duress|lone.?worker|patrol/i,
    workflow: ['Patrol / shift started', 'Checkpoint scanned', 'Check-in timer running', 'Duress raised', 'Escalation & response', 'Stand-down & welfare check'],
    addFields: [tx('checkpoint', 'Checkpoint / site'), sel('alert_type', 'Alert type', ['check_in_missed', 'duress', 'fall_detected', 'geofence_exit', 'false_alarm']),
      ta('escalation', 'Escalation taken', { placeholder: 'Buddy → coordinator → emergency services, with times…' })],
    checklist: ['Escalation tree tested this month', 'False-alarm stand-down PIN known to responders', 'Post-incident welfare check completed'],
    insights: ['Missed check-ins by site/shift?', 'Duress response times vs target?'],
    kpis: ['Check-ins missed', 'Avg response time'] },
  { match: /telehealth|video appointment/i,
    workflow: ['Booked', 'Consent captured', 'Session joined', 'Notes filed to record', 'Follow-ups tasked'],
    addFields: [tx('clinician', 'Clinician'), dt('appointment_date', 'Appointment date'),
      sel('consent_recording', 'Recording/transcription consent', ['not_recording', 'consented', 'declined']),
      tx('interpreter', 'Interpreter / support person')],
    checklist: ['Consent captured before any recording', 'Private space and tested connection', 'Session notes filed same day'],
    insights: ['DNA (did-not-attend) rate by clinic?', 'Notes filed late after sessions?'] },
  { match: /sil|supported independent|house roster/i,
    addFields: [num('residents', 'Residents in house'), sel('sda_category', 'SDA category', ['not_sda', 'improved_liveability', 'fully_accessible', 'robust', 'high_physical_support']),
      num('house_budget', 'House budget — groceries/utilities ($)')],
    checklist: ['Roster of care ratios met every shift', 'Vacancy matching considers compatibility, not just funding', 'House budget reconciled monthly'],
    insights: ['Ratio coverage gaps by house/week?', 'Vacancy days and matching pipeline?'] },
  { match: /claim|pace|bulk claim/i,
    checklist: ['Price-guide caps and plan dates validated per line', 'Duplicate shift/item check passed'],
    insights: ['Rejection reasons ranked — fix the top one at source?'] },
  { match: /payroll|timesheet|pay run/i,
    workflow: ['Clocks captured', 'Variances reviewed', 'Award interpreted (SCHADS)', 'Approved', 'Exported / bank file', 'Payslips issued'],
    addFields: [sel('payroll_system', 'Payroll system', ['Employment Hero', 'KeyPay', 'Xero', 'MYOB', 'Other']),
      ta('allowances', 'Allowances & penalties', { placeholder: 'Sleepover, broken shift, travel, first-aid allowance…' })],
    checklist: ['Indicative SCHADS penalties reviewed per line', 'No payroll rates shown to support workers', 'STP and super obligations met'],
    insights: ['Labour-cost ratio by house/service?', 'Penalty leakage from roster design?'],
    kpis: ['Hours approved', 'Variances open', 'Labour cost %'] },
  { match: /roster|cover needed|swap|availability/i,
    addFields: [sel('cover_reason', 'Cover reason', ['sick_leave', 'annual_leave', 'vacancy', 'participant_need_change', 'training', 'other']),
      ta('fatigue_check', 'Fatigue / credential check', { placeholder: 'Breaks, span, screening and competency verified for the replacement…' })],
    checklist: ['Suggested matches respect credentials, distance and fatigue', 'Both workers notified once the roster updates', 'Escalation timer before agency cover is booked'],
    insights: ['Cover fill time by house and notice period?', 'Swap requests declined — pattern?'] },
  { match: /emar|medication round/i,
    checklist: ['Five-rights sign-off on device at the round', 'PRN effect recorded within the protocol window', 'Low-stock reorder alerts actioned'],
    insights: ['Rounds signed late/retrospectively?', 'Missed-dose escalation time?'] },
  { match: /first aid|cpr|aed/i,
    checklist: ['DRSABCD and 000 prompts visible at point of need', 'Kit/AED checks in date at every site'],
    insights: ['First-aid officer coverage gaps by shift?'] },
  { match: /family portal|my family/i,
    addFields: [sel('permission_level', 'Family permission level', ['updates', 'roster', 'funding', 'full']),
      sel('contact_method', 'Preferred contact', ['in_app', 'sms', 'email', 'phone'])],
    checklist: ['Updates approved before families see them', 'Consent changes logged with date and author', 'Easy-read format offered'],
    insights: ['Family engagement and unanswered messages?', 'Updates awaiting approval ageing?'] },
  { match: /executive|board/i,
    checklist: ['Board pack exported with quality + finance together', 'Risk appetite breaches called out, not buried'],
    insights: ['Margin, quality and workforce trend in one view?', 'Growth vs safe staffing capacity?'],
    kpis: ['Revenue', 'Labour-cost ratio', 'Quality indicators'] },
  { match: /maintenance|property|contractor/i,
    addFields: [sel('job_priority', 'Job priority', ['safety_critical', 'urgent', 'routine', 'planned']),
      ta('access_notes', 'Access notes', { placeholder: 'Keys, resident sensitivities, pets, parking…' })],
    checklist: ['Photo-first job logging from any phone', 'Resident notified when scheduled'],
    insights: ['Safety-critical jobs ageing beyond target?'] },
  { match: /certificate|expiry centre|credential/i,
    checklist: ['90/30/7-day reminders firing and received', 'Roster impact previewed before lapse dates'],
    insights: ['Renewal completion after first reminder?'] },
  { match: /audit|security|access matrix|permissions/i,
    addFields: [sel('review_outcome', 'Review outcome', ['attested', 'revoked', 'reduced', 'escalated']),
      ta('justification', 'Justification', { placeholder: 'Why this access exists, in one sentence an auditor would accept…' })],
    checklist: ['Over-privileged and dormant accounts reviewed', 'Preview-as-role used before permission changes go live'],
    insights: ['Admin accounts vs actual need?', 'Access reviews overdue?'] },
  { match: /forge ai|agent chat|ai draft|predictive/i,
    workflow: ['Request / prompt', 'AI draft generated', 'Human reviews & edits', 'Approved & filed', 'Feedback improves prompts'],
    addFields: [ta('prompt', 'Prompt / request', { placeholder: 'Ask in plain English — records stay permission-scoped…' }),
      sel('output_type', 'Output type', ['draft_note', 'summary', 'letter', 'report', 'answer', 'plan'])],
    checklist: ['Every AI output labelled and human-approved', 'AI never sees records outside the user’s permissions', 'No participant content in analytics or training data'],
    insights: ['AI drafts accepted vs heavily edited (quality signal)?', 'Guardrail hits and blocked requests?'],
    kpis: ['Drafts approved', 'Time saved (est.)'] },
  { match: /export|backup|restore/i,
    checklist: ['Export in open formats, tested by re-importing', 'Restore tested — not just backup success', 'Export history shows who downloaded what'],
    insights: ['Last successful restore test date?', 'Exports containing sensitive data reviewed?'] },
  { match: /integration|api|webhook|sync/i,
    addFields: [tx('provider', 'Provider', { placeholder: 'e.g. Xero, KeyPay, PACE, Employment Hero' }),
      sel('connection_status', 'Status', ['not_connected', 'csv_ready', 'connected', 'error', 'disabled']),
      ta('field_mapping', 'Field mapping notes')],
    checklist: ['Scoped, audited connections — least privilege API keys', 'Sync errors explained in plain English with retry'],
    insights: ['Last successful sync per integration?', 'Records waiting/failed/conflicted?'] },
  { match: /goal|outcome/i,
    checklist: ['Outcome framework mapped to funder requirements', 'Before/after measures captured, not reconstructed later'],
    insights: ['Cohort outcomes vs previous period?'] },
  { match: /appraisal|supervision|probation/i,
    addFields: [dt('review_date', 'Review date'), sel('rating', 'Overall rating', ['developing', 'meeting', 'exceeding', 'concern']),
      ta('development_goals', 'Development goals', { placeholder: 'Linked to training catalogue…' })],
    checklist: ['Self and manager ratings both recorded', 'Supervision actions followed up next session'],
    insights: ['Supervision overdue by team?', 'Probation reviews due this month?'] },
  { match: /employment|job placement|des\b/i,
    addFields: [tx('employer', 'Host employer'), sel('placement_stage', 'Placement stage', ['assessment', 'job_search', 'placed', 'sustained_13w', 'sustained_26w']),
      ta('wage_notes', 'Wage / SWS notes', { placeholder: 'Award, wage assessment, payslip checks…' })],
    checklist: ['WHS and insurance checks per host site', 'Outcome milestone evidence collected on time'],
    insights: ['13/26-week outcome rate?', 'Employer engagement activity vs placements?'] },
  { match: /program|group session|day option/i,
    addFields: [num('capacity', 'Session capacity'), tx('ratio', 'Staffing ratio', { placeholder: 'e.g. 1:3' }),
      tx('ndis_line_item', 'NDIS line item')],
    checklist: ['Attendance marked every session', 'Waitlist and enrolment approvals current', 'Cost recovery vs group pricing checked'],
    insights: ['Session utilisation and waitlists?', 'Program margin by group?'] },
  { match: /offline|sync queue|pwa/i,
    checklist: ['Queued items visible by device and age', 'No duplicate records on reconnect', 'Sync status visible before leaving coverage'],
    insights: ['Oldest unsynced item and why?', 'Conflict rate on reconnect?'] },
  { match: /accessib|easy read|communication profile/i,
    checklist: ['WCAG 2.2 AA target checked with real assistive tech', 'Text size, contrast and reduced-motion respected', 'Easy Read library current'],
    insights: ['Accessibility issues reported by users?'] },
  { match: /calendar/i,
    checklist: ['.ics feed uses stable IDs (no duplicate events)', 'Participant details minimised in calendar entries'],
    insights: ['Calendar sync failures by provider?'] },
  { match: /tag scan|qr|checkpoint/i,
    addFields: [tx('tag_location', 'Tag location', { placeholder: 'Door, asset or patrol point name' }),
      sel('scan_result', 'Scan result', ['on_route', 'wrong_location', 'damaged_tag', 'offline_queued'])],
    checklist: ['Missed-checkpoint reports reviewed daily', 'Lost/damaged tags deactivated immediately'],
    insights: ['Checkpoint compliance by route/shift?'] },
  { match: /transport|vehicle booking/i,
    addFields: [tx('destination', 'Destination'), num('passengers', 'Passengers'),
      sel('accessibility_need', 'Accessibility need', ['none', 'wheelchair_accessible', 'hoist', 'child_restraint'])],
    checklist: ['Wheelchair-accessible vehicle matched to need', 'Double-booking conflicts warned before confirming'],
    insights: ['Transport demand vs fleet capacity by day?'] },
]

// ── Composer ────────────────────────────────────────────────────────────────
function dedupe(items: string[]): string[] {
  return [...new Set(items.map((s) => s.trim()).filter(Boolean))]
}

function mergeFields(
  patchFields: ExpansionField[],
  base: ExpansionField[],
  protect: Set<string>,
): ExpansionField[] {
  const seen = new Set<string>()
  const all: ExpansionField[] = []
  for (const f of [...patchFields, ...base]) {
    if (seen.has(f.key)) continue
    seen.add(f.key)
    all.push(f)
  }
  if (all.length <= 14) return all
  // Cap at 14, but never drop a live-insert column — the generic form must
  // be able to supply every column liveInsertFields promises.
  const kept = all.slice(0, 14)
  for (const f of all.slice(14)) {
    if (!protect.has(f.key)) continue
    const swapAt = kept.map((k, i) => (protect.has(k.key) ? -1 : i)).filter((i) => i >= 0).pop()
    if (swapAt !== undefined) kept[swapAt] = f
  }
  return kept
}

function shortcutsFor(kind: string | undefined, createLabel: string): { keys: string; action: string }[] {
  // Only shortcuts that are actually wired (GenericPage key handler + the
  // app-wide Ctrl/⌘ K palette). Do not advertise roadmap shortcuts here —
  // a hint that does nothing is a dead end. GenericPage further filters
  // N/E out for roles that cannot create/export on the page.
  const base = [
    { keys: 'N', action: createLabel },
    { keys: '/', action: 'Filter this page' },
    { keys: 'E', action: 'Export rows as CSV' },
    { keys: 'P', action: 'Print summary' },
    { keys: 'Ctrl/⌘ K', action: 'Global search' },
    { keys: 'Esc', action: 'Close dialogue' },
  ]
  switch (kind) {
    case 'chat': return [{ keys: 'Enter', action: 'Save message' }, { keys: '/', action: 'Search conversations' },
      { keys: 'Ctrl/⌘ K', action: 'Global search' }, { keys: 'Esc', action: 'Close dialogue' }]
    case 'settings': return [{ keys: 'Tab', action: 'Next setting' },
      { keys: 'Ctrl/⌘ K', action: 'Global search' }, { keys: 'Esc', action: 'Close dialogue' }]
    case 'form': return [{ keys: 'Tab', action: 'Next field' }, { keys: 'Enter', action: 'Submit where shown' },
      { keys: 'Ctrl/⌘ K', action: 'Global search' }, { keys: 'Esc', action: 'Close dialogue' }]
    default: return base
  }
}

/**
 * Deep expansion for one registry page. Tailoring order: dataset module →
 * exact page-id override → up to three keyword patches (id/label/features) →
 * group workflow / kind shortcuts. Always returns 8–14 fields, a 5–7 stage
 * workflow, 6–10 checklist items and 5–8 insights.
 */
export function expansionFor(def: {
  id: string
  label: string
  group?: string
  kind?: string
  dataset?: string
  features?: string[]
}): PageExpansion {
  const module = (def.dataset && MODULES[def.dataset]) || GENERIC
  const idPatch = ID_OVERRIDES[def.id]
  const haystack = `${def.id} ${def.label} ${(def.features ?? []).join(' ')}`
  const keywordPatches = KEYWORD_PATCHES.filter((p) => p.match.test(haystack)).slice(0, 3)
  const patches: Patch[] = [...(idPatch ? [idPatch] : []), ...keywordPatches]

  const patchFields = patches.flatMap((p) => p.addFields ?? [])
  const protect = new Set<string>([
    ...(module.liveInsertFields ?? []),
    ...(idPatch?.liveInsertFields ?? []),
  ])
  // Depth pass (2026-12-23): every page gets accountable-owner, review,
  // next-action, evidence and sector-context fields on top of its domain
  // fields, so no area is a shallow title/status list. Sector context keeps
  // shared components from hard-coding NDIS-only assumptions.
  const DEPTH_FIELDS: ExpansionField[] = [
    tx('owner', 'Accountable owner', { placeholder: 'Named person responsible for the next step' }),
    dt('review_date', 'Review / due date', { help: 'Drives compliance-due and expiry strips.' }),
    ta('next_action', 'Next action', { placeholder: 'What happens next, by whom, by when…' }),
    tx('evidence_link', 'Evidence / document link', { placeholder: 'Where the evidence lives (document vault reference)' }),
    sel('sector_context', 'Sector context', SECTORS, { help: 'Terminology and workflow adapt to the organisation sector.' }),
    ta('notes', 'Notes / comments', { placeholder: 'Dated notes stay with this record and this organisation.' }),
  ]
  const fields = mergeFields(patchFields, [...module.fields, ...DEPTH_FIELDS], protect)

  const workflow =
    patches.find((p) => p.workflow)?.workflow ??
    (module === GENERIC && def.group ? GROUP_WORKFLOW[def.group] ?? module.workflow : module.workflow)

  const kindChecklist =
    def.kind === 'settings' ? ['Changes saved and change-logged with who/when']
    : def.kind === 'chart' ? ['Date range and filters stated on every export']
    : def.kind === 'dashboard' ? ['Exceptions have owners, not just red numbers']
    : []
  const GROUP_DEPTH: Record<string, string> = {
    People: 'Consent, contacts and communication needs current for every person',
    Operations: 'Roster, cover and fatigue/award warnings checked (indicative) before publishing',
    'Safety & Compliance': 'Incident → follow-up → corrective action → close, with evidence',
    'Money & Funding': 'Plan budget, utilisation and claim/invoice matching reconciled',
    'Learning & Training': 'Training matrix and credential expiry reviewed monthly',
    'Communication & Documents': 'Versions, acknowledgement and read receipts tracked (labelled where demo)',
    'Forge AI': 'AI context scoped to this organisation and your role; outputs human-approved',
    Administration: 'Roles, permissions and audit trail reviewed; changes change-logged',
    'Developer Tools': 'Code/layout changes versioned, audited and reversible via safe mode',
    Home: 'Exceptions drill through to the filtered list that owns them',
    Today: 'Shift → clock → timesheet → approval chain checked end to end',
  }
  const checklist = dedupe([
    ...patches.flatMap((p) => p.checklist ?? []),
    ...(def.group && GROUP_DEPTH[def.group] ? [GROUP_DEPTH[def.group]] : []),
    ...module.checklist,
    ...(def.features ?? []),
    ...kindChecklist,
  ]).slice(0, 12)

  const insights = dedupe([
    ...patches.flatMap((p) => p.insights ?? []),
    ...module.insights,
  ]).slice(0, 8)

  const kpiLabels = dedupe([...patches.flatMap((p) => p.kpis ?? []), ...module.kpiLabels]).slice(0, 8)
  const bulkActions = dedupe([...patches.flatMap((p) => p.bulk ?? []), ...module.bulkActions]).slice(0, 6)
  const createLabel = patches.find((p) => p.createLabel)?.createLabel ?? module.createLabel

  // Live mapping: dataset module first, exact-id override wins (null clears).
  let liveTable = module.liveTable
  let liveTitleField = module.liveTitleField
  let liveStatusField = module.liveStatusField
  let liveInsertFields = module.liveInsertFields
  if (idPatch) {
    if (idPatch.liveTable !== undefined) liveTable = idPatch.liveTable ?? undefined
    if (idPatch.liveTitleField !== undefined) liveTitleField = idPatch.liveTitleField ?? undefined
    if (idPatch.liveStatusField !== undefined) liveStatusField = idPatch.liveStatusField ?? undefined
    if (idPatch.liveInsertFields !== undefined) liveInsertFields = idPatch.liveInsertFields ?? undefined
  }
  if (!liveTable) { liveTitleField = undefined; liveStatusField = undefined; liveInsertFields = undefined }

  return {
    workflow,
    fields,
    checklist,
    insights,
    ...(liveTable ? { liveTable } : {}),
    ...(liveTitleField ? { liveTitleField } : {}),
    ...(liveStatusField ? { liveStatusField } : {}),
    ...(liveInsertFields ? { liveInsertFields } : {}),
    emptyTitle: module === GENERIC ? `No ${def.label.toLowerCase()} yet` : module.emptyTitle,
    emptySub: module.emptySub,
    createLabel,
    ...(module.canCreate === false ? { canCreate: false } : {}),
    kpiLabels,
    bulkActions,
    shortcuts: shortcutsFor(def.kind, createLabel),
    printTitle: `${def.label} — ForgeSync`,
  }
}
