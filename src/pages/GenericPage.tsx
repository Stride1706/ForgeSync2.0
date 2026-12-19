/**
 * GenericPage — rich renderer for every registry page that isn't bespoke.
 * Defensive by design: ecosystem exports are read via `as any` lookups and
 * every field access tolerates naming variance, so a dataset landing with
 * slightly different fields still renders instead of crashing.
 * Demo rows are ALWAYS labelled as demo — never presented as live records.
 */
import { useMemo, useState, type ReactNode } from 'react'
import {
  AlertTriangle, ArrowRight, Bell, Calendar, CheckCircle2, ChevronRight, Clock,
  Download, FileText, Info, Lock, MessageSquare, Pin, Plus, RefreshCw, Save,
  Search, Send, Settings, ShieldCheck, Sparkles, Trash2, TrendingUp, Users, Zap,
} from 'lucide-react'
import * as eco from '../data/ecosystem'
import { downloadCSV } from '../lib/careEngine'
import * as mock from '../data/mock'
import { stripWorkerUnsafeFields } from '../lib/supportAccess'
import {
  Avatar, BarChart, Checklist, DetailRow, Donut, Drawer, EmptyState, HBars,
  InfoCard, ProgressBar, ProgressRing, StatGrid, Tabs, Timeline, money, pct,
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
type Ctx = {
  def: PageDefLike; orgId?: string; orgName?: string; demo: boolean
  liveCounts?: Record<string, number>; role?: string; effectiveUserId?: string
  effectiveUserName?: string; assignedParticipantIds?: string[]; readOnly?: boolean
  canCreate?: boolean; onNavigate: (id: string) => void; toast: Toast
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
function scopeRowsForSupport(key: string | undefined, rows: Row[], ctx?: Partial<Ctx>): Row[] {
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
    id: `preview-${i}`, title: f, status: i % 3 === 0 ? 'active' : i % 3 === 1 ? 'in progress' : 'available',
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
  const live = liveCounts?.[def.dataset ?? ''] ?? liveCounts?.[def.id]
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
    { label: live != null ? 'Live records' : 'Total records', value: String(live ?? rows.length),
      sub: live != null ? 'from your organisation' : ctx.orgName ? `for ${ctx.orgName}` : 'in this view' },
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
          {!demo && <span className="badge" style={{ background: 'rgba(255,255,255,.2)', color: '#fff' }}>Live organisation</span>}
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
            Live data where available · demo detail preview below is clearly labelled.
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

function Banner({ tone, icon, children }: { tone: 'amber' | 'blue'; icon: ReactNode; children: ReactNode }) {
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
  const [checks, setChecks] = useState<Record<string, boolean>>({})
  const progress = rowProgress(row)
  const timeline = Array.isArray(row.timeline) ? row.timeline : null
  const followUps = Array.isArray(row.follow_ups) ? row.follow_ups
    : Array.isArray(row.checklist) ? row.checklist : null
  const entries = Object.entries(row).filter(([k, v]) =>
    !SKIP_KEY.test(k) && k !== 'timeline' && k !== 'follow_ups' && k !== 'checklist' &&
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
            items={followUps.map((f: any, i: number) => ({
              id: str(f.id ?? i), label: str(f.label ?? f.title ?? `Follow-up ${i + 1}`),
              done: checks[str(f.id ?? i)] ?? !!f.done,
              meta: [f.owner, isDateVal(f.due_at) ? `due ${fmtDate(f.due_at)}` : ''].filter(Boolean).join(' · ') || undefined,
            }))}
            onToggle={(id, done) => {
              setChecks((c) => ({ ...c, [id]: done }))
              ctx.toast('success', done ? 'Follow-up marked done (preview — not saved to live records).'
                : 'Follow-up reopened (preview — not saved to live records).')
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

function RowDrawer({ row, ctx, onClose }: { row: Row | null; ctx: Ctx; onClose: () => void }) {
  const demoNote = ctx.demo ? 'Demo action — nothing was saved.' : 'Preview action — live editing lives in the core module.'
  return (
    <Drawer open={!!row} title={row ? rowTitle(row) : ''} onClose={onClose}
      footer={row ? (<>
        {ctx.def.related?.slice(0, 2).map((r) => (
          <button key={r.id} className="btn-ghost" onClick={() => { onClose(); ctx.onNavigate(r.id) }}>
            {r.label} <ArrowRight size={15} />
          </button>))}
        {ctx.role !== 'support_worker' && !ctx.readOnly && (<>
          <button className="btn-ghost" onClick={() => ctx.toast('success', `Export prepared for ${rowTitle(row)}. ${demoNote}`)}>
            <Download size={15} /> Export
          </button>
          <button className="btn-ghost" onClick={() => ctx.toast('success', `Note added to ${rowTitle(row)}. ${demoNote}`)}>
            <Plus size={15} /> Add note
          </button>
          <button className="btn-primary" onClick={() => { ctx.toast('success', `${rowTitle(row)} marked reviewed. ${demoNote}`); onClose() }}>
            <CheckCircle2 size={16} /> Mark reviewed
          </button>
        </>)}
        <button className="btn-primary" onClick={onClose}>Close</button>
      </>) : undefined}>
      {row && <DetailBody row={row} ctx={ctx} />}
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
  const rowKey = (r: Row, i: number) => str(r.id ?? `${rowTitle(r)}-${i}`)
  const toggleChecked = (key: string) => setChecked((c) => {
    const next = new Set(c); if (next.has(key)) next.delete(key); else next.add(key); return next
  })
  const statusOf = (r: Row) => str(r.status ?? r.severity ?? r.category ?? r.type ?? '')
  const filters = useMemo(() => {
    const vals = [...new Set(rows.map(statusOf).filter(Boolean))]
    return vals.length > 1 && vals.length <= 9 ? ['All', ...vals] : ['All']
  }, [rows])
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    let out = rows.filter((r) =>
      (filter === 'All' || statusOf(r) === filter) &&
      (!q || JSON.stringify(r).toLowerCase().includes(q)))
    out = [...out].sort((a, b) =>
      sort === 'az' ? rowTitle(a).localeCompare(rowTitle(b))
      : sort === 'recent' ? Date.parse(str(rowDate(b)?.value ?? 0)) - Date.parse(str(rowDate(a)?.value ?? 0))
      : Number(isAttention(b)) - Number(isAttention(a)) || rowTitle(a).localeCompare(rowTitle(b)))
    return out
  }, [rows, query, filter, sort])

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-extrabold">{heading ?? `${ctx.def.label} records`}</h2>
        <span className="badge" style={{ background: 'var(--surface-2)', color: 'var(--muted)', border: '1px solid var(--border)' }}>
          {visible.length} of {rows.length} shown
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
            <input className="input !w-56 !pl-9" placeholder={`Search ${ctx.def.label.toLowerCase()}…`}
              value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search records" />
          </label>
          <select className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort records">
            <option value="attention">Attention first</option>
            <option value="recent">Most recent</option>
            <option value="az">A to Z</option>
          </select>
          {ctx.canCreate && !ctx.readOnly && (
            <button className="btn-primary !py-2.5" onClick={() =>
              ctx.toast('success', ctx.demo
                ? `New ${ctx.def.label.toLowerCase()} record started — demo only, nothing saved.`
                : 'Create records in the live core module; this preview stays read-only.')}>
              <Plus size={16} /> New
            </button>)}
        </div>
      </div>
      {filters.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by status">
          {filters.map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)}
              className={`pill shrink-0 ${filter === f ? 'pill-active' : ''}`} aria-pressed={filter === f}>
              {f.replace(/_/g, ' ')}
              <span className="ml-1.5 opacity-75">{f === 'All' ? rows.length : rows.filter((r) => statusOf(r) === f).length}</span>
            </button>))}
        </div>
      )}
      {visible.length > 0 && ctx.role !== 'support_worker' && !ctx.readOnly && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Bulk actions">
          <button className="btn-ghost !py-2" onClick={() =>
            setChecked(new Set(visible.map((r, i) => rowKey(r, i))))}>Select visible ({visible.length})</button>
          <button className="btn-ghost !py-2" disabled={!checked.size} onClick={() => setChecked(new Set())}>Clear</button>
          <button className="btn-ghost !py-2" disabled={!checked.size} onClick={() => {
            const rowsOut = visible.filter((r, i) => checked.has(rowKey(r, i))).map((r) => ({
              Record: rowTitle(r), Status: statusOf(r) || '—',
              Detail: rowSubtitles(r, 1)[0] ?? '', Demo: ctx.demo ? 'DEMO DATA' : 'live preview',
            }))
            downloadCSV(`forgesync-${ctx.def.id}-selected.csv`, rowsOut)
            ctx.toast('success', `Exported ${rowsOut.length} selected records to CSV${ctx.demo ? ' (demo data labelled)' : ''}.`)
          }}>Export selected CSV{checked.size ? ` (${checked.size})` : ''}</button>
          {checked.size > 0 && <span className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>{checked.size} selected</span>}
        </div>
      )}
      {visible.length === 0 ? (
        <EmptyState title="No records match" sub="Try a different search or clear the status filter to see everything again."
          cta={{ label: 'Clear search & filters', onClick: () => { setQuery(''); setFilter('All') } }} />
      ) : table ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>
                {(ctx.role === 'support_worker' || ctx.readOnly ? ['Record', 'Status', 'Detail', 'Key date', 'Value / progress', ''] : ['Select', 'Record', 'Status', 'Detail', 'Key date', 'Value / progress', '']).map((h) => (
                  <th key={h} className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide">{h}</th>))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r, i) => {
                const p = rowProgress(r); const m = rowMoney(r); const d = rowDate(r)
                return (
                  <tr key={str(r.id ?? i)} className="cursor-pointer border-t transition hover:bg-[var(--surface-2)]"
                    style={{ borderColor: 'var(--border)' }} onClick={() => setSelected(r)}>
                    {ctx.role !== 'support_worker' && !ctx.readOnly && (
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" className="h-5 w-5" checked={checked.has(rowKey(r, i))}
                          onChange={() => toggleChecked(rowKey(r, i))}
                          aria-label={`Select ${rowTitle(r)}`} />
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
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((r, i) => <RowCard key={str(r.id ?? i)} row={r} onOpen={() => setSelected(r)} />)}
        </div>
      )}
      <RowDrawer row={selected} ctx={ctx} onClose={() => setSelected(null)} />
    </section>
  )
}

/* ------------------------------------------------------------------ board */

function BoardView({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const [selected, setSelected] = useState<Row | null>(null)
  const [moved, setMoved] = useState<Record<string, string>>({})
  const colOf = (r: Row) => moved[str(r.id)] ?? str(r.status ?? r.priority ?? r.category ?? 'Open')
  const columns = useMemo(() => {
    const order = ['todo', 'open', 'pending', 'scheduled', 'in progress', 'in_progress', 'in review',
      'confirmed', 'approved', 'done', 'closed', 'completed']
    const vals = [...new Set(rows.map(colOf))]
    return vals.sort((a, b) => {
      const ia = order.indexOf(a.toLowerCase()); const ib = order.indexOf(b.toLowerCase())
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, moved])
  const move = (r: Row) => {
    const i = columns.indexOf(colOf(r))
    const next = columns[Math.min(i + 1, columns.length - 1)]
    if (!next || next === colOf(r)) { ctx.toast('success', `${rowTitle(r)} is already in the final column.`); return }
    setMoved((m) => ({ ...m, [str(r.id)]: next }))
    ctx.toast('success', `${rowTitle(r)} moved to ${next.replace(/_/g, ' ')} (preview — not saved to live records).`)
  }
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-extrabold">{ctx.def.label} board</h2>
        <span className="text-sm" style={{ color: 'var(--muted)' }}>Tap a card for detail, or move it along the workflow.</span>
        <button className="btn-primary ml-auto !py-2.5" onClick={() =>
          ctx.toast('success', ctx.demo ? 'New card started — demo only, nothing saved.' : 'Create cards in the live core module.')}>
          <Plus size={16} /> New card
        </button>
      </div>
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
                {cards.map((r, i) => {
                  const p = rowProgress(r); const d = rowDate(r)
                  return (
                    <article key={str(r.id ?? i)} className="card p-4">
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
                      <button type="button" className="btn-ghost mt-3 w-full !py-2 text-[13px]" onClick={() => move(r)}>
                        Move along <ArrowRight size={14} />
                      </button>
                    </article>)
                })}
                {!cards.length && <p className="px-1 py-4 text-center text-[13px]" style={{ color: 'var(--muted)' }}>Nothing here — nice and clear.</p>}
              </div>
            </div>)
        })}
      </div>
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
    ...(ctx.def.features ?? []).slice(0, 3),
  ].filter(Boolean)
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
            {ctx.demo ? 'Demo records only — connect live data for real reporting.' : 'Demo detail preview — live reporting lives in the core modules.'}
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
          <button className="btn-ghost mt-4" onClick={() =>
            ctx.toast('success', `Report export prepared for ${ctx.def.label}. ${ctx.demo ? 'Demo only — nothing saved.' : 'Preview only.'}`)}>
            <Download size={15} /> Export report
          </button>
        </InfoCard>
      </div>
    </section>
  )
}

