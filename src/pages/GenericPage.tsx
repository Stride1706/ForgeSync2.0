/**
 * GenericPage — rich renderer for every registry page that isn't bespoke.
 * Defensive by design: ecosystem exports are read via `as any` lookups and
 * every field access tolerates naming variance, so a dataset landing with
 * slightly different fields still renders instead of crashing.
 * Demo rows are ALWAYS labelled as demo — never presented as live records.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AlertTriangle, ArrowRight, Bell, Building2, Calendar, CheckCircle2, ChevronRight, Clock,
  Download, FileText, Info, LayoutGrid, List, Lock, MessageSquare, Paperclip, Pin,
  Plus, Printer, RefreshCw, Save, Search, Send, Settings, ShieldCheck, Sparkles,
  Table2, Trash2, TrendingUp, Users, Zap,
} from 'lucide-react'
import * as eco from '../data/ecosystem'
import { downloadCSV } from '../lib/careEngine'
import * as mock from '../data/mock'
import { stripWorkerUnsafeFields, supportWorkerCanOpen } from '../lib/supportAccess'
import { PAGES } from './registry'
import { expansionFor, type ExpansionField, type PageExpansion } from '../lib/pageExpansion'
import { applyOverlay, loadOverlay, saveOverlay, type PageOverlay } from '../lib/pageStore'
import { fetchLiveRows, insertLiveRow, updateLiveRow } from '../lib/livePageData'
import {
  Avatar, BarChart, Checklist, DetailRow, Dialogue, Donut, Drawer, EmptyState, HBars,
  InfoCard, ProgressBar, ProgressRing, SkeletonCards, StatGrid, Tabs, Timeline, money, pct,
  toneSoft, type Tone,
} from '../components/widgets'

/* ------------------------------------------------------------------ types */

export type PageDefLike = {
  id: string; label: string; group?: string; icon?: unknown; kind?: string
  hero?: string; blurb?: string; dataset?: string; features?: string[]
  roles?: string[]; bespoke?: boolean
  related?: { id: string; label: string }[]
}
type Row = Record<string, any>
type Toast = (kind: 'success' | 'error', text: string) => void
type ActivityEntry = { id: string; at: string; actor: string; action: string; detail: string }
type AttachmentMeta = { name: string; size: number; type: string; at: string; by: string }
type Ctx = {
  def: PageDefLike; orgId?: string; orgName?: string; demo: boolean
  liveCounts?: Record<string, number>; role?: string; effectiveUserId?: string
  effectiveUserName?: string; assignedParticipantIds?: string[]; readOnly?: boolean
  canCreate?: boolean; onNavigate: (id: string) => void; toast: Toast
  /* expansion wiring (filled by GenericPage root) */
  expansion: PageExpansion; overlay: PageOverlay; actor: string
  previewRows?: boolean
  liveActive: boolean; liveLoading: boolean; liveError?: string
  canCreateHere: boolean; allRows: Row[]; createdRows: Row[]
  openCreate: () => void; openEdit: (row: Row) => void; openPrint: (rows?: Row[]) => void
  retryLive: () => void
  createRecord: (values: Record<string, string>) => Promise<boolean>
  editRecord: (row: Row, values: Record<string, string>) => Promise<boolean>
  advanceRecord: (row: Row, to?: string) => Promise<void>
  deleteRecord: (row: Row) => void
  markReviewed: (row: Row) => void
  bulkAdvance: (rows: Row[]) => Promise<void>
  bulkDelete: (rows: Row[]) => void
  bulkReviewed: (rows: Row[]) => void
  addNote: (row: Row, body: string, attachment?: AttachmentMeta) => void
  addChatMessage: (threadId: string, body: string) => void
  setSetting: (key: string, value: any) => void
  setSettings: (patch: Record<string, any>) => void
  clearSettings: (keys: string[]) => void
  toggleChecklist: (key: string, done: boolean) => void
  restoreHidden: () => void
  canEditRow: (row: Row) => boolean
  canAdvanceRow: (row: Row) => boolean
}

/* --------------------------------------------------------- dataset access */

const DATASET_MAP: Record<string, string> = {
  participants: 'demoParticipants', participant: 'demoParticipants',
  workers: 'demoWorkers', worker: 'demoWorkers', staff: 'demoWorkers', team: 'demoWorkers',
  credentials: 'demoCredentials', credential: 'demoCredentials', compliance: 'demoCredentials',
  shifts: 'demoShifts', shift: 'demoShifts', roster: 'demoShifts',
  incidents: 'demoIncidents', incident: 'demoIncidents',
  tasks: 'demoTasks', task: 'demoTasks',
  leave: 'demoLeaveRequests', leaverequests: 'demoLeaveRequests', leaveRequests: 'demoLeaveRequests',
  announcements: 'demoAnnouncements', announcement: 'demoAnnouncements',
  activity: 'demoActivity', audit: 'demoActivity', auditlog: 'demoActivity',
  training: 'demoTraining', courses: 'demoTraining',
  funding: 'demoFundingPlans', fundingplans: 'demoFundingPlans', plans: 'demoFundingPlans',
  agreements: 'demoAgreements', agreement: 'demoAgreements',
  invoices: 'demoInvoices', invoice: 'demoInvoices', billing: 'demoInvoices',
  documents: 'demoDocuments', document: 'demoDocuments', files: 'demoDocuments',
  messages: 'demoMessages', message: 'demoMessages', inbox: 'demoMessages',
  policies: 'demoPolicies', policy: 'demoPolicies',
  properties: 'demoProperties', property: 'demoProperties', houses: 'demoProperties',
  fleet: 'demoFleet', vehicles: 'demoFleet', vehicle: 'demoFleet',
  medications: 'demoMedications', medication: 'demoMedications', meds: 'demoMedications',
  goals: 'demoGoals', goal: 'demoGoals',
  risks: 'demoRisks', risk: 'demoRisks',
  organisations: 'organisations', organizations: 'organisations',
  notifications: 'notifications', invitations: 'invitations', invites: 'invitations',
  clocks: 'demoClocks', clock: 'demoClocks', timesheets: 'demoClocks',
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

function rawRows(key?: string): Row[] {
  if (!key) return []
  const candidates = [
    DATASET_MAP[key], DATASET_MAP[norm(key)], key,
    `demo${key.charAt(0).toUpperCase()}${key.slice(1)}`,
    `demo${key.charAt(0).toUpperCase()}${key.slice(1)}s`,
  ].filter(Boolean) as string[]
  for (const name of candidates) {
    const fromEco = (eco as any)[name]
    if (Array.isArray(fromEco) && fromEco.length) return fromEco as Row[]
    const fromMock = (mock as any)[name] ?? (mock as any)[norm(name).replace(/^demo/, '')]
      ?? (norm(key) === 'clocks' ? (mock as any).shiftClocks : undefined)
    if (Array.isArray(fromMock) && fromMock.length) return fromMock as Row[]
  }
  return []
}

export type DatasetInfo = { rows: Row[]; scoped: boolean; totalAll: number; found: boolean }

const strEarly = (v: any): string => (v == null ? '' : String(v))
export function scopeRowsForSupport(key: string | undefined, rows: Row[], ctx?: Partial<Ctx>): Row[] {
  if (!ctx || ctx.role !== 'support_worker') return rows
  const dataset = norm(key ?? '')
  const me = ctx.effectiveUserId ?? ''
  const myName = (ctx.effectiveUserName ?? '').toLowerCase()
  const assigned = new Set(ctx.assignedParticipantIds ?? [])
  const mine = (r: Row) =>
    strEarly(r.worker_id ?? r.user_id ?? r.assigned_worker_id ?? r.owner_id) === me ||
    (!!myName && [r.worker_name, r.assignee, r.owner, r.reported_by, r.author]
      .some((v) => strEarly(v).toLowerCase() === myName))
  const forAssigned = (r: Row) => assigned.has(strEarly(r.participant_id ?? r.id))
  let out: Row[]
  switch (dataset) {
    case 'participants': case 'participant': out = rows.filter((r) => assigned.has(strEarly(r.id))); break
    case 'workers': case 'worker': case 'staff': case 'team':
      out = rows.filter((r) => strEarly(r.id) === me || strEarly(r.user_id) === me); break
    case 'shifts': case 'shift': case 'roster': case 'clocks': case 'clock': case 'timesheets':
    case 'credentials': case 'credential': case 'compliance': case 'leave': case 'leaverequests':
    case 'availability': case 'expenses':
      out = rows.filter(mine); break
    case 'incidents': case 'incident': out = rows.filter((r) => forAssigned(r) || mine(r)); break
    case 'tasks': case 'task': out = rows.filter((r) => mine(r) || forAssigned(r)); break
    case 'goals': case 'goal': case 'risks': case 'risk': case 'medications': case 'medication':
    case 'meds': case 'documents': case 'document': case 'files': case 'forms':
      out = rows.filter((r) => forAssigned(r) || mine(r) ||
        /policy|procedure|form|template/i.test(strEarly(r.category ?? r.type ?? ''))); break
    case 'messages': case 'message': case 'inbox':
      out = rows.filter((r) => forAssigned(r) || mine(r) ||
        (Array.isArray(r.participants) && r.participants.some((v: any) =>
          strEarly(v).toLowerCase() === myName || strEarly(v) === me))); break
    case 'announcements': case 'announcement':
      out = rows.filter((r) => ['all_staff', 'support_workers', 'all', 'staff']
        .includes(strEarly(r.audience ?? 'all_staff'))); break
    case 'training': case 'courses':
      out = rows.map((r) => ({
        ...r,
        enrolments: Array.isArray(r.enrolments)
          ? r.enrolments.filter((e: any) => strEarly(e.worker_id ?? e.user_id) === me ||
              strEarly(e.worker_name ?? e.name).toLowerCase() === myName)
          : r.enrolments,
      })); break
    case 'policies': case 'policy': out = rows; break
    case 'properties': case 'property': case 'houses': case 'fleet': case 'vehicles': case 'vehicle':
      out = rows.map((r) => ({ ...r, residents: undefined, registration: undefined })); break
    case 'organisations': case 'organizations': case 'funding': case 'fundingplans': case 'plans':
    case 'invoices': case 'invoice': case 'billing': case 'agreements': case 'agreement':
    case 'claims': case 'payroll': case 'activity': case 'audit': case 'auditlog':
    case 'notifications': case 'invitations': case 'invites':
      out = []; break
    default:
      out = rows.filter((r) => mine(r) || forAssigned(r) ||
        (!r.participant_id && !r.worker_id && !r.user_id && !r.assignee))
  }
  return out.map((r) => stripWorkerUnsafeFields(r))
}

/** Resolve a dataset key to rows with strict organisation tenancy. */
export function datasetInfo(key?: string, orgId?: string, ctx?: Partial<Ctx>): DatasetInfo {
  const all = rawRows(key)
  if (!all.length) return { rows: [], scoped: false, totalAll: 0, found: false }
  if (norm(key ?? '') === 'organisations' || norm(key ?? '') === 'organizations') {
    const own = orgId ? all.filter((r) => strEarly(r.id) === orgId) : all
    return { rows: scopeRowsForSupport(key, own, ctx), scoped: !!orgId, totalAll: all.length, found: true }
  }
  const hasOrg = all.some((r) => r && typeof r === 'object' &&
    ('organisation_id' in r || 'org_id' in r))
  // Never fall back to other organisations when this org has no rows yet.
  const orgRows = orgId && hasOrg
    ? all.filter((r) => strEarly(r.organisation_id ?? r.org_id) === orgId)
    : all
  return {
    rows: scopeRowsForSupport(key, orgRows, ctx),
    scoped: !orgId || hasOrg,
    totalAll: all.length,
    found: true,
  }
}

/** Helper for parent/App: rows for a dataset key, org-scoped. */
export function datasetRows(key?: string, orgId?: string, ctx?: Partial<Ctx>): Row[] {
  return datasetInfo(key, orgId, ctx).rows
}

/** Preview rows built from page features so a page is never blank. */
function featureRows(def: PageDefLike): Row[] {
  const feats = def.features?.length ? def.features : ['Overview', 'Records', 'Reports', 'Settings']
  return feats.map((f, i) => ({
    id: `preview-${i}`, title: f, status: 'preview — not a record',
    description: `${f} for ${def.label} — preview content while live records connect.`,
    category: def.group ?? 'General', progress: 55 + ((i * 13) % 45),
    updated_at: new Date(Date.now() - (i + 1) * 86400_000).toISOString(),
  }))
}

/* ------------------------------------------------------------ field utils */

const str = (v: any): string => (v == null ? '' : String(v))
export const rowTitle = (r: Row): string =>
  str(r.display_name ?? r.name ?? r.title ?? r.label ?? r.subject ?? r.worker_name ??
    r.participant_name ?? r.contact_name ?? r.type ?? r.category ?? 'Untitled record')

const SKIP_KEY = /(^id$|_id$|token|password|secret|hash)/i
const MONEY_KEY = /(amount|budget|total|price|cost|balance|funding|spent|used|invoice|fee|rate)/i
const DATE_KEY = /(_at$|_date$|^date|due|expir|start|end|issued|review|renew)/i
const isDateVal = (v: any) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v))

export function fmtDate(v: any): string {
  if (!isDateVal(v)) return str(v)
  const d = new Date(v)
  const hasTime = /T\d{2}:\d{2}/.test(v) && (d.getHours() || d.getMinutes())
  return d.toLocaleString('en-AU', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    ...(hasTime ? { hour: 'numeric' as const, minute: '2-digit' as const } : {}),
  })
}
const labelize = (k: string) =>
  k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bId\b/g, 'ID')

function fmtVal(key: string, v: any): string {
  if (v == null || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? rowTitle(x) : str(x))).join(', ') || '—'
  if (typeof v === 'object')
    return Object.entries(v).map(([k, x]) => `${labelize(k)}: ${fmtVal(k, x)}`).join(' · ')
  if (isDateVal(v)) return fmtDate(v)
  if (typeof v === 'number') {
    if (MONEY_KEY.test(key) && Math.abs(v) >= 20) return money(v)
    if (/(percent|progress|utilisation|utilization|completion|ack)/i.test(key)) return pct(v)
    return v.toLocaleString('en-AU')
  }
  return str(v).replace(/_/g, ' ')
}

/** 0–100 progress from whichever field the row carries, else null. */
function rowProgress(r: Row): { value: number; label: string } | null {
  for (const k of ['progress', 'utilisation', 'utilization', 'ack_percent', 'acknowledgement_percent',
    'training_completion', 'completion', 'percent_complete', 'percentage']) {
    if (typeof r[k] === 'number') return { value: r[k] <= 1 ? r[k] * 100 : r[k], label: labelize(k) }
  }
  const pairs: [string, string, string][] = [
    ['funding_used', 'funding_budget', 'Funding used'], ['spent', 'budget', 'Budget used'],
    ['used', 'total', 'Used'], ['completed', 'total', 'Complete'],
    ['acknowledged', 'audience_size', 'Acknowledged'], ['claimed', 'budget', 'Claimed'],
  ]
  for (const [a, b, label] of pairs)
    if (typeof r[a] === 'number' && typeof r[b] === 'number' && r[b] > 0)
      return { value: (r[a] / r[b]) * 100, label }
  return null
}

function rowMoney(r: Row): { value: number; label: string } | null {
  for (const k of ['amount', 'total', 'balance', 'budget', 'funding_budget', 'price', 'cost', 'value'])
    if (typeof r[k] === 'number' && r[k] !== 0) return { value: r[k], label: labelize(k) }
  return null
}
function rowDate(r: Row): { value: string; label: string } | null {
  for (const k of ['due_at', 'expires_at', 'expiry_date', 'starts_at', 'start_date', 'plan_end',
    'review_date', 'created_at', 'updated_at', 'issued_at', 'date'])
    if (isDateVal(r[k])) return { value: r[k], label: labelize(k) }
  const k = Object.keys(r).find((x) => DATE_KEY.test(x) && isDateVal(r[x]))
  return k ? { value: r[k], label: labelize(k) } : null
}

const BADGE_FIELDS = ['status', 'severity', 'risk_level', 'risk', 'priority', 'role', 'app_role', 'category', 'type', 'sector']
function badgeTone(v: string): Tone {
  const s = v.toLowerCase()
  if (/(critical|expired|overdue|declined|rejected|cancelled|failed|high|cover needed|urgent)/.test(s)) return 'red'
  if (/(expiring|pending|review|medium|waitlist|paused|in progress|in_progress|todo|due soon|amber)/.test(s)) return 'amber'
  if (/(active|approved|verified|completed|done|closed|confirmed|paid|available|low|healthy|current)/.test(s)) return 'green'
  if (/(scheduled|open|new|in review)/.test(s)) return 'blue'
  if (/(admin|coordinator|developer|manager)/.test(s)) return 'purple'
  return 'slate'
}
function Badge({ value }: { value: string }) {
  const [bg, fg] = toneSoft(badgeTone(value))
  return <span className="badge" style={{ background: bg, color: fg }}>{value.replace(/_/g, ' ')}</span>
}
function rowBadges(r: Row, max = 3): string[] {
  const out: string[] = []
  if (typeof r.workflow_stage === 'string' && r.workflow_stage) out.push(r.workflow_stage)
  if (r._overlay) out.push('saved on this device')
  for (const k of BADGE_FIELDS) {
    const v = r[k]
    if (typeof v === 'string' && v && !out.includes(v)) out.push(v)
    if (out.length >= max) break
  }
  return out
}
const SUBTITLE_KEYS = ['description', 'goal', 'body', 'summary', 'notes', 'reason', 'location',
  'suburb', 'email', 'support_type', 'funding_type', 'coordinator', 'assignee', 'worker_name',
  'participant_name', 'author', 'audience', 'communication', 'preferred_times', 'make', 'model',
  'rego', 'registration', 'address', 'dosage', 'frequency', 'owner', 'verified_by']
function rowSubtitles(r: Row, max = 2): string[] {
  const title = rowTitle(r)
  const out: string[] = []
  for (const k of SUBTITLE_KEYS) {
    const v = r[k]
    if (typeof v === 'string' && v && v !== title) out.push(v)
    if (out.length >= max) break
  }
  return out
}
const isAttention = (r: Row) => {
  const s = `${str(r.status)} ${str(r.severity)} ${str(r.risk_level)} ${str(r.priority)}`.toLowerCase()
  if (/(expired|expiring|overdue|cover needed|critical|declined|failed)/.test(s)) return true
  const d = rowDate(r)
  if (d && /(due|expir)/i.test(d.label)) {
    const days = (Date.parse(d.value) - Date.now()) / 86400_000
    if (days < 30 && !/(done|closed|completed|approved|paid)/.test(s)) return true
  }
  return false
}
const isActive = (r: Row) =>
  /(active|open|in progress|in_progress|scheduled|confirmed|pending|in review|todo|current|verified)/i
    .test(str(r.status))
const isDone = (r: Row) => /(done|closed|completed|approved|paid|verified|acknowledged)/i.test(str(r.status))

/* ------------------------------------------------- expansion / overlay utils */

const WORKER_FORBIDDEN = new Set(['participants', 'participant', 'workers', 'worker', 'staff',
  'team', 'organisations', 'organizations', 'organisation', 'organization'])
