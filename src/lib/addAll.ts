// ForgeSync "Add All" engine — alerts, calendar export, org customisation.
// Pure helpers + org-scoped local persistence. Live persistence lives in
// Supabase (migration 0009); local state is the labelled demo/offline layer
// and is always keyed by organisation id so tenants never mix on a device.

export interface AlertItem {
  id: string
  kind: 'uncovered-shift' | 'credential' | 'incident' | 'approval' | 'system'
  severity: 'critical' | 'high' | 'medium' | 'low'
  title: string
  detail: string
  when: string
  actionLabel: string
  targetPage: string
}

export interface ShiftLike {
  id: string; worker?: string; worker_id?: string | null
  participant?: string; starts_at: string; ends_at: string
  status: string; location?: string | null
}
export interface CredentialLike {
  id: string; worker_id: string; type: string; expires_at: string; status: string
}

/** Derive alerts from roster + credentials. No message is ever sent. */
export function deriveAlerts(
  shifts: ShiftLike[],
  credentials: CredentialLike[],
  workerName: (id: string) => string,
  now = new Date(),
): AlertItem[] {
  const alerts: AlertItem[] = []
  const horizon = now.getTime() + 7 * 86400_000
  for (const s of shifts) {
    const start = new Date(s.starts_at).getTime()
    const uncovered = /cover/i.test(s.status) || (!s.worker && !s.worker_id)
    if (uncovered && start >= now.getTime() - 3600_000 && start <= horizon && !/cancel/i.test(s.status)) {
      const hrs = Math.max(0, Math.round((start - now.getTime()) / 3600_000))
      alerts.push({
        id: `shift-${s.id}`, kind: 'uncovered-shift',
        severity: hrs <= 24 ? 'critical' : hrs <= 72 ? 'high' : 'medium',
        title: `Uncovered shift — ${s.participant ?? 'Participant'}`,
        detail: `${new Date(s.starts_at).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${s.location ? ` · ${s.location}` : ''} · starts in ~${hrs}h`,
        when: s.starts_at, actionLabel: 'Open Roster Optimiser', targetPage: 'roster-optimiser',
      })
    }
  }
  for (const c of credentials) {
    const exp = new Date(c.expires_at).getTime()
    const days = Math.floor((exp - now.getTime()) / 86400_000)
    if (days <= 60) {
      alerts.push({
        id: `cred-${c.id}`, kind: 'credential',
        severity: days < 0 ? 'critical' : days <= 14 ? 'high' : 'medium',
        title: days < 0
          ? `${c.type} expired — ${workerName(c.worker_id)}`
          : `${c.type} expires in ${days} days — ${workerName(c.worker_id)}`,
        detail: `Expiry ${c.expires_at} · status ${c.status}. Expired credentials block rostering for matching supports.`,
        when: c.expires_at, actionLabel: 'Open Workers', targetPage: 'workers',
      })
    }
  }
  const rank = { critical: 0, high: 1, medium: 2, low: 3 }
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || a.when.localeCompare(b.when))
}

// ── Calendar export (.ics + Google / Outlook links) ─────────────────────────
const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

export function buildIcs(shifts: ShiftLike[], orgName: string): string {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ForgeSync//Roster//EN',
    `X-WR-CALNAME:${icsEscape(orgName)} roster`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
  ]
  for (const s of shifts) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${s.id}@forgesync`,
      `DTSTAMP:${icsDate(new Date().toISOString())}`,
      `DTSTART:${icsDate(s.starts_at)}`,
      `DTEND:${icsDate(s.ends_at)}`,
      `SUMMARY:${icsEscape(`Support shift — ${s.participant ?? 'Participant'}`)}`,
      `DESCRIPTION:${icsEscape(`Worker: ${s.worker ?? 'Cover needed'} · Status: ${s.status} · Exported from ForgeSync (${orgName}). Participant details are intentionally minimal.`)}`,
      ...(s.location ? [`LOCATION:${icsEscape(s.location)}`] : []),
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export function googleCalendarUrl(s: ShiftLike): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Support shift — ${s.participant ?? 'Participant'}`,
    dates: `${icsDate(s.starts_at)}/${icsDate(s.ends_at)}`,
    details: `Worker: ${s.worker ?? 'Cover needed'} · Status: ${s.status} · From ForgeSync`,
    ...(s.location ? { location: s.location } : {}),
  })
  return `https://calendar.google.com/calendar/render?${p.toString()}`
}

