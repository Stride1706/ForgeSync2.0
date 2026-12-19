// ForgeSync demo ecosystem — rich, coherent, clearly fake demo data.
// Extends ./mock (same org ids org-brocare/org-livedream/org-sunshine/org-lovecare,
// participants p1-p11 and workers w1-w6 keep their ids/names).
// Privacy-safe by design: suburbs only, family contacts are roles only,
// no phone numbers, street addresses or NDIS numbers anywhere.
// Dates are computed relative to "now" so dashboards always look alive.

/** ISO timestamp `offset` days from today at h:m local time. */
const at = (offset: number, h: number, m = 0): string => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}
/** ISO timestamp `hours` ago. */
const ago = (hours: number): string => new Date(Date.now() - hours * 3600_000).toISOString()
/** ISO timestamp `days` from now (keeps current time of day). */
const inDays = (days: number): string => new Date(Date.now() + days * 86400_000).toISOString()
/** ISO date (YYYY-MM-DD) `days` from today. */
const dateIn = (days: number): string => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

import * as ld from './liveDream'

export type Sector = 'disability' | 'mental_health' | 'aged_home_care' | 'youth'
export type RiskLevel = 'low' | 'medium' | 'high'
export type AppRole = 'developer' | 'org_admin' | 'coordinator' | 'support_worker' | 'participant' | 'family'

// ---------------------------------------------------------------- participants
export interface DemoParticipant {
  id: string
  organisation_id: string
  display_name: string
  sector: Sector
  risk_level: RiskLevel
  status: 'active' | 'review' | 'waitlist' | 'paused'
  goal: string
  notes: string | null
  created_at: string
  funding_type: string
  /** AUD for the current plan period. */
  funding_budget: number
  funding_used: number
  plan_start: string
  plan_end: string
  support_needs: string[]
  /** Role only — never a name or phone number. */
  family_contact_role: string
  coordinator: string
  suburb: string
  preferred_times: string
  communication: string
}

export const demoParticipants: DemoParticipant[] = [
  // BroCare — disability (p1-p6 from mock.ts, plus p12-p15)
  { id: 'p1', organisation_id: 'org-brocare', display_name: 'Jamie Carter', sector: 'disability', risk_level: 'medium', status: 'active', goal: 'Community access twice a week', notes: 'Prefers morning shifts.', created_at: ago(24 * 40), funding_type: 'NDIS Core Supports', funding_budget: 68400, funding_used: 41250, plan_start: dateIn(-180), plan_end: dateIn(185), support_needs: ['Community access', 'Transport', 'Meal preparation'], family_contact_role: 'Mother — primary contact', coordinator: 'Jo Carer', suburb: 'Devonport', preferred_times: 'Weekday mornings', communication: 'Easy Read, large print' },
  { id: 'p2', organisation_id: 'org-brocare', display_name: 'Priya Nair', sector: 'disability', risk_level: 'low', status: 'active', goal: 'Independent travel training', notes: null, created_at: ago(24 * 32), funding_type: 'NDIS Capacity Building', funding_budget: 28900, funding_used: 12400, plan_start: dateIn(-120), plan_end: dateIn(245), support_needs: ['Travel training', 'Social skills group'], family_contact_role: 'Sister — primary contact', coordinator: 'Jo Carer', suburb: 'East Devonport', preferred_times: 'Tue/Thu afternoons', communication: 'Text message reminders' },
  { id: 'p3', organisation_id: 'org-brocare', display_name: 'Tom Walker', sector: 'disability', risk_level: 'high', status: 'active', goal: 'Daily living skills', notes: 'Two-worker shifts.', created_at: ago(24 * 21), funding_type: 'NDIS SIL + Core Supports', funding_budget: 212000, funding_used: 118600, plan_start: dateIn(-200), plan_end: dateIn(165), support_needs: ['SIL sleepover', 'Personal care', 'Behaviour support plan', 'Medication prompts'], family_contact_role: 'Father — primary contact', coordinator: 'Jo Carer', suburb: 'Devonport', preferred_times: 'Daily, incl. evenings', communication: 'Short sentences, visual schedule' },
  { id: 'p4', organisation_id: 'org-brocare', display_name: 'Ella Hughes', sector: 'disability', risk_level: 'low', status: 'active', goal: 'Social group Fridays', notes: null, created_at: ago(24 * 12), funding_type: 'NDIS Core Supports', funding_budget: 34200, funding_used: 9800, plan_start: dateIn(-90), plan_end: dateIn(275), support_needs: ['Group program', 'Community access'], family_contact_role: 'Mother — primary contact', coordinator: 'Maddie Rowe', suburb: 'Latrobe', preferred_times: 'Fridays', communication: 'Email to family contact' },
  { id: 'p5', organisation_id: 'org-brocare', display_name: 'Noah Smith', sector: 'disability', risk_level: 'medium', status: 'review', goal: 'Plan review preparation', notes: 'Review due soon.', created_at: ago(24 * 8), funding_type: 'NDIS Core Supports', funding_budget: 45750, funding_used: 42100, plan_start: dateIn(-330), plan_end: dateIn(35), support_needs: ['Personal care', 'Manual handling (hoist)', 'Transport'], family_contact_role: 'Partner — primary contact', coordinator: 'Jo Carer', suburb: 'Ulverstone', preferred_times: 'Mornings, 7 days', communication: 'Phone call preferred' },
  { id: 'p6', organisation_id: 'org-brocare', display_name: 'Grace Lee', sector: 'disability', risk_level: 'low', status: 'active', goal: 'Supported employment', notes: null, created_at: ago(24 * 3), funding_type: 'NDIS Capacity Building', funding_budget: 31800, funding_used: 6300, plan_start: dateIn(-60), plan_end: dateIn(305), support_needs: ['Employment support', 'Travel training'], family_contact_role: 'Aunt — primary contact', coordinator: 'Maddie Rowe', suburb: 'Devonport', preferred_times: 'Mon/Wed/Fri mornings', communication: 'App messages' },
  { id: 'p12', organisation_id: 'org-brocare', display_name: 'Liam Doyle', sector: 'disability', risk_level: 'medium', status: 'active', goal: 'Move into SIL house by winter', notes: 'Trial overnight stays under way.', created_at: ago(24 * 55), funding_type: 'NDIS SIL + Core Supports', funding_budget: 196500, funding_used: 87300, plan_start: dateIn(-150), plan_end: dateIn(215), support_needs: ['SIL sleepover', 'Cooking skills', 'Medication prompts'], family_contact_role: 'Brother — primary contact', coordinator: 'Jo Carer', suburb: 'Burnie', preferred_times: 'Evenings and weekends', communication: 'Easy Read documents' },
  { id: 'p13', organisation_id: 'org-brocare', display_name: 'Ava Mitchell', sector: 'disability', risk_level: 'low', status: 'active', goal: 'Swimming program weekly', notes: null, created_at: ago(24 * 26), funding_type: 'NDIS Core Supports', funding_budget: 27400, funding_used: 15100, plan_start: dateIn(-210), plan_end: dateIn(155), support_needs: ['Community access', 'Hydrotherapy transport'], family_contact_role: 'Mother — primary contact', coordinator: 'Maddie Rowe', suburb: 'Port Sorell', preferred_times: 'Wednesday mornings', communication: 'Text message reminders' },
  { id: 'p14', organisation_id: 'org-brocare', display_name: 'Jack Thompson', sector: 'disability', risk_level: 'high', status: 'active', goal: 'Positive behaviour support routines', notes: 'Follow behaviour support plan v3.', created_at: ago(24 * 70), funding_type: 'NDIS Core + Behaviour Support', funding_budget: 92400, funding_used: 58900, plan_start: dateIn(-240), plan_end: dateIn(125), support_needs: ['1:1 community access', 'Behaviour support plan', 'De-escalation trained workers'], family_contact_role: 'Guardian — primary contact', coordinator: 'Jo Carer', suburb: 'Devonport', preferred_times: 'Afternoons', communication: 'Visual schedule, calm voice' },
  { id: 'p15', organisation_id: 'org-brocare', display_name: 'Sophie Nguyen', sector: 'disability', risk_level: 'medium', status: 'waitlist', goal: 'Start group program next term', notes: 'Intake paperwork in progress.', created_at: ago(24 * 2), funding_type: 'NDIS Core Supports', funding_budget: 39600, funding_used: 0, plan_start: dateIn(14), plan_end: dateIn(379), support_needs: ['Group program', 'Transport'], family_contact_role: 'Mother — primary contact', coordinator: 'Maddie Rowe', suburb: 'Wynyard', preferred_times: 'Weekdays', communication: 'Interpreter offered; family assists' },
  // Live Dream — mental health (p7-p8 from mock.ts, plus p16-p18)
  { id: 'p7', organisation_id: 'org-livedream', display_name: 'Sam O’Brien', sector: 'mental_health', risk_level: 'medium', status: 'active', goal: 'Weekly wellbeing check-ins', notes: null, created_at: ago(24 * 18), funding_type: 'Mental Health Program', funding_budget: 18600, funding_used: 8200, plan_start: dateIn(-140), plan_end: dateIn(225), support_needs: ['Wellbeing check-ins', 'Psychosocial recovery coaching'], family_contact_role: 'Partner — primary contact', coordinator: 'Riley Quinn', suburb: 'Launceston', preferred_times: 'Tuesday late mornings', communication: 'Text first, then call' },
  { id: 'p8', organisation_id: 'org-livedream', display_name: 'Mia Thompson', sector: 'mental_health', risk_level: 'low', status: 'active', goal: 'Art therapy group', notes: null, created_at: ago(24 * 6), funding_type: 'Mental Health Program', funding_budget: 12400, funding_used: 3100, plan_start: dateIn(-80), plan_end: dateIn(285), support_needs: ['Group program', 'Art therapy'], family_contact_role: 'Friend — nominated contact', coordinator: 'Riley Quinn', suburb: 'Launceston', preferred_times: 'Thursday afternoons', communication: 'Email' },
  { id: 'p16', organisation_id: 'org-livedream', display_name: 'Ben Hartley', sector: 'mental_health', risk_level: 'high', status: 'active', goal: 'Stable housing and routine', notes: 'Wellness plan on file; check in daily.', created_at: ago(24 * 44), funding_type: 'Psychosocial Support Program', funding_budget: 24800, funding_used: 16900, plan_start: dateIn(-260), plan_end: dateIn(105), support_needs: ['Daily check-ins', 'Housing support', 'Appointment transport'], family_contact_role: 'Case manager — primary contact', coordinator: 'Riley Quinn', suburb: 'Invermay', preferred_times: 'Mornings', communication: 'Phone call; keep it brief' },
  { id: 'p17', organisation_id: 'org-livedream', display_name: 'Chloe Fraser', sector: 'mental_health', risk_level: 'medium', status: 'active', goal: 'Return to part-time work', notes: null, created_at: ago(24 * 30), funding_type: 'Mental Health Program', funding_budget: 15900, funding_used: 7400, plan_start: dateIn(-170), plan_end: dateIn(195), support_needs: ['Employment coaching', 'Wellbeing check-ins'], family_contact_role: 'Mother — primary contact', coordinator: 'Tess Walker', suburb: 'Kings Meadows', preferred_times: 'Weekday afternoons', communication: 'App messages' },
  { id: 'p18', organisation_id: 'org-livedream', display_name: 'Daniel Kim', sector: 'mental_health', risk_level: 'low', status: 'paused', goal: 'Walking group when ready', notes: 'Paused at participant request; review next month.', created_at: ago(24 * 90), funding_type: 'Mental Health Program', funding_budget: 9800, funding_used: 4600, plan_start: dateIn(-300), plan_end: dateIn(65), support_needs: ['Group program'], family_contact_role: 'Brother — primary contact', coordinator: 'Tess Walker', suburb: 'Launceston', preferred_times: 'Saturday mornings', communication: 'Email' },
  // Sunshine Support Services — aged home care (p9-p10 from mock.ts, plus p19-p21)
  { id: 'p9', organisation_id: 'org-sunshine', display_name: 'Margaret Doyle', sector: 'aged_home_care', risk_level: 'low', status: 'active', goal: 'Home care, 3 visits a week', notes: null, created_at: ago(24 * 50), funding_type: 'Home Care Package L3', funding_budget: 41100, funding_used: 22600, plan_start: dateIn(-190), plan_end: dateIn(175), support_needs: ['Domestic assistance', 'Meal preparation', 'Social support'], family_contact_role: 'Daughter — primary contact', coordinator: 'Helen Park', suburb: 'Devonport', preferred_times: 'Mon/Wed/Fri mornings', communication: 'Large print letters' },
  { id: 'p10', organisation_id: 'org-sunshine', display_name: 'Bill Henderson', sector: 'aged_home_care', risk_level: 'medium', status: 'active', goal: 'Transport to appointments', notes: null, created_at: ago(24 * 15), funding_type: 'Home Care Package L2', funding_budget: 18800, funding_used: 9100, plan_start: dateIn(-160), plan_end: dateIn(205), support_needs: ['Transport', 'Shopping assistance'], family_contact_role: 'Son — primary contact', coordinator: 'Helen Park', suburb: 'Latrobe', preferred_times: 'Weekdays, before lunch', communication: 'Phone call (hearing aid)' },
  { id: 'p19', organisation_id: 'org-sunshine', display_name: 'Joyce Patterson', sector: 'aged_home_care', risk_level: 'medium', status: 'active', goal: 'Stay safely at home', notes: 'Falls mat in place.', created_at: ago(24 * 65), funding_type: 'Home Care Package L4', funding_budget: 62400, funding_used: 39800, plan_start: dateIn(-230), plan_end: dateIn(135), support_needs: ['Personal care', 'Nursing visits', 'Domestic assistance', 'Medication prompts'], family_contact_role: 'Daughter — primary contact', coordinator: 'Helen Park', suburb: 'Ulverstone', preferred_times: 'Daily mornings', communication: 'Phone; daughter copied on email' },
  { id: 'p20', organisation_id: 'org-sunshine', display_name: 'Arthur Reid', sector: 'aged_home_care', risk_level: 'high', status: 'review', goal: 'Package review after hospital stay', notes: 'Reassessment booked.', created_at: ago(24 * 110), funding_type: 'Home Care Package L3', funding_budget: 41100, funding_used: 37400, plan_start: dateIn(-320), plan_end: dateIn(45), support_needs: ['Personal care', 'Meal preparation', 'Respite'], family_contact_role: 'Wife — primary contact', coordinator: 'Helen Park', suburb: 'Burnie', preferred_times: 'Mornings and evenings', communication: 'Phone call preferred' },
  { id: 'p21', organisation_id: 'org-sunshine', display_name: 'Betty Lawson', sector: 'aged_home_care', risk_level: 'low', status: 'active', goal: 'Garden help and social visits', notes: null, created_at: ago(24 * 20), funding_type: 'Commonwealth Home Support', funding_budget: 8600, funding_used: 2900, plan_start: dateIn(-100), plan_end: dateIn(265), support_needs: ['Gardening', 'Social support'], family_contact_role: 'Neighbour — nominated contact', coordinator: 'Helen Park', suburb: 'Port Sorell', preferred_times: 'Tuesday mornings', communication: 'Knock loudly; hearing loss' },
  // LoveCare — youth (p11 from mock.ts, plus p22-p24)
  { id: 'p11', organisation_id: 'org-lovecare', display_name: 'Ruby Chen', sector: 'youth', risk_level: 'low', status: 'active', goal: 'Mentoring program', notes: null, created_at: ago(24 * 9), funding_type: 'Youth Mentoring', funding_budget: 7200, funding_used: 2100, plan_start: dateIn(-70), plan_end: dateIn(295), support_needs: ['Mentoring', 'Homework support'], family_contact_role: 'Mother — primary contact', coordinator: 'Kai Bennett', suburb: 'Devonport', preferred_times: 'After school Wednesdays', communication: 'Via coordinator' },
  { id: 'p22', organisation_id: 'org-lovecare', display_name: 'Jayden Brooks', sector: 'youth', risk_level: 'medium', status: 'active', goal: 'School attendance plan', notes: 'Works well with consistent mentor.', created_at: ago(24 * 36), funding_type: 'Youth Mentoring', funding_budget: 9800, funding_used: 5300, plan_start: dateIn(-180), plan_end: dateIn(185), support_needs: ['Mentoring', 'Transport to school', 'Sport program'], family_contact_role: 'Grandmother — primary contact', coordinator: 'Kai Bennett', suburb: 'East Devonport', preferred_times: 'Weekday mornings', communication: 'Via coordinator' },
  { id: 'p23', organisation_id: 'org-lovecare', display_name: 'Isla Morgan', sector: 'youth', risk_level: 'low', status: 'active', goal: 'Art and music group', notes: null, created_at: ago(24 * 14), funding_type: 'Youth Mentoring', funding_budget: 6400, funding_used: 1800, plan_start: dateIn(-90), plan_end: dateIn(275), support_needs: ['Group program', 'Mentoring'], family_contact_role: 'Father — primary contact', coordinator: 'Kai Bennett', suburb: 'Latrobe', preferred_times: 'Friday afternoons', communication: 'Via coordinator' },
  { id: 'p24', organisation_id: 'org-lovecare', display_name: 'Zac Williams', sector: 'youth', risk_level: 'high', status: 'review', goal: 'Transition to independent living skills', notes: 'Case conference coming up.', created_at: ago(24 * 48), funding_type: 'Youth Support Program', funding_budget: 14300, funding_used: 9900, plan_start: dateIn(-250), plan_end: dateIn(115), support_needs: ['Life skills coaching', 'Mentoring', 'Transport'], family_contact_role: 'Case worker — primary contact', coordinator: 'Kai Bennett', suburb: 'Devonport', preferred_times: 'Afternoons', communication: 'Text via coordinator' },
]