const workerForbiddenDataset = (ctx: Partial<Ctx>) =>
  ctx.role === 'support_worker' && WORKER_FORBIDDEN.has(norm(ctx.def?.dataset ?? ''))
/**
 * Related pages for next-action links. The registry carries no `related`
 * field, so derive same-group pages and filter exactly like the app menu:
 * support workers only ever get allowlisted pages, participant/family are
 * default-deny, everyone else follows the page's role list. Without this,
 * hub/dashboard/drawer next-action buttons were missing or (hardcoded
 * fallbacks) pointed at pages the role cannot open.
 */
export function relatedPagesFor(def: PageDefLike, role?: string): { id: string; label: string }[] {
  if (def.related?.length) return def.related
  return PAGES.filter((p) => {
    if (p.id === def.id || p.group !== def.group) return false
    if (role === 'support_worker')
      return (supportWorkerCanOpen(p.id) || (!!p.bespoke && supportWorkerCanOpen(p.bespoke))) &&
        (!p.roles || p.roles.includes(role))
    if (role === 'participant' || role === 'family')
      return !!p.roles?.includes(role) ||
        ['Home', 'FamilyDashboard', 'NotificationsCenter', 'AccessibilityCentre'].includes(p.id)
    return !role || !p.roles || p.roles.includes(role)
  }).slice(0, 6).map((p) => ({ id: p.id, label: p.label }))
}
const relatedOf = (ctx: Ctx) => relatedPagesFor(ctx.def, ctx.role)
/** Empty-state copy + next action: never a dead end, never "add your first
 *  participant" to a support worker who cannot create one. */
function emptyCopy(ctx: Ctx): { title: string; sub: string } {
  if (ctx.role === 'support_worker') return {
    title: 'Nothing assigned to you here yet',
    sub: 'Only your assigned participants, your shifts and your own records appear here. If something you expect is missing, ask your coordinator to check your assignments.',
  }
  if (ctx.role === 'participant' || ctx.role === 'family') return {
    title: 'Nothing shared with you here yet',
    sub: 'Your care team shares updates, supports and documents here once they are approved. If you expected something, message your coordinator.',
  }
  return { title: ctx.expansion.emptyTitle, sub: ctx.expansion.emptySub }
}
function emptyCta(ctx: Ctx): { label: string; onClick: () => void } | undefined {
  if (ctx.canCreateHere) return { label: ctx.expansion.createLabel, onClick: ctx.openCreate }
  const rel = relatedOf(ctx)[0]
  if (rel) return { label: `Open ${rel.label}`, onClick: () => ctx.onNavigate(rel.id) }
  return { label: 'Go to Home', onClick: () => ctx.onNavigate('Home') }
}
const rowId = (r: Row) => str(r.id ?? '')
const isCreatedRow = (ctx: Ctx, r: Row) =>
  !!r._overlay || ctx.overlay.created.some((c) => rowId(c) === rowId(r))
const freshRow = (ctx: Ctx, r: Row | null): Row | null =>
  r ? (ctx.allRows.find((x) => rowId(x) === rowId(r)) ?? r) : null
const savedMsg = (ctx: Ctx, live = false) => live
  ? 'Saved to live records in Supabase.'
  : ctx.demo
    ? 'Saved on this device (demo data — not a live record).'
    : 'Saved on this device — not yet in live records.'
