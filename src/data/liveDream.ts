// Live Dream — one-tap fictional demo organisation seed (local/demo only).
// Clearly badged DEMO everywhere it surfaces. No real people, no phone
// numbers, no street addresses, no NDIS numbers. Dates relative to now.
export const LIVE_DREAM_ORG_ID = 'org-livedream'
const at = (o: number, h: number, m = 0) => { const d = new Date(); d.setDate(d.getDate() + o); d.setHours(h, m, 0, 0); return d.toISOString() }
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()
const dateIn = (d: number) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10) }
const O = LIVE_DREAM_ORG_ID
type Row = Record<string, unknown>

const P: [string, string, string, string, string, number][] = [
  // id, name, goal, risk, suburb, budget
  ['ld-p1', 'Ava Sinclair (demo)', 'Build morning routine and confidence', 'medium', 'Launceston', 22400],
  ['ld-p2', 'Noah Bennett (demo)', 'Return to community sport', 'low', 'Newstead', 15800],
  ['ld-p3', 'Ruby Walsh (demo)', 'Supported employment pathway', 'medium', 'Kings Meadows', 31200],
  ['ld-p4', 'Ethan Brooks (demo)', 'Stable housing and budgeting', 'high', 'Invermay', 27600],
  ['ld-p5', 'Isla Hart (demo)', 'Art and social group weekly', 'low', 'South Launceston', 12900],
  ['ld-p6', 'Lucas Reid (demo)', 'Independent travel training', 'medium', 'Mowbray', 18400],
  ['ld-p7', 'Mia Foster (demo)', 'Wellbeing plan and sleep routine', 'medium', 'Trevallyn', 20100],
  ['ld-p8', 'Jack Murphy (demo)', 'Volunteering two mornings a week', 'low', 'Riverside', 14600],
  ['ld-p9', 'Sophie Lane (demo)', 'Study readiness and mentoring', 'low', 'Launceston', 17200],
  ['ld-p10', 'Henry Cole (demo)', 'Daily check-ins and appointments', 'high', 'Mayfield', 29800],
  ['ld-p11', 'Grace Nolan (demo)', 'Cooking and meal planning skills', 'medium', 'Prospect', 19300],
  ['ld-p12', 'Oliver Grant (demo)', 'Walking group and fitness goal', 'low', 'Legana', 11800],
]
export const ldParticipants: Row[] = P.map(([id, name, goal, risk, suburb, budget], i) => ({
  id, organisation_id: O, display_name: name, sector: 'mental_health', risk_level: risk,
  status: i === 10 ? 'review' : i === 11 ? 'waitlist' : 'active', goal,
  notes: 'Fictional demo participant — Live Dream seed.', created_at: ago(24 * (20 + i * 7)),
  funding_type: i % 3 === 0 ? 'NDIS Psychosocial Recovery Coaching' : i % 3 === 1 ? 'Mental Health Program' : 'Psychosocial Support Program',
  funding_budget: budget, funding_used: Math.round(budget * (0.25 + (i % 5) * 0.13)),
  plan_start: dateIn(-150 + i * 6), plan_end: dateIn(215 - i * 6),
  support_needs: [['Wellbeing check-ins', 'Recovery coaching'], ['Group program', 'Community access'], ['Employment coaching', 'Transport'], ['Housing support', 'Daily check-ins']][i % 4],
  family_contact_role: ['Mother — primary contact', 'Partner — primary contact', 'Sister — primary contact', 'Case manager — primary contact'][i % 4],
  coordinator: i % 2 ? 'Tess Walker' : 'Riley Quinn', suburb,
  preferred_times: ['Weekday mornings', 'Tue/Thu afternoons', 'Friday mornings', 'Saturday group'][i % 4],
  communication: ['Text first, then call', 'Email', 'App messages', 'Phone — keep it brief'][i % 4],
}))