// --------------------------------------------------------------------- workers
export interface DemoWorker {
  id: string
  user_id: string
  organisation_id: string
  name: string
  email: string
  app_role: AppRole
  /** Job title. */
  role: string
  status: 'active' | 'on leave' | 'inactive'
  /** Rostered hours per fortnight. */
  hours: number
  availability: { days: string[]; notes: string }
  /** 0-100. */
  training_completion: number
  started_at: string
  suburb: string
}

export const demoWorkers: DemoWorker[] = [
  { id: 'demo-me', user_id: 'demo-me', organisation_id: 'org-brocare', name: 'Michael (Demo)', email: 'michael.demo@example.com', app_role: 'org_admin', role: 'Organisation Admin', status: 'active', hours: 38, availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], notes: 'Admin + cover shifts as needed.' }, training_completion: 100, started_at: dateIn(-420), suburb: 'Devonport' },
  { id: 'w1', user_id: 'w1', organisation_id: 'org-brocare', name: 'Alex Morgan', email: 'alex.morgan@example.com', app_role: 'support_worker', role: 'Support Worker', status: 'active', hours: 32, availability: { days: ['Mon', 'Tue', 'Wed', 'Fri', 'Sat'], notes: 'Prefers mornings; no Sundays.' }, training_completion: 92, started_at: dateIn(-540), suburb: 'Devonport' },
  { id: 'w2', user_id: 'w2', organisation_id: 'org-brocare', name: 'Sam Taylor', email: 'sam.taylor@example.com', app_role: 'support_worker', role: 'Support Worker', status: 'active', hours: 28, availability: { days: ['Mon', 'Wed', 'Thu', 'Sun'], notes: 'Sleepovers OK.' }, training_completion: 85, started_at: dateIn(-380), suburb: 'East Devonport' },
  { id: 'w3', user_id: 'w3', organisation_id: 'org-brocare', name: 'Jo Carer', email: 'jo.carer@example.com', app_role: 'coordinator', role: 'Coordinator', status: 'active', hours: 38, availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], notes: 'Office hours; on-call roster.' }, training_completion: 100, started_at: dateIn(-900), suburb: 'Latrobe' },
  { id: 'w4', user_id: 'w4', organisation_id: 'org-brocare', name: 'Casey Brown', email: 'casey.brown@example.com', app_role: 'support_worker', role: 'Support Worker', status: 'on leave', hours: 0, availability: { days: [], notes: 'On leave; returns in about two weeks.' }, training_completion: 78, started_at: dateIn(-300), suburb: 'Ulverstone' },
  { id: 'w5', user_id: 'w5', organisation_id: 'org-livedream', name: 'Riley Quinn', email: 'riley.quinn@example.com', app_role: 'support_worker', role: 'Mental Health Worker', status: 'active', hours: 30, availability: { days: ['Tue', 'Wed', 'Thu', 'Fri'], notes: 'Group facilitation Thu.' }, training_completion: 96, started_at: dateIn(-610), suburb: 'Launceston' },
  { id: 'w6', user_id: 'w6', organisation_id: 'org-sunshine', name: 'Pat Wilson', email: 'pat.wilson@example.com', app_role: 'support_worker', role: 'Home Care Worker', status: 'active', hours: 34, availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], notes: 'Early starts fine.' }, training_completion: 88, started_at: dateIn(-720), suburb: 'Devonport' },
  { id: 'w7', user_id: 'w7', organisation_id: 'org-brocare', name: 'Maddie Rowe', email: 'maddie.rowe@example.com', app_role: 'coordinator', role: 'Coordinator', status: 'active', hours: 36, availability: { days: ['Mon', 'Tue', 'Thu', 'Fri'], notes: 'Intakes Mon/Fri.' }, training_completion: 100, started_at: dateIn(-480), suburb: 'Devonport' },
  { id: 'w8', user_id: 'w8', organisation_id: 'org-brocare', name: 'Chris Dalton', email: 'chris.dalton@example.com', app_role: 'support_worker', role: 'Support Worker (SIL)', status: 'active', hours: 38, availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], notes: 'Sleepover specialist; 7-on/7-off.' }, training_completion: 90, started_at: dateIn(-260), suburb: 'Burnie' },
  { id: 'w9', user_id: 'w9', organisation_id: 'org-brocare', name: 'Nina Patel', email: 'nina.patel@example.com', app_role: 'support_worker', role: 'Support Worker', status: 'active', hours: 24, availability: { days: ['Wed', 'Fri', 'Sat'], notes: 'Studying Cert IV; limited days.' }, training_completion: 64, started_at: dateIn(-95), suburb: 'Devonport' },
  { id: 'w10', user_id: 'w10', organisation_id: 'org-livedream', name: 'Tess Walker', email: 'tess.walker@example.com', app_role: 'coordinator', role: 'Program Coordinator', status: 'active', hours: 38, availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], notes: 'Intake assessments Tue.' }, training_completion: 100, started_at: dateIn(-800), suburb: 'Launceston' },
  { id: 'w11', user_id: 'w11', organisation_id: 'org-livedream', name: 'Omar Haddad', email: 'omar.haddad@example.com', app_role: 'support_worker', role: 'Peer Support Worker', status: 'active', hours: 22, availability: { days: ['Mon', 'Wed', 'Sat'], notes: 'Walking group Saturdays.' }, training_completion: 81, started_at: dateIn(-210), suburb: 'Invermay' },
  { id: 'w12', user_id: 'w12', organisation_id: 'org-sunshine', name: 'Helen Park', email: 'helen.park@example.com', app_role: 'coordinator', role: 'Care Coordinator', status: 'active', hours: 38, availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], notes: 'Package reviews Wed.' }, training_completion: 100, started_at: dateIn(-1100), suburb: 'Ulverstone' },
  { id: 'w13', user_id: 'w13', organisation_id: 'org-sunshine', name: 'Dawn Fraser', email: 'dawn.fraser@example.com', app_role: 'support_worker', role: 'Home Care Worker', status: 'active', hours: 30, availability: { days: ['Mon', 'Wed', 'Fri', 'Sat'], notes: 'Prefers Devonport/Latrobe runs.' }, training_completion: 87, started_at: dateIn(-430), suburb: 'Latrobe' },
  { id: 'w14', user_id: 'w14', organisation_id: 'org-sunshine', name: 'George Ellis', email: 'george.ellis@example.com', app_role: 'support_worker', role: 'Home Care Worker', status: 'active', hours: 26, availability: { days: ['Tue', 'Thu', 'Fri'], notes: 'Transport and gardening.' }, training_completion: 73, started_at: dateIn(-150), suburb: 'Port Sorell' },
  { id: 'w15', user_id: 'w15', organisation_id: 'org-lovecare', name: 'Kai Bennett', email: 'kai.bennett@example.com', app_role: 'coordinator', role: 'Youth Program Coordinator', status: 'active', hours: 38, availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], notes: 'After-school programs.' }, training_completion: 100, started_at: dateIn(-560), suburb: 'Devonport' },
  { id: 'w16', user_id: 'w16', organisation_id: 'org-lovecare', name: 'Lily Tran', email: 'lily.tran@example.com', app_role: 'support_worker', role: 'Youth Mentor', status: 'active', hours: 20, availability: { days: ['Wed', 'Thu', 'Fri'], notes: 'After-school availability.' }, training_completion: 69, started_at: dateIn(-120), suburb: 'East Devonport' },
]

// ----------------------------------------------------------------- credentials
export type CredentialType =
  | 'WWVP' | 'NDIS Worker Check' | 'First Aid' | 'CPR' | 'Police Check'
  | 'Manual Handling' | 'Medication Administration'
  | 'Cert III Individual Support' | 'Cert IV Disability' | 'Cert IV Mental Health'

export interface DemoCredential {
  id: string
  organisation_id: string
  worker_id: string
  type: CredentialType
  issued_at: string
  expires_at: string
  status: 'verified' | 'expiring' | 'expired' | 'pending'
  verified_by: string
}