const fmtBytes = (n: number) => n < 1024 ? `${n} B`
  : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`

/** Current workflow stage for a row, matched against the expansion stages. */
function stageOf(ctx: Ctx, r: Row): string | null {
  const wf = ctx.expansion.workflow ?? []
  const raw = str(r.workflow_stage ?? '')
  const byStage = wf.find((s) => norm(s) === norm(raw))
  if (byStage) return byStage
  const status = str(r[ctx.expansion.liveStatusField ?? 'status'] ?? r.status ?? '')
  return wf.find((s) => norm(s) === norm(status)) ?? null
}
function nextStage(ctx: Ctx, r: Row): string | null {
  const wf = ctx.expansion.workflow ?? []
  if (!wf.length) return null
  const cur = stageOf(ctx, r)
  if (!cur) return wf[0]
  const i = wf.indexOf(cur)
  return i >= 0 && i < wf.length - 1 ? wf[i + 1] : null
}
function workflowCounts(ctx: Ctx, rows: Row[]): { stage: string; count: number }[] {
  const wf = ctx.expansion.workflow ?? []
  const counts = wf.map((stage) => ({ stage, count: 0 }))
  let unstaged = 0
  rows.forEach((r) => {
    const s = stageOf(ctx, r)
    const hit = counts.find((c) => c.stage === s)
    if (hit) hit.count += 1; else unstaged += 1
  })
  if (unstaged && wf.length) counts.push({ stage: 'No stage yet', count: unstaged })
  return counts
}
function validateValues(fields: ExpansionField[], values: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const f of fields) {
    const v = (values[f.key] ?? '').trim()
    if (f.required && !v) { errors[f.key] = `${f.label} is required.`; continue }
    if (!v) continue
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
      errors[f.key] = 'Enter a valid email address.'
    if (f.type === 'number' && (Number.isNaN(Number(v)) || Number(v) < 0))
      errors[f.key] = 'Enter a number of 0 or more.'
    if (f.type === 'date' && Number.isNaN(Date.parse(v)))
      errors[f.key] = 'Enter a valid date.'
    if (f.type === 'tel' && v.replace(/[^\d]/g, '').length < 6)
      errors[f.key] = 'Enter a valid phone number.'
  }
  return errors
}
function csvObjects(ctx: Ctx, rows: Row[]): Record<string, string | number>[] {
  return rows.map((r) => {
    const out: Record<string, string | number> = {
      Record: rowTitle(r),
      Status: str(r.status ?? ''),
      'Workflow stage': stageOf(ctx, r) ?? '',
      Source: ctx.liveActive && !isCreatedRow(ctx, r) ? 'Live (Supabase)'
        : isCreatedRow(ctx, r) ? 'Saved on this device' : ctx.demo ? 'DEMO DATA' : 'Demo preview',
    }
    for (const [k, v] of Object.entries(r)) {
      if (SKIP_KEY.test(k) || k.startsWith('_') || k === 'workflow_stage') continue
      if (/(ndis|medicare|tax_file|bank|bsb|account_number|password|token|secret)/i.test(k)) continue
      if (v == null || typeof v === 'object') continue
      const label = labelize(k)
      if (!(label in out)) out[label] = typeof v === 'number' ? v : fmtVal(k, v)
    }
    const notes = ctx.overlay.notes[rowId(r)] ?? []
    if (notes.length) out.Notes = notes.map((n) => `${n.by}: ${n.body}`).join(' | ')
    return out
  })
}
function exportRows(ctx: Ctx, rows: Row[], label: string) {
  if (!rows.length) { ctx.toast('error', 'Nothing to export yet.'); return }
  downloadCSV(`forgesync-${(ctx.orgName ?? 'organisation').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${ctx.def.id}-${label}.csv`, csvObjects(ctx, rows))
  ctx.toast('success', `Exported ${rows.length} record${rows.length === 1 ? '' : 's'} to CSV` +
    `${ctx.demo ? ' (demo data labelled in the file)' : ctx.liveActive ? ' (live records)' : ' (preview data labelled in the file)'}.`)
}
function singleCsv(ctx: Ctx, row: Row) { exportRows(ctx, [row], rowId(row) || 'record') }

/** Rule-based recommendations computed from the rows on screen. */
function recommendations(ctx: Ctx, rows: Row[]): { tone: Tone; text: string }[] {
  const out: { tone: Tone; text: string }[] = []
  if (!rows.length) return out
  const now = Date.now()
  const overdue = rows.filter((r) => {
    const d = rowDate(r)
    return d && /(due|expir|review|end)/i.test(d.label) && Date.parse(d.value) < now && !isDone(r)
  })
  const expiring = rows.filter((r) => {
    const d = rowDate(r)
    if (!d || !/(due|expir|review|end)/i.test(d.label) || isDone(r)) return false
    const days = (Date.parse(d.value) - now) / 86400_000
    return days >= 0 && days <= 30
  })
  const dueWeek = rows.filter((r) => {
    const d = rowDate(r)
    if (!d || isDone(r)) return false
    const days = (Date.parse(d.value) - now) / 86400_000
    return days >= 0 && days <= 7
  })
  const ownerKeys = ['assignee', 'owner', 'worker_name', 'coordinator', 'assigned_to']
  const hasOwners = rows.some((r) => ownerKeys.some((k) => str(r[k])))
  const unassigned = hasOwners
    ? rows.filter((r) => !isDone(r) && !ownerKeys.some((k) => str(r[k]))) : []
  const stale = rows.filter((r) => {
    if (isDone(r) || !isDateVal(r.updated_at)) return false
    return (now - Date.parse(r.updated_at)) / 86400_000 > 30
  })
  const byStatus = countBy(rows, (r) => stageOf(ctx, r) ?? str(r.status).replace(/_/g, ' '))
  const topStatus = byStatus[0]
  const moneyRows = rows.map((r) => rowMoney(r)?.value ?? 0)
  const moneyTotal = moneyRows.reduce((s, v) => s + v, 0)
  const topMoney = Math.max(0, ...moneyRows)
  if (overdue.length) out.push({ tone: 'red',
    text: `${overdue.length} record${overdue.length === 1 ? ' is' : 's are'} overdue — start with ${rowTitle(overdue[0])}. Clear or reschedule these first.` })
  if (expiring.length) out.push({ tone: 'amber',
    text: `${expiring.length} expir${expiring.length === 1 ? 'y is' : 'ies are'} due within 30 days. Book renewals now so nothing lapses mid-roster.` })
  if (dueWeek.length) out.push({ tone: 'amber',
    text: `${dueWeek.length} item${dueWeek.length === 1 ? '' : 's'} due this week — check owners have what they need before the day arrives.` })
  if (unassigned.length) out.push({ tone: 'amber',
    text: `${unassigned.length} open record${unassigned.length === 1 ? ' has' : 's have'} no owner. Unassigned work is where follow-ups quietly die — assign an owner today.` })
  if (stale.length) out.push({ tone: 'slate',
    text: `${stale.length} open record${stale.length === 1 ? ' has' : 's have'} not been touched in over 30 days. Review, advance or close them so the list stays trustworthy.` })
  if (topStatus && rows.length >= 5 && topStatus[1] / rows.length >= 0.6)
    out.push({ tone: 'blue',
      text: `Concentration risk: ${Math.round((topStatus[1] / rows.length) * 100)}% of records sit in “${topStatus[0]}”. If that stage stalls, everything stalls — check its capacity.` })
  if (moneyTotal > 0 && topMoney / moneyTotal >= 0.5 && ctx.role !== 'support_worker')
    out.push({ tone: 'blue',
      text: `One record carries ${Math.round((topMoney / moneyTotal) * 100)}% of the total value here (${money(topMoney)} of ${money(moneyTotal)}). Double-check it before reporting totals.` })
  const attention = rows.filter(isAttention).length
  if (!out.length) out.push({ tone: 'green',
    text: attention
      ? `${attention} record${attention === 1 ? '' : 's'} flagged for attention, nothing overdue or unassigned. Work the flagged items and this area stays clean.`
      : 'Nothing overdue, expiring, unassigned or stale. This area is in good shape — keep the rhythm with a weekly review.' })
  return out.slice(0, 5)
}

/* ------------------------------------------------------------------- hero */

const HERO_GRADIENTS: [RegExp, string][] = [
  [/security|privacy|oauth|access|lock/i, 'linear-gradient(120deg,#0f172a,#312e81 55%,#7c3aed)'],
  [/people|team|staff|worker|family|participant/i, 'linear-gradient(120deg,#6d28d9,#2563eb 60%,#06b6d4)'],
  [/operation|roster|shift|fleet|property|schedule/i, 'linear-gradient(120deg,#0f766e,#0891b2 55%,#2563eb)'],
  [/finance|money|billing|invoice|funding|payroll/i, 'linear-gradient(120deg,#065f46,#059669 55%,#0d9488)'],
  [/care|health|medication|wellbeing|clinical/i, 'linear-gradient(120deg,#9d174d,#db2777 55%,#f59e0b)'],
  [/complian|quality|risk|incident|audit|safety/i, 'linear-gradient(120deg,#92400e,#d97706 55%,#dc2626)'],
  [/report|insight|analytic|chart|data/i, 'linear-gradient(120deg,#3730a3,#4f46e5 55%,#06b6d4)'],
  [/message|communicat|announce|chat|ai|assistant/i, 'linear-gradient(120deg,#0369a1,#0284c7 55%,#22d3ee)'],
  [/training|learn|goal|growth/i, 'linear-gradient(120deg,#166534,#16a34a 55%,#84cc16)'],
  [/setting|admin|config|system/i, 'linear-gradient(120deg,#334155,#475569 55%,#2563eb)'],
]
const heroGradient = (def: PageDefLike) => {
  const key = `${def.hero ?? ''} ${def.group ?? ''} ${def.label}`
  return HERO_GRADIENTS.find(([re]) => re.test(key))?.[1]
    ?? 'linear-gradient(120deg,#1e3a8a,#2563eb 55%,#06b6d4)'
}

type Stat = { label: string; value: string; sub?: string }
function heroStats(ctx: Ctx, rows: Row[]): Stat[] {
  const { def, liveCounts } = ctx
  const live = ctx.liveActive ? rows.length
    : liveCounts?.[def.dataset ?? ''] ?? liveCounts?.[def.id]
  const moneyTotal = rows.reduce((s, r) => s + (rowMoney(r)?.value ?? 0), 0)
  const progresses = rows.map(rowProgress).filter(Boolean) as { value: number }[]
  const avgProgress = progresses.length
    ? Math.round(progresses.reduce((s, p) => s + p.value, 0) / progresses.length) : null
  const donePct = rows.length ? Math.round((rows.filter(isDone).length / rows.length) * 100) : 0
  const fourth: Stat = moneyTotal > 0
    ? { label: 'Total value', value: money(moneyTotal), sub: 'across records shown' }
    : avgProgress != null
      ? { label: 'Average progress', value: `${avgProgress}%`, sub: 'across records shown' }
      : { label: 'Complete', value: `${donePct}%`, sub: `${rows.filter(isDone).length} finished` }
  return [
    { label: ctx.previewRows ? 'Preview items' : live != null ? 'Live records' : 'Total records', value: String(live ?? rows.length),
      sub: ctx.previewRows ? 'capability preview — not records' : live != null ? 'from your organisation' : ctx.orgName ? `for ${ctx.orgName}` : 'in this view' },
    { label: 'Active / open', value: String(rows.filter(isActive).length), sub: 'need attention or in flight' },
    { label: 'Expiring / overdue', value: String(rows.filter(isAttention).length), sub: 'within 30 days or flagged' },
    fourth,
  ]
}

function Hero({ ctx, rows, greeting }: { ctx: Ctx; rows: Row[]; greeting?: boolean }) {
  const { def, demo, orgName } = ctx
  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return (
    <header className="hero p-6 sm:p-8" style={{ background: heroGradient(def) }}>
      <div className="relative z-10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-white/80">
            {def.group ?? 'ForgeSync'}{orgName ? ` · ${orgName}` : ''}
          </span>
          {demo && <span className="badge" style={{ background: '#f59e0b', color: '#451a03' }}>DEMO DATA</span>}
          {!demo && ctx.liveActive && <span className="badge" style={{ background: '#16a34a', color: '#fff' }}>Live records · Supabase</span>}
          {!demo && !ctx.liveActive && <span className="badge" style={{ background: 'rgba(255,255,255,.2)', color: '#fff' }}>Live organisation · demo preview</span>}
          {def.roles?.length ? (
            <span className="badge" style={{ background: 'rgba(255,255,255,.16)', color: '#fff' }}>
              {def.roles.map((r) => r.replace(/_/g, ' ')).join(' · ')}
            </span>) : null}
        </div>
        <h1 className="mt-2 text-3xl font-black leading-tight sm:text-4xl">
          {greeting ? `${hello} — ${def.label}` : def.label}
        </h1>
        <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-white/90">
          {def.blurb ?? `Everything ${def.label.toLowerCase()} in one place — records, alerts and next steps for your team.`}
        </p>
        {!demo && (
          <p className="mt-2 text-[13px] font-semibold text-white/75">
            {ctx.liveActive
              ? 'Live records from Supabase. Notes, attachments and hide/delete are saved on this device only.'
              : 'Demo detail preview below is clearly labelled — changes save on this device until live records connect.'}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {heroStats(ctx, rows).map((s) => (
            <div key={s.label} className="hero-stat">
              <div className="text-[11px] font-bold uppercase tracking-wide text-white/75">{s.label}</div>
              <div className="mt-0.5 truncate text-2xl font-black tabular-nums" title={s.value}>{s.value}</div>
              {s.sub && <div className="text-[12px] text-white/75">{s.sub}</div>}
            </div>
          ))}
        </div>
      </div>
    </header>
  )
}

function Banner({ tone, icon, children }: { tone: 'amber' | 'blue' | 'green' | 'red'; icon: ReactNode; children: ReactNode }) {
  const [bg, fg] = toneSoft(tone)
  return (
    <div className="flex items-start gap-3 rounded-2xl px-4 py-3 text-sm font-semibold"
      style={{ background: bg, color: fg, border: `1px solid ${fg}33` }} role="note">
      <span className="mt-0.5 shrink-0">{icon}</span><span>{children}</span>
    </div>
  )
}

/* ---------------------------------------------------------- detail drawer */

function DetailBody({ row, ctx }: { row: Row; ctx: Ctx }) {
  const progress = rowProgress(row)
  const timeline = Array.isArray(row.timeline) ? row.timeline : null
  const followUps = Array.isArray(row.follow_ups) ? row.follow_ups
    : Array.isArray(row.checklist) ? row.checklist : null
  const entries = Object.entries(row).filter(([k, v]) =>
    !SKIP_KEY.test(k) && !k.startsWith('_') && k !== 'timeline' && k !== 'follow_ups' && k !== 'checklist' &&
    v != null && v !== '' && !(Array.isArray(v) && !v.length))
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-4">
        <Avatar name={rowTitle(row)} size={52} />
        <div className="min-w-0">
          <div className="text-lg font-extrabold leading-snug">{rowTitle(row)}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">{rowBadges(row, 4).map((b) => <Badge key={b} value={b} />)}</div>
          {rowSubtitles(row, 1)[0] && (
            <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>{rowSubtitles(row, 1)[0]}</p>)}
        </div>
      </div>
      {progress && (
        <div className="flex items-center gap-5 rounded-2xl p-4"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
          <ProgressRing value={progress.value} size={84} label={progress.label} />
          <div className="min-w-0 flex-1">
            <ProgressBar value={progress.value} label={progress.label} showLabel
              tone={progress.value >= 90 ? 'amber' : progress.value >= 60 ? 'blue' : 'green'} />
            <p className="mt-2 text-[13px]" style={{ color: 'var(--muted)' }}>
              {progress.value >= 90 ? 'Nearly fully used — worth a review soon.'
                : progress.value >= 60 ? 'Tracking as expected for this period.'
                : 'Plenty of headroom remaining.'}
            </p>
          </div>
        </div>
      )}
      <div>
        {entries.map(([k, v]) => <DetailRow key={k} label={labelize(k)} value={fmtVal(k, v)} />)}
        {!entries.length && <p className="text-sm" style={{ color: 'var(--muted)' }}>No extra detail recorded yet.</p>}
      </div>
      {followUps && followUps.length > 0 && (
        <div>
          <h3 className="mb-2 text-[15px] font-extrabold">Follow-ups</h3>
          <Checklist
            items={followUps.map((f: any, i: number) => {
              const key = `followup:${rowId(row)}:${str(f.id ?? i)}`
              return {
                id: key, label: str(f.label ?? f.title ?? `Follow-up ${i + 1}`),
                done: ctx.overlay.checklist[key] ?? !!f.done,
                meta: [f.owner, isDateVal(f.due_at) ? `due ${fmtDate(f.due_at)}` : ''].filter(Boolean).join(' · ') || undefined,
              }
            })}
            onToggle={ctx.readOnly ? undefined : (id, done) => {
              ctx.toggleChecklist(id, done)
              ctx.toast('success', `${done ? 'Follow-up marked done.' : 'Follow-up reopened.'} ${savedMsg(ctx)}`)
            }} />
        </div>
      )}
      {timeline && timeline.length > 0 && (
        <div>
          <h3 className="mb-3 text-[15px] font-extrabold">Timeline</h3>
          <Timeline items={timeline.map((t: any) => ({
            at: str(t.at ?? t.created_at ?? new Date().toISOString()),
            actor: t.actor ? str(t.actor) : undefined,
            event: str(t.event ?? t.summary ?? t.action ?? 'Update recorded'),
            tone: /closed|resolved|approved/i.test(str(t.event)) ? 'green'
              : /escalat|overdue|missed/i.test(str(t.event)) ? 'red' : 'blue',
          }))} />
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------- notes & attachments */

function NotesSection({ ctx, row }: { ctx: Ctx; row: Row }) {
  const [body, setBody] = useState('')
  const [attachment, setAttachment] = useState<AttachmentMeta | null>(null)
  const notes = ctx.overlay.notes[rowId(row)] ?? []
  const attachments = ((ctx.overlay.settings.__attachments ?? {}) as Record<string, AttachmentMeta[]>)[rowId(row)] ?? []
  const submit = () => {
    if (!body.trim() && !attachment) { ctx.toast('error', 'Write a note or attach a file first.'); return }
    ctx.addNote(row, body.trim(), attachment ?? undefined)
    setBody(''); setAttachment(null)
  }
  return (
    <div className="space-y-3">
      <h3 className="text-[15px] font-extrabold">Notes{notes.length ? ` (${notes.length})` : ''}</h3>
      {notes.length ? (
        <ul className="space-y-2.5">
          {[...notes].reverse().map((n, i) => (
            <li key={`${n.at}-${i}`} className="rounded-2xl p-3.5"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{n.body}</p>
              <div className="mt-1.5 text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
                {n.by} · {fmtDate(n.at)} · saved on this device
              </div>
            </li>))}
        </ul>
      ) : <p className="text-sm" style={{ color: 'var(--muted)' }}>
          {ctx.readOnly ? 'No notes yet. Notes can be added once you exit the read-only preview.'
            : 'No notes yet — add the first one below.'}</p>}
      {attachments.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm font-extrabold">Attachments (metadata only)</h4>
          <ul className="space-y-1.5">
            {attachments.map((a, i) => (
              <li key={`${a.at}-${i}`} className="flex flex-wrap items-center gap-2 text-sm">
                <Paperclip size={15} style={{ color: 'var(--muted)' }} />
                <span className="font-semibold">{a.name}</span>
                <span style={{ color: 'var(--muted)' }}>{fmtBytes(a.size)} · {a.type || 'unknown type'} · {a.by} · {fmtDate(a.at)}</span>
              </li>))}
          </ul>
          <p className="mt-1.5 text-[12px]" style={{ color: 'var(--muted)' }}>
            File details only — the file itself is not uploaded or stored in ForgeSync.
          </p>
        </div>
      )}
      {!ctx.readOnly && (
        <div className="space-y-2">
          <textarea className="input" rows={3} value={body} onChange={(e) => setBody(e.target.value)}
            placeholder={`Add a note to ${rowTitle(row)}…`} aria-label="Note text" />
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-ghost cursor-pointer !py-2 text-[13px]">
              <Paperclip size={14} /> Attach file details
              <input type="file" className="sr-only" aria-label="Attach file (metadata only)"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) setAttachment({ name: f.name, size: f.size, type: f.type, at: new Date().toISOString(), by: ctx.actor })
                  e.target.value = ''
                }} />
            </label>
            {attachment && (
              <span className="badge !px-2.5 !py-1" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                {attachment.name} · {fmtBytes(attachment.size)}
                <button type="button" className="ml-1.5 font-black" aria-label="Remove attachment"
                  onClick={() => setAttachment(null)}>×</button>
              </span>)}
            <button type="button" className="btn-primary ml-auto !py-2.5" onClick={submit}>
              <Plus size={15} /> Add note
            </button>
          </div>
          <p className="text-[12px]" style={{ color: 'var(--muted)' }}>
            Notes and attachment details save on this device only — they are not written to live records.
          </p>
        </div>
      )}
    </div>
  )
}

function RowDrawer({ row: rawRow, ctx, onClose }: { row: Row | null; ctx: Ctx; onClose: () => void }) {
  const row = freshRow(ctx, rawRow)
  const [confirmDelete, setConfirmDelete] = useState(false)
  useEffect(() => { setConfirmDelete(false) }, [rawRow?.id])
  const next = row ? nextStage(ctx, row) : null
  const liveRow = !!row && ctx.liveActive && !isCreatedRow(ctx, row)
  return (
    <Drawer open={!!row} title={row ? rowTitle(row) : ''} onClose={onClose}
      footer={row ? (<>
        {relatedOf(ctx).slice(0, 2).map((r) => (
          <button key={r.id} className="btn-ghost" onClick={() => { onClose(); ctx.onNavigate(r.id) }}>
            {r.label} <ArrowRight size={15} />
          </button>))}
        {!ctx.readOnly && ctx.canEditRow(row) && (
          <button className="btn-ghost" onClick={() => ctx.openEdit(row)}>
            <FileText size={15} /> Edit
          </button>)}
        {!ctx.readOnly && ctx.canAdvanceRow(row) && (
          <button className="btn-ghost" disabled={!next} onClick={() => void ctx.advanceRecord(row)}
            title={next ? `Move this record to ${next}` : 'Already at the final workflow stage — nothing to advance'}>
            <ArrowRight size={15} /> {next ? `Move to ${next}` : 'Final stage'}
          </button>)}
        {!ctx.readOnly && (
          <button className="btn-ghost" onClick={() => ctx.markReviewed(row)}>
            <CheckCircle2 size={15} /> Mark reviewed
          </button>)}
        {ctx.role !== 'support_worker' && (
          <button className="btn-ghost" onClick={() => singleCsv(ctx, row)}>
            <Download size={15} /> Export CSV
          </button>)}
        {!ctx.readOnly && ctx.canEditRow(row) && (confirmDelete ? (<>
          <span className="text-sm font-bold" style={{ color: '#b91c1c' }}>
            {liveRow ? 'Hide this live record on this device only? It stays in Supabase.'
              : `Delete ${rowTitle(row)} from this page?`}
          </span>
          <button className="btn-ghost" onClick={() => setConfirmDelete(false)}>Keep</button>
          <button className="btn-primary" style={{ background: '#dc2626' }}
            onClick={() => { ctx.deleteRecord(row); onClose() }}>
            <Trash2 size={15} /> {liveRow ? 'Hide on this device' : 'Delete'}
          </button>
        </>) : (
          <button className="btn-ghost" style={{ color: '#b91c1c' }} onClick={() => setConfirmDelete(true)}>
            <Trash2 size={15} /> {liveRow ? 'Hide on this device' : 'Delete'}
          </button>))}
        <button className="btn-primary" onClick={onClose}>Close</button>
      </>) : undefined}>
      {row && (
        <div className="space-y-6">
          <DetailBody row={row} ctx={ctx} />
          <NotesSection ctx={ctx} row={row} />
        </div>)}
    </Drawer>
  )
}

/* ------------------------------------------------------------- list/table */

function RowCard({ row, onOpen }: { row: Row; onOpen: () => void }) {
  const progress = rowProgress(row)
  const m = rowMoney(row)
  const d = rowDate(row)
  const person = !!(row.display_name || (row.name && (row.role || row.email)))
  return (
    <button type="button" onClick={onOpen}
      className="card card-top w-full p-5 text-left transition hover:-translate-y-0.5 hover:shadow-lg"
      aria-label={`Open ${rowTitle(row)}`}>
      <div className="flex items-start gap-3">
        {person ? <Avatar name={rowTitle(row)} size={44} />
          : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[15px] font-black text-white"
              style={{ background: 'linear-gradient(135deg,#2563eb,#06b6d4)' }}>
              {rowTitle(row).slice(0, 1).toUpperCase()}</span>}
        <div className="min-w-0 flex-1">
          <div className="truncate font-extrabold leading-snug">{rowTitle(row)}</div>
          <div className="mt-1 flex flex-wrap gap-1.5">{rowBadges(row).map((b) => <Badge key={b} value={b} />)}</div>
        </div>
        <ChevronRight size={18} className="mt-1 shrink-0" style={{ color: 'var(--muted)' }} />
      </div>
      {rowSubtitles(row).map((s, i) => (
        <p key={i} className="mt-2 line-clamp-2 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>{s}</p>))}
      {progress && <div className="mt-3"><ProgressBar value={progress.value} label={progress.label} showLabel height={8}
        tone={progress.value >= 90 ? 'amber' : 'blue'} /></div>}
      {(m || d || isAttention(row)) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-semibold">
          {m && <span>{m.label}: <b>{money(m.value)}</b></span>}
          {d && <span className="inline-flex items-center gap-1" style={{ color: 'var(--muted)' }}>
            <Calendar size={14} /> {d.label} {fmtDate(d.value)}</span>}
          {isAttention(row) && <span className="inline-flex items-center gap-1 font-bold" style={{ color: '#dc2626' }}>
            <AlertTriangle size={14} /> Needs attention</span>}
        </div>
      )}
    </button>
  )
}

function ListView({ ctx, rows, table = false, heading }: {
  ctx: Ctx; rows: Row[]; table?: boolean; heading?: string
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [sort, setSort] = useState('attention')
  const [selected, setSelected] = useState<Row | null>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [groupBy, setGroupBy] = useState('none')
  const [showCount, setShowCount] = useState(24)
  const [colSort, setColSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const rowKey = (r: Row) => rowId(r) || rowTitle(r)
  const toggleChecked = (key: string) => setChecked((c) => {
    const next = new Set(c); if (next.has(key)) next.delete(key); else next.add(key); return next
  })
  const statusOf = (r: Row) => str(r.status ?? r.severity ?? r.category ?? r.type ?? '')
  const filters = useMemo(() => {
    const vals = [...new Set(rows.map(statusOf).filter(Boolean))]
    return vals.length > 1 && vals.length <= 9 ? ['All', ...vals] : ['All']
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows])
  const groupOptions = useMemo(() => ['none', ...['status', 'category', 'type', 'severity',
    'priority', 'assignee', 'owner', 'worker_name', 'participant_name', 'workflow_stage']
    .filter((k) => rows.some((r) => str(r[k])))], [rows])
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    let out = rows.filter((r) => {
      if (filter !== 'All' && statusOf(r) !== filter) return false
      if (q && !JSON.stringify(r).toLowerCase().includes(q)) return false
      if (dateFrom || dateTo) {
        const d = rowDate(r)
        if (!d) return false
        const day = d.value.slice(0, 10)
        if (dateFrom && day < dateFrom) return false
        if (dateTo && day > dateTo) return false
      }
      return true
    })
    const valueOf = (r: Row) => rowMoney(r)?.value ?? rowProgress(r)?.value ?? 0
    out = [...out].sort((a, b) => {
      if (colSort) {
        const cmp = colSort.key === 'record' ? rowTitle(a).localeCompare(rowTitle(b))
          : colSort.key === 'status' ? statusOf(a).localeCompare(statusOf(b))
          : colSort.key === 'date'
            ? Date.parse(str(rowDate(a)?.value ?? 0)) - Date.parse(str(rowDate(b)?.value ?? 0))
            : valueOf(a) - valueOf(b)
        return cmp * colSort.dir
      }
      return sort === 'az' ? rowTitle(a).localeCompare(rowTitle(b))
        : sort === 'recent' ? Date.parse(str(rowDate(b)?.value ?? 0)) - Date.parse(str(rowDate(a)?.value ?? 0))
        : Number(isAttention(b)) - Number(isAttention(a)) || rowTitle(a).localeCompare(rowTitle(b))
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, query, filter, sort, dateFrom, dateTo, colSort])
  useEffect(() => { setShowCount(24); setConfirmBulkDelete(false) },
    [query, filter, dateFrom, dateTo, groupBy, sort])
  const paged = visible.slice(0, showCount)
  const checkedRows = visible.filter((r) => checked.has(rowKey(r)))
  const clearFilters = () => { setQuery(''); setFilter('All'); setDateFrom(''); setDateTo('') }
  const toggleColSort = (key: string) => setColSort((c) =>
    c?.key === key ? { key, dir: c.dir === 1 ? -1 : 1 } : { key, dir: 1 })
  const sortMark = (key: string) => colSort?.key === key ? (colSort.dir === 1 ? ' ↑' : ' ↓') : ''

  const renderCards = (list: Row[]) => (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((r) => (
        <div key={rowKey(r)} className="relative">
          {!ctx.readOnly && (
            <label className="absolute right-3 top-3 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
              onClick={(e) => e.stopPropagation()}>
              <input type="checkbox" className="h-5 w-5" checked={checked.has(rowKey(r))}
                onChange={() => toggleChecked(rowKey(r))} aria-label={`Select ${rowTitle(r)}`} />
            </label>)}
          <RowCard row={r} onOpen={() => setSelected(r)} />
        </div>))}
    </div>
  )
  const renderTable = (list: Row[]) => (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>
            {!ctx.readOnly && <th className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide">Select</th>}
            {([['record', 'Record'], ['status', 'Status'], [null, 'Detail'],
              ['date', 'Key date'], ['value', 'Value / progress'], [null, '']] as [string | null, string][]).map(([key, label]) => (
              <th key={label || 'open'} className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide">
                {key ? (
                  <button type="button" className="font-extrabold uppercase tracking-wide"
                    onClick={() => toggleColSort(key)} aria-label={`Sort by ${label}`}>
                    {label}{sortMark(key)}
                  </button>) : label}
              </th>))}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const p = rowProgress(r); const m = rowMoney(r); const d = rowDate(r)
            return (
              <tr key={rowKey(r)} className="cursor-pointer border-t transition hover:bg-[var(--surface-2)]"
                style={{ borderColor: 'var(--border)' }} onClick={() => setSelected(r)}>
                {!ctx.readOnly && (
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" className="h-5 w-5" checked={checked.has(rowKey(r))}
                      onChange={() => toggleChecked(rowKey(r))} aria-label={`Select ${rowTitle(r)}`} />
                  </td>)}
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={rowTitle(r)} size={34} />
                    <span className="font-bold">{rowTitle(r)}</span>
                    {isAttention(r) && <AlertTriangle size={15} color="#dc2626" aria-label="Needs attention" />}
                  </div>
                </td>
                <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{rowBadges(r, 2).map((b) => <Badge key={b} value={b} />)}</div></td>
                <td className="max-w-64 truncate px-4 py-3" style={{ color: 'var(--muted)' }}>{rowSubtitles(r, 1)[0] ?? '—'}</td>
                <td className="whitespace-nowrap px-4 py-3">{d ? fmtDate(d.value) : '—'}</td>
                <td className="px-4 py-3">
                  {p ? <div className="w-32"><ProgressBar value={p.value} showLabel height={7} /></div>
                    : m ? <b>{money(m.value)}</b> : '—'}
                </td>
                <td className="px-4 py-3"><ChevronRight size={17} style={{ color: 'var(--muted)' }} /></td>
              </tr>)
          })}
        </tbody>
      </table>
    </div>
  )
  const groups = useMemo(() => {
    if (groupBy === 'none') return null
    const map = new Map<string, Row[]>()
    paged.forEach((r) => {
      const k = str(r[groupBy]).replace(/_/g, ' ') || 'Not set'
      map.set(k, [...(map.get(k) ?? []), r])
    })
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paged, groupBy])

  return (
    <section className="space-y-4">
      <div className="generic-no-print flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-extrabold">{heading ?? `${ctx.def.label} records`}</h2>
        <span className="badge" style={{ background: 'var(--surface-2)', color: 'var(--muted)', border: '1px solid var(--border)' }}>
          {visible.length} of {rows.length} shown
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
            <input className="input !w-56 !pl-9" data-generic-search placeholder={`Search ${ctx.def.label.toLowerCase()}…  ( / )`}
              value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search records" />
          </label>
          <select className="input !w-auto" value={sort} onChange={(e) => { setSort(e.target.value); setColSort(null) }} aria-label="Sort records">
            <option value="attention">Attention first</option>
            <option value="recent">Most recent</option>
            <option value="az">A to Z</option>
          </select>
          <select className="input !w-auto" value={groupBy} onChange={(e) => setGroupBy(e.target.value)} aria-label="Group records by">
            {groupOptions.map((k) => (
              <option key={k} value={k}>{k === 'none' ? 'No grouping' : `Group: ${labelize(k)}`}</option>))}
          </select>
          {ctx.role !== 'support_worker' && (
            <button className="btn-ghost !py-2.5" onClick={() => exportRows(ctx, visible, 'filtered')}
              disabled={!visible.length}
              title={visible.length ? 'Export every filtered record (shortcut: e)' : 'Nothing to export — no records match the current filters'}>
              <Download size={15} /> Export all filtered ({visible.length})
            </button>)}
          <button className="btn-ghost !py-2.5" onClick={() => ctx.openPrint(visible)} title="Printable summary">
            <Printer size={15} /> Print
          </button>
          {ctx.canCreateHere && (
            <button className="btn-primary !py-2.5" onClick={ctx.openCreate} title="Shortcut: n">
              <Plus size={16} /> {ctx.expansion.createLabel}
            </button>)}
        </div>
      </div>
      <div className="generic-no-print flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="mb-1 block text-[12px] font-bold" style={{ color: 'var(--muted)' }}>From date</span>
          <input type="date" className="input !w-auto !py-2" value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)} aria-label="Filter from date" />
        </label>
        <label className="block">
          <span className="mb-1 block text-[12px] font-bold" style={{ color: 'var(--muted)' }}>To date</span>
          <input type="date" className="input !w-auto !py-2" value={dateTo}
            onChange={(e) => setDateTo(e.target.value)} aria-label="Filter to date" />
        </label>
        {(dateFrom || dateTo) && (
          <button className="btn-ghost !py-2" onClick={() => { setDateFrom(''); setDateTo('') }}>Clear dates</button>)}
        <span className="ml-auto text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
          Shortcuts:{ctx.canCreateHere ? <> <b>n</b> new ·</> : null} <b>/</b> search
          {ctx.role !== 'support_worker' ? <> · <b>e</b> export</> : null} · <b>p</b> print · <b>Esc</b> close
        </span>
      </div>
      {filters.length > 1 && (
        <div className="no-scrollbar generic-no-print flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by status">
          {filters.map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)}
              className={`pill shrink-0 ${filter === f ? 'pill-active' : ''}`} aria-pressed={filter === f}>
              {f.replace(/_/g, ' ')}
              <span className="ml-1.5 opacity-75">{f === 'All' ? rows.length : rows.filter((r) => statusOf(r) === f).length}</span>
            </button>))}
        </div>
      )}
      {visible.length > 0 && !ctx.readOnly && (
        <div className="generic-no-print flex flex-wrap items-center gap-2" role="group" aria-label="Bulk actions">
          <button className="btn-ghost !py-2" onClick={() =>
            setChecked(new Set(visible.map(rowKey)))}>Select visible ({visible.length})</button>
          <button className="btn-ghost !py-2" disabled={!checked.size}
            title={checked.size ? 'Clear the selection' : 'Select at least one record first'}
            onClick={() => { setChecked(new Set()); setConfirmBulkDelete(false) }}>Clear</button>
          {checked.size > 0 && (<>
            <span className="text-sm font-bold">{checked.size} selected</span>
            <button className="btn-ghost !py-2" onClick={() => void ctx.bulkAdvance(checkedRows)}>
              <ArrowRight size={14} /> Advance status
            </button>
            <button className="btn-ghost !py-2" onClick={() => ctx.bulkReviewed(checkedRows)}>
              <CheckCircle2 size={14} /> Mark reviewed
            </button>
            {ctx.role !== 'support_worker' && (
              <button className="btn-ghost !py-2" onClick={() => exportRows(ctx, checkedRows, 'selected')}>
                <Download size={14} /> Export selected CSV
              </button>)}
            {confirmBulkDelete ? (<>
              <span className="text-sm font-bold" style={{ color: '#b91c1c' }}>
                {ctx.liveActive ? 'Hide selected on this device only? Live records stay in Supabase.'
                  : `Delete ${checked.size} selected from this page?`}
              </span>
              <button className="btn-ghost !py-2" onClick={() => setConfirmBulkDelete(false)}>Keep</button>
              <button className="btn-primary !py-2" style={{ background: '#dc2626' }}
                onClick={() => { ctx.bulkDelete(checkedRows); setChecked(new Set()); setConfirmBulkDelete(false) }}>
                <Trash2 size={14} /> {ctx.liveActive ? 'Hide selected' : 'Delete selected'}
              </button>
            </>) : (
              <button className="btn-ghost !py-2" style={{ color: '#b91c1c' }}
                onClick={() => setConfirmBulkDelete(true)}>
                <Trash2 size={14} /> {ctx.liveActive ? 'Hide selected' : 'Delete selected'}
              </button>)}
          </>)}
          {!!ctx.expansion.bulkActions?.length && (
            <span className="text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
              Roadmap bulk actions (not wired yet): {ctx.expansion.bulkActions.join(' · ')}
            </span>)}
        </div>
      )}
      {visible.length === 0 ? (
        rows.length === 0 ? (
          <EmptyState title={emptyCopy(ctx).title} sub={emptyCopy(ctx).sub} cta={emptyCta(ctx)} />
        ) : (
          <EmptyState title="No records match" sub="Try a different search, status or date range to see everything again."
            cta={{ label: 'Clear search & filters', onClick: clearFilters }} />
        )
      ) : groups ? (
        <div className="space-y-6">
          {groups.map(([label, list]) => (
            <div key={label} className="space-y-3">
              <h3 className="flex items-center gap-2 text-[15px] font-extrabold">
                <Badge value={label} />
                <span style={{ color: 'var(--muted)' }}>{list.length} record{list.length === 1 ? '' : 's'}</span>
              </h3>
              {table ? renderTable(list) : renderCards(list)}
            </div>))}
        </div>
      ) : table ? renderTable(paged) : renderCards(paged)}
      {visible.length > showCount && (
        <div className="generic-no-print flex flex-col items-center gap-2 pt-1">
          <button className="btn-ghost" onClick={() => setShowCount((c) => c + 24)}>
            Show more ({visible.length - showCount} remaining)
          </button>
          <span className="text-[13px] font-semibold" style={{ color: 'var(--muted)' }}>
            Showing {Math.min(showCount, visible.length)} of {visible.length}
          </span>
        </div>
      )}
      <RowDrawer row={selected} ctx={ctx} onClose={() => setSelected(null)} />
    </section>
  )
}

/* ------------------------------------------------------------------ board */

function BoardView({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const [selected, setSelected] = useState<Row | null>(null)
  const colOf = (r: Row) => stageOf(ctx, r) ?? str(r.status ?? r.priority ?? r.category ?? 'Open')
  const columns = useMemo(() => {
    const wf = ctx.expansion.workflow ?? []
    const extras = [...new Set(rows.map(colOf))].filter((c) => !wf.includes(c)).sort()
    return wf.length ? [...wf, ...extras] : extras
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, ctx.expansion])
  return (
    <section className="space-y-4">
      <div className="generic-no-print flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-extrabold">{ctx.def.label} board</h2>
        <span className="text-sm" style={{ color: 'var(--muted)' }}>
          Workflow: {(ctx.expansion.workflow ?? []).join(' → ') || 'status columns'}.
          Moves save{ctx.liveActive ? ' to live records where the status maps, otherwise' : ''} on this device.
        </span>
        {ctx.canCreateHere && (
          <button className="btn-primary ml-auto !py-2.5" onClick={ctx.openCreate} title="Shortcut: n">
            <Plus size={16} /> {ctx.expansion.createLabel}
          </button>)}
      </div>
      {rows.length === 0 ? (
        <EmptyState title={emptyCopy(ctx).title} sub={emptyCopy(ctx).sub} cta={emptyCta(ctx)} />
      ) : (
      <div className="no-scrollbar -mx-1 flex gap-4 overflow-x-auto px-1 pb-2">
        {columns.map((col) => {
          const cards = rows.filter((r) => colOf(r) === col)
          return (
            <div key={col} className="w-72 shrink-0 rounded-3xl p-3"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div className="mb-3 flex items-center gap-2 px-1">
                <Badge value={col} />
                <span className="text-[13px] font-extrabold tabular-nums" style={{ color: 'var(--muted)' }}>{cards.length}</span>
              </div>
              <div className="space-y-3">
                {cards.map((r) => {
                  const p = rowProgress(r); const d = rowDate(r)
                  const next = nextStage(ctx, r)
                  return (
                    <article key={rowId(r) || rowTitle(r)} className="card p-4">
                      <button type="button" className="w-full text-left" onClick={() => setSelected(r)}>
                        <div className="flex items-start gap-2.5">
                          <Avatar name={rowTitle(r)} size={32} />
                          <span className="min-w-0 flex-1 font-bold leading-snug">{rowTitle(r)}</span>
                          {isAttention(r) && <AlertTriangle size={15} color="#dc2626" className="shrink-0" />}
                        </div>
                        {rowSubtitles(r, 1)[0] && (
                          <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                            {rowSubtitles(r, 1)[0]}</p>)}
                        <div className="mt-2 flex flex-wrap gap-1">
                          {rowBadges(r).filter((b) => b !== col).slice(0, 2).map((b) => <Badge key={b} value={b} />)}
                        </div>
                        {p && <div className="mt-2.5"><ProgressBar value={p.value} height={7} showLabel /></div>}
                        {d && <div className="mt-2 flex items-center gap-1 text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
                          <Clock size={13} /> {d.label} {fmtDate(d.value)}</div>}
                      </button>
                      {!ctx.readOnly && ctx.canAdvanceRow(r) && (
                        <div className="mt-3 space-y-2">
                          <label className="block">
                            <span className="sr-only">Move {rowTitle(r)} to stage</span>
                            <select className="input !py-2 text-[13px]" value={col}
                              onChange={(e) => void ctx.advanceRecord(r, e.target.value)}
                              aria-label={`Move ${rowTitle(r)} to stage`}>
                              {columns.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </label>
                          <button type="button" className="btn-ghost w-full !py-2 text-[13px]"
                            disabled={!next || next === col}
                            title={!next ? 'Already at the final workflow stage' : next === col ? 'Already in the next stage column' : `Move to ${next}`}
                            onClick={() => void ctx.advanceRecord(r)}>
                            {next ? <>Move to {next} <ArrowRight size={14} /></> : 'Final stage'}
                          </button>
                        </div>)}
                    </article>)
                })}
                {!cards.length && <p className="px-1 py-4 text-center text-[13px]" style={{ color: 'var(--muted)' }}>
                  Nothing here — nice and clear.{ctx.canCreateHere ? ' Use the create button above to add the first record.' : ''}</p>}
              </div>
            </div>)
        })}
      </div>)}
      <RowDrawer row={selected} ctx={ctx} onClose={() => setSelected(null)} />
    </section>
  )
}

/* ----------------------------------------------------------------- charts */

const CHART_COLOURS = ['#2563eb', '#06b6d4', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#db2777', '#64748b']
function countBy(rows: Row[], pick: (r: Row) => string) {
  const map = new Map<string, number>()
  rows.forEach((r) => { const k = pick(r); if (k) map.set(k, (map.get(k) ?? 0) + 1) })
  return [...map.entries()].sort((a, b) => b[1] - a[1])
}
function monthBars(rows: Row[]) {
  const dates = rows.map((r) => rowDate(r)?.value).filter(Boolean) as string[]
  if (dates.length < 3) return null
  const buckets = new Map<string, number>()
  const now = new Date()
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    buckets.set(d.toLocaleString('en-AU', { month: 'short' }), 0)
  }
  dates.forEach((v) => {
    const label = new Date(v).toLocaleString('en-AU', { month: 'short' })
    if (buckets.has(label)) buckets.set(label, (buckets.get(label) ?? 0) + 1)
  })
  const bars = [...buckets.entries()].map(([label, value]) => ({ label, value }))
  return bars.some((b) => b.value > 0) ? bars : null
}

function ChartView({ ctx, rows, compact = false }: { ctx: Ctx; rows: Row[]; compact?: boolean }) {
  const groupKey = ['status', 'category', 'type', 'severity', 'sector', 'role']
    .find((k) => rows.some((r) => typeof r[k] === 'string' && r[k]))
  // Clock-style records (e.g. Duress Alarm) carry no status field — derive one
  // so the by-status panel is never empty while records exist.
  const derivedStatus = (r: Row) => str(r[groupKey ?? 'status']).replace(/_/g, ' ')
    || (r.clock_out_at || r.ended_at ? 'completed'
      : r.clock_in_at || r.started_at ? 'clocked in'
      : isAttention(r) ? 'needs attention' : isDone(r) ? 'complete' : 'active')
  const segments = countBy(rows, derivedStatus)
    .filter(([label]) => label.trim())
    .slice(0, 8).map(([label, value], i) => ({ label, value, color: CHART_COLOURS[i % CHART_COLOURS.length] }))
  const bars = monthBars(rows)
    ?? countBy(rows, (r) => str(r.severity ?? r.priority ?? r.status).replace(/_/g, ' '))
      .slice(0, 6).map(([label, value]) => ({ label, value }))
  const top = [...rows]
    .map((r) => ({ r, m: rowMoney(r), p: rowProgress(r) }))
    .sort((a, b) => (b.m?.value ?? b.p?.value ?? 0) - (a.m?.value ?? a.p?.value ?? 0)).slice(0, 6)
  const insights = [
    `${rows.filter(isAttention).length} of ${rows.length} records need attention (expiring, overdue or flagged).`,
    `${rows.filter(isDone).length} records are complete — ${rows.length ? Math.round((rows.filter(isDone).length / rows.length) * 100) : 0}% of this view.`,
    segments[0] ? `Largest group is “${segments[0].label}” with ${segments[0].value} records.` : '',
    ...(ctx.expansion.insights ?? []),
  ].filter(Boolean)
  if (!rows.length && !compact) return (
    <section className="space-y-4">
      <EmptyState title={emptyCopy(ctx).title} sub={emptyCopy(ctx).sub} cta={emptyCta(ctx)} />
    </section>)
  return (
    <section className="space-y-4">
      {!compact && <StatGrid items={heroStats(ctx, rows).map((s) => ({ label: s.label, value: s.value, sub: s.sub }))} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <InfoCard title={`By ${labelize(groupKey ?? 'status').toLowerCase()}`} icon={TrendingUp}>
          <Donut segments={segments} centreValue={rows.length} centreLabel="records" />
        </InfoCard>
        <InfoCard title={monthBars(rows) ? 'Records by month' : 'Records by level'} icon={Calendar}>
          <BarChart bars={bars} />
          <p className="mt-2 text-[13px]" style={{ color: 'var(--muted)' }}>
            {ctx.liveActive ? 'Live records from Supabase.'
              : ctx.demo ? 'Demo records only — connect live data for real reporting.'
              : 'Demo detail preview — labelled until live records connect.'}
          </p>
        </InfoCard>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <InfoCard title="Top records" icon={Zap}>
          <HBars rows={top.map(({ r, m, p }) => ({
            label: rowTitle(r), value: m?.value ?? p?.value ?? 1,
            display: m ? money(m.value) : p ? `${Math.round(p.value)}%` : '1',
          }))} />
        </InfoCard>
        <InfoCard title="Insights & what this covers" icon={Sparkles}>
          <ul className="space-y-2.5">
            {insights.map((s, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed">
                <CheckCircle2 size={17} color="#16a34a" className="mt-0.5 shrink-0" /><span>{s}</span>
              </li>))}
          </ul>
          {workflowCounts(ctx, rows).length > 0 && (
            <div className="mt-4">
              <div className="mb-2 text-sm font-extrabold">Workflow stages</div>
              <div className="flex flex-wrap gap-1.5">
                {workflowCounts(ctx, rows).map(({ stage, count }) => (
                  <span key={stage} className="badge !px-2.5 !py-1"
                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                    {stage}: <b>{count}</b>
                  </span>))}
              </div>
            </div>)}
          {ctx.role !== 'support_worker' && (
            <button className="btn-ghost mt-4" onClick={() => exportRows(ctx, rows, 'report')}>
              <Download size={15} /> Export report CSV
            </button>)}
        </InfoCard>
      </div>
    </section>
  )
}

/* -------------------------------------------------------------- dashboard */

function computeAlerts(ctx: Ctx): { title: string; sub: string; tone: Tone; page?: string }[] {
  const out: { title: string; sub: string; tone: Tone; page?: string }[] = []
  // Participant/family alerts come from their portal, not org-wide datasets.
  if (ctx.role === 'participant' || ctx.role === 'family') return out
  datasetRows('credentials', ctx.orgId, ctx).filter(isAttention).slice(0, 3).forEach((r) =>
    out.push({ title: `${str(r.type ?? 'Credential')} ${str(r.status)}`, tone: 'red',
      page: ctx.role === 'support_worker' ? 'WorkerCredentials' : 'CredentialExpiryCentre',
      sub: `${ctx.role === 'support_worker' ? 'Your credential' : str(r.worker_name ?? 'A team member')} · expires ${fmtDate(r.expires_at)}` }))
  datasetRows('shifts', ctx.orgId, ctx).filter((r) => /cover/i.test(str(r.status))).slice(0, 3).forEach((r) =>
    out.push({ title: ctx.role === 'support_worker' ? 'Assigned shift needs attention' : 'Shift cover needed', tone: 'amber', page: ctx.role === 'support_worker' ? 'MyShifts' : 'CoverNeededBoard',
      sub: `${fmtDate(r.starts_at)} · ${str(r.location ?? 'Location TBC')}` }))
  datasetRows('incidents', ctx.orgId, ctx).forEach((r) =>
    (Array.isArray(r.follow_ups) ? r.follow_ups : [])
      .filter((f: any) => !f.done && isDateVal(f.due_at) && Date.parse(f.due_at) < Date.now() + 2 * 86400_000)
      .slice(0, 2).forEach((f: any) =>
        out.push({ title: `Follow-up due: ${str(f.label)}`, tone: 'red', page: 'Incidents',
          sub: `${rowTitle(r)} · owner ${str(f.owner ?? 'unassigned')} · due ${fmtDate(f.due_at)}` })))
  datasetRows('tasks', ctx.orgId, ctx).filter((r) => isAttention(r) && !isDone(r)).slice(0, 2).forEach((r) =>
    out.push({ title: rowTitle(r), tone: 'amber', page: 'TaskManagement', sub: `Due ${fmtDate(r.due_at)} · ${str(r.assignee ?? '')}` }))
  return out.slice(0, 7)
}

function DashboardView({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const participants = datasetRows('participants', ctx.orgId, ctx)
  const workers = datasetRows('workers', ctx.orgId, ctx)
  const shifts = datasetRows('shifts', ctx.orgId, ctx)
  const incidents = datasetRows('incidents', ctx.orgId, ctx)
  const activity = datasetRows('activity', ctx.orgId, ctx)
  const announcements = datasetRows('announcements', ctx.orgId, ctx)
  const alerts = computeAlerts(ctx)
  const live = (k: string, fallback: number) => ctx.liveCounts?.[k] ?? fallback
  const familyView = ctx.role === 'participant' || ctx.role === 'family'
  const kpis = [
    ...(familyView ? [] : [
      { label: ctx.role === 'support_worker' ? 'My participants' : 'Participants',
        value: ctx.role === 'support_worker' ? participants.length : live('participants', participants.length),
        sub: `${participants.filter(isActive).length} active` },
      { label: 'Team members', value: live('workers', workers.length),
        sub: `${workers.filter((w) => /leave/i.test(str(w.status))).length} on leave` },
    ]),
    { label: 'Shifts rostered', value: live('shifts', shifts.length),
      sub: `${shifts.filter((s) => /cover/i.test(str(s.status))).length} need cover` },
    { label: 'Open incidents', value: live('incidents', incidents.filter((i) => !isDone(i)).length),
      sub: `${incidents.filter((i) => /high|critical/i.test(str(i.severity))).length} high severity` },
  ]
  const quick = relatedOf(ctx).slice(0, 6)
  const shiftSegments = countBy(shifts, (r) => str(r.status).replace(/_/g, ' '))
    .map(([label, value], i) => ({ label, value, color: CHART_COLOURS[i % CHART_COLOURS.length] }))
  return (
    <section className="space-y-4">
      <StatGrid items={kpis} />
      <InsightsPanel ctx={ctx} rows={rows.length ? rows : [...participants, ...shifts, ...incidents]} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {quick.map((q, i) => (
          <button key={q.id} type="button" onClick={() => ctx.onNavigate(q.id)}
            className="card card-top flex items-center gap-3 p-4 text-left transition hover:-translate-y-0.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white"
              style={{ background: `linear-gradient(135deg,${CHART_COLOURS[i % CHART_COLOURS.length]},#06b6d4)` }}>
              <Zap size={18} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold">{q.label}</span>
              <span className="block text-[13px]" style={{ color: 'var(--muted)' }}>Open module</span>
            </span>
            <ArrowRight size={17} style={{ color: 'var(--muted)' }} />
          </button>))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <InfoCard title="Needs attention" icon={Bell}
          action={<span className="badge" style={{ background: '#fee2e2', color: '#b91c1c' }}>{alerts.length} alerts</span>}>
          {alerts.length ? (
            <ul className="space-y-2">
              {alerts.map((a, i) => {
                const [bg, fg] = toneSoft(a.tone)
                return (
                  <li key={i}>
                    <button type="button" className="flex w-full items-start gap-3 rounded-2xl px-3.5 py-3 text-left transition hover:brightness-[0.98]"
                      style={{ background: bg, color: fg }}
                      onClick={() => (a.page ? ctx.onNavigate(a.page) : ctx.toast('success', a.title))}>
                      <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                      <span className="min-w-0">
                        <span className="block font-bold leading-snug">{a.title}</span>
                        <span className="block text-[13px] opacity-85">{a.sub}</span>
                      </span>
                      <ChevronRight size={16} className="ml-auto mt-0.5 shrink-0" />
                    </button>
                  </li>)
              })}
            </ul>
          ) : <p className="text-sm" style={{ color: 'var(--muted)' }}>
              {familyView ? 'Nothing needs your attention right now. New supports and updates from your care team will appear here.'
                : 'All clear — nothing expiring, overdue or unfilled right now.'}</p>}
        </InfoCard>
        <InfoCard title="Shifts by status" icon={Calendar}>
          {shiftSegments.length
            ? <Donut segments={shiftSegments} centreValue={shifts.length} centreLabel="shifts" />
            : <p className="text-sm" style={{ color: 'var(--muted)' }}>No shifts rostered yet.</p>}
        </InfoCard>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <InfoCard title="Recent activity" icon={Clock}>
          {activity.length ? (
            <Timeline items={activity.slice(0, 6).map((a) => ({
              at: str(a.created_at ?? a.at), actor: str(a.actor ?? ''),
              event: str(a.summary ?? a.action ?? 'Update recorded'),
              tone: /high/i.test(str(a.risk)) ? 'red' : 'blue',
            }))} />
          ) : <p className="text-sm" style={{ color: 'var(--muted)' }}>Activity will appear here as your team works.</p>}
        </InfoCard>
        <InfoCard title="Announcements" icon={Pin}>
          <div className="space-y-3">
            {announcements.slice(0, 4).map((a, i) => (
              <article key={str(a.id ?? i)} className="rounded-2xl p-4"
                style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold">{rowTitle(a)}</span>
                  {a.pinned ? <Badge value="pinned" /> : null}
                  {a.audience ? <Badge value={str(a.audience)} /> : null}
                </div>
                <p className="mt-1 line-clamp-2 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>{str(a.body)}</p>
                <div className="mt-1.5 text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
                  {str(a.author)} · {fmtDate(a.created_at)}
                </div>
              </article>))}
            {!announcements.length && <p className="text-sm" style={{ color: 'var(--muted)' }}>
              No announcements yet.{ctx.canCreateHere ? ' Publish one from Announcements so the team sees it here.' : ' Notices from your coordinator will appear here.'}</p>}
          </div>
        </InfoCard>
      </div>
      {rows.length > 0 && ctx.def.dataset && !/activity|announcement/.test(ctx.def.dataset) && (
        <ListView ctx={ctx} rows={rows.slice(0, 6)} heading={`Latest ${ctx.def.label.toLowerCase()}`} />)}
    </section>
  )
}