const W: [string, string, string, string, number][] = [
  ['ld-w1', 'Harper Quinn (demo)', 'org_admin', 'Service Manager', 38],
  ['ld-w2', 'Liam Carter (demo)', 'coordinator', 'Recovery Coordinator', 38],
  ['ld-w3', 'Zoe Mitchell (demo)', 'coordinator', 'Intake Coordinator', 32],
  ['ld-w4', 'Caleb Turner (demo)', 'support_worker', 'Mental Health Worker', 34],
  ['ld-w5', 'Ella Hughes (demo)', 'support_worker', 'Peer Support Worker', 26],
  ['ld-w6', 'Ryan Doyle (demo)', 'support_worker', 'Support Worker', 36],
  ['ld-w7', 'Chloe Barnes (demo)', 'support_worker', 'Group Facilitator', 28],
  ['ld-w8', 'Adam Fraser (demo)', 'support_worker', 'Support Worker (evenings)', 30],
  ['ld-w9', 'Lily Grant (demo)', 'support_worker', 'Employment Coach', 24],
  ['ld-w10', 'Ben Sullivan (demo)', 'support_worker', 'Support Worker', 32],
]
export const ldWorkers: Row[] = W.map(([id, name, app_role, role, hours], i) => ({
  id, user_id: id, organisation_id: O, name, email: `${id}@example.com`, app_role, role,
  status: i === 9 ? 'on leave' : 'active', hours: i === 9 ? 0 : hours,
  availability: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].slice(0, 3 + (i % 3)), notes: 'Demo availability.' },
  training_completion: 72 + (i * 3) % 29, started_at: dateIn(-180 - i * 45), suburb: 'Launceston',
}))

const credTypes = ['WWVP', 'NDIS Worker Screening', 'First Aid HLTAID011', 'CPR HLTAID009', 'Mental Health First Aid', 'Medication Administration', 'Manual Handling', 'Driver Licence']
export const ldCredentials: Row[] = W.flatMap(([wid], wi) => credTypes.slice(0, 4 + (wi % 3)).map((type, ci) => {
  const exp = [420, 300, 45, 18, 240, 90, 365, 500][ci] - wi * 9
  return { id: `ld-cred-${wid}-${ci}`, organisation_id: O, worker_id: wid, type,
    issued_at: dateIn(exp - 730), expires_at: dateIn(exp),
    status: exp < 0 ? 'expired' : exp <= 60 ? 'expiring' : 'verified', verified_by: 'Harper Quinn (demo)' }
}))

const supports = ['Wellbeing check-in', 'Recovery coaching', 'Group program', 'Community access', 'Employment coaching', 'Appointment transport', 'Daily check-in call', 'Art therapy group']
export const ldShifts: Row[] = Array.from({ length: 56 }, (_, i) => {
  const day = Math.floor(i / 4) - 3, slot = i % 4
  const p = P[i % 12], w = W[3 + (i % 7)]
  const uncovered = i % 11 === 5 && day >= 0
  const h = [9, 11, 13, 15][slot]
  return { id: `ld-shift-${i + 1}`, organisation_id: O, participant_id: p[0],
    worker_id: uncovered ? null : w[0], worker_name: uncovered ? 'Cover needed' : w[1],
    starts_at: at(day, h), ends_at: at(day, h + 2),
    status: day < 0 ? 'completed' : uncovered ? 'cover needed' : i % 7 === 0 ? 'confirmed' : 'scheduled',
    location: ['Live Dream Centre', 'Participant home', 'Community venue', 'Phone / telehealth'][i % 4],
    support_type: supports[i % 8], notes: 'Demo shift (Live Dream seed).' }
})