// [worker_id, type, issued days ago, expires in days (negative = expired), status, verified_by]
// Mix is deliberate: a few expired, several expiring within 30 days, most valid.
const credentialRows: [string, CredentialType, number, number, DemoCredential['status'], string][] = [
  ['demo-me', 'WWVP', 400, 695, 'verified', 'Jo Carer'],
  ['demo-me', 'NDIS Worker Check', 400, 695, 'verified', 'Jo Carer'],
  ['demo-me', 'First Aid', 300, 795, 'verified', 'Jo Carer'],
  ['w1', 'WWVP', 500, 595, 'verified', 'Jo Carer'],
  ['w1', 'NDIS Worker Check', 500, 595, 'verified', 'Jo Carer'],
  ['w1', 'First Aid', 1000, 95, 'verified', 'Jo Carer'],
  ['w1', 'CPR', 340, 25, 'expiring', 'Jo Carer'],
  ['w2', 'WWVP', 360, 735, 'verified', 'Jo Carer'],
  ['w2', 'NDIS Worker Check', 360, 735, 'verified', 'Jo Carer'],
  ['w2', 'Manual Handling', 340, 25, 'expiring', 'Maddie Rowe'],
  ['w3', 'WWVP', 800, 295, 'verified', 'Michael (Demo)'],
  ['w3', 'Cert IV Disability', 1500, 3650, 'verified', 'Michael (Demo)'],
  ['w3', 'First Aid', 200, 895, 'verified', 'Michael (Demo)'],
  ['w4', 'WWVP', 1074, 21, 'expiring', 'Jo Carer'],
  ['w4', 'NDIS Worker Check', 290, 805, 'verified', 'Jo Carer'],
  ['w4', 'CPR', 380, -15, 'expired', 'Jo Carer'],
  ['w5', 'WWVP', 580, 515, 'verified', 'Tess Walker'],
  ['w5', 'First Aid', 400, 695, 'verified', 'Tess Walker'],
  ['w5', 'Cert IV Mental Health', 900, 3650, 'verified', 'Tess Walker'],
  ['w6', 'Police Check', 700, 395, 'verified', 'Helen Park'],
  ['w6', 'First Aid', 1080, 15, 'expiring', 'Helen Park'],
  ['w6', 'Manual Handling', 300, 65, 'verified', 'Helen Park'],
  ['w7', 'WWVP', 450, 645, 'verified', 'Michael (Demo)'],
  ['w7', 'NDIS Worker Check', 450, 645, 'verified', 'Michael (Demo)'],
  ['w7', 'Medication Administration', 180, 185, 'verified', 'Jo Carer'],
  ['w8', 'WWVP', 250, 845, 'verified', 'Jo Carer'],
  ['w8', 'NDIS Worker Check', 250, 845, 'verified', 'Jo Carer'],
  ['w8', 'Medication Administration', 350, 15, 'expiring', 'Jo Carer'],
  ['w8', 'CPR', 90, 275, 'verified', 'Jo Carer'],
  ['w9', 'WWVP', 90, 1005, 'verified', 'Maddie Rowe'],
  ['w9', 'NDIS Worker Check', 90, 1005, 'verified', 'Maddie Rowe'],
  ['w9', 'Cert III Individual Support', 30, 3650, 'pending', 'Maddie Rowe'],
  ['w10', 'WWVP', 750, 345, 'verified', 'Riley Quinn'],
  ['w10', 'First Aid', 500, 595, 'verified', 'Riley Quinn'],
  ['w11', 'WWVP', 200, 895, 'verified', 'Tess Walker'],
  ['w11', 'Police Check', 200, 895, 'verified', 'Tess Walker'],
  ['w11', 'CPR', 370, -5, 'expired', 'Tess Walker'],
  ['w12', 'Police Check', 1000, 95, 'verified', 'Pat Wilson'],
  ['w12', 'First Aid', 600, 495, 'verified', 'Pat Wilson'],
  ['w13', 'Police Check', 420, 675, 'verified', 'Helen Park'],
  ['w13', 'Manual Handling', 355, 10, 'expiring', 'Helen Park'],
  ['w14', 'Police Check', 140, 955, 'verified', 'Helen Park'],
  ['w14', 'First Aid', 1100, -5, 'expired', 'Helen Park'],
  ['w15', 'WWVP', 540, 555, 'verified', 'Lily Tran'],
  ['w15', 'First Aid', 300, 795, 'verified', 'Lily Tran'],
  ['w16', 'WWVP', 110, 985, 'verified', 'Kai Bennett'],
  ['w16', 'Police Check', 20, 1075, 'pending', 'Kai Bennett'],
]

export const demoCredentials: DemoCredential[] = credentialRows.map(([worker_id, type, issuedAgo, expiresIn, status, verified_by], i) => ({
  id: `cred-${i + 1}`,
  organisation_id: demoWorkers.find((w) => w.id === worker_id)?.organisation_id ?? 'org-brocare',
  worker_id,
  type,
  issued_at: dateIn(-issuedAgo),
  expires_at: dateIn(expiresIn),
  status,
  verified_by,
}))

// ---------------------------------------------------------------------- shifts
export type ShiftStatus = 'scheduled' | 'confirmed' | 'in_progress' | 'completed' | 'cover needed' | 'cancelled'

export interface DemoShift {
  id: string
  organisation_id: string
  participant_id: string
  /** null when cover is needed. */
  worker_id: string | null
  worker_name: string
  starts_at: string
  ends_at: string
  status: ShiftStatus
  location: string
  support_type: string
  notes?: string
}

// [organisation_id, participant_id, worker_id, support_type, location, start hour, duration hours]
// Weighted to BroCare; worker/participant orgs always match.
const shiftTemplates: [string, string, string, string, string, number, number][] = [
  ['org-brocare', 'p1', 'w1', 'Community access', 'Devonport Hub', 9, 4],
  ['org-brocare', 'p3', 'w8', 'SIL sleepover', 'SIL house — Devonport', 17.5, 14],
  ['org-brocare', 'p2', 'w9', 'Travel training', 'Devonport bus interchange', 10, 2],
  ['org-brocare', 'p4', 'w1', 'Group program', 'Devonport Hub', 10, 4],
  ['org-brocare', 'p5', 'w2', 'Personal care', 'Participant home', 7.5, 3],
  ['org-brocare', 'p6', 'w2', 'Supported employment', 'Supported employment site', 8.5, 4],
  ['org-brocare', 'p12', 'w8', 'SIL sleepover', 'SIL house — Burnie', 17.5, 14],
  ['org-brocare', 'p13', 'w9', 'Community access', 'Aquatic centre', 9.5, 3],
  ['org-brocare', 'p14', 'w1', 'Community access', 'Participant home', 13, 4],
  ['org-brocare', 'p3', 'w2', 'Personal care', 'SIL house — Devonport', 14, 4],
  ['org-livedream', 'p7', 'w5', 'Wellbeing check-in', 'Live Dream centre', 11, 2],
  ['org-livedream', 'p8', 'w5', 'Group program', 'Live Dream centre', 13.5, 2.5],
  ['org-livedream', 'p16', 'w11', 'Wellbeing check-in', 'Participant home', 9, 1.5],
  ['org-livedream', 'p17', 'w10', 'Employment coaching', 'Live Dream centre', 14, 2],
  ['org-sunshine', 'p9', 'w6', 'Domestic assistance', 'Home visit', 8, 2],
  ['org-sunshine', 'p10', 'w14', 'Transport', 'Home visit', 9.5, 2],
  ['org-sunshine', 'p19', 'w13', 'Personal care', 'Home visit', 7.5, 2.5],
  ['org-sunshine', 'p20', 'w6', 'Meal preparation', 'Home visit', 16, 2],
  ['org-sunshine', 'p21', 'w14', 'Social support', 'Home visit', 10, 2],
  ['org-lovecare', 'p11', 'w16', 'Mentoring', 'LoveCare youth hub', 15.5, 2],
  ['org-lovecare', 'p22', 'w15', 'Transport', 'School pickup point', 8, 1.5],
  ['org-lovecare', 'p23', 'w16', 'Group program', 'LoveCare youth hub', 15.5, 2.5],
  ['org-lovecare', 'p24', 'w15', 'Life skills coaching', 'LoveCare youth hub', 14, 3],
]

const workerName = (id: string | null): string =>
  id === null ? 'Unassigned' : demoWorkers.find((w) => w.id === id)?.name ?? 'Unassigned'

const buildShifts = (): DemoShift[] => {
  const shifts: DemoShift[] = []
  let n = 0
  const push = (s: Omit<DemoShift, 'id'>) => { n += 1; shifts.push({ id: `ds-${n}`, ...s }) }

  // Base roster: 3 shifts a day from 13 days ago to 13 days ahead (81 shifts),
  // rotating deterministically through the templates.
  for (let offset = -13; offset <= 13; offset += 1) {
    for (let slot = 0; slot < 3; slot += 1) {
      const t = shiftTemplates[(Math.abs(offset) * 3 + slot * 7 + (offset > 0 ? 5 : 0)) % shiftTemplates.length]
      const [organisation_id, participant_id, worker, support_type, location, startH, durH] = t
      const startHour = Math.floor(startH)
      const startMin = Math.round((startH - startHour) * 60)
      const endTotal = startH + durH
      const endOffset = offset + Math.floor(endTotal / 24)
      const endHour = Math.floor(endTotal % 24)
      const endMin = Math.round((endTotal - Math.floor(endTotal)) * 60)

      let status: ShiftStatus
      let worker_id: string | null = worker
      if (offset < 0) status = (offset + slot) % 11 === 0 ? 'cancelled' : 'completed'
      else if (offset === 0) status = slot === 0 ? 'in_progress' : 'scheduled'
      else if ((offset + slot) % 6 === 0) { status = 'cover needed'; worker_id = null }
      else status = (offset + slot) % 2 === 0 ? 'confirmed' : 'scheduled'

      push({
        organisation_id, participant_id, worker_id, worker_name: workerName(worker_id),
        starts_at: at(offset, startHour, startMin), ends_at: at(endOffset, endHour, endMin),
        status, location, support_type,
        notes: status === 'cover needed' ? 'Cover requested — broadcast to available workers.' : undefined,
      })
    }
  }

  // Today: two shifts for demo-me (Michael) so "my day" is never empty.
  push({ organisation_id: 'org-brocare', participant_id: 'p1', worker_id: 'demo-me', worker_name: 'Michael (Demo)', starts_at: at(0, 9), ends_at: at(0, 12), status: 'in_progress', location: 'Devonport Hub', support_type: 'Community access', notes: 'Demo shift — clock in/out to try it.' })
  push({ organisation_id: 'org-brocare', participant_id: 'p6', worker_id: 'demo-me', worker_name: 'Michael (Demo)', starts_at: at(0, 13), ends_at: at(0, 16, 30), status: 'confirmed', location: 'Supported employment site', support_type: 'Supported employment' })
  push({ organisation_id: 'org-brocare', participant_id: 'p5', worker_id: null, worker_name: 'Unassigned', starts_at: at(0, 17), ends_at: at(0, 20), status: 'cover needed', location: 'Participant home', support_type: 'Personal care', notes: 'Urgent cover — regular worker unavailable.' })

  // Deliberate overlaps (same worker, overlapping times) to demo conflict warnings.
  push({ organisation_id: 'org-brocare', participant_id: 'p4', worker_id: 'w1', worker_name: 'Alex Morgan', starts_at: at(3, 10), ends_at: at(3, 14), status: 'scheduled', location: 'Devonport Hub', support_type: 'Group program' })
  push({ organisation_id: 'org-brocare', participant_id: 'p14', worker_id: 'w1', worker_name: 'Alex Morgan', starts_at: at(3, 12), ends_at: at(3, 16), status: 'scheduled', location: 'Participant home', support_type: 'Community access', notes: 'Overlaps the group program shift — conflict demo.' })
  push({ organisation_id: 'org-brocare', participant_id: 'p5', worker_id: 'w2', worker_name: 'Sam Taylor', starts_at: at(5, 8), ends_at: at(5, 12), status: 'confirmed', location: 'Participant home', support_type: 'Personal care' })
  push({ organisation_id: 'org-brocare', participant_id: 'p6', worker_id: 'w2', worker_name: 'Sam Taylor', starts_at: at(5, 11), ends_at: at(5, 15), status: 'scheduled', location: 'Supported employment site', support_type: 'Supported employment', notes: 'Overlaps personal care shift — conflict demo.' })
  push({ organisation_id: 'org-sunshine', participant_id: 'p9', worker_id: 'w6', worker_name: 'Pat Wilson', starts_at: at(2, 8), ends_at: at(2, 11), status: 'confirmed', location: 'Home visit', support_type: 'Domestic assistance' })
  push({ organisation_id: 'org-sunshine', participant_id: 'p20', worker_id: 'w6', worker_name: 'Pat Wilson', starts_at: at(2, 10), ends_at: at(2, 13), status: 'scheduled', location: 'Home visit', support_type: 'Meal preparation', notes: 'Overlaps domestic assistance — conflict demo.' })

  return shifts.sort((a, b) => a.starts_at.localeCompare(b.starts_at))
}

export const demoShifts: DemoShift[] = buildShifts()