export function outlookCalendarUrl(s: ShiftLike): string {
  const p = new URLSearchParams({
    path: '/calendar/action/compose', rru: 'addevent',
    subject: `Support shift — ${s.participant ?? 'Participant'}`,
    startdt: new Date(s.starts_at).toISOString(), enddt: new Date(s.ends_at).toISOString(),
    body: `Worker: ${s.worker ?? 'Cover needed'} · Status: ${s.status} · From ForgeSync`,
    ...(s.location ? { location: s.location } : {}),
  })
  return `https://outlook.live.com/calendar/0/deeplink/compose?${p.toString()}`
}

export function downloadText(filename: string, text: string, mime = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

// ── Org-scoped local store (demo / offline layer) ───────────────────────────
export function orgKey(orgId: string | undefined, area: string): string {
  return `fs-addall:${orgId ?? 'no-org'}:${area}`
}
export function loadOrg<T>(orgId: string | undefined, area: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(orgKey(orgId, area))
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch { return fallback }
}
export function saveOrg(orgId: string | undefined, area: string, value: unknown) {
  try { localStorage.setItem(orgKey(orgId, area), JSON.stringify(value)) } catch { /* storage full/blocked */ }
}

// ── Per-organisation customisation ──────────────────────────────────────────
export interface OrgCustomisation {
  displayName: string
  tagline: string
  logoText: string
  primary: string
  accent: string
  theme: 'light' | 'dark' | 'system'
  cornerStyle: 'rounded' | 'soft' | 'sharp'
  terminology: Record<string, string>
  enabledModules: Record<string, boolean>
  dashboardWidgets: Record<string, string[]>
  notificationRules: { uncoveredShiftHours: number; credentialDays: number; quietFrom: string; quietTo: string; criticalBypass: boolean }
  approvalWorkflows: Record<string, string>
  permissions: Record<string, Record<string, boolean>>
  locations: { id: string; name: string; kind: string; suburb: string }[]
  services: { id: string; name: string; unit: string; price: number }[]
  customFields: { id: string; entity: string; label: string; type: string; required: boolean }[]
  templates: { id: string; kind: string; name: string; body: string }[]
}

export const MODULE_CATALOGUE = [
  'Rostering', 'Participants', 'Workers', 'Incidents', 'Medication eMAR',
  'Behaviour Support', 'NDIS Claims', 'Payroll Export', 'Family Portal',
  'Voice Notes', 'Documents & Uploads', 'Calendar Sync', 'Availability & Swaps',
  'Mileage & Expenses', 'Training', 'CRM & Referrals', 'Recruitment',
  'Quality & Safeguarding', 'Forge AI', 'Reports',
] as const

export const WIDGET_CATALOGUE = [
  'Needs attention', 'Today’s shifts', 'Cover needed', 'Credential expiries',
  'Open incidents', 'Funding runway', 'Approvals queue', 'Team clocked in',
  'Goals progress', 'Recent activity', 'Announcements', 'Quick actions',
] as const

export const TERMINOLOGY_KEYS = [
  'participant', 'worker', 'coordinator', 'shift', 'organisation', 'family', 'incident', 'goal',
] as const

export const PERMISSION_ACTIONS = [
  'View participants', 'Edit participants', 'Build roster', 'Approve access',
  'Assign roles', 'Approve expenses', 'View audit trail', 'Export data',
  'Manage branding', 'Manage templates',
] as const

import { APP_ROLE_IDS, hasCapability, isAdminRole } from './roles'
export const CUSTOM_ROLES = APP_ROLE_IDS

export function defaultCustomisation(orgName = 'ForgeSync'): OrgCustomisation {
  return {
    displayName: orgName,
    tagline: 'Care operations, forged properly.',
    logoText: orgName.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'FS',
    primary: '#2563eb', accent: '#06b6d4', theme: 'light', cornerStyle: 'rounded',
    terminology: {
      participant: 'Participant', worker: 'Support Worker', coordinator: 'Coordinator',
      shift: 'Shift', organisation: 'Organisation', family: 'Family', incident: 'Incident', goal: 'Goal',
    },
    enabledModules: Object.fromEntries(MODULE_CATALOGUE.map((m) => [m, true])),
    dashboardWidgets: { ...Object.fromEntries(APP_ROLE_IDS.map(r=>[r,['Today’s shifts','Quick actions','Announcements']])),
      developer: ['Needs attention', 'Approvals queue', 'Recent activity', 'Quick actions'],
      org_admin: ['Needs attention', 'Cover needed', 'Credential expiries', 'Funding runway', 'Approvals queue'],
      coordinator: ['Cover needed', 'Today’s shifts', 'Team clocked in', 'Open incidents'],
      support_worker: ['Today’s shifts', 'Quick actions', 'Announcements'],
      participant: ['Today’s shifts', 'Goals progress', 'Announcements'],
      family: ['Today’s shifts', 'Goals progress', 'Announcements'],
    },
    notificationRules: { uncoveredShiftHours: 72, credentialDays: 60, quietFrom: '21:00', quietTo: '07:00', criticalBypass: true },
    approvalWorkflows: {
      'Access requests': 'Owner approves + assigns role',
      'Shift swaps': 'Coordinator approves',
      'Expense claims': 'Coordinator, then Org Admin over $200',
      'Family updates': 'Coordinator approves before family sees',
      'Care plan changes': 'Coordinator + participant/family consent',
    },
    permissions: Object.fromEntries(CUSTOM_ROLES.map((role) => [role, Object.fromEntries(
      PERMISSION_ACTIONS.map((a) => [a,
        isAdminRole(role) ? true
          : a==='View participants' ? !['participant','family'].includes(role)
          : a==='Edit participants' ? ['coordinator','case_manager','support_coordinator','specialist_support_coordinator','intake_officer'].includes(role)
          : a==='Build roster' ? hasCapability(role,'rostering')
          : a==='Approve expenses' ? hasCapability(role,'finance')
          : a==='View audit trail' ? hasCapability(role,'quality')
          : a==='Export data' ? hasCapability(role,'quality')||hasCapability(role,'finance')||hasCapability(role,'hr')
          : false]),
    )])),
    locations: [
      { id: 'loc-1', name: 'Main hub', kind: 'Hub', suburb: 'Devonport' },
      { id: 'loc-2', name: 'SIL house 1', kind: 'Supported living', suburb: 'East Devonport' },
    ],
    services: [
      { id: 'svc-1', name: 'Community access', unit: 'hour', price: 70.23 },
      { id: 'svc-2', name: 'Personal care', unit: 'hour', price: 70.23 },
      { id: 'svc-3', name: 'Sleepover', unit: 'night', price: 297.55 },
      { id: 'svc-4', name: 'Travel / transport', unit: 'km', price: 0.99 },
    ],
    customFields: [
      { id: 'cf-1', entity: 'Participant', label: 'Preferred name / pronouns', type: 'Text', required: false },
      { id: 'cf-2', entity: 'Worker', label: 'Travel radius (km)', type: 'Number', required: false },
    ],
    templates: [
      { id: 'tpl-1', kind: 'Care plan', name: 'Standard care plan', body: 'Goals:\nSupports:\nRisks & controls:\nCommunication:\nReview date:' },
      { id: 'tpl-2', kind: 'Progress note', name: 'Shift progress note', body: 'What we did:\nHow it went:\nHealth / mood:\nFollow-up:' },
      { id: 'tpl-3', kind: 'Report', name: 'Monthly family update', body: 'Highlights:\nGoal progress:\nUpcoming supports:\nAnything you need from us:' },
    ],
  }
}

// Colours are owned by settings.appearance (src/lib/appearance.ts, applied
// by App per organisation). The old branding helper here set --primary/--cyan
// on mount and reset them on unmount, fighting the saved appearance — removed.

export const money = (n: number) =>
  n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD' })