/* -------------------------------------------------------------- dashboard */

function computeAlerts(ctx: Ctx): { title: string; sub: string; tone: Tone; page?: string }[] {
  const out: { title: string; sub: string; tone: Tone; page?: string }[] = []
  datasetRows('credentials', ctx.orgId, ctx).filter(isAttention).slice(0, 3).forEach((r) =>
    out.push({ title: `${str(r.type ?? 'Credential')} ${str(r.status)}`, tone: 'red', page: 'CredentialExpiryCentre',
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
  const kpis = [
    { label: 'Participants', value: live('participants', participants.length),
      sub: `${participants.filter(isActive).length} active` },
    { label: 'Team members', value: live('workers', workers.length),
      sub: `${workers.filter((w) => /leave/i.test(str(w.status))).length} on leave` },
    { label: 'Shifts rostered', value: live('shifts', shifts.length),
      sub: `${shifts.filter((s) => /cover/i.test(str(s.status))).length} need cover` },
    { label: 'Open incidents', value: live('incidents', incidents.filter((i) => !isDone(i)).length),
      sub: `${incidents.filter((i) => /high|critical/i.test(str(i.severity))).length} high severity` },
  ]
  const quick = ctx.def.related?.length ? ctx.def.related.slice(0, 6) : [
    { id: 'Rostering', label: 'Roster & shifts' }, { id: 'Participants', label: 'Participants' },
    { id: 'Incidents', label: 'Incidents' }, { id: 'TaskManagement', label: 'Tasks' },
    { id: 'Messages', label: 'Messages' }, { id: 'Reports', label: 'Reports' },
  ]
  const shiftSegments = countBy(shifts, (r) => str(r.status).replace(/_/g, ' '))
    .map(([label, value], i) => ({ label, value, color: CHART_COLOURS[i % CHART_COLOURS.length] }))
  return (
    <section className="space-y-4">
      <StatGrid items={kpis} />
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
          ) : <p className="text-sm" style={{ color: 'var(--muted)' }}>All clear — nothing expiring, overdue or unfilled right now.</p>}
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
            {!announcements.length && <p className="text-sm" style={{ color: 'var(--muted)' }}>No announcements yet.</p>}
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
  const [done, setDone] = useState<Record<string, boolean>>({})
  return (
    <section className="space-y-4">
      {ctx.def.related?.length ? (
        <div>
          <h2 className="mb-3 text-lg font-extrabold">In this area</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ctx.def.related.map((r, i) => (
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
                <Badge value={i % 3 === 0 ? 'active' : 'available'} />
              </div>
              <h3 className="mt-3 font-extrabold leading-snug">{f}</h3>
              <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                Part of {ctx.def.label} for {ctx.orgName ?? 'your organisation'} — set up, track and review it here.</p>
              <ProgressBar value={60 + ((i * 11) % 40)} label="Setup" showLabel height={7} />
              <button className="btn-ghost mt-4 !py-2.5" onClick={() =>
                ctx.toast('success', `${f} — ${ctx.demo ? 'demo preview, nothing saved.' : 'opens in the live module where available.'}`)}>
                Explore <ArrowRight size={15} /></button>
            </article>))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <InfoCard title="Getting started checklist" icon={CheckCircle2}>
          <Checklist
            items={features.slice(0, 6).map((f, i) => ({
              id: `hub-${i}`, label: `Review ${f.toLowerCase()}`, done: !!done[`hub-${i}`],
              meta: i === 0 ? 'start here' : undefined,
            }))}
            onToggle={(id, d) => setDone((s) => ({ ...s, [id]: d }))} />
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

function Toggle({ label, sub, value, onChange }: {
  label: string; sub?: string; value: boolean; onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold">{label}</div>
        {sub && <div className="text-[13px] leading-relaxed" style={{ color: 'var(--muted)' }}>{sub}</div>}
      </div>
      <button type="button" role="switch" aria-checked={value} aria-label={label}
        onClick={() => onChange(!value)}
        className="relative h-7 w-12 shrink-0 rounded-full transition"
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
  const [toggles, setToggles] = useState<Record<string, boolean>>(() =>
    Object.fromEntries([...sections.flatMap((s) => [`${s}-a`, `${s}-b`]),
      ...CONSENTS.map(([c]) => [`consent-${c}`])].map((k, i) => [k, i % 3 !== 2])))
  const [fields, setFields] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState<Row[]>([])
  const set = (k: string, v: boolean) => setToggles((t) => ({ ...t, [k]: v }))
  const isSecurity = /security|oauth|privacy|consent|data|access|account/i
    .test(`${ctx.def.id} ${ctx.def.label} ${ctx.def.hero ?? ''}`)
  const saveNote = ctx.demo
    ? 'Settings saved in this demo preview — nothing was written to a live account.'
    : 'Saved in this preview. Live settings persist in the core module once connected.'
  return (
    <section className="space-y-4">
      {form && (
        <InfoCard title={`New ${ctx.def.label.toLowerCase()} entry`} icon={FileText}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Title / name</span>
              <input className="input" placeholder="e.g. Community access — Tuesday"
                value={fields.title ?? ''} onChange={(e) => setFields({ ...fields, title: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Category</span>
              <select className="input" value={fields.category ?? 'General'}
                onChange={(e) => setFields({ ...fields, category: e.target.value })}>
                {['General', 'Participant support', 'Roster', 'Compliance', 'Finance', 'Quality'].map((c) =>
                  <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Date</span>
              <input type="date" className="input" value={fields.date ?? ''}
                onChange={(e) => setFields({ ...fields, date: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Priority</span>
              <select className="input" value={fields.priority ?? 'Medium'}
                onChange={(e) => setFields({ ...fields, priority: e.target.value })}>
                {['Low', 'Medium', 'High', 'Urgent'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-sm font-bold">Notes</span>
              <textarea className="input" rows={3} placeholder="Anything the team should know…"
                value={fields.notes ?? ''} onChange={(e) => setFields({ ...fields, notes: e.target.value })} />
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => {
              if (!fields.title?.trim()) { ctx.toast('error', 'Add a title or name first.'); return }
              setSubmitted((s) => [{ id: `local-${Date.now()}`, title: fields.title, status: 'pending',
                category: fields.category ?? 'General', priority: (fields.priority ?? 'Medium').toLowerCase(),
                description: fields.notes || 'Submitted from this preview form.',
                created_at: new Date().toISOString() }, ...s])
              setFields({})
              ctx.toast('success', `Entry added below. ${saveNote}`)
            }}><Send size={15} /> Submit entry</button>
            <button className="btn-ghost" onClick={() => setFields({})}><RefreshCw size={15} /> Clear</button>
          </div>
          {submitted.length > 0 && (
            <div className="mt-5"><ListView ctx={ctx} rows={submitted} heading="Just submitted (preview)" /></div>)}
        </InfoCard>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {sections.map((s, i) => (
          <InfoCard key={s} title={s} icon={i === 0 ? Settings : ShieldCheck}>
            <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
              <Toggle label={`Enable ${s.toLowerCase()}`}
                sub={`Turn ${s.toLowerCase()} on for ${ctx.orgName ?? 'your organisation'}.`}
                value={!!toggles[`${s}-a`]} onChange={(v) => set(`${s}-a`, v)} />
              <Toggle label="Notify coordinators of changes"
                sub="Coordinators get an in-app notification whenever this changes."
                value={!!toggles[`${s}-b`]} onChange={(v) => set(`${s}-b`, v)} />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Applies to</span>
                <select className="input" value={fields[`${s}-scope`] ?? 'All staff'}
                  onChange={(e) => setFields({ ...fields, [`${s}-scope`]: e.target.value })}>
                  {['All staff', 'Coordinators only', 'Support workers', 'Admins only'].map((c) =>
                    <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Reminder lead time</span>
                <select className="input" value={fields[`${s}-lead`] ?? '7 days'}
                  onChange={(e) => setFields({ ...fields, [`${s}-lead`]: e.target.value })}>
                  {['Same day', '3 days', '7 days', '14 days', '30 days'].map((c) =>
                    <option key={c}>{c}</option>)}
                </select>
              </label>
            </div>
          </InfoCard>))}
        {isSecurity && (
          <InfoCard title="Privacy & consent" icon={Lock}>
            <p className="mb-1 text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
              You control what ForgeSync shares and processes. Changes apply straight away in this preview;
              live consent is recorded with a timestamp and who changed it.
            </p>
            <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {CONSENTS.map(([label, sub]) => (
                <Toggle key={label} label={label} sub={sub}
                  value={!!toggles[`consent-${label}`]} onChange={(v) => set(`consent-${label}`, v)} />))}
            </div>
            <div className="mt-3 rounded-2xl p-4 text-sm" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div className="font-extrabold">Connected sign-in</div>
              <p className="mt-1 leading-relaxed" style={{ color: 'var(--muted)' }}>
                Google / Microsoft sign-in (OAuth) can be linked from your account page. ForgeSync never
                stores your password, and you can disconnect a provider at any time.
              </p>
              <button className="btn-ghost mt-3 !py-2.5" onClick={() =>
                ctx.toast('success', `Provider linking opens from account security. ${ctx.demo ? 'Demo only.' : ''}`)}>
                <ShieldCheck size={15} /> Manage connected sign-in</button>
            </div>
          </InfoCard>
        )}
      </div>
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <span className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>
          {Object.values(toggles).filter(Boolean).length} options on · changes apply to this preview until saved live.
        </span>
        <span className="ml-auto flex gap-2">
          <button className="btn-ghost" onClick={() => ctx.toast('success', 'Changes reset to the last saved preview state.')}>
            <RefreshCw size={15} /> Reset</button>
          <button className="btn-primary" onClick={() => ctx.toast('success', saveNote)}>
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
            <button className="btn-ghost" onClick={() =>
              ctx.toast('success', `Full export prepared. ${ctx.demo ? 'Demo only — no file was created.' : 'Preview only.'}`)}>
              <Download size={15} /> Export all data</button>
            <button className="btn-ghost" style={{ color: '#b91c1c', borderColor: '#fecaca' }}
              onClick={() => ctx.toast('error', 'Blocked in preview — destructive actions only run in the live app with confirmation.')}>
              <Trash2 size={15} /> Delete / revoke access</button>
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
      <div className="grid gap-4 lg:grid-cols-3">
        <InfoCard title="Alerts" icon={Bell} className="lg:col-span-1">
          {alerts.length ? (
            <ul className="space-y-2">
              {alerts.slice(0, 5).map((a, i) => {
                const [bg, fg] = toneSoft(a.tone)
                return (
                  <li key={i} className="rounded-2xl px-3.5 py-3" style={{ background: bg, color: fg }}>
                    <div className="font-bold leading-snug">{a.title}</div>
                    <div className="text-[13px] opacity-85">{a.sub}</div>
                  </li>)
              })}
            </ul>
          ) : <p className="text-sm" style={{ color: 'var(--muted)' }}>All clear right now.</p>}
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
    body: `Hi — I can summarise ${ctx.def.label.toLowerCase()}, flag what's overdue and draft follow-ups. ` +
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
        AI answers are a starting point — always review before acting, especially for participant safety or compliance.
      </p>
    </div>
  )
}

function ChatView({ ctx, rows }: { ctx: Ctx; rows: Row[] }) {
  const initial = useMemo(() => threadsFrom(rows), [rows])
  const [threads, setThreads] = useState(initial)
  const [activeId, setActiveId] = useState(initial[0]?.id ?? '')
  const [mode, setMode] = useState<'messages' | 'ai'>(rows.length ? 'messages' : 'ai')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  if (!rows.length) return <AiPane ctx={ctx} rows={rows} />
  const active = threads.find((t) => t.id === activeId) ?? threads[0]
  const visibleThreads = threads.filter((t) => t.name.toLowerCase().includes(query.toLowerCase()))
  const send = () => {
    const body = draft.trim()
    if (!body || !active) return
    setThreads((ts) => ts.map((t) => t.id === active.id
      ? { ...t, messages: [...t.messages, { from: 'You', body, at: new Date().toISOString(), mine: true }] } : t))
    setDraft('')
    ctx.toast('success', ctx.demo ? 'Message added — demo only, not sent to anyone.'
      : 'Message added in preview — live sending happens in the core Messages module.')
  }
  return (
    <section className="space-y-4">
      <Tabs ariaLabel="Chat mode" active={mode} onChange={(id) => setMode(id as 'messages' | 'ai')}
        tabs={[{ id: 'messages', label: 'Messages', badge: threads.length },
               { id: 'ai', label: 'Ask ForgeSync AI' }]} />
      {mode === 'ai' ? <AiPane ctx={ctx} rows={rows} /> : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="card p-3">
            <label className="relative block">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
              <input className="input !pl-9" placeholder="Search conversations…" value={query}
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
                <li className="px-3 py-6 text-center text-sm" style={{ color: 'var(--muted)' }}>No conversations match.</li>)}
            </ul>
          </div>
          <div className="card flex min-h-[420px] flex-col p-5">
            {active ? (<>
              <div className="mb-4 flex items-center gap-3 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                <Avatar name={active.name} size={40} />
                <div>
                  <div className="font-extrabold">{active.name}</div>
                  <div className="text-[13px]" style={{ color: 'var(--muted)' }}>
                    {active.sub ? `${active.sub.replace(/_/g, ' ')} · ` : ''}{ctx.demo ? 'Demo conversation' : 'Preview conversation'}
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
              <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); send() }}>
                <input className="input flex-1" placeholder={`Message ${active.name}…`} value={draft}
                  onChange={(e) => setDraft(e.target.value)} aria-label="Message text" />
                <button type="submit" className="btn-primary"><Send size={16} /> Send</button>
              </form>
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
  const row = rows[Math.min(index, rows.length - 1)] ?? rows[0]
  const activity = datasetRows('activity', ctx.orgId, ctx)
  if (!row) return <EmptyState title="Nothing to show yet" sub="Records will appear here once they are added." />
  return (
    <section className="space-y-4">
      <Tabs ariaLabel="Detail tabs" active={tab} onChange={setTab}
        tabs={[{ id: 'overview', label: 'Overview' }, { id: 'activity', label: 'Activity' },
               { id: 'related', label: 'Related', badge: rows.length }]} />
      {tab === 'overview' && (
        <div className="card card-top p-5 sm:p-6"><DetailBody row={row} ctx={ctx} /></div>)}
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
          ) : <p className="text-sm" style={{ color: 'var(--muted)' }}>No activity recorded yet.</p>}
        </InfoCard>)}
      {tab === 'related' && (
        <div className="space-y-4">
          {ctx.def.related?.length ? (
            <div className="flex flex-wrap gap-2">
              {ctx.def.related.map((r) => (
                <button key={r.id} className="btn-ghost" onClick={() => ctx.onNavigate(r.id)}>
                  {r.label} <ArrowRight size={15} /></button>))}
            </div>) : null}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((r, i) => (
              <div key={str(r.id ?? i)} style={i === index ? { outline: '2px solid var(--primary)', borderRadius: 20 } : undefined}>
                <RowCard row={r} onOpen={() => { setIndex(i); setTab('overview') }} />
              </div>))}
          </div>
        </div>)}
    </section>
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
  const ctx: Ctx = { def: page, orgId, orgName, demo, liveCounts, role, effectiveUserId, effectiveUserName, assignedParticipantIds, readOnly, canCreate, onNavigate, toast }
  const info = datasetInfo(page.dataset, orgId, ctx)
  const kind = page.kind ?? 'list'
  const needsRows = !['settings', 'form', 'hub', 'dashboard'].includes(kind)
  const usingPreview = needsRows && !info.rows.length && role !== 'support_worker'
  const rows = info.rows.length ? info.rows : role === 'support_worker' ? info.rows : needsRows || kind === 'hub' ? featureRows(page) : info.rows

  let body: ReactNode
  switch (kind) {
    case 'board': case 'kanban': body = <BoardView ctx={ctx} rows={rows} />; break
    case 'chart': case 'charts': case 'report': case 'reports': case 'analytics':
      body = <ChartView ctx={ctx} rows={rows} />; break
    case 'dashboard': case 'home': case 'overview':
      body = <DashboardView ctx={ctx} rows={info.rows} />; break
    case 'hub': case 'landing': case 'directory': body = <HubView ctx={ctx} rows={rows} />; break
    case 'settings': case 'setting': case 'preferences':
      body = <SettingsView ctx={ctx} rows={info.rows} form={false} />; break
    case 'form': case 'intake': body = <SettingsView ctx={ctx} rows={info.rows} form />; break
    case 'centre': case 'center': case 'command': body = <CentreView ctx={ctx} rows={rows} />; break
    case 'chat': case 'messages': case 'ai': case 'assistant':
      body = <ChatView ctx={ctx} rows={info.rows} />; break
    case 'detail': case 'profile': case 'record': body = <DetailView ctx={ctx} rows={rows} />; break
    case 'table': body = <ListView ctx={ctx} rows={rows} table />; break
    case 'list': default: body = <ListView ctx={ctx} rows={rows} />; break
  }

  return (
    <div className="space-y-5">
      <Hero ctx={ctx} rows={rows} greeting={kind === 'dashboard' || kind === 'home'} />
      {!demo && info.rows.length > 0 && (
        <Banner tone="amber" icon={<Info size={17} />}>
          Demo detail preview — live records in core modules. The records below are sample data so you can
          see how {page.label} works; they are not your organisation&rsquo;s live records.
        </Banner>)}
      {usingPreview && (
        <Banner tone="blue" icon={<Sparkles size={17} />}>
          Preview content — {page.dataset ? `the “${page.dataset}” dataset` : 'live records'} isn&rsquo;t
          connected yet, so this page shows what {page.label} will cover. Nothing here is a real record.
        </Banner>)}
      {role === 'support_worker' && (
        <Banner tone="blue" icon={<Users size={17} />}>
          Support-worker view — only your assigned participants, your shifts and your own records are shown.
        </Banner>)}
      {body}
      {page.features?.length && !['hub', 'settings', 'form', 'chart'].includes(kind) ? (
        <InfoCard title={`What ${page.label} covers`} icon={Sparkles}>
          <div className="flex flex-wrap gap-2">
            {page.features.map((f) => (
              <span key={f} className="badge !px-3 !py-1.5 !text-[13px]"
                style={{ background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
                <CheckCircle2 size={13} color="#16a34a" /> {f}
              </span>))}
          </div>
        </InfoCard>
      ) : null}
    </div>
  )
}

export default GenericPage