const inc: [string, string, string, string][] = [
  ['Missed check-in — follow-up completed', 'low', 'closed', 'Wellbeing'],
  ['Wellness plan activated, safe outcome', 'high', 'in review', 'Wellbeing'],
  ['Late arrival to group program', 'low', 'closed', 'Service delivery'],
  ['Medication prompt refused, coordinator notified', 'medium', 'open', 'Medication'],
  ['Transport breakdown, backup arranged', 'medium', 'closed', 'Transport'],
  ['Participant distress in group, de-escalated', 'medium', 'in review', 'Behaviour'],
  ['First aid — minor cut treated on site', 'low', 'closed', 'First aid'],
  ['Family concern raised, meeting booked', 'medium', 'open', 'Safeguarding'],
  ['Restrictive practice review due', 'high', 'open', 'Behaviour support'],
  ['Near miss — wet floor at centre', 'low', 'in review', 'WHS'],
]
export const ldIncidents: Row[] = inc.map(([title, severity, status, category], i) => ({
  id: `ld-inc-${i + 1}`, organisation_id: O, participant_id: P[i % 12][0], title,
  description: 'Fictional demo incident with follow-ups, timeline and review (Live Dream seed).',
  severity, status, created_at: ago(6 + i * 19), reported_by: W[3 + (i % 7)][1], category,
  timeline: [{ at: ago(6 + i * 19), actor: W[3 + (i % 7)][1], event: 'Reported (demo)' },
    { at: ago(4 + i * 19), actor: 'Liam Carter (demo)', event: 'Coordinator review started (demo)' }],
  follow_ups: [{ title: 'Debrief and update plan (demo)', done: i % 3 === 0, due_at: dateIn(2 + i) }],
}))

export const ldGoals: Row[] = P.flatMap(([pid, name, goal], i) => [0, 1].map((k) => ({
  id: `ld-goal-${i * 2 + k + 1}`, organisation_id: O, participant_id: pid, participant_name: name,
  title: k ? 'Build weekly routine and social connection (demo)' : goal,
  category: ['Wellbeing', 'Social participation', 'Employment', 'Housing'][i % 4],
  progress_percent: 20 + ((i * 13 + k * 31) % 75), status: i % 5 === 3 ? 'at risk' : 'on track',
  target_at: dateIn(45 + i * 12), owner: i % 2 ? 'Tess Walker' : 'Riley Quinn',
})))

export const ldRisks: Row[] = P.map(([pid, name], i) => ({
  id: `ld-risk-${i + 1}`, organisation_id: O, participant_id: pid, participant_name: name,
  category: ['Wellbeing', 'Medication', 'Transport', 'Housing'][i % 4],
  hazard: ['Distress / crisis episode', 'Missed medication prompt', 'Travel safety', 'Tenancy stress'][i % 4],
  likelihood: ['possible', 'unlikely', 'possible', 'likely'][i % 4],
  consequence: ['major', 'moderate', 'moderate', 'major'][i % 4],
  rating: ['high', 'medium', 'medium', 'high'][i % 4],
  controls: ['Wellness plan', 'Check-in schedule', 'Coordinator oversight'], review_at: dateIn(10 + i * 7),
  owner: 'Liam Carter (demo)',
}))

export const ldMedications: Row[] = P.slice(0, 9).map(([pid, name], i) => ({
  id: `ld-med-${i + 1}`, organisation_id: O, participant_id: pid, participant_name: name,
  medication: `Demo medication ${String.fromCharCode(65 + i)}`, dose: i % 2 ? '1 tablet' : '2 tablets',
  times: i % 3 === 0 ? ['08:00', '20:00'] : ['09:00'], stock_days: [4, 9, 15, 22, 6, 18, 12, 3, 25][i],
  last_administered: ago(2 + i), instructions: 'Prompt and observe; record outcome in eMAR (demo). Check Drugs.com / NPS for information only.',
}))

export const ldDocuments: Row[] = P.flatMap(([pid, name], i) => [
  { id: `ld-doc-${i * 2 + 1}`, organisation_id: O, title: `${name} — Recovery & Wellness Plan (demo)`, category: 'Support plan', participant_id: pid, owner: 'Liam Carter (demo)', updated_at: ago(24 + i * 9), size_kb: 180 + i * 17, status: i % 4 === 0 ? 'review due' : 'current' },
  { id: `ld-doc-${i * 2 + 2}`, organisation_id: O, title: `${name} — Emergency & First Aid Plan (demo)`, category: 'Health', participant_id: pid, owner: 'Zoe Mitchell (demo)', updated_at: ago(48 + i * 11), size_kb: 96 + i * 9, status: 'current' },
])