/* -------------------------------------------------------------------- hub */

function HubView({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const features = ctx.def.features?.length ? ctx.def.features
    : ['Overview', 'Records & detail', 'Reports', 'Settings']
  return (
    <section className="space-y-4">
      {relatedOf(ctx).length ? (
        <div>
          <h2 className="mb-3 text-lg font-extrabold">In this area</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relatedOf(ctx).map((r, i) => (
              <article key={r.id} className="card card-top p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl text-white"
                  style={{ background: `linear-gradient(135deg,${CHART_COLOURS[i % CHART_COLOURS.length]},#06b6d4)` }}>
                  <Users size={20} /></span>
                <h3 className="mt-3 font-extrabold">{r.label}</h3>
                <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                  Records, alerts and next steps for {r.label.toLowerCase()}.</p>
                <button className="btn-primary mt-4 !py-2.5" onClick={() => ctx.onNavigate(r.id)}>
                  Enter <ArrowRight size={15} /></button>
              </article>))}
          </div>
        </div>
      ) : null}
      <div>
        <h2 className="mb-3 text-lg font-extrabold">What {ctx.def.label} covers</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <article key={f} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl"
                  style={{ background: 'linear-gradient(135deg,#dbeafe,#cffafe)' }}>
                  <Sparkles size={20} color="#2563eb" /></span>
                <Badge value="capability map" />
              </div>
              <h3 className="mt-3 font-extrabold leading-snug">{f}</h3>
              <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                Part of the {ctx.def.label} capability map for {ctx.orgName ?? 'your organisation'}.
                Records, workflow, notes, export and print on this page work now; anything without a
                live record source is roadmap/preview and labelled in the banners above.</p>
              <button className="btn-ghost mt-4 !py-2.5" onClick={() => {
                const rel = relatedOf(ctx)[i % Math.max(1, relatedOf(ctx).length)]
                if (ctx.canCreateHere) ctx.openCreate()
                else if (rel) ctx.onNavigate(rel.id)
                else ctx.onNavigate('Home')
              }}>
                {ctx.canCreateHere ? ctx.expansion.createLabel
                  : relatedOf(ctx).length ? `Open ${relatedOf(ctx)[i % relatedOf(ctx).length].label}` : 'Go to Home'}
                <ArrowRight size={15} /></button>
            </article>))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <InfoCard title="Getting started checklist" icon={CheckCircle2}>
          <Checklist
            items={(ctx.expansion.checklist.length ? ctx.expansion.checklist
              : features.map((f) => `Review ${f.toLowerCase()}`)).map((label, i) => ({
              id: `checklist:${label}`, label,
              done: !!ctx.overlay.checklist[`checklist:${label}`],
              meta: i === 0 ? 'start here' : undefined,
            }))}
            onToggle={ctx.readOnly ? undefined : (id, d) => {
              ctx.toggleChecklist(id, d)
              ctx.toast('success', `Checklist ${d ? 'ticked' : 'unticked'}. ${savedMsg(ctx)}`)
            }} />
          <p className="mt-2 text-[12px]" style={{ color: 'var(--muted)' }}>Ticks save on this device for this organisation.</p>
        </InfoCard>
        <InfoCard title="At a glance" icon={TrendingUp}>
          <StatGrid cols={2} items={heroStats(ctx, rows).map((s) => ({ label: s.label, value: s.value, sub: s.sub }))} />
        </InfoCard>
      </div>
      {rows.length > 0 && <ListView ctx={ctx} rows={rows.slice(0, 6)} heading="Recent records" />}
    </section>
  )
}