// ------------------------------------------------------------------- incidents
export interface DemoIncident {
  id: string
  organisation_id: string
  participant_id: string
  shift_id?: string
  title: string
  description: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  status: 'open' | 'in review' | 'closed'
  created_at: string
  reported_by: string
  category: string
  timeline: { at: string; actor: string; event: string }[]
  follow_ups: { id: string; label: string; done: boolean; due_at: string; owner: string }[]
}

const incident = (
  n: number, organisation_id: string, participant_id: string, title: string, description: string,
  severity: DemoIncident['severity'], status: DemoIncident['status'], hoursAgo: number,
  reported_by: string, category: string, coordinator: string,
  followUps: [string, boolean, number][], shift_id?: string,
): DemoIncident => ({
  id: `inc-${n}`, organisation_id, participant_id, shift_id, title, description, severity, status,
  created_at: ago(hoursAgo), reported_by, category,
  timeline: [
    { at: ago(hoursAgo), actor: reported_by, event: 'Incident reported in ForgeSync.' },
    { at: ago(Math.max(hoursAgo - 2, 0.5)), actor: coordinator, event: status === 'closed' ? 'Reviewed and closed with actions complete.' : 'Coordinator notified; review started.' },
    ...(status === 'closed' ? [{ at: ago(Math.max(hoursAgo - 20, 0.25)), actor: coordinator, event: 'Family contact updated; learnings shared with team.' }] : []),
  ],
  follow_ups: followUps.map(([label, done, dueInDays], i) => ({
    id: `inc-${n}-fu${i + 1}`, label, done, due_at: inDays(dueInDays), owner: coordinator,
  })),
})

export const demoIncidents: DemoIncident[] = [
  incident(1, 'org-brocare', 'p1', 'Medication prompt missed', 'Evening prompt not completed; participant well, family notified.', 'medium', 'open', 5, 'Alex Morgan', 'Medication', 'Jo Carer', [['Confirm prompt chart updated', false, 1], ['Check reminder settings', false, 2]]),
  incident(2, 'org-brocare', 'p3', 'Late arrival to shift', 'Worker delayed by traffic, shift covered by coordinator.', 'low', 'in review', 26, 'Sam Taylor', 'Rostering', 'Jo Carer', [['Review travel allowance for this run', true, 0]]),
  incident(3, 'org-brocare', 'p5', 'Near miss — manual handling', 'Hoist sling check caught a worn strap before transfer. No injury.', 'high', 'open', 50, 'Sam Taylor', 'Manual handling', 'Jo Carer', [['Replace sling and tag out old one', true, -1], ['Audit all slings in home', false, 3], ['Refresher toolbox talk', false, 7]]),
  incident(4, 'org-livedream', 'p7', 'Missed check-in call', 'Followed up same day, participant safe.', 'low', 'closed', 96, 'Riley Quinn', 'Wellbeing', 'Tess Walker', [['Update check-in schedule', true, -2]]),
  incident(5, 'org-brocare', 'p14', 'Behaviour escalation at hub', 'Participant became distressed in a noisy group; de-escalation plan followed, settled within 20 minutes. No injuries.', 'medium', 'in review', 74, 'Alex Morgan', 'Behaviour support', 'Jo Carer', [['Review group size for Fridays', false, 4], ['Update behaviour support plan notes', false, 6]]),
  incident(6, 'org-sunshine', 'p19', 'Fall at home — no injury', 'Participant slipped in bathroom, used pendant alarm. Worker attended, GP phone review, no injury found.', 'high', 'in review', 30, 'Dawn Fraser', 'Falls', 'Helen Park', [['OT home safety review', false, 5], ['Check falls mat placement', true, 0]]),
  incident(7, 'org-sunshine', 'p20', 'Missed meal delivery', 'Meal service did not arrive; worker prepared meal from pantry stock and notified provider.', 'low', 'closed', 120, 'Pat Wilson', 'Service delivery', 'Helen Park', [['Confirm delivery schedule with provider', true, -3]]),
  incident(8, 'org-brocare', 'p12', 'Sleepover — participant unwell overnight', 'Participant woke with fever; monitored overnight, GP appointment booked next morning, family contact informed.', 'medium', 'closed', 150, 'Chris Dalton', 'Health', 'Jo Carer', [['Record GP outcome in health file', true, -4]]),
  incident(9, 'org-lovecare', 'p22', 'Late school pickup', 'Mentor delayed; school office supervised until pickup 15 minutes late.', 'low', 'closed', 190, 'Kai Bennett', 'Transport', 'Kai Bennett', [['Add buffer to pickup run', true, -5]]),
  incident(10, 'org-livedream', 'p16', 'Wellness plan activated', 'Participant contacted service in distress; wellness plan steps followed, support person engaged, safe outcome.', 'high', 'in review', 18, 'Omar Haddad', 'Wellbeing', 'Tess Walker', [['Debrief with worker', false, 1], ['Review wellness plan with participant', false, 4]]),
  incident(11, 'org-brocare', 'p2', 'Bus missed during travel training', 'Participant caught wrong bus; worker tracked via agreed check-in points and met them safely.', 'low', 'closed', 240, 'Nina Patel', 'Community access', 'Maddie Rowe', [['Add route card to travel kit', true, -6]]),
  incident(12, 'org-sunshine', 'p9', 'Medication organiser confusion', 'Participant unsure which compartment was due; worker prompted per chart, pharmacist confirmed no double dose.', 'medium', 'open', 12, 'Pat Wilson', 'Medication', 'Helen Park', [['Ask pharmacy about blister pack', false, 3]]),
  incident(13, 'org-lovecare', 'p24', 'Argument during group activity', 'Verbal argument between participants; staff separated and mediated, both settled. Case worker notified.', 'medium', 'open', 44, 'Lily Tran', 'Behaviour support', 'Kai Bennett', [['Individual check-ins next session', false, 2]]),
  incident(14, 'org-brocare', 'p3', 'Property damage — broken chair', 'Chair leg snapped during transfer practice; participant unhurt, chair removed from use.', 'low', 'in review', 310, 'Chris Dalton', 'Property', 'Jo Carer', [['Order replacement chair', false, 8]]),
]

// ----------------------------------------------------------------------- tasks
export interface DemoTask {
  id: string
  organisation_id: string
  title: string
  description: string
  status: 'todo' | 'in_progress' | 'done'
  priority: 'low' | 'medium' | 'high'
  assignee: string
  due_at: string
  participant_id?: string
  created_at: string
}

export const demoTasks: DemoTask[] = [
  { id: 'task-1', organisation_id: 'org-brocare', title: 'Prepare Noah’s plan review pack', description: 'Gather progress notes and funding summary before review.', status: 'in_progress', priority: 'high', assignee: 'Jo Carer', due_at: inDays(6), participant_id: 'p5', created_at: ago(48) },
  { id: 'task-2', organisation_id: 'org-brocare', title: 'Chase Casey’s WWVP renewal', description: 'Expires in about three weeks; send reminder and upload link.', status: 'todo', priority: 'high', assignee: 'Michael (Demo)', due_at: inDays(2), created_at: ago(20) },
  { id: 'task-3', organisation_id: 'org-brocare', title: 'Confirm Friday social group transport', description: 'Check bus booking for Ella’s group.', status: 'todo', priority: 'medium', assignee: 'Maddie Rowe', due_at: inDays(3), participant_id: 'p4', created_at: ago(30) },
  { id: 'task-4', organisation_id: 'org-brocare', title: 'Audit hoist slings', description: 'Following near-miss incident; check tags and expiry.', status: 'in_progress', priority: 'high', assignee: 'Sam Taylor', due_at: inDays(3), participant_id: 'p5', created_at: ago(49) },
  { id: 'task-5', organisation_id: 'org-brocare', title: 'Sophie intake — service agreement', description: 'Send agreement for signature before start date.', status: 'todo', priority: 'medium', assignee: 'Maddie Rowe', due_at: inDays(5), participant_id: 'p15', created_at: ago(26) },
  { id: 'task-6', organisation_id: 'org-brocare', title: 'Resolve roster conflicts next week', description: 'Alex and Sam have overlapping shifts flagged by ForgeSync.', status: 'todo', priority: 'high', assignee: 'Jo Carer', due_at: inDays(1), created_at: ago(6) },
  { id: 'task-7', organisation_id: 'org-livedream', title: 'Book art therapy room for term', description: 'Confirm Thursday afternoon booking.', status: 'done', priority: 'low', assignee: 'Tess Walker', due_at: inDays(-2), participant_id: 'p8', created_at: ago(140) },
  { id: 'task-8', organisation_id: 'org-livedream', title: 'Wellness plan review with Ben', description: 'Review after this week’s activation.', status: 'todo', priority: 'high', assignee: 'Riley Quinn', due_at: inDays(4), participant_id: 'p16', created_at: ago(17) },
  { id: 'task-9', organisation_id: 'org-sunshine', title: 'Arthur package reassessment paperwork', description: 'Collate hospital discharge summary and visit notes.', status: 'in_progress', priority: 'high', assignee: 'Helen Park', due_at: inDays(7), participant_id: 'p20', created_at: ago(72) },
  { id: 'task-10', organisation_id: 'org-sunshine', title: 'Order continence supplies — Joyce', description: 'Monthly order via package funds.', status: 'todo', priority: 'medium', assignee: 'Dawn Fraser', due_at: inDays(4), participant_id: 'p19', created_at: ago(24) },
  { id: 'task-11', organisation_id: 'org-sunshine', title: 'Vehicle service booking', description: 'Sunshine van due for service.', status: 'todo', priority: 'low', assignee: 'George Ellis', due_at: inDays(10), created_at: ago(96) },
  { id: 'task-12', organisation_id: 'org-lovecare', title: 'Case conference prep — Zac', description: 'Summarise progress against transition goals.', status: 'in_progress', priority: 'medium', assignee: 'Kai Bennett', due_at: inDays(8), participant_id: 'p24', created_at: ago(50) },
  { id: 'task-13', organisation_id: 'org-lovecare', title: 'WWVP sighting — Lily', description: 'Sight original card and record expiry.', status: 'done', priority: 'medium', assignee: 'Kai Bennett', due_at: inDays(-1), created_at: ago(120) },
  { id: 'task-14', organisation_id: 'org-brocare', title: 'Publish next fortnight roster', description: 'Check cover-needed shifts before publishing.', status: 'todo', priority: 'medium', assignee: 'Michael (Demo)', due_at: inDays(2), created_at: ago(10) },
]

// --------------------------------------------------------------- leave requests
export interface DemoLeaveRequest {
  id: string
  organisation_id: string
  worker_id: string
  worker_name: string
  type: 'Annual leave' | 'Personal leave' | 'Sick leave' | 'Unpaid leave'
  starts_at: string
  ends_at: string
  status: 'pending' | 'approved' | 'declined'
  reason: string
  created_at: string
}

export const demoLeaveRequests: DemoLeaveRequest[] = [
  { id: 'leave-1', organisation_id: 'org-brocare', worker_id: 'w4', worker_name: 'Casey Brown', type: 'Personal leave', starts_at: dateIn(-9), ends_at: dateIn(12), status: 'approved', reason: 'Family matters (demo).', created_at: ago(24 * 12) },
  { id: 'leave-2', organisation_id: 'org-brocare', worker_id: 'w1', worker_name: 'Alex Morgan', type: 'Annual leave', starts_at: dateIn(18), ends_at: dateIn(25), status: 'pending', reason: 'Trip away (demo).', created_at: ago(30) },
  { id: 'leave-3', organisation_id: 'org-brocare', worker_id: 'w2', worker_name: 'Sam Taylor', type: 'Sick leave', starts_at: dateIn(-3), ends_at: dateIn(-2), status: 'approved', reason: 'Unwell; certificate provided (demo).', created_at: ago(80) },
  { id: 'leave-4', organisation_id: 'org-livedream', worker_id: 'w5', worker_name: 'Riley Quinn', type: 'Annual leave', starts_at: dateIn(30), ends_at: dateIn(37), status: 'pending', reason: 'Holiday (demo).', created_at: ago(52) },
  { id: 'leave-5', organisation_id: 'org-sunshine', worker_id: 'w13', worker_name: 'Dawn Fraser', type: 'Annual leave', starts_at: dateIn(9), ends_at: dateIn(16), status: 'approved', reason: 'Family visit (demo).', created_at: ago(24 * 6) },
  { id: 'leave-6', organisation_id: 'org-sunshine', worker_id: 'w14', worker_name: 'George Ellis', type: 'Unpaid leave', starts_at: dateIn(4), ends_at: dateIn(4), status: 'declined', reason: 'Clashes with transport runs; alternative offered (demo).', created_at: ago(24 * 4) },
  { id: 'leave-7', organisation_id: 'org-lovecare', worker_id: 'w16', worker_name: 'Lily Tran', type: 'Personal leave', starts_at: dateIn(11), ends_at: dateIn(11), status: 'pending', reason: 'Appointment (demo).', created_at: ago(14) },
  { id: 'leave-8', organisation_id: 'org-brocare', worker_id: 'w8', worker_name: 'Chris Dalton', type: 'Annual leave', starts_at: dateIn(40), ends_at: dateIn(54), status: 'approved', reason: 'Long-planned break (demo).', created_at: ago(24 * 9) },
]

