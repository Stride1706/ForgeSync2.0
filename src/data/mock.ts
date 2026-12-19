// Rich demo data — fake names only. Clearly badged DEMO in the UI; never mixed with live data.
export type Role = 'developer' | 'org_admin' | 'coordinator' | 'support_worker' | 'participant' | 'family'

const day = (offset: number, h: number, m = 0) => {
  const d = new Date()
  const monday = new Date(d)
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  monday.setHours(h, m, 0, 0)
  monday.setDate(monday.getDate() + offset)
  return monday.toISOString()
}
const ago = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString()
const todayAt = (h: number, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString() }
const inDays = (days: number) => new Date(Date.now() + days * 86400_000).toISOString()

export const organisations = [
  { id: 'org-brocare', name: 'BroCare', slug: 'brocare', sector: 'disability', status: 'active', users: 12, participants: 34 },
  { id: 'org-livedream', name: 'Live Dream', slug: 'live-dream', sector: 'mental_health', status: 'active', users: 13, participants: 17 },
  { id: 'org-sunshine', name: 'Sunshine Support Services', slug: 'sunshine', sector: 'aged_home_care', status: 'active', users: 19, participants: 57 },
  { id: 'org-lovecare', name: 'LoveCare', slug: 'lovecare', sector: 'youth', status: 'setup', users: 6, participants: 15 },
]

export const participants = [
  { id: 'p1', organisation_id: 'org-brocare', display_name: 'Jamie Carter', sector: 'disability', risk_level: 'medium', status: 'active', goal: 'Community access twice a week', notes: 'Prefers morning shifts.', created_at: ago(24 * 40) },
  { id: 'p2', organisation_id: 'org-brocare', display_name: 'Priya Nair', sector: 'disability', risk_level: 'low', status: 'active', goal: 'Independent travel training', notes: null, created_at: ago(24 * 32) },
  { id: 'p3', organisation_id: 'org-brocare', display_name: 'Tom Walker', sector: 'disability', risk_level: 'high', status: 'active', goal: 'Daily living skills', notes: 'Two-worker shifts.', created_at: ago(24 * 21) },
  { id: 'p4', organisation_id: 'org-brocare', display_name: 'Ella Hughes', sector: 'disability', risk_level: 'low', status: 'active', goal: 'Social group Fridays', notes: null, created_at: ago(24 * 12) },
  { id: 'p5', organisation_id: 'org-brocare', display_name: 'Noah Smith', sector: 'disability', risk_level: 'medium', status: 'review', goal: 'Plan review preparation', notes: 'Review due soon.', created_at: ago(24 * 8) },
  { id: 'p6', organisation_id: 'org-brocare', display_name: 'Grace Lee', sector: 'disability', risk_level: 'low', status: 'active', goal: 'Supported employment', notes: null, created_at: ago(24 * 3) },
  { id: 'p7', organisation_id: 'org-livedream', display_name: 'Sam O’Brien', sector: 'mental_health', risk_level: 'medium', status: 'active', goal: 'Weekly wellbeing check-ins', notes: null, created_at: ago(24 * 18) },
  { id: 'p8', organisation_id: 'org-livedream', display_name: 'Mia Thompson', sector: 'mental_health', risk_level: 'low', status: 'active', goal: 'Art therapy group', notes: null, created_at: ago(24 * 6) },
  { id: 'p9', organisation_id: 'org-sunshine', display_name: 'Margaret Doyle', sector: 'aged_home_care', risk_level: 'low', status: 'active', goal: 'Home care, 3 visits a week', notes: null, created_at: ago(24 * 50) },
  { id: 'p10', organisation_id: 'org-sunshine', display_name: 'Bill Henderson', sector: 'aged_home_care', risk_level: 'medium', status: 'active', goal: 'Transport to appointments', notes: null, created_at: ago(24 * 15) },
  { id: 'p11', organisation_id: 'org-lovecare', display_name: 'Ruby Chen', sector: 'youth', risk_level: 'low', status: 'active', goal: 'Mentoring program', notes: null, created_at: ago(24 * 9) },
]