/* --------------------------------------------------------- settings / form */

function Toggle({ label, sub, value, onChange, disabled }: {
  label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean
}) {
  return (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold">{label}</div>
        {sub && <div className="text-[13px] leading-relaxed" style={{ color: 'var(--muted)' }}>{sub}</div>}
      </div>
      <button type="button" role="switch" aria-checked={value} aria-label={label} disabled={disabled}
        title={disabled ? 'Read-only preview — exit preview to change this' : undefined}
        onClick={() => onChange(!value)}
        className="relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50"
        style={{ background: value ? 'linear-gradient(90deg,#2563eb,#06b6d4)' : 'var(--border)' }}>
        <span className="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all"
          style={{ left: value ? 24 : 4 }} />
      </button>
    </div>
  )
}

const CONSENTS: [string, string][] = [
  ['Share updates with family contacts', 'Approved family contacts can see visit summaries and announcements.'],
  ['AI assistance on records', 'Allow ForgeSync AI to summarise notes and draft follow-ups for review.'],
  ['Location on clock in/out', 'Record approximate location when workers clock in and out of shifts.'],
  ['Product analytics', 'Share de-identified usage data to help improve ForgeSync.'],
  ['Email notifications', 'Send roster, incident and credential reminders by email.'],
  ['Marketing updates', 'Occasional product news — never participant or worker data.'],
]