// ---------------------------------------------------------------- announcements
export interface DemoAnnouncement {
  id: string
  organisation_id: string
  title: string
  body: string
  author: string
  audience: 'all_staff' | 'coordinators' | 'support_workers' | 'families'
  pinned: boolean
  created_at: string
}

export const demoAnnouncements: DemoAnnouncement[] = [
  { id: 'ann-1', organisation_id: 'org-brocare', title: 'New roster published', body: 'Next fortnight’s roster is live. Please check your shifts and flag clashes early — ForgeSync will warn about overlaps.', author: 'Jo Carer', audience: 'all_staff', pinned: true, created_at: ago(8) },
  { id: 'ann-2', organisation_id: 'org-brocare', title: 'Manual handling refresher', body: 'Toolbox talk after the recent near miss. All SIL and personal-care workers, please complete the online module this week.', author: 'Michael (Demo)', audience: 'support_workers', pinned: true, created_at: ago(46) },
  { id: 'ann-3', organisation_id: 'org-brocare', title: 'Devonport Hub holiday hours', body: 'Hub open reduced hours over the public holiday period; group programs pause and resume the following week.', author: 'Maddie Rowe', audience: 'families', pinned: false, created_at: ago(90) },
  { id: 'ann-4', organisation_id: 'org-livedream', title: 'Art therapy group — new term', body: 'Thursday art therapy continues next term. Places are limited; talk to Tess to reserve a spot.', author: 'Tess Walker', audience: 'all_staff', pinned: false, created_at: ago(60) },
  { id: 'ann-5', organisation_id: 'org-livedream', title: 'Wellness plan reminder', body: 'Please re-read wellness plans for participants you support before check-ins this week.', author: 'Riley Quinn', audience: 'support_workers', pinned: true, created_at: ago(16) },
  { id: 'ann-6', organisation_id: 'org-sunshine', title: 'Heatwave visit checks', body: 'Extra hydration checks on home visits during hot days. Report any concerns to Helen straight away.', author: 'Helen Park', audience: 'support_workers', pinned: true, created_at: ago(28) },
  { id: 'ann-7', organisation_id: 'org-sunshine', title: 'Package statements', body: 'Monthly Home Care Package statements are available in the family portal.', author: 'Helen Park', audience: 'families', pinned: false, created_at: ago(130) },
  { id: 'ann-8', organisation_id: 'org-lovecare', title: 'After-school program timetable', body: 'Updated mentoring and group times are on the youth hub noticeboard and in the app.', author: 'Kai Bennett', audience: 'all_staff', pinned: false, created_at: ago(40) },
]

// --------------------------------------------------------------------- activity
export interface DemoActivity {
  id: string
  organisation_id: string
  actor: string
  action: string
  entity: string
  summary: string
  risk: 'normal' | 'high'
  created_at: string
}

export const demoActivity: DemoActivity[] = [
  { id: 'act-1', organisation_id: 'org-brocare', actor: 'Jo Carer (Coordinator)', action: 'shift.updated', entity: 'shifts', summary: 'Reassigned Tuesday community access to Alex Morgan.', risk: 'normal', created_at: ago(0.2) },
  { id: 'act-2', organisation_id: 'org-brocare', actor: 'Michael (Demo)', action: 'shift.clock_in', entity: 'shift_clocks', summary: 'Clocked in at Devonport Hub.', risk: 'normal', created_at: ago(0.6) },
  { id: 'act-3', organisation_id: 'org-brocare', actor: 'Alex Morgan (Support Worker)', action: 'incident.created', entity: 'incidents', summary: 'Reported medication prompt missed for Jamie Carter.', risk: 'high', created_at: ago(5) },
  { id: 'act-4', organisation_id: 'org-brocare', actor: 'System', action: 'notification.sent', entity: 'notifications', summary: 'Cover-needed broadcast sent to 6 available workers.', risk: 'normal', created_at: ago(6) },
  { id: 'act-5', organisation_id: 'org-brocare', actor: 'Maddie Rowe (Coordinator)', action: 'participant.created', entity: 'participants', summary: 'Added Sophie Nguyen (waitlist).', risk: 'normal', created_at: ago(30) },
  { id: 'act-6', organisation_id: 'org-brocare', actor: 'Jo Carer (Coordinator)', action: 'credential.verified', entity: 'credentials', summary: 'Verified Nina Patel’s NDIS Worker Check.', risk: 'normal', created_at: ago(52) },
  { id: 'act-7', organisation_id: 'org-livedream', actor: 'Omar Haddad (Peer Support Worker)', action: 'incident.created', entity: 'incidents', summary: 'Wellness plan activated for Ben Hartley.', risk: 'high', created_at: ago(18) },
  { id: 'act-8', organisation_id: 'org-livedream', actor: 'Tess Walker (Coordinator)', action: 'announcement.published', entity: 'announcements', summary: 'Published art therapy term announcement.', risk: 'normal', created_at: ago(60) },
  { id: 'act-9', organisation_id: 'org-sunshine', actor: 'Helen Park (Coordinator)', action: 'funding.reviewed', entity: 'funding_plans', summary: 'Reviewed Arthur Reid’s package balance ahead of reassessment.', risk: 'normal', created_at: ago(26) },
  { id: 'act-10', organisation_id: 'org-sunshine', actor: 'Pat Wilson (Home Care Worker)', action: 'shift.completed', entity: 'shifts', summary: 'Completed home visit for Margaret Doyle; notes added.', risk: 'normal', created_at: ago(4) },
  { id: 'act-11', organisation_id: 'org-lovecare', actor: 'Kai Bennett (Coordinator)', action: 'task.updated', entity: 'tasks', summary: 'Case conference prep moved to in progress.', risk: 'normal', created_at: ago(9) },
  { id: 'act-12', organisation_id: 'org-brocare', actor: 'System', action: 'credential.expiring', entity: 'credentials', summary: 'Casey Brown’s WWVP expires in about three weeks.', risk: 'high', created_at: ago(24) },
  { id: 'act-13', organisation_id: 'org-brocare', actor: 'Chris Dalton (Support Worker)', action: 'shift.completed', entity: 'shifts', summary: 'Completed SIL sleepover; handover notes recorded.', risk: 'normal', created_at: ago(14) },
  { id: 'act-14', organisation_id: 'org-sunshine', actor: 'System', action: 'invoice.generated', entity: 'invoices', summary: 'Generated monthly package invoices.', risk: 'normal', created_at: ago(72) },
  { id: 'act-15', organisation_id: 'org-livedream', actor: 'Riley Quinn (Mental Health Worker)', action: 'goal.updated', entity: 'goals', summary: 'Updated Sam O’Brien’s check-in goal progress.', risk: 'normal', created_at: ago(36) },
  { id: 'act-16', organisation_id: 'org-lovecare', actor: 'Lily Tran (Youth Mentor)', action: 'incident.created', entity: 'incidents', summary: 'Reported argument during group activity.', risk: 'high', created_at: ago(44) },
]

// --------------------------------------------------------------------- training
export interface DemoTrainingEnrolment {
  id: string
  worker_id: string
  worker_name: string
  status: 'enrolled' | 'in_progress' | 'completed' | 'overdue'
  progress_percent: number
  due_at: string
  completed_at: string | null
}

export interface DemoTrainingCourse {
  id: string
  organisation_id: string
  title: string
  category: string
  delivery: 'online' | 'in_person' | 'blended'
  duration_hours: number
  mandatory: boolean
  enrolments: DemoTrainingEnrolment[]
}

const enrol = (courseId: string, i: number, worker_id: string, status: DemoTrainingEnrolment['status'], progress: number, dueIn: number): DemoTrainingEnrolment => ({
  id: `${courseId}-enr${i}`, worker_id, worker_name: workerName(worker_id), status,
  progress_percent: progress, due_at: dateIn(dueIn),
  completed_at: status === 'completed' ? dateIn(dueIn - 12) : null,
})

export const demoTraining: DemoTrainingCourse[] = [
  { id: 'course-1', organisation_id: 'org-brocare', title: 'NDIS Worker Orientation Module', category: 'Compliance', delivery: 'online', duration_hours: 2, mandatory: true, enrolments: [enrol('course-1', 1, 'w9', 'in_progress', 60, 7), enrol('course-1', 2, 'w1', 'completed', 100, -200), enrol('course-1', 3, 'w8', 'completed', 100, -180)] },
  { id: 'course-2', organisation_id: 'org-brocare', title: 'Manual Handling Refresher', category: 'Safety', delivery: 'blended', duration_hours: 3, mandatory: true, enrolments: [enrol('course-2', 1, 'w2', 'overdue', 40, -4), enrol('course-2', 2, 'w1', 'in_progress', 75, 5), enrol('course-2', 3, 'w9', 'enrolled', 0, 12)] },
  { id: 'course-3', organisation_id: 'org-brocare', title: 'Medication Administration', category: 'Clinical', delivery: 'in_person', duration_hours: 6, mandatory: false, enrolments: [enrol('course-3', 1, 'w8', 'in_progress', 50, 14), enrol('course-3', 2, 'w7', 'completed', 100, -60)] },
  { id: 'course-4', organisation_id: 'org-brocare', title: 'Positive Behaviour Support Basics', category: 'Practice', delivery: 'online', duration_hours: 4, mandatory: true, enrolments: [enrol('course-4', 1, 'w1', 'completed', 100, -90), enrol('course-4', 2, 'w9', 'in_progress', 30, 18)] },
  { id: 'course-5', organisation_id: 'org-livedream', title: 'Mental Health First Aid', category: 'Practice', delivery: 'in_person', duration_hours: 12, mandatory: true, enrolments: [enrol('course-5', 1, 'w5', 'completed', 100, -150), enrol('course-5', 2, 'w11', 'in_progress', 80, 9)] },
  { id: 'course-6', organisation_id: 'org-livedream', title: 'Trauma-Informed Practice', category: 'Practice', delivery: 'blended', duration_hours: 5, mandatory: false, enrolments: [enrol('course-6', 1, 'w10', 'completed', 100, -40), enrol('course-6', 2, 'w5', 'enrolled', 0, 21)] },
  { id: 'course-7', organisation_id: 'org-sunshine', title: 'Infection Control in Home Care', category: 'Safety', delivery: 'online', duration_hours: 2, mandatory: true, enrolments: [enrol('course-7', 1, 'w6', 'completed', 100, -70), enrol('course-7', 2, 'w14', 'overdue', 20, -6), enrol('course-7', 3, 'w13', 'in_progress', 90, 3)] },
  { id: 'course-8', organisation_id: 'org-lovecare', title: 'Child Safe Standards & Mandatory Reporting', category: 'Compliance', delivery: 'online', duration_hours: 3, mandatory: true, enrolments: [enrol('course-8', 1, 'w15', 'completed', 100, -100), enrol('course-8', 2, 'w16', 'in_progress', 45, 10)] },
]

// ---------------------------------------------------------------- funding plans
export interface DemoFundingPlan {
  id: string
  organisation_id: string
  participant_id: string
  participant_name: string
  funding_type: string
  budget: number
  used: number
  committed: number
  plan_start: string
  plan_end: string
  status: 'active' | 'review due' | 'expiring soon'
  manager: string
}

export const demoFundingPlans: DemoFundingPlan[] = demoParticipants
  .filter((p) => p.status !== 'waitlist')
  .slice(0, 12)
  .map((p, i) => ({
    id: `fund-${i + 1}`,
    organisation_id: p.organisation_id,
    participant_id: p.id,
    participant_name: p.display_name,
    funding_type: p.funding_type,
    budget: p.funding_budget,
    used: p.funding_used,
    committed: Math.round((p.funding_budget - p.funding_used) * 0.35),
    plan_start: p.plan_start,
    plan_end: p.plan_end,
    status: p.status === 'review' ? 'review due' : p.funding_used / p.funding_budget > 0.85 ? 'expiring soon' : 'active',
    manager: p.coordinator,
  }))

// ------------------------------------------------------------------- agreements
export interface DemoAgreement {
  id: string
  organisation_id: string
  participant_id: string
  participant_name: string
  title: string
  status: 'signed' | 'sent' | 'draft' | 'expiring'
  signed_at: string | null
  expires_at: string
  version: string
}

