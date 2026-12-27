// Support-worker portal access model.
//
// A support worker sees the usual frontline tools, scoped to their own
// assigned shifts and the participants on those shifts (current, upcoming,
// or finished in the last 30 days for notes/handover/incident follow-up).
// No admin, no organisation finance, no unassigned participants/shifts.
//
// This file is the UI allowlist. Supabase RLS (migration 0010) is the real
// enforcement layer for live data; UI scoping is defence in depth and also
// keeps demo/preview honest.

export const SUPPORT_WORKER_CORE_PAGES = [
  'dashboard',
  'my-shifts',
  'roster',
  'participants',
  'ParticipantDetail',
  'incidents',
  'IncidentDetail',
  'notifications',
  'alerts-centre',
  'voice-notes',
  'uploads',
  'calendar-sync',
  'availability-swaps',
  'mileage-expenses',
  'first-aid-hub',
  'medication-reference',
  'behaviour-centre',
  'emar',
  'offline',
  'accessibility',
  'security-centre',
  'WorkerDetail',
  'form-library', 'ultimate-elite', 'ai',
] as const

export const SUPPORT_WORKER_REGISTRY_PAGES = [
  'Home',
  'WorkerDashboard',
  'MyShifts',
  'ClockInOutPage',
  'ShiftDetails',
  'ShiftNotes',
  'TaskManagement',
  'NotificationsCenter',
  'Announcements',
  'WorkerParticipants',
  'GoalsTracking',
  'LeaveRequests',
  'TransportBookings',
  'Maintenance',
  'PhysicalTagScan',
  'MobileWorkerApp',
  'DuressAlarm',
  'WorkerIncidents',
  'RiskAssessments',
  'EmergencyPlans',
  'MedicationManagement',
  'MedicationEMAR',
  'BehaviourSupportCentre',
  'Training',
  'TrainingCertificates',
  'WorkerInduction',
  'WorkerCredentials',
  'Messages',
  'DocumentManagement',
  'Forms',
  'Policies',
  'ResourceLibrary',
  'OfflineWorkerMode', 'UltimateElite',
  'OfflineSyncQueue',
  'AlertsCentre',
  'VoiceNotes',
  'CalendarSync',
  'AvailabilitySwaps',
  'MileageExpenses',
  'Timesheets',
  'FirstAidHub',
  'MedicationReference',
  'AccessibilityCentre',
  'SecurityCentre',
  'AvailableShifts',
  'MobilePatrolDashboard',
  'MyImpact',
  'ClinicalHospitalHandoverHub', 'ForgeAI',
] as const

const SUPPORT_CORE = new Set<string>(SUPPORT_WORKER_CORE_PAGES)
const SUPPORT_REGISTRY = new Set<string>(SUPPORT_WORKER_REGISTRY_PAGES)

export function supportWorkerCanOpen(pageId: string): boolean {
  return SUPPORT_CORE.has(pageId) || SUPPORT_REGISTRY.has(pageId)
}

export interface ShiftScopeLike {
  id: string
  participant_id?: string | null
  worker_id?: string | null
  starts_at: string
  ends_at: string
  status: string
}

/** Assignment window: upcoming/current shifts plus the last 30 days. */
export function isAssignmentWindow(shift: ShiftScopeLike, now = new Date()): boolean {
  const start = new Date(shift.starts_at).getTime()
  const end = new Date(shift.ends_at).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false
  if (/cancel/i.test(shift.status)) return false
  return end >= now.getTime() - 30 * 86_400_000 && start <= now.getTime() + 180 * 86_400_000
}

export function assignedParticipantIds(
  shifts: ShiftScopeLike[],
  workerId: string | undefined,
  now = new Date(),
): string[] {
  if (!workerId) return []
  return [...new Set(shifts
    .filter((s) => s.worker_id === workerId && s.participant_id && isAssignmentWindow(s, now))
    .map((s) => s.participant_id as string))]
}

/** Local state and offline queues are scoped per organisation + person. */
export function personScope(orgId: string | undefined, userId: string | undefined): string {
  return `${orgId ?? 'no-org'}:${userId ?? 'no-user'}`
}

export interface GpsFix {
  latitude: number
  longitude: number
  accuracyMetres: number | null
  capturedAt: string
}

/**
 * Best-effort GPS for clock in/out. Never fakes a fix: resolves null when
 * permission is denied, location is unavailable, or it times out.
 */
export function captureGps(timeoutMs = 8000): Promise<GpsFix | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null)
  return new Promise((resolve) => {
    let settled = false
    const done = (fix: GpsFix | null) => {
      if (!settled) { settled = true; resolve(fix) }
    }
    const timer = window.setTimeout(() => done(null), timeoutMs + 1000)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        window.clearTimeout(timer)
        done({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMetres: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
          capturedAt: new Date(pos.timestamp || Date.now()).toISOString(),
        })
      },
      () => { window.clearTimeout(timer); done(null) },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    )
  })
}

/** Directions link from the shift location/suburb text only. */
export function directionsUrl(location?: string | null): string | null {
  const q = location?.trim()
  if (!q) return null
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`
}

const FINANCE_KEY = /(funding|budget|invoice|billing|claim|payroll|salary|wage|rate|price|cost|balance|amount|total|spent|used|fee|payment|revenue|margin|profit)/i
const ADMIN_KEY = /(token|password|secret|hash|api[_-]?key|ndis_number|medicare|tax_file|bank|bsb|account_number)/i

/** Strip finance/admin fields before a row reaches a support worker. */
export function stripWorkerUnsafeFields<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    if (FINANCE_KEY.test(key) || ADMIN_KEY.test(key)) continue
    out[key] = value
  }
  return out as T
}