function SettingsView({ ctx, rows, form }: { ctx: Ctx; rows: Row[]; form: boolean }) {
  const sections = ctx.def.features?.length ? ctx.def.features
    : ['General preferences', 'Notifications', 'Access & roles']
  const settings = ctx.overlay.settings
  const toggleDefault = (k: string) => {
    const keys = [...sections.flatMap((s) => [`${s}-a`, `${s}-b`]),
      ...CONSENTS.map(([c]) => `consent-${c}`)]
    const i = keys.indexOf(k)
    return i >= 0 ? i % 3 !== 2 : false
  }
  const toggleVal = (k: string) => k in settings ? !!settings[k] : toggleDefault(k)
  const set = (k: string, v: boolean) => {
    ctx.setSetting(k, v)
    ctx.toast('success', `Setting ${v ? 'turned on' : 'turned off'}. ${savedMsg(ctx)}`)
  }
  const fieldVal = (k: string, fallback: string) => str(settings[k] ?? fallback)
  const [values, setValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const isSecurity = /security|oauth|privacy|consent|data|access|account/i
    .test(`${ctx.def.id} ${ctx.def.label} ${ctx.def.hero ?? ''}`)
  const saveNote = savedMsg(ctx)
  const formBlocked = ctx.readOnly || workerForbiddenDataset(ctx) || ctx.def.dataset === 'organisations' || ctx.expansion.canCreate === false
  const submitForm = async () => {
    const errs = validateValues(ctx.expansion.fields, values)
    setErrors(errs)
    if (Object.keys(errs).length) { ctx.toast('error', 'Fix the highlighted fields first.'); return }
    setSaving(true)
    const ok = await ctx.createRecord(values)
    setSaving(false)
    if (ok) { setValues({}); setErrors({}) }
  }
  const allToggleKeys = [...sections.flatMap((s) => [`${s}-a`, `${s}-b`, `${s}-scope`, `${s}-lead`]),
    ...CONSENTS.map(([c]) => `consent-${c}`)]
  return (
    <section className="space-y-4">
      {ctx.readOnly && (
        <Banner tone="amber" icon={<Lock size={17} />}>
          Read-only preview — settings, checklist and form submissions are disabled.
        </Banner>)}
      <Banner tone="blue" icon={<Info size={17} />}>
        Device-only preferences — switches and scopes below save on this device for{' '}
        {ctx.orgName ?? 'this organisation'} and do not change organisation-wide behaviour yet.
        Live, shared settings are roadmap; the checklist and form entries on this page work now.
      </Banner>
      {form && !formBlocked && (
        <InfoCard title={ctx.expansion.createLabel} icon={FileText}>
          <p className="mb-4 text-sm" style={{ color: 'var(--muted)' }}>
            {ctx.liveActive && ctx.expansion.liveInsertFields?.length
              ? 'Submissions save to live records in Supabase and appear in the list below.'
              : `Submissions appear in the list below. ${saveNote}`}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {ctx.expansion.fields.map((f) => (
              <FieldInput key={f.key} field={f} value={values[f.key] ?? ''} error={errors[f.key]}
                onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} />))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary" disabled={saving} onClick={() => void submitForm()}>
              <Send size={15} /> {saving ? 'Saving…' : 'Submit entry'}
            </button>
            <button className="btn-ghost" onClick={() => { setValues({}); setErrors({}) }}>
              <RefreshCw size={15} /> Clear</button>
          </div>
        </InfoCard>
      )}
      {form && rows.length > 0 && (
        <ListView ctx={ctx} rows={rows} heading={`${ctx.def.label} entries`} />)}
      <div className="grid gap-4 lg:grid-cols-2">
        {sections.map((s, i) => (
          <InfoCard key={s} title={s} icon={i === 0 ? Settings : ShieldCheck}>
            <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
              <Toggle label={`Enable ${s.toLowerCase()}`}
                sub={`Turn ${s.toLowerCase()} on for ${ctx.orgName ?? 'your organisation'}.`}
                value={toggleVal(`${s}-a`)} disabled={ctx.readOnly}
                onChange={(v) => set(`${s}-a`, v)} />
              <Toggle label="Notify coordinators of changes"
                sub="Coordinators get an in-app notification whenever this changes."
                value={toggleVal(`${s}-b`)} disabled={ctx.readOnly}
                onChange={(v) => set(`${s}-b`, v)} />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Applies to</span>
                <select className="input" disabled={ctx.readOnly} value={fieldVal(`${s}-scope`, 'All staff')}
                  onChange={(e) => { ctx.setSetting(`${s}-scope`, e.target.value); ctx.toast('success', `Scope saved. ${saveNote}`) }}>
                  {['All staff', 'Coordinators only', 'Support workers', 'Admins only'].map((c) =>
                    <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Reminder lead time</span>
                <select className="input" disabled={ctx.readOnly} value={fieldVal(`${s}-lead`, '7 days')}
                  onChange={(e) => { ctx.setSetting(`${s}-lead`, e.target.value); ctx.toast('success', `Reminder lead time saved. ${saveNote}`) }}>
                  {['Same day', '3 days', '7 days', '14 days', '30 days'].map((c) =>
                    <option key={c}>{c}</option>)}
                </select>
              </label>
            </div>
          </InfoCard>))}
        {ctx.expansion.checklist.length > 0 && (
          <InfoCard title={`${ctx.def.label} readiness checklist`} icon={CheckCircle2}>
            <Checklist
              items={ctx.expansion.checklist.map((label) => ({
                id: `checklist:${label}`, label,
                done: !!ctx.overlay.checklist[`checklist:${label}`],
              }))}
              onToggle={ctx.readOnly ? undefined : (id, d) => {
                ctx.toggleChecklist(id, d)
                ctx.toast('success', `Checklist ${d ? 'ticked' : 'unticked'}. ${saveNote}`)
              }} />
          </InfoCard>)}
        {isSecurity && (
          <InfoCard title="Privacy & consent" icon={Lock}>
            <p className="mb-1 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
              You control what ForgeSync shares and processes. Changes save on this device straight away;
              live consent is recorded with a timestamp and who changed it in the core account module.
            </p>
            <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {CONSENTS.map(([label, sub]) => (
                <Toggle key={label} label={label} sub={sub} disabled={ctx.readOnly}
                  value={toggleVal(`consent-${label}`)} onChange={(v) => set(`consent-${label}`, v)} />))}
            </div>
            <div className="mt-3 rounded-2xl p-4 text-sm" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div className="font-extrabold">Connected sign-in</div>
              <p className="mt-1 leading-relaxed" style={{ color: 'var(--muted)' }}>
                Google / Microsoft sign-in (OAuth) can be linked from your account page. ForgeSync never
                stores your password, and you can disconnect a provider at any time.
              </p>
              <button className="btn-ghost mt-3 !py-2.5" onClick={() => ctx.onNavigate('SecurityCentre')}>
                <ShieldCheck size={15} /> Manage connected sign-in</button>
            </div>
          </InfoCard>
        )}
      </div>
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <span className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>
          {allToggleKeys.filter((k) => toggleVal(k)).length} options on · every change saves on this
          device for {ctx.orgName ?? 'this organisation'} as you make it.
        </span>
        <span className="ml-auto flex gap-2">
          <button className="btn-ghost" disabled={ctx.readOnly} onClick={() => {
            ctx.clearSettings(allToggleKeys)
            ctx.toast('success', `Settings reset to defaults. ${saveNote}`)
          }}>
            <RefreshCw size={15} /> Reset</button>
          <button className="btn-primary" disabled={ctx.readOnly}
            onClick={() => ctx.toast('success', `Settings saved. ${saveNote}`)}>
            <Save size={15} /> Save changes</button>
        </span>
      </div>
      {(isSecurity || /setting|account|organisation|organization/i.test(ctx.def.label)) && (
        <section className="card p-5 sm:p-6" style={{ borderColor: '#fecaca' }}>
          <h2 className="flex items-center gap-2 text-[17px] font-extrabold" style={{ color: '#b91c1c' }}>
            <AlertTriangle size={19} /> Danger zone</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
            Export everything first. Deleting an organisation or revoking all access cannot be undone and
            always asks for confirmation plus an admin password in the live app.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {ctx.role !== 'support_worker' && (
              <button className="btn-ghost" onClick={() => exportRows(ctx, ctx.allRows, 'export')}>
                <Download size={15} /> Export page data CSV</button>)}
            <button className="btn-ghost" style={{ color: '#b91c1c', borderColor: '#fecaca' }}
              title="Roadmap — destructive actions are not wired on this page"
              onClick={() => ctx.toast('error', 'Roadmap: delete/revoke is not wired here. Export your data first, then ask the platform owner — destructive actions need confirmation plus an admin password.')}>
              <Trash2 size={15} /> Delete / revoke access (roadmap)</button>
          </div>
        </section>
      )}
      {rows.length > 0 && !form && <ListView ctx={ctx} rows={rows.slice(0, 6)} heading="Related records" />}
    </section>
  )
}

/* ----------------------------------------------------------------- centre */

function CentreView({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const alerts = computeAlerts(ctx)
  const attention = rows.filter(isAttention)
  return (
    <section className="space-y-4">
      <InsightsPanel ctx={ctx} rows={rows} />
      <div className="grid gap-4 lg:grid-cols-3">
        <InfoCard title="Alerts" icon={Bell} className="lg:col-span-1">
          {alerts.length ? (
            <ul className="space-y-2">
              {alerts.slice(0, 5).map((a, i) => {
                const [bg, fg] = toneSoft(a.tone)
                return (
                  <li key={i}>
                    <button type="button" className="flex w-full items-start gap-2 rounded-2xl px-3.5 py-3 text-left"
                      style={{ background: bg, color: fg }}
                      onClick={() => (a.page ? ctx.onNavigate(a.page) : ctx.toast('success', a.title))}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold leading-snug">{a.title}</span>
                        <span className="block text-[13px] opacity-85">{a.sub}</span>
                      </span>
                      <ChevronRight size={16} className="mt-0.5 shrink-0" />
                    </button>
                  </li>)
              })}
            </ul>
          ) : <p className="text-sm" style={{ color: 'var(--muted)' }}>
              All clear right now — expiring credentials, uncovered shifts and overdue follow-ups will appear here with a link to fix them.</p>}
          {attention.length > 0 && (
            <p className="mt-3 text-sm font-semibold">
              {attention.length} record{attention.length === 1 ? '' : 's'} in this centre need attention.</p>)}
        </InfoCard>
        <div className="lg:col-span-2"><ChartView ctx={ctx} rows={rows} compact /></div>
      </div>
      <ListView ctx={ctx} rows={rows} heading={`${ctx.def.label} records`} />
    </section>
  )
}

/* ------------------------------------------------------------------- chat */

type Msg = { from: string; body: string; at: string; mine?: boolean }
function threadsFrom(rows: Row[]): { id: string; name: string; sub: string; messages: Msg[] }[] {
  return rows.map((r, i) => {
    const nested = [r.messages, r.thread, r.history].find(Array.isArray) as any[] | undefined
    const name = str(r.contact_name ?? r.participant_name ?? r.worker_name ?? r.name ?? r.title ?? `Conversation ${i + 1}`)
    const messages: Msg[] = nested?.length
      ? nested.map((m: any) => ({
          from: str(m.from ?? m.sender ?? m.author ?? name),
          body: str(m.body ?? m.text ?? m.message ?? ''),
          at: str(m.at ?? m.created_at ?? r.updated_at ?? new Date().toISOString()),
          mine: /me|you|admin|coordinator/i.test(str(m.from ?? m.sender ?? '')) || !!m.mine,
        }))
      : [{ from: name, body: str(r.body ?? r.last_message ?? r.preview ?? r.summary ?? 'Hello from the team.'),
           at: str(r.created_at ?? r.updated_at ?? new Date().toISOString()) }]
    return { id: str(r.id ?? i), name, sub: str(r.role ?? r.category ?? r.status ?? ''), messages }
  })
}

function AiPane({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const [log, setLog] = useState<Msg[]>([{
    from: 'ForgeSync AI', at: new Date().toISOString(),
    body: `Hi — I am an on-device, rule-based preview assistant (not live AI yet). I can summarise ${ctx.def.label.toLowerCase()}, flag what's overdue and draft follow-ups from the records on this page. ` +
      (ctx.demo ? 'This demo uses sample records only.' : 'Live answers use your organisation records where connected; demo detail is labelled.'),
  }])
  const [draft, setDraft] = useState('')
  const ask = (q: string) => {
    const question = q.trim()
    if (!question) return
    const attention = rows.filter(isAttention).length
    const answer = /overdue|expir|attention|urgent/i.test(question)
      ? `${attention} of ${rows.length} records here need attention. Start with the flagged items at the top of the list — they're sorted attention-first.`
      : /summar|overview|status/i.test(question)
        ? `${ctx.def.label}: ${rows.length} records, ${rows.filter(isActive).length} active/open, ` +
          `${rows.filter(isDone).length} complete. ${ctx.def.blurb ?? ''}`.trim()
        : /draft|write|message|email/i.test(question)
          ? 'Draft ready for your review: “Hi team, a quick reminder to check your upcoming shifts and flag any clashes early. Thanks for keeping participants supported.” Edit it before sending — I never send on your behalf.'
          : `Here's what I can see in ${ctx.def.label}: ${rows.length} records, ${attention} needing attention. ` +
            'Try asking for a summary, what is overdue, or a draft message. I only use records you can already see.'
    setLog((l) => [...l,
      { from: 'You', body: question, at: new Date().toISOString(), mine: true },
      { from: 'ForgeSync AI', body: answer, at: new Date().toISOString() }])
    setDraft('')
  }
  return (
    <div className="card flex flex-col p-5">
      <div className="mb-3 rounded-2xl border p-3 text-[13px] font-medium" role="note" style={{ borderColor: '#f59e0b' }}>
        <strong>AI can be wrong.</strong> Check every answer yourself — a human must review before acting.
        This is not medical advice; for health concerns follow the participant’s plan and contact the
        prescriber, pharmacist or coordinator. In an emergency call{' '}
        <a className="font-black underline" href="tel:000">000</a>.
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {['Summarise this area', 'What is overdue?', 'Draft a team reminder'].map((s) => (
          <button key={s} type="button" className="pill" onClick={() => ask(s)}>{s}</button>))}
      </div>
      <div className="max-h-96 flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {log.map((m, i) => (
          <div key={i} className={`flex gap-2.5 ${m.mine ? 'flex-row-reverse' : ''}`}>
            <Avatar name={m.from} size={32} tone={m.mine ? 'blue' : 'purple'} />
            <div className="max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed"
              style={m.mine
                ? { background: 'linear-gradient(120deg,#2563eb,#0891b2)', color: '#fff' }
                : { background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div className="mb-0.5 text-[11px] font-extrabold uppercase tracking-wide opacity-75">{m.from}</div>
              {m.body}
            </div>
          </div>))}
      </div>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(draft) }}>
        <input className="input flex-1" placeholder={`Ask about ${ctx.def.label.toLowerCase()}…`}
          value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Ask ForgeSync AI" />
        <button type="submit" className="btn-primary"><Sparkles size={16} /> Ask</button>
      </form>
      <p className="mt-2 text-[12px]" style={{ color: 'var(--muted)' }}>
        Rule-based preview answers from records on this page only — live AI is roadmap. Always review before acting, especially for participant safety or compliance.
      </p>
    </div>
  )
}

function ChatView({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const threads = useMemo(() => threadsFrom(rows).map((t) => {
    const saved = (ctx.overlay.notes[`chat:${t.id}`] ?? []).map((n) => ({
      from: n.by, body: n.body, at: n.at, mine: true,
    }))
    return { ...t, messages: [...t.messages, ...saved] }
  }), [rows, ctx.overlay.notes])
  const [activeId, setActiveId] = useState('')
  const [mode, setMode] = useState<'messages' | 'ai'>(rows.length ? 'messages' : 'ai')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  if (!rows.length) return (
    <section className="space-y-4">
      <InsightsPanel ctx={ctx} rows={rows} />
      <EmptyState title={emptyCopy(ctx).title} sub={emptyCopy(ctx).sub} cta={emptyCta(ctx)} />
      <AiPane ctx={ctx} rows={rows} />
    </section>)
  const active = threads.find((t) => t.id === activeId) ?? threads[0]
  const visibleThreads = threads.filter((t) => t.name.toLowerCase().includes(query.toLowerCase()))
  const send = () => {
    const body = draft.trim()
    if (!body || !active || ctx.readOnly) return
    ctx.addChatMessage(active.id, body)
    setDraft('')
    ctx.toast('success', `Message saved on this device — it has not been sent to ${active.name}. Live sending happens in the core Messages module.`)
  }
  return (
    <section className="space-y-4">
      <InsightsPanel ctx={ctx} rows={rows} />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs ariaLabel="Chat mode" active={mode} onChange={(id) => setMode(id as 'messages' | 'ai')}
          tabs={[{ id: 'messages', label: 'Messages', badge: threads.length },
                 { id: 'ai', label: 'Ask ForgeSync AI' }]} />
        {ctx.canCreateHere && mode === 'messages' && (
          <button className="btn-primary ml-auto !py-2.5" onClick={ctx.openCreate}>
            <Plus size={16} /> {ctx.expansion.createLabel}
          </button>)}
      </div>
      {mode === 'ai' ? <AiPane ctx={ctx} rows={rows} /> : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="card p-3">
            <label className="relative block">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
              <input className="input !pl-9" data-generic-search placeholder="Search conversations…  ( / )" value={query}
                onChange={(e) => setQuery(e.target.value)} aria-label="Search conversations" />
            </label>
            <ul className="mt-2 space-y-1">
              {visibleThreads.map((t) => {
                const last = t.messages[t.messages.length - 1]
                return (
                  <li key={t.id}>
                    <button type="button" onClick={() => setActiveId(t.id)}
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition"
                      style={t.id === active?.id
                        ? { background: 'var(--surface-2)', border: '1px solid var(--border)' }
                        : { border: '1px solid transparent' }}>
                      <Avatar name={t.name} size={38} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{t.name}</span>
                        <span className="block truncate text-[13px]" style={{ color: 'var(--muted)' }}>
                          {last?.body ?? 'No messages yet'}</span>
                      </span>
                      {t.sub && <Badge value={t.sub} />}
                    </button>
                  </li>)
              })}
              {!visibleThreads.length && (
                <li className="px-3 py-6 text-center text-sm" style={{ color: 'var(--muted)' }}>
                  No conversations match “{query}”.
                  <button type="button" className="ml-2 font-extrabold underline" onClick={() => setQuery('')}>
                    Clear search</button>
                </li>)}
            </ul>
          </div>
          <div className="card flex min-h-[420px] flex-col p-5">
            {active ? (<>
              <div className="mb-4 flex items-center gap-3 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                <Avatar name={active.name} size={40} />
                <div>
                  <div className="font-extrabold">{active.name}</div>
                  <div className="text-[13px]" style={{ color: 'var(--muted)' }}>
                    {active.sub ? `${active.sub.replace(/_/g, ' ')} · ` : ''}
                    {ctx.liveActive ? 'Live conversation' : ctx.demo ? 'Demo conversation' : 'Demo preview conversation'}
                  </div>
                </div>
                <MessageSquare size={18} className="ml-auto" style={{ color: 'var(--muted)' }} />
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto pr-1" aria-live="polite">
                {active.messages.map((m, i) => (
                  <div key={i} className={`flex gap-2.5 ${m.mine ? 'flex-row-reverse' : ''}`}>
                    <Avatar name={m.from} size={30} />
                    <div className="max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed"
                      style={m.mine
                        ? { background: 'linear-gradient(120deg,#2563eb,#0891b2)', color: '#fff' }
                        : { background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                      {m.body}
                      <div className="mt-1 text-[11px] opacity-70">{fmtDate(m.at)}</div>
                    </div>
                  </div>))}
              </div>
              {ctx.readOnly ? (
                <p className="mt-4 text-sm font-semibold" style={{ color: 'var(--muted)' }}>
                  Read-only preview — sending is disabled.
                </p>
              ) : (<>
                <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); send() }}>
                  <input className="input flex-1" placeholder={`Message ${active.name}…`} value={draft}
                    onChange={(e) => setDraft(e.target.value)} aria-label="Message text" />
                  <button type="submit" className="btn-primary"><Send size={16} /> Save message</button>
                </form>
                <p className="mt-2 text-[12px]" style={{ color: 'var(--muted)' }}>
                  Messages here save on this device only and are not sent — live sending lives in the core Messages module.
                </p>
              </>)}
            </>) : (
              <EmptyState icon={MessageSquare} title="Pick a conversation"
                sub="Choose someone on the left to see the thread and reply." />)}
          </div>
        </div>
      )}
    </section>
  )
}

/* ----------------------------------------------------------------- detail */

function DetailView({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const [tab, setTab] = useState('overview')
  const [index, setIndex] = useState(0)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const row = rows[Math.min(index, rows.length - 1)] ?? rows[0]
  const activity = datasetRows('activity', ctx.orgId, ctx)
  if (!row) return (
    <EmptyState title={emptyCopy(ctx).title} sub={emptyCopy(ctx).sub} cta={emptyCta(ctx)} />)
  const next = nextStage(ctx, row)
  const liveRow = ctx.liveActive && !isCreatedRow(ctx, row)
  return (
    <section className="space-y-4">
      <InsightsPanel ctx={ctx} rows={rows} />
      <div className="generic-no-print flex flex-wrap items-center gap-2">
        <Tabs ariaLabel="Detail tabs" active={tab} onChange={setTab}
          tabs={[{ id: 'overview', label: 'Overview' }, { id: 'activity', label: 'Activity' },
                 { id: 'related', label: 'Related', badge: rows.length }]} />
        <span className="ml-auto flex flex-wrap gap-2">
          {!ctx.readOnly && ctx.canEditRow(row) && (
            <button className="btn-ghost !py-2.5" onClick={() => ctx.openEdit(row)}>
              <FileText size={15} /> Edit</button>)}
          {!ctx.readOnly && ctx.canAdvanceRow(row) && (
            <button className="btn-ghost !py-2.5" disabled={!next} onClick={() => void ctx.advanceRecord(row)}
              title={next ? `Move this record to ${next}` : 'Already at the final workflow stage — nothing to advance'}>
              <ArrowRight size={15} /> {next ? `Move to ${next}` : 'Final stage'}</button>)}
          {!ctx.readOnly && (
            <button className="btn-ghost !py-2.5" onClick={() => ctx.markReviewed(row)}>
              <CheckCircle2 size={15} /> Mark reviewed</button>)}
          {ctx.role !== 'support_worker' && (
            <button className="btn-ghost !py-2.5" onClick={() => singleCsv(ctx, row)}>
              <Download size={15} /> Export CSV</button>)}
          {!ctx.readOnly && ctx.canEditRow(row) && (confirmDelete ? (<>
            <span className="self-center text-sm font-bold" style={{ color: '#b91c1c' }}>
              {liveRow ? 'Hide on this device only? Live record stays in Supabase.' : `Delete ${rowTitle(row)}?`}
            </span>
            <button className="btn-ghost !py-2.5" onClick={() => setConfirmDelete(false)}>Keep</button>
            <button className="btn-primary !py-2.5" style={{ background: '#dc2626' }}
              onClick={() => { ctx.deleteRecord(row); setConfirmDelete(false); setIndex(0) }}>
              <Trash2 size={15} /> {liveRow ? 'Hide on this device' : 'Delete'}
            </button>
          </>) : (
            <button className="btn-ghost !py-2.5" style={{ color: '#b91c1c' }}
              onClick={() => setConfirmDelete(true)}>
              <Trash2 size={15} /> {liveRow ? 'Hide on this device' : 'Delete'}
            </button>))}
        </span>
      </div>
      {tab === 'overview' && (
        <div className="card card-top space-y-6 p-5 sm:p-6">
          <DetailBody row={row} ctx={ctx} />
          <NotesSection ctx={ctx} row={row} />
        </div>)}
      {tab === 'activity' && (
        <InfoCard title={`Activity — ${rowTitle(row)}`} icon={Clock}>
          {Array.isArray(row.timeline) && row.timeline.length ? (
            <Timeline items={row.timeline.map((t: any) => ({
              at: str(t.at ?? t.created_at), actor: t.actor ? str(t.actor) : undefined,
              event: str(t.event ?? t.summary ?? 'Update recorded'), tone: 'blue' as Tone }))} />
          ) : activity.length ? (
            <Timeline items={activity.slice(0, 7).map((a) => ({
              at: str(a.created_at), actor: str(a.actor ?? ''),
              event: str(a.summary ?? a.action ?? 'Update recorded'),
              tone: /high/i.test(str(a.risk)) ? 'red' : 'blue' }))} />
          ) : <p className="text-sm" style={{ color: 'var(--muted)' }}>
              No activity recorded yet — edits, notes and status moves on this page are logged in Activity below.</p>}
        </InfoCard>)}
      {tab === 'related' && (
        <div className="space-y-4">
          {relatedOf(ctx).length ? (
            <div className="flex flex-wrap gap-2">
              {relatedOf(ctx).map((r) => (
                <button key={r.id} className="btn-ghost" onClick={() => ctx.onNavigate(r.id)}>
                  {r.label} <ArrowRight size={15} /></button>))}
            </div>) : null}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((r, i) => (
              <div key={rowId(r) || i} style={i === index ? { outline: '2px solid var(--primary)', borderRadius: 20 } : undefined}>
                <RowCard row={r} onOpen={() => { setIndex(i); setTab('overview'); setConfirmDelete(false) }} />
              </div>))}
          </div>
        </div>)}
    </section>
  )
}

/* ------------------------------------------- KPI / insights / activity log */

function KpiStrip({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  if (!rows.length) return null
  const now = Date.now()
  const dueWeek = rows.filter((r) => {
    const d = rowDate(r)
    if (!d || isDone(r)) return false
    const days = (Date.parse(d.value) - now) / 86400_000
    return days >= 0 && days <= 7
  }).length
  const progresses = rows.map(rowProgress).filter(Boolean) as { value: number }[]
  const avgProgress = progresses.length
    ? Math.round(progresses.reduce((s, p) => s + p.value, 0) / progresses.length) : null
  const moneyTotal = ctx.role === 'support_worker' ? 0
    : rows.reduce((s, r) => s + (rowMoney(r)?.value ?? 0), 0)
  const stages = workflowCounts(ctx, rows).filter((s) => s.count > 0)
  const items = [
    { label: ctx.liveActive ? 'Live records' : 'Total records', value: rows.length,
      sub: ctx.expansion.kpiLabels?.[0] ?? (ctx.demo ? 'demo data' : 'in this view') },
    { label: 'Needs attention', value: rows.filter(isAttention).length,
      sub: 'expiring, overdue or flagged' },
    { label: 'Completion', value: `${Math.round((rows.filter(isDone).length / rows.length) * 100)}%`,
      sub: `${rows.filter(isDone).length} finished` },
    { label: 'Due this week', value: dueWeek, sub: 'next 7 days' },
    ...(avgProgress != null
      ? [{ label: 'Average progress', value: `${avgProgress}%`, sub: 'across records shown' }] : []),
    ...(moneyTotal > 0
      ? [{ label: 'Total value', value: money(moneyTotal), sub: 'across records shown' }] : []),
    { label: 'Active / open', value: rows.filter(isActive).length, sub: 'in flight now' },
    { label: 'Saved on device', value: ctx.createdRows.length,
      sub: 'created here, not live yet' },
  ].slice(0, 8)
  return (
    <section className="space-y-3" aria-label="Key measures">
      <StatGrid items={items} />
      {stages.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[12px] font-extrabold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
            Workflow
          </span>
          {workflowCounts(ctx, rows).map(({ stage, count }, i, arr) => (
            <span key={stage} className="inline-flex items-center gap-1.5">
              <span className="badge !px-2.5 !py-1"
                style={count
                  ? { background: 'var(--surface-2)', border: '1px solid var(--border)' }
                  : { background: 'transparent', color: 'var(--muted)', border: '1px dashed var(--border)' }}>
                {stage}: <b>{count}</b>
              </span>
              {i < arr.length - 1 && <ArrowRight size={13} style={{ color: 'var(--muted)' }} />}
            </span>))}
        </div>)}
    </section>
  )
}

function InsightsPanel({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const recs = recommendations(ctx, rows)
  const prompts = (ctx.expansion.insights ?? []).slice(0, 4)
  if (!recs.length && !prompts.length) return null
  return (
    <InfoCard title={`Insights & recommendations — ${ctx.def.label}`} icon={Sparkles}>
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="mb-2.5 text-sm font-extrabold">What the data says</h3>
          {recs.length ? (
            <ul className="space-y-2.5">
              {recs.map((r, i) => {
                const [bg, fg] = toneSoft(r.tone)
                return (
                  <li key={i} className="flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-sm leading-relaxed"
                    style={{ background: bg, color: fg }}>
                    {r.tone === 'green'
                      ? <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
                      : <AlertTriangle size={17} className="mt-0.5 shrink-0" />}
                    <span>{r.text}</span>
                  </li>)
              })}
            </ul>
          ) : <p className="text-sm" style={{ color: 'var(--muted)' }}>Add records and recommendations will appear here.</p>}
          {workflowCounts(ctx, rows).some((s) => s.count > 0) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {workflowCounts(ctx, rows).map(({ stage, count }) => (
                <span key={stage} className="badge !px-2.5 !py-1"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  {stage}: <b>{count}</b>
                </span>))}
            </div>)}
        </div>
        <div>
          <h3 className="mb-2.5 text-sm font-extrabold">Questions worth asking</h3>
          <ul className="space-y-2.5">
            {prompts.map((s, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed">
                <TrendingUp size={16} color="#2563eb" className="mt-0.5 shrink-0" /><span>{s}</span>
              </li>))}
          </ul>
          <p className="mt-3 text-[12px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            Computed from the {rows.length} record{rows.length === 1 ? '' : 's'} you can see
            {ctx.liveActive ? ' (live Supabase records)' : ctx.demo ? ' (demo data)' : ' (labelled demo preview)'}.
            {ctx.role === 'support_worker' ? ' Scoped to your assigned work only.' : ''}
          </p>
        </div>
      </div>
    </InfoCard>
  )
}

function ActivityLog({ ctx }: { ctx: Ctx }) {
  const all = ((ctx.overlay.settings.__activity ?? []) as ActivityEntry[])
  const entries = ctx.role === 'support_worker' ? all.filter((e) => e.actor === ctx.actor) : all
  return (
    <InfoCard title={`Activity on this page${entries.length ? ` (${entries.length})` : ''}`} icon={Clock}
      action={ctx.overlay.deleted.length > 0 && !ctx.readOnly ? (
        <button className="btn-ghost !py-2 text-[13px]" onClick={ctx.restoreHidden}>
          <RefreshCw size={14} /> Restore {ctx.overlay.deleted.length} hidden
        </button>) : undefined}>
      {entries.length ? (
        <Timeline items={entries.slice(0, 12).map((e) => ({
          at: e.at, actor: e.actor, event: `${e.action} — ${e.detail}`,
          tone: /delet|hid/i.test(e.action) ? 'red' as Tone
            : /creat|note|review/i.test(e.action) ? 'green' as Tone : 'blue' as Tone,
        }))} />
      ) : (
        <p className="text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
          Nothing yet. Every create, edit, status move, note and delete on {ctx.def.label} is logged
          here with who did it and when — saved on this device for {ctx.orgName ?? 'this organisation'}.
        </p>)}
    </InfoCard>
  )
}

/* ------------------------------------------------------------ form dialogue */

function FieldInput({ field, value, error, onChange }: {
  field: ExpansionField; value: string; error?: string; onChange: (v: string) => void
}) {
  const wide = field.type === 'textarea'
  const options = field.options ?? []
  const selectOptions = value && options.length && !options.includes(value)
    ? [value, ...options] : options
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="mb-1.5 block text-sm font-bold">
        {field.label}{field.required && <span style={{ color: '#dc2626' }}> *</span>}
      </span>
      {field.type === 'textarea' ? (
        <textarea className="input" rows={4} value={value} placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)} aria-label={field.label}
          aria-invalid={!!error} />
      ) : field.type === 'select' && selectOptions.length ? (
        <select className="input" value={value} onChange={(e) => onChange(e.target.value)}
          aria-label={field.label} aria-invalid={!!error}>
          <option value="">Select…</option>
          {selectOptions.map((o) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}
        </select>
      ) : (
        <input className="input" value={value} placeholder={field.placeholder}
          type={field.type === 'select' ? 'text' : field.type}
          min={field.type === 'number' ? 0 : undefined}
          step={field.type === 'number' ? 'any' : undefined}
          onChange={(e) => onChange(e.target.value)} aria-label={field.label}
          aria-invalid={!!error} />
      )}
      {field.help && !error && (
        <span className="mt-1 block text-[12px] leading-relaxed" style={{ color: 'var(--muted)' }}>{field.help}</span>)}
      {error && <span className="mt-1 block text-[13px] font-bold" style={{ color: '#dc2626' }} role="alert">{error}</span>}
    </label>
  )
}