export const demoAgreements: DemoAgreement[] = [
  { id: 'agr-1', organisation_id: 'org-brocare', participant_id: 'p1', participant_name: 'Jamie Carter', title: 'NDIS Service Agreement', status: 'signed', signed_at: dateIn(-178), expires_at: dateIn(187), version: 'v4' },
  { id: 'agr-2', organisation_id: 'org-brocare', participant_id: 'p3', participant_name: 'Tom Walker', title: 'SIL Service Agreement', status: 'signed', signed_at: dateIn(-198), expires_at: dateIn(167), version: 'v6' },
  { id: 'agr-3', organisation_id: 'org-brocare', participant_id: 'p5', participant_name: 'Noah Smith', title: 'NDIS Service Agreement', status: 'expiring', signed_at: dateIn(-328), expires_at: dateIn(37), version: 'v3' },
  { id: 'agr-4', organisation_id: 'org-brocare', participant_id: 'p15', participant_name: 'Sophie Nguyen', title: 'NDIS Service Agreement', status: 'sent', signed_at: null, expires_at: dateIn(379), version: 'v1' },
  { id: 'agr-5', organisation_id: 'org-brocare', participant_id: 'p12', participant_name: 'Liam Doyle', title: 'SIL Trial Stay Agreement', status: 'signed', signed_at: dateIn(-40), expires_at: dateIn(50), version: 'v2' },
  { id: 'agr-6', organisation_id: 'org-livedream', participant_id: 'p7', participant_name: 'Sam O’Brien', title: 'Program Participation Agreement', status: 'signed', signed_at: dateIn(-138), expires_at: dateIn(227), version: 'v2' },
  { id: 'agr-7', organisation_id: 'org-livedream', participant_id: 'p16', participant_name: 'Ben Hartley', title: 'Psychosocial Support Agreement', status: 'signed', signed_at: dateIn(-258), expires_at: dateIn(107), version: 'v3' },
  { id: 'agr-8', organisation_id: 'org-sunshine', participant_id: 'p9', participant_name: 'Margaret Doyle', title: 'Home Care Agreement', status: 'signed', signed_at: dateIn(-188), expires_at: dateIn(177), version: 'v5' },
  { id: 'agr-9', organisation_id: 'org-sunshine', participant_id: 'p20', participant_name: 'Arthur Reid', title: 'Home Care Agreement', status: 'expiring', signed_at: dateIn(-318), expires_at: dateIn(47), version: 'v4' },
  { id: 'agr-10', organisation_id: 'org-lovecare', participant_id: 'p11', participant_name: 'Ruby Chen', title: 'Youth Mentoring Consent', status: 'signed', signed_at: dateIn(-68), expires_at: dateIn(297), version: 'v1' },
  { id: 'agr-11', organisation_id: 'org-lovecare', participant_id: 'p24', participant_name: 'Zac Williams', title: 'Youth Support Agreement', status: 'draft', signed_at: null, expires_at: dateIn(115), version: 'v2 (draft)' },
]

// --------------------------------------------------------------------- invoices
export interface DemoInvoice {
  id: string
  organisation_id: string
  participant_id: string
  participant_name: string
  number: string
  description: string
  amount: number
  status: 'paid' | 'sent' | 'overdue' | 'draft'
  issued_at: string
  due_at: string
}

const invoiceRows: [string, string, string, string, number, DemoInvoice['status'], number][] = [
  ['org-brocare', 'p1', 'Jamie Carter', 'Community access — fortnight', 1840, 'paid', -16],
  ['org-brocare', 'p3', 'Tom Walker', 'SIL supports — fortnight', 6920, 'sent', -3],
  ['org-brocare', 'p5', 'Noah Smith', 'Personal care — fortnight', 2210, 'overdue', -24],
  ['org-brocare', 'p12', 'Liam Doyle', 'SIL trial stays', 3480, 'sent', -5],
  ['org-brocare', 'p4', 'Ella Hughes', 'Group program — month', 960, 'paid', -20],
  ['org-livedream', 'p7', 'Sam O’Brien', 'Wellbeing check-ins — month', 880, 'paid', -18],
  ['org-livedream', 'p16', 'Ben Hartley', 'Psychosocial support — month', 1960, 'sent', -4],
  ['org-sunshine', 'p9', 'Margaret Doyle', 'Home Care Package services — month', 2430, 'paid', -15],
  ['org-sunshine', 'p19', 'Joyce Patterson', 'Home Care Package services — month', 3980, 'sent', -2],
  ['org-sunshine', 'p20', 'Arthur Reid', 'Home Care Package services — month', 3110, 'overdue', -26],
  ['org-lovecare', 'p11', 'Ruby Chen', 'Mentoring program — term', 720, 'draft', -1],
  ['org-lovecare', 'p22', 'Jayden Brooks', 'Mentoring + transport — month', 1140, 'sent', -6],
]

export const demoInvoices: DemoInvoice[] = invoiceRows.map(([organisation_id, participant_id, participant_name, description, amount, status, issuedDaysAgo], i) => ({
  id: `inv-${i + 1}`, organisation_id, participant_id, participant_name,
  number: `DEMO-INV-${1041 + i}`, description, amount, status,
  issued_at: dateIn(issuedDaysAgo), due_at: dateIn(issuedDaysAgo + 14),
}))

// -------------------------------------------------------------------- documents
export interface DemoDocument {
  id: string
  organisation_id: string
  title: string
  category: 'Support plan' | 'Risk assessment' | 'Policy' | 'Consent' | 'Report' | 'Roster' | 'Health'
  participant_id?: string
  owner: string
  updated_at: string
  size_kb: number
  status: 'current' | 'review due' | 'draft'
}

export const demoDocuments: DemoDocument[] = [
  { id: 'doc-1', organisation_id: 'org-brocare', title: 'Jamie Carter — Support Plan', category: 'Support plan', participant_id: 'p1', owner: 'Jo Carer', updated_at: ago(72), size_kb: 412, status: 'current' },
  { id: 'doc-2', organisation_id: 'org-brocare', title: 'Tom Walker — Behaviour Support Plan', category: 'Support plan', participant_id: 'p3', owner: 'Jo Carer', updated_at: ago(240), size_kb: 688, status: 'current' },
  { id: 'doc-3', organisation_id: 'org-brocare', title: 'Jack Thompson — Behaviour Support Plan v3', category: 'Support plan', participant_id: 'p14', owner: 'Jo Carer', updated_at: ago(96), size_kb: 731, status: 'current' },
  { id: 'doc-4', organisation_id: 'org-brocare', title: 'Noah Smith — Manual Handling Assessment', category: 'Risk assessment', participant_id: 'p5', owner: 'Sam Taylor', updated_at: ago(49), size_kb: 264, status: 'review due' },
  { id: 'doc-5', organisation_id: 'org-brocare', title: 'Incident Management Policy', category: 'Policy', owner: 'Michael (Demo)', updated_at: ago(720), size_kb: 198, status: 'current' },
  { id: 'doc-6', organisation_id: 'org-brocare', title: 'Photo & Media Consent — group program', category: 'Consent', participant_id: 'p4', owner: 'Maddie Rowe', updated_at: ago(300), size_kb: 88, status: 'current' },
  { id: 'doc-7', organisation_id: 'org-livedream', title: 'Ben Hartley — Wellness Plan', category: 'Health', participant_id: 'p16', owner: 'Tess Walker', updated_at: ago(17), size_kb: 156, status: 'review due' },
  { id: 'doc-8', organisation_id: 'org-livedream', title: 'Sam O’Brien — Recovery Plan', category: 'Support plan', participant_id: 'p7', owner: 'Riley Quinn', updated_at: ago(168), size_kb: 342, status: 'current' },
  { id: 'doc-9', organisation_id: 'org-sunshine', title: 'Joyce Patterson — Care Plan', category: 'Support plan', participant_id: 'p19', owner: 'Helen Park', updated_at: ago(120), size_kb: 455, status: 'current' },
  { id: 'doc-10', organisation_id: 'org-sunshine', title: 'Arthur Reid — Reassessment Report (draft)', category: 'Report', participant_id: 'p20', owner: 'Helen Park', updated_at: ago(26), size_kb: 520, status: 'draft' },
  { id: 'doc-11', organisation_id: 'org-sunshine', title: 'Home Visit Safety Checklist', category: 'Risk assessment', owner: 'Helen Park', updated_at: ago(500), size_kb: 112, status: 'current' },
  { id: 'doc-12', organisation_id: 'org-lovecare', title: 'Zac Williams — Transition Plan', category: 'Support plan', participant_id: 'p24', owner: 'Kai Bennett', updated_at: ago(80), size_kb: 298, status: 'current' },
  { id: 'doc-13', organisation_id: 'org-lovecare', title: 'Child Safe Policy', category: 'Policy', owner: 'Kai Bennett', updated_at: ago(900), size_kb: 176, status: 'current' },
  { id: 'doc-14', organisation_id: 'org-brocare', title: 'Fortnight Roster — published', category: 'Roster', owner: 'Jo Carer', updated_at: ago(8), size_kb: 64, status: 'current' },
]

// --------------------------------------------------------------------- messages
export interface DemoMessage {
  id: string
  sender: string
  body: string
  sent_at: string
  read: boolean
}

export interface DemoMessageThread {
  id: string
  organisation_id: string
  subject: string
  participants: string[]
  participant_id?: string
  unread: number
  updated_at: string
  messages: DemoMessage[]
}

const msg = (threadId: string, i: number, sender: string, body: string, hoursAgo: number, read = true): DemoMessage => ({
  id: `${threadId}-m${i}`, sender, body, sent_at: ago(hoursAgo), read,
})

export const demoMessages: DemoMessageThread[] = [
  {
    id: 'thread-1', organisation_id: 'org-brocare', subject: 'Cover for tonight’s personal care shift', participants: ['Jo Carer', 'Alex Morgan', 'Sam Taylor', 'Nina Patel'], participant_id: 'p5', unread: 2, updated_at: ago(1),
    messages: [
      msg('thread-1', 1, 'Jo Carer', 'Hi team, tonight 5–8pm personal care needs cover. Anyone available?', 3),
      msg('thread-1', 2, 'Sam Taylor', 'I finish at 4, could stay on if needed.', 2),
      msg('thread-1', 3, 'Jo Carer', 'Thanks Sam — checking award hours, will confirm shortly.', 1, false),
      msg('thread-1', 4, 'Nina Patel', 'I can do it if Sam can’t.', 0.8, false),
    ],
  },
  {
    id: 'thread-2', organisation_id: 'org-brocare', subject: 'Jamie — family update', participants: ['Jo Carer', 'Family contact (Mother)'], participant_id: 'p1', unread: 0, updated_at: ago(6),
    messages: [
      msg('thread-2', 1, 'Jo Carer', 'Jamie had a great community access session today — library and coffee group.', 7),
      msg('thread-2', 2, 'Family contact (Mother)', 'Lovely to hear, thank you for the update.', 6),
    ],
  },
  {
    id: 'thread-3', organisation_id: 'org-brocare', subject: 'Roster conflicts to fix', participants: ['Michael (Demo)', 'Jo Carer'], unread: 1, updated_at: ago(2),
    messages: [
      msg('thread-3', 1, 'Michael (Demo)', 'ForgeSync flagged overlaps for Alex and Sam next week — can we sort before publishing?', 2.5),
      msg('thread-3', 2, 'Jo Carer', 'On it — will reassign and confirm today.', 2, false),
    ],
  },
  {
    id: 'thread-4', organisation_id: 'org-livedream', subject: 'Art therapy term places', participants: ['Tess Walker', 'Riley Quinn'], participant_id: 'p8', unread: 0, updated_at: ago(28),
    messages: [
      msg('thread-4', 1, 'Riley Quinn', 'Mia is keen to continue art therapy next term.', 30),
      msg('thread-4', 2, 'Tess Walker', 'Booked her in — room confirmed Thursdays.', 28),
    ],
  },
  {
    id: 'thread-5', organisation_id: 'org-sunshine', subject: 'Joyce — OT review booking', participants: ['Helen Park', 'Dawn Fraser'], participant_id: 'p19', unread: 1, updated_at: ago(4),
    messages: [
      msg('thread-5', 1, 'Helen Park', 'OT home safety review requested after yesterday’s fall.', 5),
      msg('thread-5', 2, 'Dawn Fraser', 'Falls mat checked and repositioned this morning.', 4, false),
    ],
  },
  {
    id: 'thread-6', organisation_id: 'org-sunshine', subject: 'Margaret — statement question', participants: ['Helen Park', 'Family contact (Daughter)'], participant_id: 'p9', unread: 0, updated_at: ago(50),
    messages: [
      msg('thread-6', 1, 'Family contact (Daughter)', 'Could you explain the transport line on this month’s statement?', 54),
      msg('thread-6', 2, 'Helen Park', 'Of course — that covers the two appointment trips. Happy to walk through it by phone.', 50),
    ],
  },
  {
    id: 'thread-7', organisation_id: 'org-lovecare', subject: 'School pickup run', participants: ['Kai Bennett', 'Lily Tran'], participant_id: 'p22', unread: 0, updated_at: ago(20),
    messages: [
      msg('thread-7', 1, 'Kai Bennett', 'Added a 15-minute buffer to the pickup run after last week.', 22),
      msg('thread-7', 2, 'Lily Tran', 'Perfect, worked well today.', 20),
    ],
  },
  {
    id: 'thread-8', organisation_id: 'org-brocare', subject: 'SIL house — weekend handover', participants: ['Chris Dalton', 'Sam Taylor'], participant_id: 'p3', unread: 3, updated_at: ago(0.5),
    messages: [
      msg('thread-8', 1, 'Chris Dalton', 'Quiet night, Tom slept well. Breakfast done, meds prompted.', 1.5),
      msg('thread-8', 2, 'Chris Dalton', 'Grocery list is on the fridge; milk running low.', 1, false),
      msg('thread-8', 3, 'Sam Taylor', 'Thanks Chris, I’ll grab milk on the way in.', 0.5, false),
    ],
  },
]