export const workers = [
  { id: 'w1', user_id: 'w1', organisation_id: 'org-brocare', name: 'Alex Morgan', email: 'alex.morgan@example.com', app_role: 'support_worker', role: 'Support Worker', status: 'active', credentials: 'WWVP · First Aid', hours: 32 },
  { id: 'w2', user_id: 'w2', organisation_id: 'org-brocare', name: 'Sam Taylor', email: 'sam.taylor@example.com', app_role: 'support_worker', role: 'Support Worker', status: 'active', credentials: 'WWVP · NDIS Worker Check', hours: 28 },
  { id: 'w3', user_id: 'w3', organisation_id: 'org-brocare', name: 'Jo Carer', email: 'jo.carer@example.com', app_role: 'coordinator', role: 'Coordinator', status: 'active', credentials: 'WWVP · Cert IV', hours: 38 },
  { id: 'w4', user_id: 'w4', organisation_id: 'org-brocare', name: 'Casey Brown', email: 'casey.brown@example.com', app_role: 'support_worker', role: 'Support Worker', status: 'on leave', credentials: 'WWVP expiring soon', hours: 0 },
  { id: 'w5', user_id: 'w5', organisation_id: 'org-livedream', name: 'Riley Quinn', email: 'riley.quinn@example.com', app_role: 'support_worker', role: 'Mental Health Worker', status: 'active', credentials: 'WWVP · First Aid', hours: 30 },
  { id: 'w6', user_id: 'w6', organisation_id: 'org-sunshine', name: 'Pat Wilson', email: 'pat.wilson@example.com', app_role: 'support_worker', role: 'Home Care Worker', status: 'active', credentials: 'Police Check · First Aid', hours: 34 },
]

export const shifts = [
  { id: 's1', organisation_id: 'org-brocare', participant_id: 'p1', worker_id: 'w1', worker_name: 'Alex Morgan', starts_at: day(0, 9), ends_at: day(0, 13), status: 'in_progress', location: 'Devonport Hub' },
  { id: 's2', organisation_id: 'org-brocare', participant_id: 'p3', worker_id: 'w2', worker_name: 'Sam Taylor', starts_at: day(0, 14), ends_at: day(0, 18), status: 'scheduled', location: 'Participant home' },
  { id: 's3', organisation_id: 'org-brocare', participant_id: 'p2', worker_id: null, worker_name: 'Unassigned', starts_at: day(1, 9), ends_at: day(1, 12), status: 'cover needed', location: 'Community access' },
  { id: 's4', organisation_id: 'org-brocare', participant_id: 'p4', worker_id: 'w1', worker_name: 'Alex Morgan', starts_at: day(2, 10), ends_at: day(2, 14), status: 'confirmed', location: 'Social group' },
  { id: 's5', organisation_id: 'org-brocare', participant_id: 'p5', worker_id: 'w3', worker_name: 'Jo Carer', starts_at: day(3, 13), ends_at: day(3, 16), status: 'scheduled', location: 'Office — plan review' },
  { id: 's6', organisation_id: 'org-brocare', participant_id: 'p6', worker_id: 'w2', worker_name: 'Sam Taylor', starts_at: day(4, 8, 30), ends_at: day(4, 12, 30), status: 'confirmed', location: 'Supported employment' },
  { id: 's7', organisation_id: 'org-brocare', participant_id: 'p1', worker_id: 'w1', worker_name: 'Alex Morgan', starts_at: day(5, 9), ends_at: day(5, 15), status: 'scheduled', location: 'Weekend community access' },
  { id: 's8', organisation_id: 'org-livedream', participant_id: 'p7', worker_id: 'w5', worker_name: 'Riley Quinn', starts_at: day(1, 11), ends_at: day(1, 13), status: 'confirmed', location: 'Live Dream centre' },
  { id: 's9', organisation_id: 'org-sunshine', participant_id: 'p9', worker_id: 'w6', worker_name: 'Pat Wilson', starts_at: day(0, 8), ends_at: day(0, 10), status: 'completed', location: 'Home visit' },
  { id: 's10', organisation_id: 'org-brocare', participant_id: 'p3', worker_id: null, worker_name: 'Unassigned', starts_at: day(6, 17, 30), ends_at: day(6, 21, 30), status: 'cover needed', location: 'Evening support' },
  { id: 's11', organisation_id: 'org-brocare', participant_id: 'p1', worker_id: 'demo-me', worker_name: 'Michael (Demo)', starts_at: todayAt(9), ends_at: todayAt(17), status: 'scheduled', location: 'Devonport Hub' },
  { id: 's12', organisation_id: 'org-brocare', participant_id: 'p6', worker_id: 'demo-me', worker_name: 'Michael (Demo)', starts_at: inDays(1), ends_at: new Date(Date.now() + 86400_000 + 4 * 3600_000).toISOString(), status: 'scheduled', location: 'Supported employment' },
]