function RecordFormDialogue({ ctx, open, row, onClose }: {
  ctx: Ctx; open: boolean; row: Row | null; onClose: () => void
}) {
  const fields = ctx.expansion.fields
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {}
    fields.forEach((f) => {
      const v = row?.[f.key] ?? ((f.key === 'title' || f.key === 'name' || f.key === 'display_name') && row
        ? rowTitle(row) : '')
      init[f.key] = v == null ? '' : String(v)
    })
    init.__stage = (row && stageOf(ctx, row)) || ctx.expansion.workflow[0] || ''
    return init
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const liveSave = ctx.liveActive && !!ctx.expansion.liveInsertFields?.length
  const save = async () => {
    const errs = validateValues(fields, values)
    setErrors(errs)
    if (Object.keys(errs).length) { ctx.toast('error', 'Fix the highlighted fields first.'); return }
    setSaving(true)
    const ok = row ? await ctx.editRecord(row, values) : await ctx.createRecord(values)
    setSaving(false)
    if (ok) onClose()
  }
  return (
    <Dialogue open={open} size="large" onClose={onClose}
      title={row ? `Edit ${rowTitle(row)}` : ctx.expansion.createLabel}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn-primary" disabled={saving} onClick={() => void save()}>
          <Save size={16} /> {saving ? 'Saving…' : row ? 'Save changes' : ctx.expansion.createLabel}
        </button>
      </>}>
      <div className="space-y-4">
        <Banner tone={liveSave ? 'green' : 'amber'} icon={<Info size={17} />}>
          {liveSave
            ? 'This saves to live records in Supabase for your organisation.'
            : ctx.demo
              ? 'Demo mode — this saves on this device only and is labelled as demo/device data.'
              : 'Live records are not connected for creating here yet — this saves on this device and is labelled as such.'}
        </Banner>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <FieldInput key={f.key} field={f} value={values[f.key] ?? ''} error={errors[f.key]}
              onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))} />))}
          {ctx.expansion.workflow.length > 0 && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Workflow stage</span>
              <select className="input" value={values.__stage ?? ''}
                onChange={(e) => setValues((s) => ({ ...s, __stage: e.target.value }))}
                aria-label="Workflow stage">
                {ctx.expansion.workflow.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <span className="mt-1 block text-[12px]" style={{ color: 'var(--muted)' }}>
                {ctx.expansion.workflow.join(' → ')}
              </span>
            </label>)}
        </div>
      </div>
    </Dialogue>
  )
}

function PrintDialogue({ ctx, rows, open, onClose }: {
  ctx: Ctx; rows: Row[]; open: boolean; onClose: () => void
}) {
  const title = ctx.expansion.printTitle ?? `${ctx.def.label} summary`
  return (
    <Dialogue open={open} size="extra-large" onClose={onClose} title={title}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Close</button>
        <button type="button" className="btn-primary" onClick={() => window.print()}>
          <Printer size={16} /> Print
        </button>
      </>}>
      <div className="print-summary space-y-4">
        <div>
          <h3 className="text-xl font-black">{title}</h3>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
            {ctx.orgName ?? 'ForgeSync'} · {fmtDate(new Date().toISOString())} · {rows.length} records ·{' '}
            {ctx.liveActive ? 'Live records from Supabase' : ctx.demo ? 'DEMO DATA' : 'Demo preview data (labelled)'}
            {ctx.role === 'support_worker' ? ' · scoped to your assigned work' : ''}
          </p>
        </div>
        <StatGrid items={[
          { label: 'Records', value: rows.length },
          { label: 'Needs attention', value: rows.filter(isAttention).length },
          { label: 'Complete', value: rows.filter(isDone).length },
          { label: 'Active / open', value: rows.filter(isActive).length },
        ]} />
        {workflowCounts(ctx, rows).length > 0 && (
          <p className="text-sm">
            <b>Workflow:</b>{' '}
            {workflowCounts(ctx, rows).map(({ stage, count }) => `${stage}: ${count}`).join(' · ')}
          </p>)}
        <ul className="space-y-1.5 text-sm">
          {recommendations(ctx, rows).map((r, i) => <li key={i}>• {r.text}</li>)}
        </ul>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr style={{ color: 'var(--muted)' }}>
                {['Record', 'Status / stage', 'Detail', 'Key date'].map((h) => (
                  <th key={h} className="border-b px-3 py-2 text-[11px] font-extrabold uppercase tracking-wide"
                    style={{ borderColor: 'var(--border)' }}>{h}</th>))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 100).map((r) => (
                <tr key={rowId(r) || rowTitle(r)}>
                  <td className="border-b px-3 py-2 font-bold" style={{ borderColor: 'var(--border)' }}>{rowTitle(r)}</td>
                  <td className="border-b px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                    {[stageOf(ctx, r), str(r.status).replace(/_/g, ' ')].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="border-b px-3 py-2" style={{ borderColor: 'var(--border)' }}>{rowSubtitles(r, 1)[0] ?? '—'}</td>
                  <td className="whitespace-nowrap border-b px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                    {rowDate(r) ? fmtDate(rowDate(r)!.value) : '—'}
                  </td>
                </tr>))}
            </tbody>
          </table>
          {rows.length > 100 && (
            <p className="mt-2 text-[13px]" style={{ color: 'var(--muted)' }}>
              Showing first 100 of {rows.length} — export CSV for the full set.
            </p>)}
          {!rows.length && <p className="text-sm" style={{ color: 'var(--muted)' }}>{ctx.expansion.emptySub}</p>}
        </div>
      </div>
    </Dialogue>
  )
}

/* -------------------------------------------------------------- main entry */