// --------------------------------------------------------------------- policies
export interface DemoPolicy {
  id: string
  organisation_id: string
  title: string
  category: string
  version: string
  updated_at: string
  review_at: string
  /** Percentage of staff who have acknowledged. */
  ack_percent: number
  owner: string
}

export const demoPolicies: DemoPolicy[] = [
  { id: 'pol-1', organisation_id: 'org-brocare', title: 'Incident Management Policy', category: 'Quality & Safety', version: 'v5', updated_at: dateIn(-30), review_at: dateIn(335), ack_percent: 94, owner: 'Michael (Demo)' },
  { id: 'pol-2', organisation_id: 'org-brocare', title: 'Medication Management Policy', category: 'Clinical', version: 'v4', updated_at: dateIn(-90), review_at: dateIn(275), ack_percent: 88, owner: 'Jo Carer' },
  { id: 'pol-3', organisation_id: 'org-brocare', title: 'Positive Behaviour Support Policy', category: 'Practice', version: 'v3', updated_at: dateIn(-140), review_at: dateIn(225), ack_percent: 81, owner: 'Jo Carer' },
  { id: 'pol-4', organisation_id: 'org-brocare', title: 'Privacy & Confidentiality Policy', category: 'Governance', version: 'v6', updated_at: dateIn(-200), review_at: dateIn(165), ack_percent: 100, owner: 'Michael (Demo)' },
  { id: 'pol-5', organisation_id: 'org-livedream', title: 'Wellness & Safety Planning Policy', category: 'Practice', version: 'v2', updated_at: dateIn(-60), review_at: dateIn(305), ack_percent: 92, owner: 'Tess Walker' },
  { id: 'pol-6', organisation_id: 'org-sunshine', title: 'Falls Prevention Policy', category: 'Quality & Safety', version: 'v4', updated_at: dateIn(-110), review_at: dateIn(255), ack_percent: 86, owner: 'Helen Park' },
  { id: 'pol-7', organisation_id: 'org-sunshine', title: 'Home Visit Safety Policy', category: 'Safety', version: 'v3', updated_at: dateIn(-320), review_at: dateIn(45), ack_percent: 79, owner: 'Helen Park' },
  { id: 'pol-8', organisation_id: 'org-lovecare', title: 'Child Safe Policy', category: 'Compliance', version: 'v5', updated_at: dateIn(-75), review_at: dateIn(290), ack_percent: 100, owner: 'Kai Bennett' },
  { id: 'pol-9', organisation_id: 'org-lovecare', title: 'Mandatory Reporting Procedure', category: 'Compliance', version: 'v2', updated_at: dateIn(-180), review_at: dateIn(185), ack_percent: 83, owner: 'Kai Bennett' },
]

// ------------------------------------------------------------------- properties
export interface DemoProperty {
  id: string
  organisation_id: string
  name: string
  type: 'SIL house' | 'Hub' | 'Centre' | 'Office'
  suburb: string
  capacity: number
  occupied: number
  residents: string[]
  status: 'active' | 'maintenance' | 'setup'
  next_inspection_at: string
}

export const demoProperties: DemoProperty[] = [
  { id: 'prop-1', organisation_id: 'org-brocare', name: 'Devonport SIL House', type: 'SIL house', suburb: 'Devonport', capacity: 3, occupied: 2, residents: ['Tom Walker', 'Liam Doyle (trial stays)'], status: 'active', next_inspection_at: dateIn(21) },
  { id: 'prop-2', organisation_id: 'org-brocare', name: 'Burnie SIL House', type: 'SIL house', suburb: 'Burnie', capacity: 4, occupied: 3, residents: ['Resident A (demo)', 'Resident B (demo)', 'Resident C (demo)'], status: 'active', next_inspection_at: dateIn(35) },
  { id: 'prop-3', organisation_id: 'org-brocare', name: 'Devonport Hub', type: 'Hub', suburb: 'Devonport', capacity: 40, occupied: 0, residents: [], status: 'active', next_inspection_at: dateIn(60) },
  { id: 'prop-4', organisation_id: 'org-livedream', name: 'Live Dream Centre', type: 'Centre', suburb: 'Launceston', capacity: 25, occupied: 0, residents: [], status: 'active', next_inspection_at: dateIn(48) },
  { id: 'prop-5', organisation_id: 'org-sunshine', name: 'Sunshine Office', type: 'Office', suburb: 'Devonport', capacity: 12, occupied: 0, residents: [], status: 'active', next_inspection_at: dateIn(90) },
  { id: 'prop-6', organisation_id: 'org-lovecare', name: 'LoveCare Youth Hub', type: 'Hub', suburb: 'Devonport', capacity: 20, occupied: 0, residents: [], status: 'setup', next_inspection_at: dateIn(14) },
  { id: 'prop-7', organisation_id: 'org-brocare', name: 'Ulverstone SIL House', type: 'SIL house', suburb: 'Ulverstone', capacity: 2, occupied: 2, residents: ['Resident D (demo)', 'Resident E (demo)'], status: 'maintenance', next_inspection_at: dateIn(7) },
]

// ------------------------------------------------------------------------ fleet
export interface DemoVehicle {
  id: string
  organisation_id: string
  name: string
  type: 'Van (wheelchair accessible)' | 'SUV' | 'Hatch' | 'Ute'
  seats: number
  status: 'available' | 'in use' | 'maintenance'
  odometer_km: number
  next_service_at: string
  registration_due_at: string
  home_base: string
}

export const demoFleet: DemoVehicle[] = [
  { id: 'veh-1', organisation_id: 'org-brocare', name: 'BroCare Van 1', type: 'Van (wheelchair accessible)', seats: 8, status: 'in use', odometer_km: 84210, next_service_at: dateIn(18), registration_due_at: dateIn(120), home_base: 'Devonport Hub' },
  { id: 'veh-2', organisation_id: 'org-brocare', name: 'BroCare SUV', type: 'SUV', seats: 5, status: 'available', odometer_km: 52140, next_service_at: dateIn(45), registration_due_at: dateIn(200), home_base: 'Devonport Hub' },
  { id: 'veh-3', organisation_id: 'org-brocare', name: 'BroCare Hatch', type: 'Hatch', seats: 5, status: 'available', odometer_km: 38900, next_service_at: dateIn(9), registration_due_at: dateIn(80), home_base: 'Devonport SIL House' },
  { id: 'veh-4', organisation_id: 'org-livedream', name: 'Live Dream Hatch', type: 'Hatch', seats: 5, status: 'available', odometer_km: 44750, next_service_at: dateIn(30), registration_due_at: dateIn(150), home_base: 'Live Dream Centre' },
  { id: 'veh-5', organisation_id: 'org-sunshine', name: 'Sunshine Van', type: 'Van (wheelchair accessible)', seats: 7, status: 'maintenance', odometer_km: 96300, next_service_at: dateIn(2), registration_due_at: dateIn(60), home_base: 'Sunshine Office' },
  { id: 'veh-6', organisation_id: 'org-sunshine', name: 'Sunshine Hatch 1', type: 'Hatch', seats: 5, status: 'in use', odometer_km: 61280, next_service_at: dateIn(25), registration_due_at: dateIn(95), home_base: 'Sunshine Office' },
  { id: 'veh-7', organisation_id: 'org-sunshine', name: 'Sunshine Ute', type: 'Ute', seats: 2, status: 'available', odometer_km: 72840, next_service_at: dateIn(52), registration_due_at: dateIn(210), home_base: 'Sunshine Office' },
  { id: 'veh-8', organisation_id: 'org-lovecare', name: 'LoveCare SUV', type: 'SUV', seats: 7, status: 'available', odometer_km: 29860, next_service_at: dateIn(70), registration_due_at: dateIn(240), home_base: 'LoveCare Youth Hub' },
]

// ------------------------------------------------------------------ medications
// DEMO ONLY — generic names, invented schedules. Never use for real administration.
export interface DemoMedication {
  id: string
  organisation_id: string
  participant_id: string
  participant_name: string
  medication: string
  dose: string
  times: string[]
  stock_days: number
  last_administered: string | null
  instructions: string
}

export const demoMedications: DemoMedication[] = [
  { id: 'med-1', organisation_id: 'org-brocare', participant_id: 'p1', participant_name: 'Jamie Carter', medication: 'Demo medication A', dose: '1 tablet', times: ['08:00', '20:00'], stock_days: 12, last_administered: ago(3), instructions: 'Prompt only; participant self-administers (demo).' },
  { id: 'med-2', organisation_id: 'org-brocare', participant_id: 'p3', participant_name: 'Tom Walker', medication: 'Demo medication B', dose: '2 tablets', times: ['08:00', '12:00', '20:00'], stock_days: 5, last_administered: ago(1.5), instructions: 'With food; blister pack (demo).' },
  { id: 'med-3', organisation_id: 'org-brocare', participant_id: 'p3', participant_name: 'Tom Walker', medication: 'Demo inhaler C', dose: '2 puffs', times: ['08:00', '20:00'], stock_days: 21, last_administered: ago(1.5), instructions: 'Spacer used (demo).' },
  { id: 'med-4', organisation_id: 'org-brocare', participant_id: 'p12', participant_name: 'Liam Doyle', medication: 'Demo medication D', dose: '1 tablet', times: ['21:00'], stock_days: 8, last_administered: ago(11), instructions: 'Evening dose at SIL house (demo).' },
  { id: 'med-5', organisation_id: 'org-brocare', participant_id: 'p14', participant_name: 'Jack Thompson', medication: 'Demo medication E', dose: '1 tablet', times: ['08:00', '16:00'], stock_days: 3, last_administered: ago(4), instructions: 'Reorder flagged — low stock (demo).' },
  { id: 'med-6', organisation_id: 'org-livedream', participant_id: 'p16', participant_name: 'Ben Hartley', medication: 'Demo medication F', dose: '1 tablet', times: ['09:00'], stock_days: 15, last_administered: ago(2), instructions: 'Prompt during morning check-in (demo).' },
  { id: 'med-7', organisation_id: 'org-sunshine', participant_id: 'p19', participant_name: 'Joyce Patterson', medication: 'Demo medication G', dose: '1 tablet', times: ['08:00', '20:00'], stock_days: 18, last_administered: ago(2.5), instructions: 'Webster pack; prompt only (demo).' },
  { id: 'med-8', organisation_id: 'org-sunshine', participant_id: 'p19', participant_name: 'Joyce Patterson', medication: 'Demo eye drops H', dose: '1 drop each eye', times: ['08:00', '20:00'], stock_days: 9, last_administered: ago(2.5), instructions: 'Wash hands before/after (demo).' },
  { id: 'med-9', organisation_id: 'org-sunshine', participant_id: 'p9', participant_name: 'Margaret Doyle', medication: 'Demo medication I', dose: '1 tablet', times: ['08:00'], stock_days: 24, last_administered: ago(3.5), instructions: 'Dose organiser; prompt only (demo).' },
  { id: 'med-10', organisation_id: 'org-sunshine', participant_id: 'p20', participant_name: 'Arthur Reid', medication: 'Demo medication J', dose: '2 tablets', times: ['08:00', '20:00'], stock_days: 6, last_administered: ago(3), instructions: 'With breakfast and dinner (demo).' },
  { id: 'med-11', organisation_id: 'org-brocare', participant_id: 'p5', participant_name: 'Noah Smith', medication: 'Demo medication K', dose: '1 capsule', times: ['07:30', '19:30'], stock_days: 11, last_administered: ago(4.5), instructions: 'Morning personal-care shift (demo).' },
  { id: 'med-12', organisation_id: 'org-lovecare', participant_id: 'p24', participant_name: 'Zac Williams', medication: 'Demo medication L', dose: '1 tablet', times: ['08:00'], stock_days: 14, last_administered: null, instructions: 'Self-managed; weekly check (demo).' },
]

// ------------------------------------------------------------------------ goals
export interface DemoGoal {
  id: string
  organisation_id: string
  participant_id: string
  participant_name: string
  title: string
  category: string
  progress_percent: number
  status: 'on track' | 'at risk' | 'achieved' | 'not started'
  target_at: string
  owner: string
}