export const ldAgreements: Row[] = P.map(([pid, name], i) => ({
  id: `ld-agr-${i + 1}`, organisation_id: O, participant_id: pid, participant_name: name,
  title: 'Service Agreement (demo)', status: i === 11 ? 'pending signature' : 'signed',
  signed_at: dateIn(-120 + i * 5), expires_at: dateIn(245 - i * 5), version: 'v2',
}))

export const ldInvoices: Row[] = Array.from({ length: 18 }, (_, i) => ({
  id: `ld-inv-${i + 1}`, organisation_id: O, participant_id: P[i % 12][0], participant_name: P[i % 12][1],
  description: `${supports[i % 8]} — demo claim/invoice`, amount: 145 + (i % 6) * 92,
  status: ['paid', 'sent', 'draft', 'overdue'][i % 4], issued_at: dateIn(-3 - i * 4), due_at: dateIn(11 - i * 4),
}))

export const ldTasks: Row[] = Array.from({ length: 16 }, (_, i) => ({
  id: `ld-task-${i + 1}`, organisation_id: O,
  title: ['Review wellness plan', 'Book group room', 'Follow up referral', 'Update risk assessment', 'Prepare claim batch', 'Check first aid kit', 'Family update approval', 'Credential renewal reminder'][i % 8] + ' (demo)',
  description: 'Live Dream demo task.', status: ['todo', 'in progress', 'done'][i % 3],
  priority: ['high', 'medium', 'low'][i % 3], assignee: W[i % 10][1], due_at: at(i - 4, 16),
  participant_id: P[i % 12][0], created_at: ago(10 + i * 8),
}))

export const ldAnnouncements: Row[] = [
  ['Welcome to Live Dream (demo)', 'This organisation is fictional mock data so you can explore every ForgeSync module safely.'],
  ['Art therapy group — new term', 'Thursday group continues; places limited (demo).'],
  ['First Aid Hub drill this Friday', 'CPR/AED refresher drill at the centre (demo).'],
  ['Wellness plan reminder', 'Re-read wellness plans before check-ins this week (demo).'],
  ['New walking group Saturdays', 'Meet at the centre, all fitness levels (demo).'],
  ['Credential renewals due soon', 'Check Alerts Centre for expiring CPR/first aid (demo).'],
].map(([title, body], i) => ({ id: `ld-ann-${i + 1}`, organisation_id: O, title, body,
  author: W[i % 3][1], audience: 'all_staff', pinned: i < 2, created_at: ago(8 + i * 26) }))

export const ldTraining: Row[] = [
  ['Mental Health First Aid', 'Practice', 12, true], ['Trauma-Informed Practice', 'Practice', 5, false],
  ['First Aid HLTAID011', 'Compliance', 8, true], ['CPR HLTAID009', 'Compliance', 3, true],
  ['Medication Administration', 'Compliance', 6, true], ['Behaviour Support Foundations', 'Practice', 7, false],
  ['NDIS Worker Orientation', 'Compliance', 2, true], ['De-escalation & Safety', 'Practice', 6, true],
].map(([title, category, hours, mandatory], i) => ({
  id: `ld-course-${i + 1}`, organisation_id: O, title: `${title} (demo)`, category,
  delivery: ['in_person', 'online', 'blended'][i % 3], duration_hours: hours, mandatory,
  enrolments: W.slice(0, 6).map((w, k) => ({ id: `ld-enr-${i}-${k}`, course_id: `ld-course-${i + 1}`,
    worker_id: w[0], status: (i + k) % 4 === 0 ? 'in_progress' : 'completed',
    progress_percent: (i + k) % 4 === 0 ? 60 : 100, due_at: dateIn(20 + k * 9) })),
}))