export function GenericPage({ def, orgId, orgName, demo, liveCounts, role, effectiveUserId,
  effectiveUserName, assignedParticipantIds, readOnly, canCreate, onNavigate, toast }: {
  def: any; orgId?: string; orgName?: string; demo: boolean
  liveCounts?: Record<string, number>; role?: string; effectiveUserId?: string
  effectiveUserName?: string; assignedParticipantIds?: string[]; readOnly?: boolean
  canCreate?: boolean; onNavigate: (id: string) => void; toast: Toast
}) {
  const page: PageDefLike = {
    id: str(def?.id ?? 'page'), label: str(def?.label ?? def?.title ?? 'ForgeSync'),
    group: def?.group, icon: def?.icon, kind: str(def?.kind ?? 'list').toLowerCase(),
    hero: def?.hero, blurb: def?.blurb ?? def?.description, dataset: def?.dataset,
    features: Array.isArray(def?.features) ? def.features.map(str) : undefined,
    roles: Array.isArray(def?.roles) ? def.roles.map(str) : undefined,
    bespoke: def?.bespoke,
    related: Array.isArray(def?.related)
      ? def.related.filter((r: any) => r?.id).map((r: any) => ({ id: str(r.id), label: str(r.label ?? r.id) }))
      : undefined,
  }
  const expansion = useMemo(() => expansionFor(page),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page.id, page.dataset, page.kind])
  const kind = page.kind ?? 'list'
  const actor = effectiveUserName || (role ? role.replace(/_/g, ' ') : 'You')

  /* overlay state, keyed by organisation + page */
  const overlayKey = `${orgId ?? 'demo'}:${page.id}`
  const [overlayState, setOverlayState] = useState<{ key: string; overlay: PageOverlay }>(
    () => ({ key: overlayKey, overlay: loadOverlay(orgId, page.id) }))
  if (overlayState.key !== overlayKey)
    setOverlayState({ key: overlayKey, overlay: loadOverlay(orgId, page.id) })
  const overlay = overlayState.key === overlayKey ? overlayState.overlay : loadOverlay(orgId, page.id)
  const overlayRef = useRef(overlay)
  overlayRef.current = overlay

  const updateOverlay = (mutate: (o: PageOverlay) => void, activity?: { action: string; detail: string }) => {
    const next: PageOverlay = JSON.parse(JSON.stringify(overlayRef.current))
    next.created ??= []; next.edits ??= {}; next.deleted ??= []
    next.notes ??= {}; next.settings ??= {}; next.checklist ??= {}
    mutate(next)
    if (activity) {
      const log = (next.settings.__activity ?? []) as ActivityEntry[]
      log.unshift({
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        at: new Date().toISOString(), actor, action: activity.action, detail: activity.detail,
      })
      next.settings.__activity = log.slice(0, 200)
    }
    overlayRef.current = next
    saveOverlay(orgId, page.id, next)
    setOverlayState({ key: overlayKey, overlay: next })
  }

  /* live rows from Supabase where the expansion maps a table */
  const [liveNonce, setLiveNonce] = useState(0)
  const [live, setLive] = useState<{ key: string; status: 'idle' | 'loading' | 'live' | 'empty' | 'error'; rows: Row[]; error?: string }>(
    { key: '', status: 'idle', rows: [] })
  const liveKey = `${orgId ?? ''}:${expansion.liveTable ?? ''}:${page.id}:${liveNonce}`
  const wantLive = !demo && !!orgId && !!expansion.liveTable
  useEffect(() => {
    if (!wantLive) return
    let cancelled = false
    setLive({ key: liveKey, status: 'loading', rows: [] })
    fetchLiveRows(expansion.liveTable!, orgId!)
      .then(({ rows: fetched, error }) => {
        if (cancelled) return
        if (error) setLive({ key: liveKey, status: 'error', rows: [], error })
        else if (fetched.length) setLive({ key: liveKey, status: 'live', rows: fetched })
        else setLive({ key: liveKey, status: 'empty', rows: [],
          error: `No live records yet in “${expansion.liveTable}” for this organisation.` })
      })
      .catch((e) => {
        if (!cancelled) setLive({ key: liveKey, status: 'error', rows: [],
          error: e instanceof Error ? e.message : 'Live records could not be loaded.' })
      })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantLive, liveKey])
  const liveCurrent = live.key === liveKey ? live : { status: wantLive ? 'loading' as const : 'idle' as const, rows: [] as Row[], error: undefined as string | undefined }
  const liveActive = liveCurrent.status === 'live' || liveCurrent.status === 'empty' // empty live table: first create must still save live (0022 depth tables)
  const liveLoading = wantLive && liveCurrent.status === 'loading'

  /* form / print dialogue state */
  const [formState, setFormState] = useState<{ open: boolean; row: Row | null; nonce: number }>(
    { open: false, row: null, nonce: 0 })
  const [printState, setPrintState] = useState<{ open: boolean; rows: Row[] }>({ open: false, rows: [] })
  const [viewState, setViewState] = useState<{ key: string; view: string }>({ key: overlayKey, view: '' })
  const viewOverride = viewState.key === overlayKey ? viewState.view : ''

  const partialCtx: Partial<Ctx> = {
    def: page, orgId, orgName, demo, liveCounts, role, effectiveUserId,
    effectiveUserName, assignedParticipantIds, readOnly, canCreate,
  }
  const info = datasetInfo(page.dataset, orgId, partialCtx)
  const needsRows = !['settings', 'form', 'hub', 'dashboard'].includes(kind)
  const usingPreview = needsRows && !info.rows.length && role !== 'support_worker' && !liveActive
  const ensureId = (r: Row, i: number): Row =>
    r.id != null && r.id !== '' ? r : { ...r, id: `row-${norm(rowTitle(r)) || 'record'}-${i}` }
  const baseRaw: Row[] = liveActive
    ? scopeRowsForSupport(page.dataset, liveCurrent.rows, partialCtx)
    : info.rows.length ? info.rows
    : (needsRows || kind === 'hub') && role !== 'support_worker' ? featureRows(page)
    : info.rows
  const applied = applyOverlay(baseRaw.map(ensureId), overlay)
  const rows: Row[] = role === 'support_worker'
    ? scopeRowsForSupport(page.dataset,
        applied.filter((r) => !r._created_by || str(r._created_by) === str(effectiveUserId ?? '')),
        partialCtx)
    : applied
  const createdRows = overlay.created.filter((r) =>
    !overlay.deleted.includes(rowId(r)) &&
    (role !== 'support_worker' || str(r._created_by ?? '') === str(effectiveUserId ?? '')))

  // Support workers create their own frontline records (leave, notes,
  // incident reports, tasks, maintenance jobs) even though org-wide
  // canCreate is coordinator+. Never participants/workers/organisations.
  const SW_CREATE_PAGES = ['LeaveRequests', 'ShiftNotes', 'WorkerIncidents', 'TaskManagement', 'Maintenance']
  // Organisations are created ONLY in Organisation Management — never from a
  // generic page (Organisation Selector, Employers, hub/admin pages, …).
  const canCreateHere = !readOnly && !workerForbiddenDataset(partialCtx) &&
    page.dataset !== 'organisations' && expansion.canCreate !== false &&
    (!!canCreate || (role === 'support_worker' && SW_CREATE_PAGES.includes(page.id)))
  const canEditRow = (r: Row) => !readOnly &&
    (!!canCreate || (!!effectiveUserId && str(r._created_by ?? '') === effectiveUserId))
  // Support workers advance only their own created records (and their
  // tasks) — not medication charts, goals or other people's records.
  const canAdvanceRow = (r: Row) => !readOnly && !workerForbiddenDataset(partialCtx) &&
    (role !== 'support_worker' || page.id === 'TaskManagement' ||
      (!!effectiveUserId && str(r._created_by ?? '') === effectiveUserId))

  /* value building shared by create/edit */
  const buildValues = (values: Record<string, string>) => {
    const out: Record<string, any> = {}
    expansion.fields.forEach((f) => {
      const v = (values[f.key] ?? '').trim()
      if (!v) return
      out[f.key] = f.type === 'number' ? Number(v) : v
    })
    return out
  }
  const titleFrom = (values: Record<string, string>, built: Record<string, any>) =>
    str(built[expansion.liveTitleField ?? ''] ?? built.title ?? built.name ?? built.display_name ??
      values[expansion.fields[0]?.key ?? ''] ?? page.label)
  const statusField = expansion.liveStatusField ?? 'status'
  const statusOptions = expansion.fields.find((f) => f.key === statusField || f.key === 'status')?.options
  const stagePatch = (stage: string): Record<string, any> => {
    const patch: Record<string, any> = { workflow_stage: stage }
    if (statusOptions?.includes(stage)) patch[statusField] = stage
    return patch
  }
  const applyRowPatch = (o: PageOverlay, r: Row, patch: Record<string, any>) => {
    const id = rowId(r)
    const created = o.created.find((c) => rowId(c) === id)
    if (created) Object.assign(created, patch, { updated_at: new Date().toISOString() })
    else o.edits[id] = { ...(o.edits[id] ?? {}), ...patch }
  }
  const livePatchFor = async (r: Row, patch: Record<string, any>): Promise<boolean | null> => {
    if (!liveActive || !expansion.liveTable || isCreatedRow(ctxRef.current, r)) return null
    const allowed = expansion.liveInsertFields
    const clean: Record<string, any> = {}
    Object.entries(patch).forEach(([k, v]) => {
      if (k === 'workflow_stage' || k.startsWith('_') ||
          ['updated_at', 'reviewed_at', 'reviewed_by'].includes(k)) return
      if (allowed ? (allowed.includes(k) || k === statusField) : (k in r || k === statusField))
        clean[k] = v
    })
    if (!Object.keys(clean).length) return null
    const { error } = await updateLiveRow(expansion.liveTable, rowId(r), clean, orgId)
    if (error) { toast('error', `Live update failed (${error}) — change saved on this device only.`); return false }
    setLive((l) => ({ ...l, rows: l.rows.map((x) => rowId(x) === rowId(r) ? { ...x, ...clean } : x) }))
    return true
  }
  const guardMutation = (): boolean => {
    if (readOnly) { toast('error', 'Read-only preview — changes are disabled.'); return false }
    return true
  }

  const createRecord = async (values: Record<string, string>): Promise<boolean> => {
    if (!guardMutation()) return false
    if (workerForbiddenDataset(partialCtx)) {
      toast('error', 'Support workers cannot create participants, workers or organisations.'); return false
    }
    const built = buildValues(values)
    const stage = values.__stage || expansion.workflow[0] || ''
    const title = titleFrom(values, built)
    if (liveActive && expansion.liveTable && expansion.liveInsertFields?.length) {
      const insert: Record<string, any> = {}
      expansion.liveInsertFields.forEach((k) => { if (built[k] !== undefined) insert[k] = built[k] })
      if (statusOptions && insert[statusField] !== undefined && !statusOptions.includes(String(insert[statusField]))) delete insert[statusField]
      if (expansion.liveTitleField) insert[expansion.liveTitleField] = built[expansion.liveTitleField] ?? title
      if (expansion.liveTable !== 'organisations') insert.organisation_id = orgId
      if (stage && expansion.liveInsertFields.includes(statusField) && insert[statusField] === undefined &&
          (statusOptions?.includes(stage)))
        insert[statusField] = stage
      const { row: inserted, error } = await insertLiveRow(expansion.liveTable, insert, orgId)
      if (!error) {
        const liveRow = inserted ?? { ...insert, id: `live-${Date.now()}` }
        setLive((l) => ({ ...l, rows: [liveRow, ...l.rows] }))
        updateOverlay(() => {}, { action: 'Created (live)', detail: `${title} added to ${page.label}` })
        toast('success', `${title} created. Saved to live records in Supabase.`)
        return true
      }
      toast('error', `Live save failed (${error}) — saved on this device only.`)
    }
    const row: Row = {
      ...built,
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: built.title ?? title,
      status: built.status ?? built[statusField] ?? stage ?? 'open',
      ...(stage ? { workflow_stage: stage } : {}),
      description: built.description ?? built.notes ?? built.summary ??
        `Created in ${page.label} by ${actor}.`,
      organisation_id: orgId,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      _overlay: true, _created_by: effectiveUserId, _created_by_name: actor,
    }
    if (built.name && !built.title) row.title = built.name
    updateOverlay((o) => { o.created = [row, ...o.created] },
      { action: 'Created', detail: `${title} added to ${page.label}` })
    toast('success', `${title} created. ${savedMsg(ctxRef.current)}`)
    return true
  }

  const editRecord = async (r: Row, values: Record<string, string>): Promise<boolean> => {
    if (!guardMutation()) return false
    const built = buildValues(values)
    const stage = values.__stage || ''
    const patch: Record<string, any> = { ...built, updated_at: new Date().toISOString() }
    if (stage) Object.assign(patch, stagePatch(stage))
    if (!patch.title && !patch.name && !patch.display_name) patch.title = titleFrom(values, built)
    const liveResult = await livePatchFor(r, patch)
    updateOverlay((o) => applyRowPatch(o, r, patch),
      { action: 'Edited', detail: `${rowTitle(r)} updated in ${page.label}` })
    if (liveResult !== false)
      toast('success', `${rowTitle(r)} updated. ${savedMsg(ctxRef.current, liveResult === true)}`)
    return true
  }

  const advanceRecord = async (r: Row, to?: string): Promise<void> => {
    if (!guardMutation()) return
    const wf = expansion.workflow ?? []
    const target = to ?? nextStage(ctxRef.current, r)
    if (!target) { toast('success', `${rowTitle(r)} is already at the final stage.`); return }
    const current = stageOf(ctxRef.current, r) ?? str(r.status ?? '')
    if (norm(target) === norm(current)) return
    const patch = wf.includes(target) ? stagePatch(target) : { [statusField]: target, status: target }
    const liveResult = await livePatchFor(r, patch)
    updateOverlay((o) => applyRowPatch(o, r, patch),
      { action: 'Status moved', detail: `${rowTitle(r)} → ${target}` })
    if (liveResult !== false)
      toast('success', `${rowTitle(r)} moved to ${target}. ${savedMsg(ctxRef.current, liveResult === true)}`)
  }

  const deleteRecord = (r: Row) => {
    if (!guardMutation()) return
    const liveRow = liveActive && !isCreatedRow(ctxRef.current, r)
    updateOverlay((o) => {
      o.created = o.created.filter((c) => rowId(c) !== rowId(r))
      if (!o.deleted.includes(rowId(r))) o.deleted = [...o.deleted, rowId(r)]
    }, { action: liveRow ? 'Hidden on device' : 'Deleted', detail: `${rowTitle(r)} removed from ${page.label}` })
    toast('success', liveRow
      ? `${rowTitle(r)} hidden on this device — the live record was not deleted from Supabase. Restore it from Activity below.`
      : `${rowTitle(r)} deleted from this page. ${savedMsg(ctxRef.current)} Restore it from Activity below.`)
  }

  const markReviewed = (r: Row) => {
    if (!guardMutation()) return
    updateOverlay((o) => applyRowPatch(o, r,
      { reviewed_at: new Date().toISOString(), reviewed_by: actor }),
      { action: 'Marked reviewed', detail: `${rowTitle(r)} reviewed by ${actor}` })
    toast('success', `${rowTitle(r)} marked reviewed. ${savedMsg(ctxRef.current)}`)
  }

  const bulkAdvance = async (list: Row[]) => {
    if (!guardMutation() || !list.length) return
    const movable = list.filter((r) => canAdvanceRow(r) && nextStage(ctxRef.current, r))
    if (!movable.length) { toast('error', 'Selected records are already at their final stage.'); return }
    let liveOk = 0
    for (const r of movable) {
      const target = nextStage(ctxRef.current, r)!
      const patch = stagePatch(target)
      if (await livePatchFor(r, patch) === true) liveOk += 1
      updateOverlay((o) => applyRowPatch(o, r, patch))
    }
    updateOverlay(() => {}, { action: 'Bulk status move',
      detail: `${movable.length} records advanced in ${page.label}` })
    toast('success', `Advanced ${movable.length} record${movable.length === 1 ? '' : 's'}. ` +
      (liveOk ? `${liveOk} saved live; the rest saved on this device.` : savedMsg(ctxRef.current)))
  }
  const bulkDelete = (list: Row[]) => {
    if (!guardMutation() || !list.length) return
    const allowed = list.filter(canEditRow)
    if (!allowed.length) { toast('error', 'You cannot delete the selected records.'); return }
    updateOverlay((o) => {
      const ids = new Set(allowed.map(rowId))
      o.created = o.created.filter((c) => !ids.has(rowId(c)))
      o.deleted = [...new Set([...o.deleted, ...ids])]
    }, { action: liveActive ? 'Bulk hidden on device' : 'Bulk deleted',
      detail: `${allowed.length} records removed from ${page.label}` })
    toast('success', liveActive
      ? `${allowed.length} records hidden on this device — live records stay in Supabase.`
      : `${allowed.length} records deleted from this page. ${savedMsg(ctxRef.current)}`)
  }
  const bulkReviewed = (list: Row[]) => {
    if (!guardMutation() || !list.length) return
    updateOverlay((o) => list.forEach((r) => applyRowPatch(o, r,
      { reviewed_at: new Date().toISOString(), reviewed_by: actor })),
      { action: 'Bulk reviewed', detail: `${list.length} records marked reviewed` })
    toast('success', `${list.length} records marked reviewed. ${savedMsg(ctxRef.current)}`)
  }

  const ctx: Ctx = {
    def: page, orgId, orgName, demo, liveCounts, role, effectiveUserId,
    effectiveUserName, assignedParticipantIds, readOnly, canCreate, onNavigate, toast,
    expansion, overlay, actor, liveActive, liveLoading, previewRows: usingPreview,
    liveError: liveCurrent.error, canCreateHere, allRows: rows, createdRows,
    openCreate: () => {
      if (readOnly) { toast('error', 'Read-only preview — creating is disabled.'); return }
      if (!canCreateHere) {
        toast('error', workerForbiddenDataset(partialCtx)
          ? 'Support workers cannot create participants, workers or organisations.'
          : role === 'support_worker'
            ? 'Support workers create leave requests, shift notes, incident reports, tasks and maintenance jobs — ask your coordinator for anything else here.'
            : 'Your role cannot create records here.'); return
      }
      setFormState((s) => ({ open: true, row: null, nonce: s.nonce + 1 }))
    },
    openEdit: (r) => setFormState((s) => ({ open: true, row: r, nonce: s.nonce + 1 })),
    openPrint: (printRows) => setPrintState({ open: true, rows: printRows ?? rows }),
    retryLive: () => setLiveNonce((n) => n + 1),
    createRecord, editRecord, advanceRecord, deleteRecord, markReviewed,
    bulkAdvance, bulkDelete, bulkReviewed,
    addNote: (r, body, attachment) => {
      if (!guardMutation()) return
      const noteBody = [body, attachment
        ? `[Attachment: ${attachment.name} (${fmtBytes(attachment.size)}, ${attachment.type || 'unknown type'}) — metadata only, file not uploaded]`
        : ''].filter(Boolean).join('\n')
      updateOverlay((o) => {
        const id = rowId(r)
        o.notes[id] = [...(o.notes[id] ?? []),
          { at: new Date().toISOString(), by: actor, body: noteBody }]
        if (attachment) {
          const all = (o.settings.__attachments ?? {}) as Record<string, AttachmentMeta[]>
          all[id] = [...(all[id] ?? []), attachment]
          o.settings.__attachments = all
        }
      }, { action: 'Note added', detail: `Note on ${rowTitle(r)}${attachment ? ` with attachment ${attachment.name}` : ''}` })
      toast('success', `Note added to ${rowTitle(r)}. Saved on this device only.`)
    },
    addChatMessage: (threadId, body) => {
      if (!guardMutation()) return
      updateOverlay((o) => {
        const key = `chat:${threadId}`
        o.notes[key] = [...(o.notes[key] ?? []),
          { at: new Date().toISOString(), by: actor, body }]
      }, { action: 'Message saved', detail: `Message drafted in ${page.label} (not sent)` })
    },
    setSetting: (key, value) => { if (!readOnly) updateOverlay((o) => { o.settings[key] = value }) },
    setSettings: (patch) => { if (!readOnly) updateOverlay((o) => Object.assign(o.settings, patch)) },
    clearSettings: (keys) => {
      if (!readOnly) updateOverlay((o) => keys.forEach((k) => { delete o.settings[k] }))
    },
    toggleChecklist: (key, done) => {
      if (!readOnly) updateOverlay((o) => { o.checklist[key] = done })
    },
    restoreHidden: () => {
      if (!guardMutation()) return
      const count = overlayRef.current.deleted.length
      updateOverlay((o) => { o.deleted = [] },
        { action: 'Restored hidden', detail: `${count} hidden records restored in ${page.label}` })
      toast('success', `${count} hidden record${count === 1 ? '' : 's'} restored. ${savedMsg(ctxRef.current)}`)
    },
    canEditRow, canAdvanceRow,
  }
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx

  /* keyboard shortcuts: n new, / search, e export, Esc handled by dialogues */
  const shortcutRef = useRef<(e: KeyboardEvent) => void>(() => {})
  shortcutRef.current = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' || target.isContentEditable)) return
    if (document.querySelector('.dialogue-root')) return
    if (e.key === 'n' && canCreateHere) { e.preventDefault(); ctx.openCreate() }
    else if (e.key === '/') {
      const input = document.querySelector<HTMLInputElement>('[data-generic-search]')
      if (input) { e.preventDefault(); input.focus() }
    } else if (e.key === 'e' && role !== 'support_worker') {
      e.preventDefault(); exportRows(ctx, rows, 'all')
    } else if (e.key === 'p') {
      e.preventDefault(); ctx.openPrint()
    }
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => shortcutRef.current(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const effectiveKind = ['list', 'table', 'board', 'kanban'].includes(kind) && viewOverride
    ? viewOverride : kind
  let body: ReactNode
  switch (effectiveKind) {
    case 'board': case 'kanban': body = <BoardView ctx={ctx} rows={rows} />; break
    case 'chart': case 'charts': case 'report': case 'reports': case 'analytics':
      body = <ChartView ctx={ctx} rows={rows} />; break
    case 'dashboard': case 'home': case 'overview':
      body = <DashboardView ctx={ctx} rows={rows} />; break
    case 'hub': case 'landing': case 'directory': body = <HubView ctx={ctx} rows={rows} />; break
    case 'settings': case 'setting': case 'preferences':
      body = <SettingsView ctx={ctx} rows={rows} form={false} />; break
    case 'form': case 'intake': body = <SettingsView ctx={ctx} rows={rows} form />; break
    case 'centre': case 'center': case 'command': body = <CentreView ctx={ctx} rows={rows} />; break
    case 'chat': case 'messages': case 'ai': case 'assistant':
      body = <ChatView ctx={ctx} rows={rows} />; break
    case 'detail': case 'profile': case 'record': body = <DetailView ctx={ctx} rows={rows} />; break
    case 'table': body = <ListView ctx={ctx} rows={rows} table />; break
    case 'list': default: body = <ListView ctx={ctx} rows={rows} />; break
  }
  const showKpi = ['list', 'table', 'board', 'kanban', 'chart', 'charts', 'report', 'reports',
    'analytics', 'centre', 'center', 'command', 'detail', 'profile', 'record', 'chat',
    'messages', 'ai', 'assistant', 'hub', 'landing', 'directory'].includes(kind)
  const showRootInsights = ['list', 'table', 'board', 'kanban', 'hub', 'landing', 'directory',
    'settings', 'setting', 'preferences', 'form', 'intake'].includes(kind)
  const showToolbar = !['settings', 'setting', 'preferences', 'form', 'intake'].includes(kind)
  const viewToggleKinds = ['list', 'table', 'board', 'kanban'].includes(kind)
  const shortcutHints = (expansion.shortcuts?.length ? expansion.shortcuts : [])
    .filter((s) => (s.keys !== 'N' || canCreateHere) && (s.keys !== 'E' || role !== 'support_worker'))
    .map((s) => `${s.keys} ${s.action.toLowerCase()}`).join(' · ') || '/ search · Esc close'

  return (
    <div className="space-y-5">
      <style>{`@media print {
        .generic-no-print { display: none !important; }
        .widget-backdrop { display: none !important; }
        .dialogue-root { position: static !important; padding: 0 !important; }
        .dialogue-panel { position: static !important; width: 100% !important; max-height: none !important;
          box-shadow: none !important; border: none !important; }
        .dialogue-body { overflow: visible !important; }
        .dialogue-footer, .dialogue-header-actions { display: none !important; }
        ${printState.open ? `
        body * { visibility: hidden !important; }
        .print-summary, .print-summary * { visibility: visible !important; }
        .print-summary { position: absolute !important; top: 0; left: 0; width: 100%; }` : ''}
      }`}</style>
      <Hero ctx={ctx} rows={rows} greeting={kind === 'dashboard' || kind === 'home'} />
      <Banner tone="blue" icon={<Building2 size={17} />}>
        Organisation context: <strong>{orgName ?? 'No organisation selected'}</strong>
        {demo ? ' (demo data)' : ''} — records on this page belong to this organisation only.
        Switching organisation reloads every list; nothing carries across.
      </Banner>
      {liveLoading && (
        <div className="space-y-3">
          <Banner tone="blue" icon={<RefreshCw size={17} className="animate-spin" />}>
            Loading live records from Supabase{expansion.liveTable ? ` (“${expansion.liveTable}”)` : ''}…
            Labelled demo preview is shown until they arrive.
          </Banner>
          <SkeletonCards count={3} />
        </div>)}
      {!liveLoading && liveActive && (
        <Banner tone="green" icon={<CheckCircle2 size={17} />}>
          Live records from Supabase — {rows.length} record{rows.length === 1 ? '' : 's'} for{' '}
          {orgName ?? 'your organisation'}
          {role === 'support_worker' ? ', scoped to your assigned work' : ''}.
          Edits save live where fields map; notes, attachments and hide/delete save on this device only.
        </Banner>)}
      {!liveLoading && !demo && !liveActive && (
        <Banner tone="amber" icon={<Info size={17} />}>
          Demo detail preview — {liveCurrent.error
            ? `${liveCurrent.error} `
            : expansion.liveTable
              ? `live table “${expansion.liveTable}” has no records for this organisation yet. `
              : 'no live table is mapped for this page yet. '}
          The records below are sample data, not your organisation&rsquo;s live records; anything you
          create or change saves on this device and is labelled as such.
          {expansion.liveTable && (
            <button type="button" className="ml-2 font-extrabold underline" onClick={ctx.retryLive}>
              Retry live records
            </button>)}
        </Banner>)}
      {demo && (
        <Banner tone="amber" icon={<Info size={17} />}>
          Demo data — explore freely. Creates, edits, notes and checklist ticks save on this device
          only and are never presented as live records.
        </Banner>)}
      {usingPreview && !liveLoading && (
        <Banner tone="blue" icon={<Sparkles size={17} />}>
          Preview content — {page.dataset ? `the “${page.dataset}” dataset` : 'live records'} isn&rsquo;t
          connected yet, so this page shows what {page.label} will cover. Nothing here is a real record,
          but anything you create saves on this device.
        </Banner>)}
      {role === 'support_worker' && (
        <Banner tone="blue" icon={<Users size={17} />}>
          Support-worker view — only your assigned participants, your shifts and your own records are
          shown. No admin or organisation finance, and you cannot create participants, workers or organisations.
        </Banner>)}
      {readOnly && (
        <Banner tone="amber" icon={<Lock size={17} />}>
          Read-only preview — you can look, export and print, but nothing can be changed.
        </Banner>)}
      {showToolbar && (
        <div className="generic-no-print flex flex-wrap items-center gap-2">
          {canCreateHere && (
            <button className="btn-primary !py-2.5" onClick={ctx.openCreate} title="Shortcut: n">
              <Plus size={16} /> {expansion.createLabel}
            </button>)}
          {role !== 'support_worker' && (
            <button className="btn-ghost !py-2.5" onClick={() => exportRows(ctx, rows, 'all')}
              disabled={!rows.length}
              title={rows.length ? 'Shortcut: e' : 'Nothing to export yet — create or load a record first'}>
              <Download size={15} /> Export all CSV
            </button>)}
          <button className="btn-ghost !py-2.5" onClick={() => ctx.openPrint()}>
            <Printer size={15} /> Print summary
          </button>
          {viewToggleKinds && (
            <span className="ml-auto inline-flex gap-1" role="group" aria-label="View mode">
              {([['list', 'Cards', LayoutGrid], ['table', 'Table', Table2], ['board', 'Board', List]] as const)
                .map(([view, label, Icon]) => (
                  <button key={view} type="button" aria-pressed={effectiveKind === view}
                    className={`pill inline-flex items-center gap-1.5 ${effectiveKind === view ? 'pill-active' : ''}`}
                    onClick={() => setViewState({ key: overlayKey, view })}>
                    <Icon size={14} /> {label}
                  </button>))}
            </span>)}
          <span className="text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
            Shortcuts: {shortcutHints}
          </span>
        </div>)}
      {showKpi && <KpiStrip ctx={ctx} rows={rows} />}
      {showRootInsights && <InsightsPanel ctx={ctx} rows={rows} />}
      {body}
      <ActivityLog ctx={ctx} />
      {page.features?.length && !['hub', 'settings', 'form', 'chart'].includes(kind) ? (
        <InfoCard title={`What ${page.label} covers`} icon={Sparkles}>
          <p className="mb-3 text-[13px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            Capability map: records, workflow, notes, checklist, export and print on this page work
            now. Items without a live record source are roadmap/preview — the banners at the top say
            exactly what is live, demo or saved on this device.
          </p>
          <div className="flex flex-wrap gap-2">
            {page.features.map((f) => (
              <span key={f} className="badge !px-3 !py-1.5 !text-[13px]"
                style={{ background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
                <CheckCircle2 size={13} color="#16a34a" /> {f}
              </span>))}
          </div>
        </InfoCard>
      ) : null}
      <RecordFormDialogue key={formState.nonce} ctx={ctx} open={formState.open}
        row={formState.row ? freshRow(ctx, formState.row) : null}
        onClose={() => setFormState((s) => ({ ...s, open: false }))} />
      <PrintDialogue ctx={ctx} rows={printState.rows} open={printState.open}
        onClose={() => setPrintState((s) => ({ ...s, open: false }))} />
    </div>
  )
}

export default GenericPage