export const demoGoals: DemoGoal[] = [
  { id: 'goal-1', organisation_id: 'org-brocare', participant_id: 'p1', participant_name: 'Jamie Carter', title: 'Community access twice a week', category: 'Social participation', progress_percent: 72, status: 'on track', target_at: dateIn(90), owner: 'Jo Carer' },
  { id: 'goal-2', organisation_id: 'org-brocare', participant_id: 'p2', participant_name: 'Priya Nair', title: 'Travel to TAFE independently', category: 'Independence', progress_percent: 55, status: 'on track', target_at: dateIn(120), owner: 'Maddie Rowe' },
  { id: 'goal-3', organisation_id: 'org-brocare', participant_id: 'p3', participant_name: 'Tom Walker', title: 'Prepare a simple breakfast', category: 'Daily living', progress_percent: 40, status: 'on track', target_at: dateIn(150), owner: 'Jo Carer' },
  { id: 'goal-4', organisation_id: 'org-brocare', participant_id: 'p4', participant_name: 'Ella Hughes', title: 'Attend Friday social group weekly', category: 'Social participation', progress_percent: 88, status: 'on track', target_at: dateIn(60), owner: 'Maddie Rowe' },
  { id: 'goal-5', organisation_id: 'org-brocare', participant_id: 'p5', participant_name: 'Noah Smith', title: 'Complete plan review preparation', category: 'Planning', progress_percent: 65, status: 'at risk', target_at: dateIn(30), owner: 'Jo Carer' },
  { id: 'goal-6', organisation_id: 'org-brocare', participant_id: 'p6', participant_name: 'Grace Lee', title: 'Two supported-employment shifts a week', category: 'Employment', progress_percent: 80, status: 'on track', target_at: dateIn(75), owner: 'Maddie Rowe' },
  { id: 'goal-7', organisation_id: 'org-brocare', participant_id: 'p12', participant_name: 'Liam Doyle', title: 'Move into SIL house', category: 'Housing', progress_percent: 60, status: 'on track', target_at: dateIn(140), owner: 'Jo Carer' },
  { id: 'goal-8', organisation_id: 'org-brocare', participant_id: 'p13', participant_name: 'Ava Mitchell', title: 'Swim 200m unassisted', category: 'Health', progress_percent: 45, status: 'on track', target_at: dateIn(100), owner: 'Maddie Rowe' },
  { id: 'goal-9', organisation_id: 'org-livedream', participant_id: 'p7', participant_name: 'Sam O’Brien', title: 'Weekly wellbeing check-ins for 3 months', category: 'Wellbeing', progress_percent: 67, status: 'on track', target_at: dateIn(45), owner: 'Riley Quinn' },
  { id: 'goal-10', organisation_id: 'org-livedream', participant_id: 'p8', participant_name: 'Mia Thompson', title: 'Exhibit a piece in group show', category: 'Social participation', progress_percent: 30, status: 'on track', target_at: dateIn(160), owner: 'Tess Walker' },
  { id: 'goal-11', organisation_id: 'org-livedream', participant_id: 'p16', participant_name: 'Ben Hartley', title: 'Maintain stable housing 6 months', category: 'Housing', progress_percent: 58, status: 'at risk', target_at: dateIn(95), owner: 'Tess Walker' },
  { id: 'goal-12', organisation_id: 'org-livedream', participant_id: 'p17', participant_name: 'Chloe Fraser', title: 'Return to part-time work', category: 'Employment', progress_percent: 35, status: 'on track', target_at: dateIn(130), owner: 'Tess Walker' },
  { id: 'goal-13', organisation_id: 'org-sunshine', participant_id: 'p9', participant_name: 'Margaret Doyle', title: 'Walk to letterbox daily', category: 'Health', progress_percent: 100, status: 'achieved', target_at: dateIn(-14), owner: 'Helen Park' },
  { id: 'goal-14', organisation_id: 'org-sunshine', participant_id: 'p19', participant_name: 'Joyce Patterson', title: 'No falls for 90 days', category: 'Safety', progress_percent: 22, status: 'at risk', target_at: dateIn(70), owner: 'Helen Park' },
  { id: 'goal-15', organisation_id: 'org-lovecare', participant_id: 'p11', participant_name: 'Ruby Chen', title: 'Complete mentoring program', category: 'Education', progress_percent: 50, status: 'on track', target_at: dateIn(110), owner: 'Kai Bennett' },
  { id: 'goal-16', organisation_id: 'org-lovecare', participant_id: 'p22', participant_name: 'Jayden Brooks', title: 'School attendance above 85%', category: 'Education', progress_percent: 74, status: 'on track', target_at: dateIn(85), owner: 'Kai Bennett' },
  { id: 'goal-17', organisation_id: 'org-lovecare', participant_id: 'p24', participant_name: 'Zac Williams', title: 'Cook three meals independently', category: 'Daily living', progress_percent: 0, status: 'not started', target_at: dateIn(180), owner: 'Kai Bennett' },
]

// ------------------------------------------------------------------------ risks
export interface DemoRisk {
  id: string
  organisation_id: string
  participant_id: string
  participant_name: string
  category: string
  hazard: string
  likelihood: 'rare' | 'unlikely' | 'possible' | 'likely'
  consequence: 'minor' | 'moderate' | 'major' | 'severe'
  rating: RiskLevel | 'extreme'
  controls: string[]
  review_at: string
  owner: string
}

export const demoRisks: DemoRisk[] = [
  { id: 'risk-1', organisation_id: 'org-brocare', participant_id: 'p3', participant_name: 'Tom Walker', category: 'Manual handling', hazard: 'Injury during transfers', likelihood: 'possible', consequence: 'major', rating: 'high', controls: ['Two-worker shifts', 'Hoist competency checked', 'Sling checks each shift'], review_at: dateIn(28), owner: 'Jo Carer' },
  { id: 'risk-2', organisation_id: 'org-brocare', participant_id: 'p5', participant_name: 'Noah Smith', category: 'Manual handling', hazard: 'Hoist equipment failure', likelihood: 'unlikely', consequence: 'major', rating: 'medium', controls: ['Equipment audit after near miss', 'Tag-out process', 'Refresher training'], review_at: dateIn(14), owner: 'Jo Carer' },
  { id: 'risk-3', organisation_id: 'org-brocare', participant_id: 'p14', participant_name: 'Jack Thompson', category: 'Behaviour', hazard: 'Escalation in busy environments', likelihood: 'likely', consequence: 'moderate', rating: 'high', controls: ['Behaviour support plan v3', 'Quiet-space option', 'Trained 1:1 workers only'], review_at: dateIn(21), owner: 'Jo Carer' },
  { id: 'risk-4', organisation_id: 'org-brocare', participant_id: 'p1', participant_name: 'Jamie Carter', category: 'Medication', hazard: 'Missed medication prompt', likelihood: 'possible', consequence: 'moderate', rating: 'medium', controls: ['Prompt chart', 'App reminders', 'Family notified of misses'], review_at: dateIn(42), owner: 'Jo Carer' },
  { id: 'risk-5', organisation_id: 'org-brocare', participant_id: 'p2', participant_name: 'Priya Nair', category: 'Community access', hazard: 'Getting lost on public transport', likelihood: 'possible', consequence: 'minor', rating: 'low', controls: ['Route card', 'Check-in points', 'Phone credit maintained'], review_at: dateIn(56), owner: 'Maddie Rowe' },
  { id: 'risk-6', organisation_id: 'org-brocare', participant_id: 'p12', participant_name: 'Liam Doyle', category: 'Health', hazard: 'Overnight illness at SIL house', likelihood: 'unlikely', consequence: 'moderate', rating: 'medium', controls: ['Sleepover worker on site', 'Health plan on file', 'GP details in handover'], review_at: dateIn(35), owner: 'Jo Carer' },
  { id: 'risk-7', organisation_id: 'org-livedream', participant_id: 'p16', participant_name: 'Ben Hartley', category: 'Wellbeing', hazard: 'Distress / crisis episode', likelihood: 'possible', consequence: 'major', rating: 'high', controls: ['Wellness plan', 'Daily check-ins', 'Support person engaged'], review_at: dateIn(10), owner: 'Tess Walker' },
  { id: 'risk-8', organisation_id: 'org-livedream', participant_id: 'p7', participant_name: 'Sam O’Brien', category: 'Wellbeing', hazard: 'Missed check-in masking deterioration', likelihood: 'unlikely', consequence: 'moderate', rating: 'medium', controls: ['Same-day follow-up process', 'Nominated contact'], review_at: dateIn(49), owner: 'Riley Quinn' },
  { id: 'risk-9', organisation_id: 'org-sunshine', participant_id: 'p19', participant_name: 'Joyce Patterson', category: 'Falls', hazard: 'Fall at home, especially bathroom', likelihood: 'likely', consequence: 'major', rating: 'high', controls: ['Pendant alarm', 'Falls mat', 'OT review booked', 'Daily visits'], review_at: dateIn(12), owner: 'Helen Park' },
  { id: 'risk-10', organisation_id: 'org-sunshine', participant_id: 'p20', participant_name: 'Arthur Reid', category: 'Health', hazard: 'Post-hospital deterioration', likelihood: 'possible', consequence: 'major', rating: 'high', controls: ['Twice-daily visits', 'Reassessment booked', 'Family contact loop'], review_at: dateIn(7), owner: 'Helen Park' },
  { id: 'risk-11', organisation_id: 'org-sunshine', participant_id: 'p9', participant_name: 'Margaret Doyle', category: 'Medication', hazard: 'Double dose from organiser confusion', likelihood: 'possible', consequence: 'moderate', rating: 'medium', controls: ['Prompt per chart', 'Pharmacy blister pack requested'], review_at: dateIn(30), owner: 'Helen Park' },
  { id: 'risk-12', organisation_id: 'org-sunshine', participant_id: 'p10', participant_name: 'Bill Henderson', category: 'Transport', hazard: 'Fall getting in/out of vehicle', likelihood: 'unlikely', consequence: 'moderate', rating: 'low', controls: ['Step stool', 'Worker assist', 'No rushing'], review_at: dateIn(63), owner: 'Helen Park' },
  { id: 'risk-13', organisation_id: 'org-lovecare', participant_id: 'p24', participant_name: 'Zac Williams', category: 'Behaviour', hazard: 'Conflict with peers in group settings', likelihood: 'possible', consequence: 'moderate', rating: 'medium', controls: ['Small group sizes', 'Individual check-ins', 'Case worker loop'], review_at: dateIn(18), owner: 'Kai Bennett' },
  { id: 'risk-14', organisation_id: 'org-lovecare', participant_id: 'p22', participant_name: 'Jayden Brooks', category: 'Transport', hazard: 'Unsupervised wait at school pickup', likelihood: 'unlikely', consequence: 'moderate', rating: 'low', controls: ['Pickup buffer time', 'School office arrangement'], review_at: dateIn(45), owner: 'Kai Bennett' },
]

// ---- Live Dream one-tap demo seed merged in (fictional, badged DEMO) ----
demoParticipants.push(...(ld.ldParticipants as unknown as DemoParticipant[]))
demoWorkers.push(...(ld.ldWorkers as unknown as DemoWorker[]))
demoCredentials.push(...(ld.ldCredentials as unknown as DemoCredential[]))
demoShifts.push(...(ld.ldShifts as unknown as DemoShift[]))
demoIncidents.push(...(ld.ldIncidents as unknown as DemoIncident[]))
demoTasks.push(...(ld.ldTasks as unknown as DemoTask[]))
demoLeaveRequests.push(...(ld.ldLeave as unknown as DemoLeaveRequest[]))
demoAnnouncements.push(...(ld.ldAnnouncements as unknown as DemoAnnouncement[]))
demoActivity.push(...(ld.ldActivity as unknown as DemoActivity[]))
demoTraining.push(...(ld.ldTraining as unknown as DemoTrainingCourse[]))
demoAgreements.push(...(ld.ldAgreements as unknown as DemoAgreement[]))
demoInvoices.push(...(ld.ldInvoices as unknown as DemoInvoice[]))
demoDocuments.push(...(ld.ldDocuments as unknown as DemoDocument[]))
demoMessages.push(...(ld.ldMessages as unknown as DemoMessageThread[]))
demoPolicies.push(...(ld.ldPolicies as unknown as DemoPolicy[]))
demoProperties.push(...(ld.ldProperties as unknown as DemoProperty[]))
demoFleet.push(...(ld.ldFleet as unknown as DemoVehicle[]))
demoMedications.push(...(ld.ldMedications as unknown as DemoMedication[]))
demoGoals.push(...(ld.ldGoals as unknown as DemoGoal[]))
demoRisks.push(...(ld.ldRisks as unknown as DemoRisk[]))
demoFundingPlans.push(...ld.ldParticipants.map((p, i) => ({
  id: `ld-fund-${i + 1}`, organisation_id: 'org-livedream', participant_id: String(p.id),
  participant_name: String(p.display_name), funding_type: String(p.funding_type),
  budget: Number(p.funding_budget), used: Number(p.funding_used),
  committed: Math.round((Number(p.funding_budget) - Number(p.funding_used)) * 0.35),
  plan_start: String(p.plan_start), plan_end: String(p.plan_end),
  status: (i % 5 === 3 ? 'review due' : 'active') as DemoFundingPlan['status'],
  manager: String(p.coordinator),
})))
export { liveDreamCounts, liveDreamTotal, liveDreamExtras } from './liveDream'