export const ldMessages: Row[] = P.slice(0, 8).map(([pid, name], i) => ({
  id: `ld-thread-${i + 1}`, organisation_id: O, subject: `Support update — ${name}`,
  participants: [W[1 + (i % 3)][1], 'Family contact (demo)'], participant_id: pid,
  unread: i % 3 === 0 ? 1 : 0, updated_at: ago(3 + i * 14),
  messages: [{ id: `ld-msg-${i}-1`, sender: W[1 + (i % 3)][1], body: 'Demo family update: supports going well this week; next session confirmed.', at: ago(3 + i * 14) }],
}))

export const ldPolicies: Row[] = ['Wellness & Safety Planning', 'Incident Management', 'Medication Support', 'Privacy & Confidentiality', 'Behaviour Support', 'First Aid & Emergency Response', 'Safeguarding', 'WHS'].map((t, i) => ({
  id: `ld-pol-${i + 1}`, organisation_id: O, title: `${t} Policy (demo)`, category: 'Practice',
  version: `v${2 + (i % 3)}`, updated_at: dateIn(-40 - i * 15), review_at: dateIn(300 - i * 20),
  ack_percent: 82 + (i * 2) % 18, owner: 'Harper Quinn (demo)',
}))

export const ldProperties: Row[] = [
  { id: 'ld-prop-1', organisation_id: O, name: 'Live Dream Centre (demo)', type: 'Centre', suburb: 'Launceston', capacity: 40, occupied: 0, residents: [], status: 'active', next_inspection_at: dateIn(35) },
  { id: 'ld-prop-2', organisation_id: O, name: 'Live Dream Group Room (demo)', type: 'Program space', suburb: 'Launceston', capacity: 16, occupied: 0, residents: [], status: 'active', next_inspection_at: dateIn(60) },
  { id: 'ld-prop-3', organisation_id: O, name: 'Live Dream Outreach Office (demo)', type: 'Office', suburb: 'Invermay', capacity: 8, occupied: 0, residents: [], status: 'active', next_inspection_at: dateIn(80) },
]
export const ldFleet: Row[] = [1, 2, 3].map((n) => ({
  id: `ld-veh-${n}`, organisation_id: O, name: `Live Dream Vehicle ${n} (demo)`, type: n === 3 ? 'Van' : 'Hatch',
  seats: n === 3 ? 8 : 5, status: 'available', odometer_km: 32000 + n * 9100,
  next_service_at: dateIn(25 + n * 18), registration_due_at: dateIn(120 + n * 30), home_base: 'Live Dream Centre',
}))
export const ldLeave: Row[] = W.slice(4, 9).map((w, i) => ({
  id: `ld-leave-${i + 1}`, organisation_id: O, worker_id: w[0], worker_name: w[1],
  type: ['Annual leave', 'Personal leave', 'Training day'][i % 3], starts_at: dateIn(12 + i * 9),
  ends_at: dateIn(16 + i * 9), status: ['pending', 'approved'][i % 2], reason: 'Demo leave request.', created_at: ago(20 + i * 12),
}))
export const ldActivity: Row[] = Array.from({ length: 20 }, (_, i) => ({
  id: `ld-act-${i + 1}`, organisation_id: O, actor: W[i % 10][1],
  action: ['shift.completed', 'incident.created', 'goal.updated', 'document.updated', 'claim.drafted', 'firstaid.kit_checked'][i % 6],
  entity: ['shifts', 'incidents', 'goals', 'documents', 'claims', 'first_aid'][i % 6],
  summary: 'Live Dream demo activity.', risk: i % 7 === 0 ? 'high' : 'normal', created_at: ago(2 + i * 7),
}))