export const invitations = [
  { id: 'inv1', organisation_id: 'org-brocare', email: 'new.worker@example.com', role: 'support_worker', token: 'demo-invite-token-brocare', status: 'pending', invited_by: 'demo-me', expires_at: inDays(12), created_at: ago(30) },
  { id: 'inv2', organisation_id: 'org-brocare', email: 'coordinator@example.com', role: 'coordinator', token: 'demo-invite-token-coordinator', status: 'pending', invited_by: 'demo-me', expires_at: inDays(5), created_at: ago(96) },
]

export const shiftClocks = [
  { id: 'c1', organisation_id: 'org-brocare', shift_id: 's1', worker_id: 'w1', clock_in: ago(1.5), clock_out: null as string | null, clock_in_note: 'Arrived on time', clock_out_note: null as string | null, created_at: ago(1.5) },
]

export const incidents = [
  { id: 'i1', organisation_id: 'org-brocare', participant_id: 'p1', title: 'Medication prompt missed', description: 'Evening prompt not completed; participant well, family notified.', severity: 'medium', status: 'open', created_at: ago(5) },
  { id: 'i2', organisation_id: 'org-brocare', participant_id: 'p3', title: 'Late arrival to shift', description: 'Worker delayed by traffic, shift covered by coordinator.', severity: 'low', status: 'in review', created_at: ago(26) },
  { id: 'i3', organisation_id: 'org-brocare', participant_id: 'p5', title: 'Near miss — manual handling', description: 'Hoist sling check caught a worn strap before transfer. No injury.', severity: 'high', status: 'open', created_at: ago(50) },
  { id: 'i4', organisation_id: 'org-livedream', participant_id: 'p7', title: 'Missed check-in call', description: 'Followed up same day, participant safe.', severity: 'low', status: 'closed', created_at: ago(96) },
]

export const notifications = [
  { id: 'n1', title: 'Shift cover needed', body: 'Tuesday 9:00am community access shift is unassigned.', read_at: null as string | null, created_at: ago(1) },
  { id: 'n2', title: 'Incident review due', body: 'Medication prompt incident is awaiting coordinator review.', read_at: null as string | null, created_at: ago(4) },
  { id: 'n3', title: 'Credential expiring', body: 'Casey Brown’s WWVP expires in 21 days.', read_at: ago(20), created_at: ago(24) },
]

export const audit = [
  { id: 'a1', actor: 'Jo Carer (Coordinator)', action: 'shift.updated', entity: 'shifts', risk: 'normal', created_at: ago(0.2) },
  { id: 'a2', actor: 'Alex Morgan (Support Worker)', action: 'incident.created', entity: 'incidents', risk: 'high', created_at: ago(5) },
  { id: 'a3', actor: 'System', action: 'notification.sent', entity: 'notifications', risk: 'normal', created_at: ago(6) },
  { id: 'a4', actor: 'Org Admin', action: 'participant.created', entity: 'participants', risk: 'normal', created_at: ago(30) },
]
