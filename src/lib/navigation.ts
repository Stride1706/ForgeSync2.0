// ForgeSync navigation configuration (2026-12-23 modernisation).
// Information architecture lives in src/pages/registry.ts (PAGE_GROUPS +
// each page's group). This file holds shell-only navigation behaviour:
// support-worker menu grouping, mobile bottom-nav sets, and the
// pinned/recent page lists kept on the device. No access decisions are
// made here — role filtering stays in App.tsx + lib/supportAccess.ts.

/** Support workers get a job-shaped menu instead of the full IA. */
export function supportGroup(id: string): string {
  if (['Home', 'WorkerDashboard', 'NotificationsCenter', 'Announcements', 'AlertsCentre'].includes(id)) return 'Today'
  if (['MyShifts', 'ClockInOutPage', 'ShiftDetails', 'ShiftNotes', 'TaskManagement', 'Messages',
    'VoiceNotes', 'CalendarSync', 'OfflineWorkerMode', 'OfflineSyncQueue', 'MobileWorkerApp'].includes(id)) return 'My work'
  if (['WorkerParticipants', 'GoalsTracking', 'TransportBookings', 'PhysicalTagScan'].includes(id)) return 'People I support'
  if (['WorkerIncidents', 'RiskAssessments', 'EmergencyPlans', 'MedicationManagement', 'MedicationEMAR',
    'BehaviourSupportCentre', 'DuressAlarm', 'FirstAidHub', 'MedicationReference', 'Maintenance'].includes(id)) return 'Safety'
  if (['Training', 'TrainingCertificates', 'WorkerInduction', 'WorkerCredentials'].includes(id)) return 'Learning'
  return 'Account'
}

export const SUPPORT_GROUPS = ['Today', 'My work', 'People I support', 'Safety', 'Learning', 'Account']

/** Labels for bespoke/core screens that are not registry ids. */
export const CORE_PAGE_LABELS: Record<string, { label: string; group: string }> = {
  dashboard: { label: 'Home', group: 'Home' },
  'my-shifts': { label: 'My Shifts', group: 'Today' },
  notifications: { label: 'Notifications', group: 'Today' },
  participants: { label: 'Participants', group: 'People' },
  workers: { label: 'Workers', group: 'People' },
  roster: { label: 'Rostering', group: 'Operations' },
  incidents: { label: 'Incidents', group: 'Safety & Compliance' },
  audit: { label: 'Audit Logs', group: 'Administration' },
  organisations: { label: 'Organisation Management', group: 'Administration' },
  'organisation-selector': { label: 'Organisation Selector', group: 'Administration' },
  hubs: { label: 'Sector Hubs', group: 'Operations' },
  ai: { label: 'Forge AI', group: 'Forge AI' },
  design: { label: 'Design System', group: 'Developer Tools' },
  api: { label: 'API Explorer', group: 'Developer Tools' },
  ParticipantDetail: { label: 'Participant Record', group: 'People' },
  WorkerDetail: { label: 'Worker Record', group: 'People' },
  IncidentDetail: { label: 'Incident Detail', group: 'Safety & Compliance' },
}

const FAV_KEY = 'fs-pinned-pages'
const RECENT_KEY = 'fs-recent-pages'

function readList(key: string): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []
  } catch { return [] }
}

export const loadPinned = (): string[] => readList(FAV_KEY)
export const loadRecent = (): string[] => readList(RECENT_KEY)

export function savePinned(ids: string[]): string[] {
  const next = [...new Set(ids)].slice(0, 12)
  try { localStorage.setItem(FAV_KEY, JSON.stringify(next)) } catch { /* device-only nicety */ }
  return next
}

/** Record a visit; returns the updated recent list (newest first, max 6). */
export function recordRecent(id: string): string[] {
  const next = [id, ...readList(RECENT_KEY).filter((x) => x !== id)].slice(0, 6)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* device-only nicety */ }
  return next
}