// Extra module seed consumed by AddAll/CareCommand local state + counts panel.
export const liveDreamExtras = {
  organisation: { id: O, name: 'Live Dream', slug: 'live-dream', sector: 'mental_health', status: 'active (demo)' },
  crmReferrals: Array.from({ length: 10 }, (_, i) => ({ id: `ld-ref-${i + 1}`, organisation_id: O,
    name: `Referral ${i + 1} (demo)`, source: ['GP', 'Hospital', 'Self', 'NDIS LAC', 'Community'][i % 5],
    stage: ['New', 'Contacted', 'Assessment', 'Waitlist', 'Onboarded'][i % 5], next: 'Coordinator follow-up (demo)' })),
  recruitment: Array.from({ length: 6 }, (_, i) => ({ id: `ld-rec-${i + 1}`, organisation_id: O,
    name: `Candidate ${i + 1} (demo)`, role: ['Support Worker', 'Peer Worker', 'Coordinator'][i % 3],
    stage: ['Applied', 'Screening', 'Interview', 'Checks', 'Offer'][i % 5] })),
  claims: ldInvoices.slice(0, 12).map((v, i) => ({ ...v, id: `ld-claim-${i + 1}`, claim_status: ['validated', 'draft', 'submitted', 'paid'][i % 4] })),
  behaviourPlans: P.slice(0, 6).map(([pid, name], i) => ({ id: `ld-bsp-${i + 1}`, organisation_id: O,
    participant_id: pid, participant_name: name, status: i === 4 ? 'review due' : 'current',
    restrictive_practices: i === 2 ? 1 : 0, review_at: dateIn(20 + i * 16) })),
  familyUpdates: P.slice(0, 8).map(([pid, name], i) => ({ id: `ld-fam-${i + 1}`, organisation_id: O,
    participant_id: pid, participant: name, title: 'Weekly update (demo)',
    body: 'Supports went well; goals progressing; next session confirmed.', status: i % 3 === 0 ? 'pending approval' : 'approved' })),
  firstAidKits: [
    { id: 'ld-kit-1', organisation_id: O, name: 'Centre main first aid kit (demo)', location: 'Live Dream Centre — reception', checked_at: dateIn(-12), expires_at: dateIn(75), status: 'checked' },
    { id: 'ld-kit-2', organisation_id: O, name: 'Group room kit (demo)', location: 'Live Dream Centre — group room', checked_at: dateIn(-40), expires_at: dateIn(18), status: 'check due' },
    { id: 'ld-aed-1', organisation_id: O, name: 'AED (demo)', location: 'Live Dream Centre — foyer', checked_at: dateIn(-9), expires_at: dateIn(210), status: 'checked' },
    { id: 'ld-kit-3', organisation_id: O, name: 'Vehicle kit (demo)', location: 'Live Dream Vehicle 1', checked_at: dateIn(-25), expires_at: dateIn(50), status: 'checked' },
  ],
  alerts: [
    'Uncovered shift within 7 days (demo)', 'CPR credential expiring within 60 days (demo)',
    'Medication stock low — 2 participants (demo)', 'First aid kit check due (demo)',
    'Behaviour plan review due (demo)', 'Funding runway under 90 days — 1 plan (demo)',
  ],
}
export const liveDreamCounts = {
  participants: ldParticipants.length, workers: ldWorkers.length, credentials: ldCredentials.length,
  shifts: ldShifts.length, incidents: ldIncidents.length, goals: ldGoals.length, risks: ldRisks.length,
  medications: ldMedications.length, documents: ldDocuments.length, agreements: ldAgreements.length,
  invoicesClaims: ldInvoices.length + liveDreamExtras.claims.length, tasks: ldTasks.length,
  trainingCourses: ldTraining.length, messages: ldMessages.length, policies: ldPolicies.length,
  crmReferrals: liveDreamExtras.crmReferrals.length, familyUpdates: liveDreamExtras.familyUpdates.length,
  firstAidAssets: liveDreamExtras.firstAidKits.length,
}
export const liveDreamTotal = Object.values(liveDreamCounts).reduce((a, b) => a + b, 0)
