// ForgeSync "Add All" centres (19 Dec 2026): alerts, family portal, voice
// notes, uploads, calendar sync, MFA, printable plans/reports, audit trail,
// availability & swaps, mileage/expenses, onboarding wizard, and the creative
// per-organisation customisation studio. Owner-approved access, distinct
// role dashboards and strict tenancy are preserved: every local record is
// keyed by organisation id, live writes are organisation-scoped and RLS
// enforced (migration 0009), and demo data is always labelled.
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlarmClock, BadgeCheck, Bell, CalendarRange, Car, CheckCircle2, ClipboardList,
  Download, Eye, FileText, HeartHandshake, History, KeyRound, MapPin, Mic, MicOff,
  Palette, Printer, Receipt, RefreshCw, Save, ShieldCheck, Sparkles, Trash2,
  Upload, Users, Wallet, type LucideIcon,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  deriveAlerts, buildIcs, googleCalendarUrl, outlookCalendarUrl, downloadText,
  loadOrg, saveOrg, defaultCustomisation, money,
  MODULE_CATALOGUE, WIDGET_CATALOGUE, TERMINOLOGY_KEYS, PERMISSION_ACTIONS,
  CUSTOM_ROLES, type OrgCustomisation, type ShiftLike,
} from '../lib/addAll'
import { AppearancePanel, GroupIcon, OrgLogo } from '../components/appearance'
import { PoweredByForgeSync } from '../components/ForgeSyncLogo'
import {
  demoParticipants, demoWorkers, demoCredentials, demoGoals, demoRisks,
  demoDocuments, demoMessages, demoInvoices,
} from '../data/ecosystem'

type Toast = (kind: 'success' | 'error', text: string) => void
export interface AddCtx {
  demo: boolean; toast: Toast; orgId?: string; orgName?: string
  userId?: string; userName?: string; userEmail?: string; role?: string
  canWrite?: boolean; isAdmin?: boolean; go: (id: string) => void
  actualUserId?: string; actualUserName?: string; actualUserEmail?: string; actualRole?: string
  readOnly?: boolean; canWorkerWrite?: boolean; assignedParticipantIds?: string[]; personScope?: string
  shifts?: ShiftLike[]
  workers?: { id: string; name: string; role?: string; credentials?: string; hours?: number }[]
  participants?: { id: string; name: string; goal?: string; risk?: string; notes?: string | null }[]
  notifications?: { id: string; title: string; body: string | null; read_at: string | null; created_at: string }[]
  audit?: { id: string; actor?: string; actor_id?: string | null; action: string; entity: string | null; risk: string; created_at: string }[]
  incidents?: { id: string; title: string; severity: string; status: string; created_at: string }[]
  orgs?: { id: string; name: string }[]
  members?: { id: string; user_id?: string; name: string; email: string; role: string; status: string }[]
  appearance?: import('../lib/appearance').OrgAppearance
  appearanceGroups?: string[]
  onPreviewAppearance?: (a: import('../lib/appearance').OrgAppearance | null) => void
  onSaveAppearance?: (a: import('../lib/appearance').OrgAppearance, blob: Blob | null) => Promise<import('../lib/appearance').OrgAppearance>
  onPreviewAs?: (role: string, person?: string, personId?: string) => void
  onSwitchOrg?: (id: string) => void
  onSignOut?: () => void
}

const card = 'card card-top p-5'
const muted = { color: 'var(--muted)' } as const
const fmtDT = (iso: string) => new Date(iso).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const roleLabel = (r = '') => r.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function Head({ title, sub, ctx, badge }: { title: string; sub: string; ctx: AddCtx; badge?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-black">{title}</h1>
        <p className="text-sm mt-1 max-w-2xl" style={muted}>{sub}</p>
      </div>
      <span className="badge" style={ctx.demo
        ? { background: '#fef3c7', color: '#b45309' }
        : { background: '#dcfce7', color: '#15803d' }}>
        {badge ?? (ctx.demo ? 'DEMO DATA' : '● LIVE · YOUR ORGANISATION ONLY')}
      </span>
    </div>
  )
}
function Stat({ label, value, sub, icon: Icon }: { label: string; value: string | number; sub: string; icon: LucideIcon }) {
  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-[13px] font-semibold" style={muted}><Icon size={16} />{label}</div>
      <div className="text-3xl font-black mt-1">{value}</div>
      <div className="text-[13px]" style={muted}>{sub}</div>
    </div>
  )
}
function Pill({ text, tone }: { text: string; tone: 'red' | 'amber' | 'green' | 'blue' | 'slate' | 'purple' }) {
  const bg = { red: '#fee2e2', amber: '#fef3c7', green: '#dcfce7', blue: '#dbeafe', slate: '#e2e8f0', purple: '#ede9fe' }[tone]
  const fg = { red: '#b91c1c', amber: '#b45309', green: '#15803d', blue: '#1d4ed8', slate: '#475569', purple: '#6d28d9' }[tone]
  return <span className="badge" style={{ background: bg, color: fg }}>{text}</span>
}
const sevTone = (s: string) => (s === 'critical' || s === 'high' ? 'red' : s === 'medium' ? 'amber' : 'slate') as 'red' | 'amber' | 'slate'

/** Best-effort live insert; returns true if stored in Supabase. */
async function liveInsert(ctx: AddCtx, table: string, row: Record<string, unknown>): Promise<boolean> {
  if (ctx.demo || !supabase || !ctx.orgId) return false
  const { error } = await supabase.from(table).insert({ ...row, organisation_id: ctx.orgId })
  if (error) {
    if (/does not exist|schema cache|Could not find/i.test(error.message)) {
      ctx.toast('error', `Saved on this device only — live table needs migration 0009 applied (${table}).`)
    } else ctx.toast('error', error.message)
    return false
  }
  return true
}
const PERSON_AREAS = new Set(['alerts-dismissed', 'alert-prefs', 'progress-notes', 'documents',
  'availability', 'shift-swaps', 'expenses', 'family-updates', 'family-messages',
  'first-aid-assets', 'emergency-plans', 'after-incident-checklist', 'recovery-checklist',
  'kit-checklist'])
function useOrgState<T>(ctx: AddCtx, area: string, fallback: () => T) {
  const scopedArea = PERSON_AREAS.has(area) && ctx.personScope ? `${area}:${ctx.personScope}` : area
  const [value, setValue] = useState<T>(() => loadOrg(ctx.orgId, scopedArea, fallback()))
  useEffect(() => { setValue(loadOrg(ctx.orgId, scopedArea, fallback())) }, [ctx.orgId, scopedArea]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (v: T | ((p: T) => T)) => setValue((p) => {
    const next = typeof v === 'function' ? (v as (p: T) => T)(p) : v
    saveOrg(ctx.orgId, scopedArea, next)
    return next
  })
  return [value, set] as const
}
export { useOrgState }
function rosterOf(ctx: AddCtx): ShiftLike[] {
  return ctx.shifts ?? []
}
function participantsOf(ctx: AddCtx) {
  if (ctx.participants) return ctx.participants
  if (ctx.role === 'support_worker') return []
  return demoParticipants.filter((p) => !ctx.orgId || p.organisation_id === ctx.orgId)
    .map((p) => ({ id: p.id, name: p.display_name, goal: p.goal, risk: p.risk_level, notes: p.notes }))
}

// ── 1. Notifications & Alerts Centre ────────────────────────────────────────
export function AlertsCentrePage(ctx: AddCtx) {
  const shifts = rosterOf(ctx)
  const creds = ctx.demo
    ? demoCredentials.filter((c) => (!ctx.orgId || c.organisation_id === ctx.orgId) &&
        (ctx.role !== 'support_worker' || c.worker_id === ctx.userId))
    : []
  const alerts = useMemo(() => deriveAlerts(shifts, creds,
    (id) => demoWorkers.find((w) => w.id === id)?.name ?? ctx.workers?.find((w) => w.id === id)?.name ?? 'Worker'),
  [shifts, creds, ctx.workers])
  const [dismissed, setDismissed] = useOrgState<string[]>(ctx, 'alerts-dismissed', () => [])
  const [filter, setFilter] = useState('all')
  const [prefs, setPrefs] = useOrgState(ctx, 'alert-prefs', () => ({
    uncovered: true, credentials: true, incidents: true, quietFrom: '21:00', quietTo: '07:00', criticalBypass: true,
  }))
  const [pushState, setPushState] = useState<string>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  // Honest sender status from the Worker (never assumed): configured +
  // senderReady only when VAPID keys and Supabase env are set server-side.
  const [pushServer, setPushServer] = useState<{ configured: boolean; senderReady: boolean; publicKey: string | null } | null>(null)
  useEffect(() => {
    let live = true
    fetch('/api/push/status')
      .then((r) => r.json().catch(() => null))
      .then((d) => { if (live && d) setPushServer({ configured: !!d.configured, senderReady: !!d.senderReady, publicKey: d.publicKey ?? null }) })
      .catch(() => { if (live) setPushServer({ configured: false, senderReady: false, publicKey: null }) })
    return () => { live = false }
  }, [])
  const visible = alerts.filter((a) => ctx.role !== 'support_worker' || a.kind !== 'uncovered-shift')
    .filter((a) => !dismissed.includes(a.id))
    .filter((a) => filter === 'all' || a.kind === filter)
    .filter((a) => (a.kind === 'uncovered-shift' ? prefs.uncovered : a.kind === 'credential' ? prefs.credentials : true))

  async function enablePush() {
    if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
      ctx.toast('error', 'Web push is not supported in this browser. In-app alerts still work.')
      return
    }
    const perm = await Notification.requestPermission()
    setPushState(perm)
    if (perm !== 'granted') { ctx.toast('error', 'Notification permission was not granted.'); return }
    saveOrg(ctx.orgId, 'push-ready', { at: new Date().toISOString(), permission: perm })
    // Real subscription only when the Worker reports a ready sender and we
    // are live in an organisation; stored against user + organisation (RLS).
    const userId = ctx.actualUserId ?? ctx.userId
    if (pushServer?.senderReady && pushServer.publicKey && !ctx.demo && supabase && ctx.orgId && userId && !ctx.readOnly) {
      try {
        const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'))
        await navigator.serviceWorker.ready
        const key = pushServer.publicKey.replace(/-/g, '+').replace(/_/g, '/')
        const raw = atob(key + '='.repeat((4 - (key.length % 4)) % 4))
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: Uint8Array.from([...raw].map((c) => c.charCodeAt(0))) as BufferSource,
        })
        const json = sub.toJSON()
        const { error } = await supabase.from('push_subscriptions').upsert({
          user_id: userId, organisation_id: ctx.orgId, endpoint: sub.endpoint,
          keys: json.keys, user_agent: navigator.userAgent,
          last_seen_at: new Date().toISOString(), disabled_at: null, failure_count: 0,
        }, { onConflict: 'endpoint' })
        if (error) throw new Error(error.message)
        ctx.toast('success', 'Web push is on for this device and organisation. Notifications stay de-identified (no participant names).')
        return
      } catch (err) {
        ctx.toast('error', `Push subscription failed: ${err instanceof Error ? err.message : 'unknown error'}. In-app alerts still work.`)
        return
      }
    }
    ctx.toast('success', pushServer?.senderReady
      ? 'Browser permission granted. Sign in live in an organisation to store a push subscription — in-app alerts work now.'
      : 'Browser permission granted. Web push sending activates once VAPID keys are configured on the server — in-app alerts work now.')
  }

  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Notifications & Alerts Centre"
        sub={ctx.role === 'support_worker' ? 'Your assigned-shift reminders and your own credential expiries. Unassigned shifts and other workers are never shown.' : 'Uncovered shifts and expiring credentials surface here automatically, before they become incidents. In-app alerts are live now; web push is readiness-labelled until VAPID keys and a sender service are configured. Nothing is sent to anyone from this screen.'} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat icon={AlarmClock} label="Critical / high" value={visible.filter((a) => ['critical', 'high'].includes(a.severity)).length} sub="Act today" />
        <Stat icon={CalendarRange} label="Uncovered shifts" value={visible.filter((a) => a.kind === 'uncovered-shift').length} sub="Next 7 days" />
        <Stat icon={BadgeCheck} label="Credential alerts" value={visible.filter((a) => a.kind === 'credential').length} sub={ctx.demo ? 'Expired or ≤60 days' : 'Connect credentials (0004) for live dates'} />
        <Stat icon={Bell} label="Unread notifications" value={(ctx.notifications ?? []).filter((n) => !n.read_at).length} sub="In your inbox" />
      </div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Alert filter">
        {[['all', 'All alerts'], ['uncovered-shift', 'Uncovered shifts'], ['credential', 'Credentials']].map(([v, l]) => (
          <button key={v} role="tab" aria-selected={filter === v}
            className={`pill ${filter === v ? 'pill-active' : ''}`} onClick={() => setFilter(v)}>{l}</button>
        ))}
        {dismissed.length > 0 && (
          <button className="pill" disabled={ctx.readOnly} onClick={() => setDismissed([])}>Restore {dismissed.length} dismissed</button>
        )}
      </div>
      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-3">
          {visible.length ? visible.map((a) => (
            <div key={a.id} className={card}>
              <div className="flex flex-wrap items-center gap-2">
                <Pill text={a.severity.toUpperCase()} tone={sevTone(a.severity)} />
                <Pill text={a.kind.replace(/-/g, ' ')} tone="blue" />
                <span className="text-xs" style={muted}>{fmtDT(a.when)}</span>
              </div>
              <div className="font-extrabold mt-2">{a.title}</div>
              <p className="text-sm mt-1" style={muted}>{a.detail}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                <button className="btn-primary !py-2" onClick={() => ctx.go(ctx.role === 'support_worker' && a.kind === 'credential' ? 'WorkerCredentials' : a.targetPage)}>{a.actionLabel}</button>
                <button className="btn-ghost !py-2" disabled={ctx.readOnly} onClick={() => setDismissed((d) => [...d, a.id])}>Dismiss</button>
              </div>
            </div>
          )) : (
            <div className="card p-8 text-center" style={{ borderStyle: 'dashed' }}>
              <CheckCircle2 className="mx-auto" color="#16a34a" />
              <div className="font-extrabold mt-2">All clear</div>
              <p className="text-sm mt-1" style={muted}>No uncovered shifts or credential alerts match this filter for your organisation.</p>
            </div>
          )}
        </div>
        <div className="space-y-5">
          <div className={card}>
            <h2 className="font-extrabold">Alert preferences</h2>
            {([['uncovered', 'Uncovered shift alerts'], ['credentials', 'Credential expiry alerts'], ['incidents', 'Incident alerts'], ['criticalBypass', 'Critical alerts bypass quiet hours']] as const).map(([k, l]) => (
              <label key={k} className="flex items-center justify-between gap-3 py-2.5 border-b last:border-0 text-sm font-semibold" style={{ borderColor: 'var(--border)' }}>
                {l}
                <input type="checkbox" className="w-5 h-5" checked={prefs[k]}
                  onChange={(e) => setPrefs((p) => ({ ...p, [k]: e.target.checked }))} />
              </label>
            ))}
            <div className="grid grid-cols-2 gap-3 mt-3">
              <label className="text-[13px] font-bold">Quiet from
                <input type="time" className="input mt-1" value={prefs.quietFrom}
                  onChange={(e) => setPrefs((p) => ({ ...p, quietFrom: e.target.value }))} /></label>
              <label className="text-[13px] font-bold">Quiet to
                <input type="time" className="input mt-1" value={prefs.quietTo}
                  onChange={(e) => setPrefs((p) => ({ ...p, quietTo: e.target.value }))} /></label>
            </div>
            <p className="text-xs mt-3" style={muted}>Preferences save per organisation on this device; live sync uses notification_preferences (migration 0009).</p>
          </div>
          <div className={card}>
            <h2 className="font-extrabold">Web push readiness</h2>
            <div className="flex flex-wrap gap-2 mt-2">
              <Pill text={`Browser permission: ${pushState}`} tone={pushState === 'granted' ? 'green' : 'amber'} />
              <Pill text={pushServer === null ? 'Sender: checking…' : pushServer.senderReady ? 'Sender: ready' : 'Sender: not configured'} tone={pushServer?.senderReady ? 'green' : 'slate'} />
            </div>
            <p className="text-sm mt-2" style={muted}>
              {pushServer?.senderReady
                ? 'The server sender is ready (VAPID configured). Enabling notifications subscribes this device and stores the subscription against you and this organisation. Payloads are de-identified — no participant names on lock screens.'
                : 'ForgeSync is push-ready (service worker + subscription table in migration 0009). Sending needs VAPID keys on the server — deliberately not faked.'}
            </p>
            <button className="btn-ghost w-full mt-3" onClick={enablePush}><Bell size={16} /> Enable browser notifications</button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── 2. Family Portal ─────────────────────────────────────────────────────────
interface FamilyUpdate { id: string; participant: string; title: string; body: string; status: string; at: string; by: string }
interface FamilyMsg { id: string; participant: string; body: string; at: string; by: string }
export function FamilyPortalPage(ctx: AddCtx) {
  if (ctx.role === 'support_worker') {
    return (
      <div className="space-y-5">
        <Head ctx={ctx} title="Family Portal" sub="Family updates and messages are coordinator-managed." />
        <div className={card}>
          <div className="font-extrabold">Not part of the support-worker portal</div>
          <p className="text-sm mt-2" style={muted}>
            Use progress notes, handover and messages for your assigned participants. Family-private
            threads, invoices and coordinator approvals stay with coordinators and admins.
          </p>
          <button className="btn-primary mt-4" onClick={() => ctx.go('voice-notes')}>Open progress notes</button>
        </div>
      </div>
    )
  }
  const participants = participantsOf(ctx)
  const [pid, setPid] = useState('')
  const participant = participants.find((p) => p.id === pid) ?? participants[0]
  const upcoming = rosterOf(ctx)
    .filter((s) => !participant || s.participant === participant.name || (s as ShiftLike & { participant_id?: string }).participant_id === participant.id)
    .filter((s) => new Date(s.ends_at) >= new Date())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 6)
  const goals = ctx.demo ? demoGoals.filter((g) => g.participant_id === participant?.id) : []
  const invoices = ctx.demo ? demoInvoices.filter((i) => i.participant_id === participant?.id) : []
  const threads = ctx.demo ? demoMessages.filter((t) => t.participant_id === participant?.id) : []
  const [updates, setUpdates] = useOrgState<FamilyUpdate[]>(ctx, 'family-updates', () => ctx.demo ? [{
    id: 'fu-demo', participant: participants[0]?.name ?? 'Participant', title: 'Great week',
    body: 'Demo update — shared only after coordinator approval.', status: 'approved',
    at: new Date().toISOString(), by: 'Coordinator (demo)',
  }] : [])
  const [messages, setMessages] = useOrgState<FamilyMsg[]>(ctx, 'family-messages', () => [])
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [msg, setMsg] = useState('')
  const isFamily = ['family', 'participant'].includes(ctx.role ?? '')
  const mine = updates.filter((u) => u.participant === participant?.name)
    .filter((u) => !isFamily || u.status === 'approved')

  async function publish() {
    if (!participant || title.trim().length < 3 || body.trim().length < 5) {
      ctx.toast('error', 'Add a title and a short update first.'); return
    }
    const status = ctx.canWrite ? 'pending approval' : 'approved'
    const row: FamilyUpdate = { id: uid(), participant: participant.name, title: title.trim(), body: body.trim(), status, at: new Date().toISOString(), by: ctx.userName ?? 'You' }
    setUpdates((u) => [row, ...u]); setTitle(''); setBody('')
    const live = await liveInsert(ctx, 'family_updates', {
      participant_id: participant.id, author_id: ctx.userId, title: row.title, body: row.body,
      status: status === 'approved' ? 'approved' : 'pending',
    })
    ctx.toast('success', live ? 'Update saved live.' : `Update saved${ctx.demo ? ' (demo)' : ' on this device'} — ${status}. Families only see approved updates.`)
  }
  async function sendMessage() {
    if (!participant || msg.trim().length < 2) return
    const row: FamilyMsg = { id: uid(), participant: participant.name, body: msg.trim(), at: new Date().toISOString(), by: ctx.userName ?? 'You' }
    setMessages((m) => [row, ...m]); setMsg('')
    const live = await liveInsert(ctx, 'family_messages', { participant_id: participant.id, sender_id: ctx.userId, body: row.body })
    ctx.toast('success', live ? 'Message saved live.' : 'Message saved in the portal thread. No email or SMS was sent.')
  }

  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Family Portal"
        sub="What families see — and only what they are granted. Access is per participant with recorded consent (participant_access), updates need coordinator approval, and no other organisation’s data can appear here." />
      <div className={card}>
        <label className="text-[13px] font-bold">Participant
          <select className="input mt-1 sm:max-w-sm" value={participant?.id ?? ''} onChange={(e) => setPid(e.target.value)}>
            {participants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
        {participant && (
          <div className="flex flex-wrap gap-2 mt-3">
            <Pill text={isFamily ? 'Your granted view' : 'Staff preview of family view'} tone="purple" />
            {participant.goal && <Pill text={`Goal: ${participant.goal}`} tone="blue" />}
          </div>
        )}
      </div>
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <div className="space-y-5">
          <div className={card}>
            <h2 className="font-extrabold">Upcoming supports</h2>
            {upcoming.length ? upcoming.map((s) => (
              <div key={s.id} className="py-3 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <div className="font-bold text-sm">{fmtDT(s.starts_at)}</div>
                <div className="text-sm" style={muted}>{s.worker ?? 'Worker to be confirmed'}{s.location ? ` · ${s.location}` : ''} · {s.status}</div>
              </div>
            )) : <p className="text-sm mt-2" style={muted}>No upcoming supports on the roster for {participant?.name ?? 'this participant'}.</p>}
          </div>
          <div className={card}>
            <h2 className="font-extrabold">Goal progress</h2>
            {goals.length ? goals.map((g) => (
              <div key={g.id} className="py-2.5">
                <div className="flex justify-between text-sm font-semibold"><span>{g.title}</span><span>{g.progress_percent}%</span></div>
                <div className="h-2.5 rounded-full mt-1.5" style={{ background: 'var(--surface-2)' }}>
                  <div className="h-full rounded-full" style={{ width: `${g.progress_percent}%`, background: 'linear-gradient(90deg,var(--primary),var(--cyan))' }} />
                </div>
                <div className="text-xs mt-1" style={muted}>{g.status} · target {g.target_at}</div>
              </div>
            )) : <p className="text-sm mt-2" style={muted}>{ctx.demo ? 'No demo goals for this participant.' : 'Live goals appear from participant_goals (migration 0004).'}</p>}
            {invoices.length > 0 && (
              <>
                <h3 className="font-extrabold mt-4">Invoices</h3>
                {invoices.map((i) => (
                  <div key={i.id} className="flex justify-between text-sm py-2 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <span>{i.description}</span><span className="font-bold">{money(i.amount)} · {i.status}</span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
        <div className="space-y-5">
          <div className={card}>
            <h2 className="font-extrabold">Shared updates</h2>
            {mine.length ? mine.map((u) => (
              <div key={u.id} className="py-3 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <div className="flex flex-wrap gap-2 items-center"><span className="font-bold">{u.title}</span>
                  <Pill text={u.status} tone={u.status === 'approved' ? 'green' : 'amber'} /></div>
                <p className="text-sm mt-1">{u.body}</p>
                <div className="text-xs mt-1" style={muted}>{u.by} · {fmtDT(u.at)}</div>
                {ctx.canWrite && u.status !== 'approved' && (
                  <button className="btn-ghost !py-1.5 mt-2" onClick={() => setUpdates((list) => list.map((x) => x.id === u.id ? { ...x, status: 'approved' } : x))}>
                    Approve for family
                  </button>
                )}
              </div>
            )) : <p className="text-sm mt-2" style={muted}>No shared updates yet.</p>}
            {!isFamily && (
              <div className="space-y-3 mt-4">
                <input className="input" placeholder="Update title" value={title} onChange={(e) => setTitle(e.target.value)} />
                <textarea className="input" rows={3} placeholder="Plain-language update for family…" value={body} onChange={(e) => setBody(e.target.value)} />
                <button className="btn-primary w-full" onClick={publish}><HeartHandshake size={16} /> Share update (approval first)</button>
              </div>
            )}
          </div>
          <div className={card}>
            <h2 className="font-extrabold">Message the coordinator</h2>
            {threads.map((t) => (
              <div key={t.id} className="py-2 text-sm border-b" style={{ borderColor: 'var(--border)' }}>
                <span className="font-bold">{t.subject}</span>
                <span style={muted}> · {t.messages[t.messages.length - 1]?.body}</span>
              </div>
            ))}
            {messages.filter((m) => m.participant === participant?.name).map((m) => (
              <div key={m.id} className="py-2 text-sm border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <span className="font-bold">{m.by}:</span> {m.body}
                <span className="block text-xs" style={muted}>{fmtDT(m.at)}</span>
              </div>
            ))}
            <div className="flex gap-2 mt-3">
              <input className="input" placeholder="Write a message…" value={msg}
                onChange={(e) => setMsg(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') sendMessage() }} />
              <button className="btn-primary shrink-0" onClick={sendMessage}>Send</button>
            </div>
            <p className="text-xs mt-2" style={muted}>Portal messages stay in ForgeSync. No email or SMS is sent automatically.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── 3. Voice-to-note progress notes ─────────────────────────────────────────
interface ProgressNote { id: string; participant: string; body: string; source: string; at: string; by: string }
type SpeechRec = {
  lang: string; interimResults: boolean; continuous: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void; stop: () => void
}
export function VoiceNotesPage(ctx: AddCtx) {
  const participants = participantsOf(ctx)
  const [pid, setPid] = useState('')
  const participant = participants.find((p) => p.id === pid) ?? participants[0]
  const [draft, setDraft] = useState('')
  const [interim, setInterim] = useState('')
  const [listening, setListening] = useState(false)
  const [usedVoice, setUsedVoice] = useState(false)
  const recRef = useRef<SpeechRec | null>(null)
  const [notes, setNotes] = useOrgState<ProgressNote[]>(ctx, 'progress-notes', () => [])
  const supported = typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)

  function toggleListen() {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — notes cannot be dictated or saved as this person.'); return }
    if (listening) { recRef.current?.stop(); setListening(false); return }
    const Ctor = (window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec })
    const Rec = Ctor.SpeechRecognition ?? Ctor.webkitSpeechRecognition
    if (!Rec) { ctx.toast('error', 'Speech recognition is not available in this browser — type the note instead.'); return }
    const rec = new Rec()
    rec.lang = 'en-AU'; rec.interimResults = true; rec.continuous = true
    rec.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) {
          setUsedVoice(true)
          setDraft((d) => `${d}${d && !d.endsWith(' ') ? ' ' : ''}${r[0].transcript.trim()}`)
        } else live += r[0].transcript
      }
      setInterim(live)
    }
    rec.onerror = (e) => {
      setListening(false)
      ctx.toast('error', e.error === 'not-allowed'
        ? 'Microphone permission was blocked. Allow the mic, or type the note.'
        : `Voice input stopped (${e.error}). Your typed text is safe.`)
    }
    rec.onend = () => { setListening(false); setInterim('') }
    recRef.current = rec
    try { rec.start(); setListening(true) } catch { ctx.toast('error', 'Could not start voice input — type the note instead.') }
  }
  useEffect(() => () => { try { recRef.current?.stop() } catch { /* already stopped */ } }, [])

  async function save() {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — nothing was saved.'); return }
    if (!participant || draft.trim().length < 5) { ctx.toast('error', 'Write or dictate a note first.'); return }
    const row: ProgressNote = {
      id: uid(), participant: participant.name, body: draft.trim(),
      source: usedVoice ? 'voice' : 'manual', at: new Date().toISOString(), by: ctx.userName ?? 'You',
    }
    setNotes((n) => [row, ...n]); setDraft(''); setUsedVoice(false)
    const live = await liveInsert(ctx, 'progress_notes', {
      participant_id: participant.id, author_id: ctx.userId, body: row.body, source: row.source,
    })
    ctx.toast('success', live ? 'Progress note saved live.' : `Progress note saved${ctx.demo ? ' (demo)' : ' on this device'}.`)
  }

  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Voice-to-Note Progress Notes"
        sub="Dictate the shift note hands-free, review the transcript, then save. Audio is never uploaded by ForgeSync — the browser turns speech into text on the spot, and typing always works as the fallback." />
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <div className={card}>
          <label className="text-[13px] font-bold">Participant
            <select className="input mt-1" value={participant?.id ?? ''} onChange={(e) => setPid(e.target.value)}>
              {participants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <button className={listening ? 'btn-ghost' : 'btn-primary'} onClick={toggleListen}
              aria-pressed={listening} disabled={!supported || ctx.readOnly}>
              {listening ? <><MicOff size={17} /> Stop listening</> : <><Mic size={17} /> Dictate note</>}
            </button>
            {listening && <Pill text="● Listening — speak now" tone="red" />}
            {!supported && <Pill text="Voice not supported here — type instead" tone="amber" />}
          </div>
          {interim && <p className="text-sm mt-3 italic" style={muted}>Hearing: “{interim}”</p>}
          <textarea className="input mt-4" rows={7} value={draft} onChange={(e) => setDraft(e.target.value)}
            placeholder={'What we did:\nHow it went:\nHealth / mood:\nFollow-up:'} aria-label="Progress note text" />
          <div className="flex flex-wrap gap-2 mt-3">
            {['What we did: ', 'How it went: ', 'Health / mood: ', 'Follow-up: '].map((s) => (
              <button key={s} className="pill" onClick={() => setDraft((d) => `${d}${d && !d.endsWith('\n') ? '\n' : ''}${s}`)}>{s.trim()}</button>
            ))}
          </div>
          <button className="btn-primary w-full mt-4" disabled={ctx.readOnly} onClick={save}><Save size={16} /> {ctx.readOnly ? 'Read-only preview' : 'Save progress note'}</button>
          <p className="text-xs mt-2" style={muted}>Review before saving — voice transcripts can mishear names and medication words.</p>
        </div>
        <div className={card}>
          <h2 className="font-extrabold">Recent notes{participant ? ` — ${participant.name}` : ''}</h2>
          {notes.filter((n) => n.participant === participant?.name).length
            ? notes.filter((n) => n.participant === participant?.name).map((n) => (
              <div key={n.id} className="py-3 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <div className="flex gap-2 items-center"><Pill text={n.source} tone={n.source === 'voice' ? 'purple' : 'slate'} />
                  <span className="text-xs" style={muted}>{n.by} · {fmtDT(n.at)}</span></div>
                <p className="text-sm mt-1.5 whitespace-pre-wrap">{n.body}</p>
              </div>
            ))
            : <p className="text-sm mt-2" style={muted}>No notes saved on this device yet for this participant. Live notes load from progress_notes once migration 0009 is applied.</p>}
        </div>
      </div>
    </div>
  )
}

// ── 4. Photo & document uploads ─────────────────────────────────────────────
interface DocRow { id: string; title: string; category: string; participant: string; size: string; at: string; by: string; visibility: string; preview?: string }
export function UploadsPage(ctx: AddCtx) {
  const participants = participantsOf(ctx)
  const [pid, setPid] = useState('')
  const participant = participants.find((p) => p.id === pid) ?? participants[0]
  const [category, setCategory] = useState('Support plan')
  const [visibility, setVisibility] = useState('staff_only')
  const [drag, setDrag] = useState(false)
  const [docs, setDocs] = useOrgState<DocRow[]>(ctx, 'documents', () => ctx.demo
    ? demoDocuments.filter((d) => (!ctx.orgId || d.organisation_id === ctx.orgId) &&
        (ctx.role !== 'support_worker' || participants.some((p) => p.id === d.participant_id) ||
          /policy|procedure/i.test(d.category))).map((d) => ({
      id: d.id, title: d.title, category: d.category,
      participant: participants.find((p) => p.id === d.participant_id)?.name ?? 'Organisation',
      size: `${d.size_kb} KB`, at: d.updated_at, by: d.owner, visibility: 'staff_only',
    })) : [])
  const inputRef = useRef<HTMLInputElement>(null)

  async function handleFiles(files: FileList | File[]) {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — uploads are blocked.'); return }
    const list = Array.from(files)
    if (!list.length) return
    for (const file of list) {
      if (file.size > 25 * 1024 * 1024) { ctx.toast('error', `${file.name} is over 25 MB — skipped.`); continue }
      const preview = file.type.startsWith('image/') && file.size < 2 * 1024 * 1024
        ? await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(file) })
        : undefined
      const row: DocRow = {
        id: uid(), title: file.name, category, participant: participant?.name ?? 'Organisation',
        size: file.size > 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`,
        at: new Date().toISOString(), by: ctx.userName ?? 'You', visibility: ctx.role === 'support_worker' ? 'staff_only' : visibility, preview,
      }
      let stored = false
      if (!ctx.demo && supabase && ctx.orgId && participant) {
        const path = `${ctx.orgId}/${participant.id}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}`
        const up = await supabase.storage.from('participant-documents').upload(path, file, { upsert: false })
        if (!up.error) {
          stored = await liveInsert(ctx, 'documents', {
            participant_id: participant.id, uploaded_by: ctx.userId, title: file.name,
            category, storage_path: path, file_name: file.name, mime_type: file.type,
            size_bytes: file.size, visibility: ctx.role === 'support_worker' ? 'staff_only' : visibility,
          })
        } else if (/bucket|not found/i.test(up.error.message)) {
          ctx.toast('error', 'Storage bucket needs migration 0009 — file registered on this device only.')
        } else ctx.toast('error', up.error.message)
      }
      setDocs((d) => [{ ...row, preview: stored ? undefined : preview }, ...d])
      ctx.toast('success', stored
        ? `${file.name} uploaded to your organisation’s private storage.`
        : `${file.name} added${ctx.demo ? ' (demo — not uploaded anywhere)' : ' on this device'}.`)
    }
  }

  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Photos & Documents"
        sub="Participant photos, plans, assessments and consent forms in one permissioned vault. Live files go to the private participant-documents bucket, pathed by organisation/participant so tenants can never reach each other’s files." />
      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <div className={card}>
          <h2 className="font-extrabold">Upload</h2>
          <label className="block text-[13px] font-bold mt-3">Participant
            <select className="input mt-1" value={participant?.id ?? ''} onChange={(e) => setPid(e.target.value)}>
              {participants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <label className="text-[13px] font-bold">Category
              <select className="input mt-1" value={category} onChange={(e) => setCategory(e.target.value)}>
                {['Support plan', 'Risk assessment', 'Consent', 'Health', 'Report', 'Photo', 'Policy', 'Other'].map((c) => <option key={c}>{c}</option>)}
              </select></label>
            <label className="text-[13px] font-bold">Who can see it
              <select className="input mt-1" value={ctx.role === 'support_worker' ? 'staff_only' : visibility}
                disabled={ctx.role === 'support_worker'} onChange={(e) => setVisibility(e.target.value)}>
                <option value="staff_only">Staff only</option>
                {ctx.role !== 'support_worker' && <option value="family">Family (granted)</option>}
                {ctx.role !== 'support_worker' && <option value="shared">Shared (granted)</option>}
              </select></label>
          </div>
          <button type="button"
            className="w-full mt-4 rounded-2xl border-2 border-dashed p-6 text-center"
            style={{ borderColor: drag ? 'var(--primary)' : 'var(--border)', background: drag ? 'var(--surface-2)' : undefined }}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files) }}>
            <Upload className="mx-auto" color="#2563eb" />
            <span className="block font-bold mt-2">Drop photos or documents here</span>
            <span className="block text-sm" style={muted}>or tap to choose · max 25 MB each{ctx.demo ? ' · demo: nothing leaves this device' : ''}</span>
          </button>
          <input ref={inputRef} type="file" multiple className="hidden" aria-label="Choose files to upload"
            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
            onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = '' }} />
        </div>
        <div className="lg:col-span-2 grid sm:grid-cols-2 gap-4">
          {docs.length ? docs.map((d) => (
            <div key={d.id} className={card}>
              {d.preview
                ? <img src={d.preview} alt={d.title} className="w-full h-36 object-cover rounded-xl mb-3" />
                : <span className="inline-flex rounded-2xl p-3" style={{ background: '#dbeafe' }}><FileText size={22} color="#1d4ed8" /></span>}
              <div className="font-extrabold mt-2 break-words">{d.title}</div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                <Pill text={d.category} tone="blue" /><Pill text={d.visibility} tone="slate" /><Pill text={d.size} tone="slate" />
              </div>
              <div className="text-[13px] mt-2" style={muted}>{d.participant} · {d.by} · {fmtDT(d.at)}</div>
              {(ctx.role !== 'support_worker' || d.by === ctx.userName) && !ctx.readOnly && (
                <button className="btn-ghost !py-1.5 mt-3" onClick={() => setDocs((list) => list.filter((x) => x.id !== d.id))}>
                  <Trash2 size={14} /> Remove from list
                </button>)}
            </div>
          )) : (
            <div className="card p-8 text-center sm:col-span-2" style={{ borderStyle: 'dashed' }}>
              <div className="font-extrabold">No documents yet</div>
              <p className="text-sm mt-1" style={muted}>Upload the first support plan, consent form or photo for your organisation.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── 5. Calendar sync export ─────────────────────────────────────────────────
export function CalendarSyncPage(ctx: AddCtx) {
  const shifts = rosterOf(ctx).filter((s) => new Date(s.ends_at) >= new Date(Date.now() - 86400_000))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const [scope, setScope] = useState<'mine' | 'org'>(ctx.role === 'support_worker' ? 'mine' : 'org')
  const mine = shifts.filter((s) => s.worker_id === ctx.userId || s.worker === ctx.userName)
  const chosen = ctx.role === 'support_worker' ? mine : scope === 'mine' && mine.length ? mine : shifts
  const orgName = ctx.orgName ?? 'ForgeSync'
  const [feedUrl, setFeedUrl] = useState('')
  const [feedBusy, setFeedBusy] = useState(false)
  async function mintFeed() {
    if (ctx.demo || !supabase || !ctx.orgId) {
      ctx.toast('error', 'Sign in live in an organisation to mint a private calendar feed.')
      return
    }
    setFeedBusy(true)
    try {
      const { data } = await supabase.auth.getSession()
      const res = await fetch('/api/calendar/token', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(data.session?.access_token ? { authorization: `Bearer ${data.session.access_token}` } : {}),
        },
        body: JSON.stringify({ organisation_id: ctx.orgId, scope: 'my_shifts' }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.feedPath) throw new Error(body?.error || `Feed request failed (${res.status})`)
      setFeedUrl(`${window.location.origin}${body.feedPath}`)
      ctx.toast('success', 'Private calendar feed created. Subscribe to the URL below — shift titles stay de-identified.')
    } catch (err) {
      ctx.toast('error', err instanceof Error ? err.message : 'Could not create the calendar feed.')
    } finally { setFeedBusy(false) }
  }
  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Calendar Sync"
        sub="Take the roster to Google Calendar, Outlook or Apple Calendar. Export is one-way and participant details stay minimal — names and times only, never notes or health information." />
      <div className={card}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-2" role="tablist" aria-label="Calendar scope">
            {ctx.role !== 'support_worker' && <button role="tab" aria-selected={scope === 'org'} className={`pill ${scope === 'org' ? 'pill-active' : ''}`} onClick={() => setScope('org')}>Whole organisation ({shifts.length})</button>}
            <button role="tab" aria-selected={scope === 'mine'} className={`pill ${scope === 'mine' ? 'pill-active' : ''}`} onClick={() => setScope('mine')}>My shifts ({mine.length})</button>
          </div>
          <button className="btn-primary ml-auto" disabled={!chosen.length}
            onClick={() => { downloadText(`forgesync-${ctx.role === 'support_worker' ? 'mine' : scope}-roster.ics`, buildIcs(chosen, orgName), 'text/calendar'); ctx.toast('success', `Downloaded ${chosen.length} shifts as .ics — import it into any calendar app.`) }}>
            <Download size={16} /> Download .ics ({chosen.length} shifts)
          </button>
        </div>
        <p className="text-sm mt-3" style={muted}>
          The .ics download is one-way; event IDs are stable, so re-imports update rather than duplicate.
          For a live feed that updates itself, mint your private feed URL below (de-identified shift titles,
          expires in 90 days, revocable). It needs CALENDAR_FEED_SECRET on the server — if it is not set,
          minting says so honestly instead of faking a feed.
        </p>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <button className="btn-ghost" disabled={feedBusy || ctx.readOnly} onClick={mintFeed}>
            <CalendarRange size={16} /> {feedBusy ? 'Creating feed…' : 'Create my private calendar feed'}
          </button>
          {feedUrl && (
            <>
              <input className="input flex-1 min-w-[240px]" readOnly value={feedUrl} aria-label="Private calendar feed URL" onFocus={(e) => e.target.select()} />
              <button className="btn-ghost" onClick={() => { navigator.clipboard?.writeText(feedUrl); ctx.toast('success', 'Feed URL copied. Treat it like a password.') }}>Copy URL</button>
            </>
          )}
        </div>
      </div>
      <div className="card p-2 sm:p-3">
        {chosen.slice(0, 20).map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 p-3.5 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
            <span className="rounded-2xl p-2.5 shrink-0" style={{ background: '#dbeafe' }}><CalendarRange size={18} color="#1d4ed8" /></span>
            <div className="flex-1 min-w-[200px]">
              <div className="font-bold text-sm">{s.participant ?? 'Participant'} · {fmtDT(s.starts_at)}</div>
              <div className="text-[13px]" style={muted}>{s.worker ?? 'Cover needed'}{s.location ? ` · ${s.location}` : ''} · {s.status}</div>
            </div>
            <a className="btn-ghost !py-2" href={googleCalendarUrl(s)} target="_blank" rel="noreferrer">Google</a>
            <a className="btn-ghost !py-2" href={outlookCalendarUrl(s)} target="_blank" rel="noreferrer">Outlook</a>
          </div>
        ))}
        {!chosen.length && <p className="p-5 text-sm" style={muted}>No upcoming shifts to export for this organisation.</p>}
      </div>
    </div>
  )
}

// ── 6. Account, security & two-factor (MFA) ─────────────────────────────────
export function SecurityCentrePage(ctx: AddCtx) {
  const [factors, setFactors] = useState<{ id: string; status: string; type: string }[]>([])
  const [aal, setAal] = useState('')
  const [enrol, setEnrol] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [checked, setChecked] = useState(false)

  const refresh = async () => {
    if (ctx.demo || !supabase) { setChecked(true); return }
    const { data } = await supabase.auth.mfa.listFactors()
    setFactors((data?.all ?? []).map((f) => ({ id: f.id, status: f.status, type: f.factor_type })))
    const { data: a } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    setAal(a?.currentLevel ?? '')
    setChecked(true)
  }
  useEffect(() => { refresh() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function startEnrol() {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — MFA cannot be changed as this person.'); return }
    if (!supabase) return
    setBusy(true)
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'ForgeSync authenticator' })
    setBusy(false)
    if (error) { ctx.toast('error', error.message); return }
    setEnrol({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
  }
  async function verify() {
    if (!supabase || !enrol) return
    setBusy(true)
    const ch = await supabase.auth.mfa.challenge({ factorId: enrol.id })
    if (ch.error) { setBusy(false); ctx.toast('error', ch.error.message); return }
    const v = await supabase.auth.mfa.verify({ factorId: enrol.id, challengeId: ch.data.id, code: code.trim() })
    setBusy(false)
    if (v.error) { ctx.toast('error', v.error.message); return }
    setEnrol(null); setCode(''); refresh()
    ctx.toast('success', 'Two-factor authentication is on for your account.')
  }
  async function unenrol(id: string) {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — MFA cannot be changed as this person.'); return }
    if (!supabase) return
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id })
    if (error) ctx.toast('error', error.message)
    else { ctx.toast('success', 'Authenticator removed.'); refresh() }
  }

  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Account & Security"
        sub="Your identity, your organisation, your role — and two-factor login. Access is owner-approved: an account alone never grants data." />
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <div className={card}>
          <h2 className="font-extrabold">Signed in as</h2>
          <div className="flex items-center gap-3 mt-3">
            <span className="w-12 h-12 rounded-full flex items-center justify-center font-extrabold text-white shrink-0"
              style={{ background: 'linear-gradient(135deg,#f59e0b,#f97316)' }}>
              {(ctx.userName ?? 'U').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="font-extrabold truncate">{ctx.userName ?? 'User'}{ctx.demo ? ' (demo)' : ''}</div>
              <div className="text-sm truncate" style={muted}>{ctx.demo ? 'Demo session — no real account' : ctx.userEmail ?? ''}</div>
            </div>
          </div>
          {ctx.readOnly && (
            <p className="text-sm mt-3" style={muted}>
              Read-only preview as {ctx.userName ?? 'this person'}. You are actually signed in as{' '}
              {ctx.actualUserName ?? 'admin'}{ctx.actualUserEmail ? ` (${ctx.actualUserEmail})` : ''}.
              Exit preview from the banner to act as yourself.
            </p>)}
          <div className="flex flex-wrap gap-2 mt-4">
            <Pill text={`Organisation: ${ctx.orgName ?? 'None yet'}`} tone="blue" />
            <Pill text={`Role: ${roleLabel(ctx.role || 'member')}`} tone="purple" />
            <Pill text={ctx.demo ? 'Demo data only' : 'Live · tenant-isolated'} tone={ctx.demo ? 'amber' : 'green'} />
          </div>
          {!!ctx.orgs?.length && (
            <label className="block text-[13px] font-bold mt-4">Switch organisation (approved memberships only)
              <select className="input mt-1" value={ctx.orgId ?? ''} disabled={ctx.readOnly} onChange={(e) => ctx.onSwitchOrg?.(e.target.value)}>
                {ctx.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select></label>
          )}
          <button className="btn-ghost w-full mt-4" onClick={ctx.onSignOut}>
            {ctx.demo ? 'Exit demo · Sign in' : 'Sign out'}
          </button>
        </div>
        <div className={card}>
          <h2 className="font-extrabold flex items-center gap-2"><KeyRound size={18} /> Two-factor authentication</h2>
          {ctx.demo ? (
            <p className="text-sm mt-2" style={muted}>
              Demo mode has no real account. Sign in live, then enrol an authenticator app here —
              Supabase Auth MFA (TOTP) is wired and ready; the project owner should also enable
              MFA in Supabase Auth settings and require it for admin roles.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 mt-2">
                <Pill text={checked ? (factors.some((f) => f.status === 'verified') ? 'MFA on' : 'MFA not set up') : 'Checking…'}
                  tone={factors.some((f) => f.status === 'verified') ? 'green' : 'amber'} />
                {!!aal && <Pill text={`Session assurance: ${aal.toUpperCase()}`} tone="blue" />}
              </div>
              {factors.map((f) => (
                <div key={f.id} className="flex items-center gap-3 py-2.5 border-b last:border-0 text-sm" style={{ borderColor: 'var(--border)' }}>
                  <ShieldCheck size={17} color="#16a34a" />
                  <span className="flex-1 font-semibold">Authenticator app · {f.status}</span>
                  <button className="btn-ghost !py-1.5" onClick={() => unenrol(f.id)}>Remove</button>
                </div>
              ))}
              {!enrol && (
                <button className="btn-primary w-full mt-4" disabled={busy} onClick={startEnrol}>
                  {busy ? 'Working…' : 'Set up authenticator app'}
                </button>
              )}
              {enrol && (
                <div className="mt-4 space-y-3">
                  <p className="text-sm" style={muted}>Scan with Google Authenticator, Microsoft Authenticator or 1Password, then enter the 6-digit code.</p>
                  <img src={enrol.qr} alt="MFA enrolment QR code" className="w-44 h-44 rounded-xl border" style={{ borderColor: 'var(--border)' }} />
                  <p className="text-xs break-all" style={muted}>Can’t scan? Enter this secret manually: <code>{enrol.secret}</code></p>
                  <input className="input" inputMode="numeric" placeholder="6-digit code" value={code}
                    onChange={(e) => setCode(e.target.value)} aria-label="Authenticator code" />
                  <button className="btn-primary w-full" disabled={busy || code.trim().length < 6} onClick={verify}>
                    {busy ? 'Verifying…' : 'Verify and turn on MFA'}
                  </button>
                </div>
              )}
            </>
          )}
          <ul className="text-sm mt-4 space-y-1.5" style={muted}>
            <li>• Roles are assigned by the organisation owner — never self-selected.</li>
            <li>• Pending or suspended members see no data at all (RLS).</li>
            <li>• Each organisation’s data is isolated; switching orgs switches everything.</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

// ── 7. Printable care plans & reports ───────────────────────────────────────
export function PrintablePage(ctx: AddCtx) {
  const participants = participantsOf(ctx)
  const [pid, setPid] = useState('')
  const participant = participants.find((p) => p.id === pid) ?? participants[0]
  const demoP = ctx.demo ? demoParticipants.find((p) => p.id === participant?.id) : undefined
  const goals = ctx.demo ? demoGoals.filter((g) => g.participant_id === participant?.id) : []
  const risks = ctx.demo ? demoRisks.filter((r) => r.participant_id === participant?.id) : []
  const shifts = rosterOf(ctx).filter((s) => s.participant === participant?.name).slice(0, 8)
  const [report, setReport] = useState<'care-plan' | 'roster' | 'incident-summary' | 'funding'>('care-plan')
  const [extra, setExtra] = useState('')

  return (
    <div className="space-y-5">
      <div className="print:hidden space-y-5">
        <Head ctx={ctx} title="Printable Care Plans & Reports"
          sub="Clean A4 output for plan reviews, families, auditors and the fridge door. Print or save as PDF from the browser — only the document prints, never the app chrome." />
        <div className={card}>
          <div className="flex flex-wrap gap-3 items-end">
            <label className="text-[13px] font-bold">Participant
              <select className="input mt-1 sm:w-64" value={participant?.id ?? ''} onChange={(e) => setPid(e.target.value)}>
                {participants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></label>
            <label className="text-[13px] font-bold">Document
              <select className="input mt-1 sm:w-56" value={report} onChange={(e) => setReport(e.target.value as typeof report)}>
                <option value="care-plan">Care / support plan</option>
                <option value="roster">Upcoming roster</option>
                <option value="incident-summary">Incident summary</option>
                <option value="funding">Funding snapshot</option>
              </select></label>
            <button className="btn-primary ml-auto" onClick={() => window.print()}><Printer size={16} /> Print / save PDF</button>
          </div>
          <label className="block text-[13px] font-bold mt-4">Add a note to the document (optional)
            <textarea className="input mt-1" rows={2} value={extra} onChange={(e) => setExtra(e.target.value)}
              placeholder="e.g. Prepared for plan review meeting…" /></label>
        </div>
      </div>
      <article className="card p-6 sm:p-10 print:shadow-none print:border-0" aria-label="Printable document">
        <header className="flex flex-wrap justify-between gap-3 border-b-4 pb-4" style={{ borderColor: 'var(--primary)' }}>
          <div>
            <div className="text-[12px] font-black tracking-widest" style={{ color: 'var(--primary)' }}>{(ctx.orgName ?? 'FORGESYNC').toUpperCase()}</div>
            <h2 className="text-2xl font-black mt-1">
              {report === 'care-plan' ? 'Care / Support Plan' : report === 'roster' ? 'Upcoming Roster'
                : report === 'incident-summary' ? 'Incident Summary' : 'Funding Snapshot'}
            </h2>
            <div className="text-sm" style={muted}>{participant?.name} · Prepared {new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })} by {ctx.userName ?? 'ForgeSync'}{ctx.demo ? ' · DEMO DATA' : ''}</div>
          </div>
          <Pill text={ctx.demo ? 'DEMO' : 'CONFIDENTIAL'} tone={ctx.demo ? 'amber' : 'red'} />
        </header>
        {extra && <p className="text-sm mt-4 italic">{extra}</p>}
        {report === 'care-plan' && (
          <div className="mt-5 space-y-5 text-[15px] leading-relaxed">
            <section><h3 className="font-extrabold">Goal</h3><p>{participant?.goal ?? demoP?.goal ?? 'Recorded in the participant profile.'}</p></section>
            <section><h3 className="font-extrabold">Supports</h3>
              <p>{demoP ? demoP.support_needs.join(' · ') : 'Live supports load from the participant record and service agreement.'}</p></section>
            <section><h3 className="font-extrabold">Communication</h3>
              <p>{demoP?.communication ?? 'See communication profile.'} Preferred times: {demoP?.preferred_times ?? '—'}.</p></section>
            <section><h3 className="font-extrabold">Goals progress</h3>
              {goals.length ? goals.map((g) => <p key={g.id}>• {g.title} — {g.progress_percent}% ({g.status}, target {g.target_at})</p>)
                : <p>Goals load from participant_goals (migration 0004).</p>}</section>
            <section><h3 className="font-extrabold">Risks & controls</h3>
              {risks.length ? risks.map((r) => (
                <p key={r.id}>• <strong>{r.category} ({r.rating}):</strong> {r.hazard}. Controls: {r.controls.join('; ')}. Review {r.review_at}.</p>
              )) : <p>Risk assessments load from the participant record.</p>}</section>
            <section><h3 className="font-extrabold">Emergency</h3>
              <p>In an emergency call <strong>000</strong>. Family contact: {demoP?.family_contact_role ?? 'see emergency plan in First Aid Hub'}.</p></section>
          </div>
        )}
        {report === 'roster' && (
          <table className="w-full text-left text-sm mt-5">
            <thead><tr className="border-b" style={{ borderColor: 'var(--border)' }}>
              <th className="py-2 pr-3">When</th><th className="py-2 pr-3">Worker</th><th className="py-2 pr-3">Where</th><th className="py-2">Status</th></tr></thead>
            <tbody>{shifts.length ? shifts.map((s) => (
              <tr key={s.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <td className="py-2 pr-3">{fmtDT(s.starts_at)}</td><td className="py-2 pr-3">{s.worker ?? 'Cover needed'}</td>
                <td className="py-2 pr-3">{s.location ?? '—'}</td><td className="py-2">{s.status}</td></tr>
            )) : <tr><td className="py-3" colSpan={4}>No shifts on the roster.</td></tr>}</tbody>
          </table>
        )}
        {report === 'incident-summary' && (
          <div className="mt-5 space-y-3 text-[15px]">
            {(ctx.incidents ?? []).length ? (ctx.incidents ?? []).map((i) => (
              <p key={i.id}>• <strong>{i.title}</strong> — {i.severity} severity, {i.status}, {fmtDT(i.created_at)}</p>
            )) : <p>No incidents recorded for this organisation.</p>}
          </div>
        )}
        {report === 'funding' && (
          <div className="mt-5 space-y-3 text-[15px]">
            {demoP ? (<>
              <p><strong>Funding:</strong> {demoP.funding_type}</p>
              <p><strong>Budget:</strong> {money(demoP.funding_budget)} · <strong>Used:</strong> {money(demoP.funding_used)} ·
                <strong> Remaining:</strong> {money(demoP.funding_budget - demoP.funding_used)}</p>
              <p><strong>Plan period:</strong> {demoP.plan_start} to {demoP.plan_end}</p>
            </>) : <p>Live funding loads from funding_plans (migration 0005). Figures are indicative until reconciled with claims.</p>}
          </div>
        )}
        <footer className="mt-8 pt-4 border-t text-xs" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
          Generated by ForgeSync for {ctx.orgName ?? 'your organisation'} only. Contains personal information — store and share under your privacy obligations.
        </footer>
      </article>
    </div>
  )
}

// ── 8. Audit trail view ──────────────────────────────────────────────────────
export function AuditTrailPage(ctx: AddCtx) {
  const rows = ctx.audit ?? []
  const [q, setQ] = useState('')
  const [risk, setRisk] = useState('all')
  const filtered = rows.filter((r) =>
    (risk === 'all' || r.risk === risk) &&
    `${r.actor ?? ''} ${r.action} ${r.entity ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  function exportCsv() {
    const csv = ['when,actor,action,entity,risk',
      ...filtered.map((r) => [r.created_at, r.actor ?? 'System', r.action, r.entity ?? '', r.risk]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n')
    downloadText('forgesync-audit-trail.csv', csv, 'text/csv')
    ctx.toast('success', `Exported ${filtered.length} audit entries.`)
  }
  if (!ctx.isAdmin) {
    return (
      <div className="space-y-5">
        <Head ctx={ctx} title="Audit Trail" sub="Admins only." />
        <div className="card p-8 text-center" style={{ borderStyle: 'dashed' }}>
          <div className="font-extrabold">The audit trail is visible to Developer and Org Admin roles</div>
          <p className="text-sm mt-1" style={muted}>Your role: {roleLabel(ctx.role || 'member')}. Ask the organisation owner if you need this access.</p>
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Audit Trail"
        sub="Who did what, when — written server-side by triggers and functions, so the browser can never forge an entry. Scoped to your organisation only." />
      <div className="grid sm:grid-cols-3 gap-4">
        <Stat icon={History} label="Entries shown" value={filtered.length} sub={`of ${rows.length} loaded`} />
        <Stat icon={ShieldCheck} label="High risk" value={rows.filter((r) => r.risk === 'high').length} sub="Review these first" />
        <Stat icon={Users} label="Actors" value={new Set(rows.map((r) => r.actor ?? 'System')).size} sub="Distinct people / system" />
      </div>
      <div className="flex flex-wrap gap-3">
        <input className="input sm:max-w-xs" type="search" placeholder="Search actor, action, entity…"
          value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search audit trail" />
        <select className="input sm:w-44" value={risk} onChange={(e) => setRisk(e.target.value)} aria-label="Risk filter">
          <option value="all">All risk levels</option><option value="high">High</option>
          <option value="normal">Normal</option><option value="low">Low</option>
        </select>
        <button className="btn-ghost ml-auto" onClick={exportCsv} disabled={!filtered.length}><Download size={15} /> Export CSV</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[640px]">
          <thead><tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
            <th className="p-4 font-bold">When</th><th className="p-4 font-bold">Actor</th>
            <th className="p-4 font-bold">Action</th><th className="p-4 font-bold">Entity</th><th className="p-4 font-bold">Risk</th>
          </tr></thead>
          <tbody>
            {filtered.length ? filtered.map((r) => (
              <tr key={r.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <td className="p-4 whitespace-nowrap" style={muted}>{fmtDT(r.created_at)}</td>
                <td className="p-4 font-semibold">{r.actor ?? 'System / server'}</td>
                <td className="p-4"><code className="text-[13px]">{r.action}</code></td>
                <td className="p-4">{r.entity ?? '—'}</td>
                <td className="p-4"><Pill text={r.risk} tone={r.risk === 'high' ? 'red' : 'slate'} /></td>
              </tr>
            )) : <tr><td className="p-6" colSpan={5} style={muted}>No audit entries match. Entries appear as server-side triggers record activity.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── 9. Worker availability & shift swaps ────────────────────────────────────
interface Swap { id: string; shift: string; requester: string; target: string; reason: string; status: string; at: string }
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export function AvailabilityPage(ctx: AddCtx) {
  const [avail, setAvail] = useOrgState<Record<string, { on: boolean; from: string; to: string }>>(ctx, 'availability', () =>
    Object.fromEntries(DAYS.map((d, i) => [d, { on: i < 5, from: '07:00', to: '19:00' }])))
  const [note, setNote] = useState('')
  const [swaps, setSwaps] = useOrgState<Swap[]>(ctx, 'shift-swaps', () => ctx.demo ? [{
    id: 'swap-demo', shift: 'Demo shift — Saturday community access', requester: 'Demo Worker',
    target: 'Any eligible worker', reason: 'Family commitment (demo)', status: 'pending', at: new Date().toISOString(),
  }] : [])
  const myShifts = rosterOf(ctx).filter((s) => s.worker_id === ctx.userId || s.worker === ctx.userName || (ctx.demo && ctx.role !== 'support_worker'))
    .filter((s) => new Date(s.ends_at) >= new Date()).slice(0, 8)
  const [shiftId, setShiftId] = useState('')
  const [target, setTarget] = useState('Any eligible worker')
  const [reason, setReason] = useState('')
  const canApprove = !!ctx.canWrite

  async function saveAvailability() {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — availability was not saved.'); return }
    let live = 0
    if (!ctx.demo && supabase && ctx.orgId && ctx.userId) {
      for (const [i, d] of DAYS.entries()) {
        const ok = await liveInsert(ctx, 'worker_availability', {
          worker_id: ctx.userId, weekday: (i + 1) % 7, starts_at_time: avail[d].from,
          ends_at_time: avail[d].to, available: avail[d].on, note: note || null,
        })
        if (ok) live++
      }
    }
    ctx.toast('success', live ? 'Availability saved live.' : `Availability saved${ctx.demo ? ' (demo)' : ' on this device'}. Coordinators see it in roster matching.`)
  }
  async function requestSwap() {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — swap was not lodged.'); return }
    const shift = myShifts.find((s) => s.id === shiftId) ?? myShifts[0]
    if (!shift) { ctx.toast('error', 'No upcoming shift to swap.'); return }
    if (reason.trim().length < 3) { ctx.toast('error', 'Add a short reason for the coordinator.'); return }
    const row: Swap = {
      id: uid(), shift: `${shift.participant ?? 'Participant'} — ${fmtDT(shift.starts_at)}`,
      requester: ctx.userName ?? 'You', target, reason: reason.trim(), status: 'pending', at: new Date().toISOString(),
    }
    setSwaps((s) => [row, ...s]); setReason('')
    const live = await liveInsert(ctx, 'shift_swap_requests', {
      shift_id: shift.id, requester_id: ctx.userId, reason: row.reason, status: 'pending',
    })
    ctx.toast('success', live ? 'Swap request saved live — coordinator approval required.' : 'Swap request lodged — coordinator approval required before the roster changes.')
  }

  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Availability & Shift Swaps"
        sub="Tell the roster when you can work, and request swaps without group-chat chaos. A swap never changes the roster until a coordinator approves it and credentials/fatigue checks pass." />
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <div className={card}>
          <h2 className="font-extrabold">My weekly availability</h2>
          {DAYS.map((d) => (
            <div key={d} className="flex flex-wrap items-center gap-3 py-2.5 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
              <label className="flex items-center gap-2 font-bold w-20">
                <input type="checkbox" className="w-5 h-5" checked={avail[d].on}
                  onChange={(e) => setAvail((a) => ({ ...a, [d]: { ...a[d], on: e.target.checked } }))} />{d}
              </label>
              <input type="time" className="input !w-32" disabled={!avail[d].on} value={avail[d].from} aria-label={`${d} from`}
                onChange={(e) => setAvail((a) => ({ ...a, [d]: { ...a[d], from: e.target.value } }))} />
              <span style={muted}>to</span>
              <input type="time" className="input !w-32" disabled={!avail[d].on} value={avail[d].to} aria-label={`${d} to`}
                onChange={(e) => setAvail((a) => ({ ...a, [d]: { ...a[d], to: e.target.value } }))} />
            </div>
          ))}
          <input className="input mt-3" placeholder="Note for coordinator (e.g. no sleepovers, school pickup 3pm)"
            value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn-primary w-full mt-3" onClick={saveAvailability}><Save size={16} /> Save availability</button>
        </div>
        <div className="space-y-5">
          <div className={card}>
            <h2 className="font-extrabold">Request a shift swap</h2>
            <label className="block text-[13px] font-bold mt-3">My shift
              <select className="input mt-1" value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
                {myShifts.map((s) => <option key={s.id} value={s.id}>{s.participant ?? 'Participant'} — {fmtDT(s.starts_at)}</option>)}
              </select></label>
            <label className="block text-[13px] font-bold mt-3">Swap with
              <select className="input mt-1" value={target} onChange={(e) => setTarget(e.target.value)}>
                <option>Any eligible worker</option>
                {ctx.role !== 'support_worker' && (ctx.workers ?? []).map((w) => <option key={w.id}>{w.name}</option>)}
              </select></label>
            <input className="input mt-3" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            <button className="btn-primary w-full mt-3" onClick={requestSwap}><RefreshCw size={16} /> Lodge swap request</button>
          </div>
          <div className={card}>
            <h2 className="font-extrabold">Swap requests</h2>
            {(ctx.role === 'support_worker' ? swaps.filter((s) => s.requester === ctx.userName) : swaps).length ? (ctx.role === 'support_worker' ? swaps.filter((s) => s.requester === ctx.userName) : swaps).map((s) => (
              <div key={s.id} className="py-3 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <div className="flex flex-wrap gap-2 items-center">
                  <span className="font-bold text-sm">{s.shift}</span>
                  <Pill text={s.status} tone={s.status === 'approved' ? 'green' : s.status === 'declined' ? 'red' : 'amber'} />
                </div>
                <div className="text-sm mt-1" style={muted}>{s.requester} → {s.target} · {s.reason}</div>
                {canApprove && s.status === 'pending' && (
                  <div className="flex gap-2 mt-2">
                    <button className="btn-primary !py-1.5" onClick={() => { setSwaps((l) => l.map((x) => x.id === s.id ? { ...x, status: 'approved' } : x)); ctx.toast('success', 'Swap approved. Update the roster to complete it.') }}>Approve</button>
                    <button className="btn-ghost !py-1.5" onClick={() => setSwaps((l) => l.map((x) => x.id === s.id ? { ...x, status: 'declined' } : x))}>Decline</button>
                  </div>
                )}
              </div>
            )) : <p className="text-sm mt-2" style={muted}>No swap requests yet.</p>}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── 10. Mileage & expense claims ────────────────────────────────────────────
interface Expense { id: string; kind: string; description: string; km: number; rate: number; amount: number; status: string; at: string; by: string }
export function ExpensesPage(ctx: AddCtx) {
  const [claims, setClaims] = useOrgState<Expense[]>(ctx, 'expenses', () => ctx.demo ? [{
    id: 'exp-demo', kind: 'Mileage', description: 'Demo — participant transport', km: 42, rate: 0.99,
    amount: 41.58, status: 'pending', at: new Date().toISOString(), by: 'Demo Worker',
  }] : [])
  const [kind, setKind] = useState('Mileage')
  const [desc, setDesc] = useState('')
  const [km, setKm] = useState('')
  const [rate, setRate] = useState('0.99')
  const [amount, setAmount] = useState('')
  const computed = kind === 'Mileage' ? (parseFloat(km) || 0) * (parseFloat(rate) || 0) : parseFloat(amount) || 0
  const canApprove = !!ctx.canWrite && !ctx.readOnly
  const visibleClaims = ctx.role === 'support_worker' ? claims.filter((c) => c.by === ctx.userName) : claims

  async function submit() {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — claim was not lodged.'); return }
    if (desc.trim().length < 3) { ctx.toast('error', 'Describe the claim first.'); return }
    if (computed <= 0) { ctx.toast('error', 'Enter kilometres/rate or an amount greater than zero.'); return }
    const row: Expense = {
      id: uid(), kind, description: desc.trim(), km: parseFloat(km) || 0,
      rate: parseFloat(rate) || 0, amount: Math.round(computed * 100) / 100,
      status: 'pending', at: new Date().toISOString(), by: ctx.userName ?? 'You',
    }
    setClaims((c) => [row, ...c]); setDesc(''); setKm(''); setAmount('')
    const live = await liveInsert(ctx, 'expense_claims', {
      worker_id: ctx.userId, kind: ({ Mileage: 'mileage', 'Parking / tolls': 'parking', Consumables: 'supplies', Training: 'other', Other: 'other' } as Record<string,string>)[row.kind] ?? 'other', description: row.description,
      km: row.km || null, rate: row.rate || null, amount: row.amount, status: 'submitted',
      incurred_on: new Date().toISOString().slice(0, 10),
    })
    ctx.toast('success', live ? 'Claim saved live for approval.' : 'Claim lodged for coordinator approval. Nothing is paid automatically.')
  }
  function exportCsv() {
    const csv = ['date,by,kind,description,km,rate,amount,status',
      ...visibleClaims.map((c) => [c.at.slice(0, 10), c.by, c.kind, c.description, c.km, c.rate, c.amount, c.status]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n')
    downloadText('forgesync-expense-claims.csv', csv, 'text/csv')
  }

  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Mileage & Expense Claims"
        sub="Kilometres, parking, consumables and training costs — lodged with the maths shown, approved by a coordinator, exported for payroll. Rates are your organisation’s defaults, not tax advice." />
      <div className="grid sm:grid-cols-3 gap-4">
        <Stat icon={Receipt} label="Pending" value={money(visibleClaims.filter((c) => c.status === 'pending').reduce((a, c) => a + c.amount, 0))} sub={`${visibleClaims.filter((c) => c.status === 'pending').length} claims`} />
        <Stat icon={CheckCircle2} label="Approved" value={money(visibleClaims.filter((c) => c.status === 'approved').reduce((a, c) => a + c.amount, 0))} sub="Ready for payroll export" />
        <Stat icon={Car} label="Kilometres" value={visibleClaims.reduce((a, c) => a + c.km, 0).toFixed(0)} sub="Across listed claims" />
      </div>
      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <div className={card}>
          <h2 className="font-extrabold">New claim</h2>
          <label className="block text-[13px] font-bold mt-3">Type
            <select className="input mt-1" value={kind} onChange={(e) => setKind(e.target.value)}>
              {['Mileage', 'Parking / tolls', 'Consumables', 'Training', 'Other'].map((k) => <option key={k}>{k}</option>)}
            </select></label>
          <input className="input mt-3" placeholder="Description (e.g. transport to appointment)" value={desc} onChange={(e) => setDesc(e.target.value)} />
          {kind === 'Mileage' ? (
            <div className="grid grid-cols-2 gap-3 mt-3">
              <label className="text-[13px] font-bold">Kilometres
                <input className="input mt-1" type="number" min="0" step="0.1" value={km} onChange={(e) => setKm(e.target.value)} /></label>
              <label className="text-[13px] font-bold">Rate $/km
                <input className="input mt-1" type="number" min="0" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
            </div>
          ) : (
            <label className="block text-[13px] font-bold mt-3">Amount $
              <input className="input mt-1" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          )}
          <div className="flex justify-between font-extrabold mt-4"><span>Total</span><span>{money(computed)}</span></div>
          <button className="btn-primary w-full mt-3" disabled={ctx.readOnly} onClick={submit}><Wallet size={16} /> {ctx.readOnly ? 'Read-only preview' : 'Lodge claim'}</button>
          <p className="text-xs mt-2" style={muted}>Attach receipts in Photos & Documents. Approval workflow is set in the Customisation Studio.</p>
        </div>
        <div className="lg:col-span-2 card p-2 sm:p-3">
          <div className="flex items-center gap-3 p-3">
            <h2 className="font-extrabold flex-1">Claims</h2>
            <button className="btn-ghost !py-2" onClick={exportCsv} disabled={!visibleClaims.length}><Download size={15} /> CSV for payroll</button>
          </div>
          {visibleClaims.length ? visibleClaims.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 p-3.5 border-t" style={{ borderColor: 'var(--border)' }}>
              <span className="rounded-2xl p-2.5 shrink-0" style={{ background: '#fef3c7' }}>{c.kind === 'Mileage' ? <Car size={18} color="#b45309" /> : <Receipt size={18} color="#b45309" />}</span>
              <div className="flex-1 min-w-[180px]">
                <div className="font-bold text-sm">{c.description}</div>
                <div className="text-[13px]" style={muted}>{c.by} · {c.kind}{c.km ? ` · ${c.km} km × ${money(c.rate)}` : ''} · {fmtDT(c.at)}</div>
              </div>
              <span className="font-extrabold">{money(c.amount)}</span>
              <Pill text={c.status} tone={c.status === 'approved' ? 'green' : c.status === 'declined' ? 'red' : 'amber'} />
              {canApprove && c.status === 'pending' && (
                <>
                  <button className="btn-primary !py-1.5" onClick={() => setClaims((l) => l.map((x) => x.id === c.id ? { ...x, status: 'approved' } : x))}>Approve</button>
                  <button className="btn-ghost !py-1.5" onClick={() => setClaims((l) => l.map((x) => x.id === c.id ? { ...x, status: 'declined' } : x))}>Decline</button>
                </>
              )}
            </div>
          )) : <p className="p-5 text-sm" style={muted}>No claims yet.</p>}
        </div>
      </div>
    </div>
  )
}

// ── 11. Onboarding wizard for new organisations ─────────────────────────────
const ONBOARD_STEPS = [
  { id: 'profile', title: 'Organisation profile', detail: 'Created in Organisation Management (the only creation place). Name, sector, ABN and contact details — sector tailors modules and language.', target: 'organisations' },
  { id: 'branding', title: 'Branding & terminology', detail: 'Logo, colours and the words your team uses (participant, client, resident…).', target: 'customisation-studio' },
  { id: 'locations', title: 'Locations & hubs', detail: 'Houses, hubs and service areas rosters and kits attach to.', target: 'customisation-studio' },
  { id: 'services', title: 'Services & pricing defaults', detail: 'Service catalogue with unit prices for quotes, claims and invoices.', target: 'customisation-studio' },
  { id: 'team', title: 'Invite your team', detail: 'Owner invites or approves every person and assigns every role. No open sign-up.', target: 'workers' },
  { id: 'participants', title: 'Add participants', detail: 'Start with one participant, their goals, risks and emergency plan.', target: 'participants' },
  { id: 'compliance', title: 'Credentials & first aid', detail: 'WWVP/screening, CPR and first-aid expiry tracking, kits and AED locations.', target: 'first-aid-hub' },
  { id: 'roster', title: 'First roster', detail: 'Build a week, check SCHADS/fatigue flags, publish to workers.', target: 'roster' },
  { id: 'family', title: 'Family access', detail: 'Grant family members per-participant access with recorded consent.', target: 'family-portal' },
  { id: 'security', title: 'Security & MFA', detail: 'Turn on two-factor for admins and review the permissions matrix.', target: 'security-centre' },
] as const
export function OnboardingWizardPage(ctx: AddCtx) {
  const [state, setState] = useOrgState<{ done: string[]; orgName: string; sector: string }>(
    ctx, 'onboarding', () => ({ done: [], orgName: ctx.orgName ?? '', sector: 'disability' }))
  const [step, setStep] = useState(0)
  const current = ONBOARD_STEPS[step]
  const pct = Math.round((state.done.length / ONBOARD_STEPS.length) * 100)
  async function persist(next: typeof state) {
    setState(next)
    if (!ctx.demo && supabase && ctx.orgId) {
      const { error } = await supabase.from('organisation_onboarding')
        .upsert({ organisation_id: ctx.orgId, state: next, updated_by: ctx.userId }, { onConflict: 'organisation_id' })
      if (error && /does not exist|schema cache/i.test(error.message)) {
        ctx.toast('error', 'Saved on this device — live onboarding state needs migration 0009.')
      }
    }
  }
  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Onboarding Wizard"
        sub="Set your organisation up properly, in order. New organisations are created only in Organisation Management; this wizard configures one that already exists. Progress saves per organisation; every step links to the real screen that does the work." />
      <div className={card}>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex-1 min-w-[220px]">
            <div className="flex justify-between text-sm font-bold"><span>{state.done.length} of {ONBOARD_STEPS.length} steps complete</span><span>{pct}%</span></div>
            <div className="h-3 rounded-full mt-2" style={{ background: 'var(--surface-2)' }}>
              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: 'linear-gradient(90deg,var(--primary),var(--cyan))' }} />
            </div>
          </div>
          {pct === 100 && <Pill text="🎉 Organisation ready" tone="green" />}
        </div>
        <div className="grid sm:grid-cols-2 gap-3 mt-4">
          <label className="text-[13px] font-bold">Organisation name
            <input className="input mt-1" value={state.orgName}
              onChange={(e) => setState((s) => ({ ...s, orgName: e.target.value }))} /></label>
          <label className="text-[13px] font-bold">Sector
            <select className="input mt-1" value={state.sector} onChange={(e) => setState((s) => ({ ...s, sector: e.target.value }))}>
              {[['disability', 'Disability / NDIS'], ['aged_home_care', 'Aged & home care'], ['mental_health', 'Mental health'],
                ['youth', 'Youth'], ['family', 'Family'], ['security', 'Security'], ['other', 'Other']]
                .map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></label>
        </div>
      </div>
      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <ol className="space-y-2">
          {ONBOARD_STEPS.map((s, i) => (
            <li key={s.id}>
              <button onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}
                className="w-full text-left flex items-center gap-3 rounded-2xl border p-3.5 font-semibold text-sm"
                style={{ borderColor: i === step ? 'var(--primary)' : 'var(--border)', background: 'var(--surface)' }}>
                <span className="w-7 h-7 rounded-full flex items-center justify-center text-[13px] font-black shrink-0"
                  style={state.done.includes(s.id)
                    ? { background: '#16a34a', color: '#fff' }
                    : { background: 'var(--surface-2)', color: 'var(--muted)' }}>
                  {state.done.includes(s.id) ? '✓' : i + 1}
                </span>{s.title}
              </button>
            </li>
          ))}
        </ol>
        <div className={`${card} lg:col-span-2`}>
          <div className="text-[12px] font-black tracking-widest" style={{ color: 'var(--primary)' }}>STEP {step + 1} OF {ONBOARD_STEPS.length}</div>
          <h2 className="text-xl font-black mt-1">{current.title}</h2>
          <p className="text-sm mt-2" style={muted}>{current.detail}</p>
          <div className="flex flex-wrap gap-2 mt-5">
            <button className="btn-primary" onClick={() => ctx.go(current.target)}>Open this step</button>
            <button className="btn-ghost" onClick={() => {
              const done = state.done.includes(current.id)
                ? state.done.filter((d) => d !== current.id) : [...state.done, current.id]
              persist({ ...state, done })
              if (!state.done.includes(current.id) && step < ONBOARD_STEPS.length - 1) setStep(step + 1)
            }}>{state.done.includes(current.id) ? 'Mark not done' : 'Mark done & next'}</button>
            <button className="btn-ghost ml-auto" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
            <button className="btn-ghost" disabled={step === ONBOARD_STEPS.length - 1} onClick={() => setStep(step + 1)}>Skip</button>
          </div>
          <p className="text-xs mt-4" style={muted}>
            New organisations are approved by the platform owner. The first Org Admin then invites or approves
            every other person and assigns their role — there is no open sign-up into an organisation.
          </p>
        </div>
      </div>
    </div>
  )
}

// ── 12. Creative customisation studio (per organisation) ────────────────────
export function CustomisationStudioPage(ctx: AddCtx) {
  const [custom, setCustom] = useOrgState<OrgCustomisation>(ctx, 'customisation',
    () => defaultCustomisation(ctx.orgName ?? 'ForgeSync'))
  const [tab, setTab] = useState('Branding')
  const [widgetRole, setWidgetRole] = useState('org_admin')
  const [savedAt, setSavedAt] = useState('')
  const readOnly = !ctx.isAdmin && !ctx.demo
  const tabs = ['Branding', 'Appearance', 'Terminology', 'Modules', 'Dashboards', 'Fields & Templates',
    'Rules & Workflows', 'Permissions', 'Locations & Services']
  const tabIcons: Record<string, string> = {
    Branding: 'Palette', Appearance: 'Image', Terminology: 'MessageCircle',
    Modules: 'LayoutGrid', Dashboards: 'LayoutDashboard',
    'Fields & Templates': 'FileText', 'Rules & Workflows': 'ListChecks',
    Permissions: 'KeyRound', 'Locations & Services': 'MapPin',
  }

  // Colours/symbols/logo are owned by the Appearance tab (settings.appearance,
  // applied by App). No branding side-effects here: the old branding
  // mount/unmount reset fought the saved appearance and reverted it to blue.
  async function save() {
    saveOrg(ctx.orgId, 'customisation', custom)
    let live = false
    if (!ctx.demo && supabase && ctx.orgId) {
      // Merge, never clobber: organisation_settings also holds profile,
      // appearance, customCode and layout. Strip reserved keys from the
      // customisation spread so this save can never overwrite them.
      const { data: existing } = await supabase.from('organisation_settings')
        .select('settings').eq('organisation_id', ctx.orgId).maybeSingle()
      const { appearance: _a, profile: _p, customCode: _c, layout: _l, ...rest } =
        custom as unknown as Record<string, unknown>
      const merged = { ...((existing?.settings as Record<string, unknown>) ?? {}), ...rest }
      const { error } = await supabase.from('organisation_settings')
        .upsert({ organisation_id: ctx.orgId, settings: merged, updated_by: ctx.userId }, { onConflict: 'organisation_id' })
      live = !error
      if (error) ctx.toast('error', /does not exist|schema cache/i.test(error.message)
        ? 'Saved on this device — live org settings need migration 0009.'
        : error.message)
    }
    setSavedAt(new Date().toLocaleTimeString('en-AU'))
    if (live || ctx.demo) ctx.toast('success', live
      ? 'Customisation saved live for your organisation only.'
      : 'Customisation saved (demo, this device). Other organisations are unaffected.')
  }
  const patch = (p: Partial<OrgCustomisation>) => setCustom((c) => ({ ...c, ...p }))

  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Customisation Studio"
        sub="Your organisation front and centre, powered by ForgeSync. Branding, words, modules, dashboards, templates, rules and permissions apply only to your tenant; other organisations keep their own. Owner / Org Admin only." />
      {readOnly && (
        <div className="card p-4 text-sm font-semibold" role="alert" style={{ borderColor: '#f59e0b' }}>
          You can preview customisation, but only the organisation owner / Org Admin can save changes. Your role: {roleLabel(ctx.role || 'member')}.
        </div>
      )}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Customisation sections">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t}
            className={`pill inline-flex items-center gap-1.5 ${tab === t ? 'pill-active' : ''}`}
            onClick={() => setTab(t)}><GroupIcon symbol={tabIcons[t] ?? 'LayoutGrid'} size={14} />{t}</button>
        ))}
        {tab === 'Appearance' ? (
          <span className="text-[13px] font-bold ml-auto self-center" style={muted}>
            Appearance saves with the “Save appearance” button below — one save path.
          </span>
        ) : (
          <button className="btn-primary !py-2 ml-auto" disabled={readOnly} onClick={save}>
            <Save size={15} /> Save for {ctx.orgName ?? 'my organisation'}{savedAt ? ` · ${savedAt}` : ''}
          </button>
        )}
      </div>

      {tab === 'Branding' && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <div className={card}>
            <h2 className="font-extrabold flex items-center gap-2"><Palette size={18} /> Branding</h2>
            <div className="grid sm:grid-cols-2 gap-3 mt-3">
              <label className="text-[13px] font-bold">Display name
                <input className="input mt-1" value={custom.displayName} onChange={(e) => patch({ displayName: e.target.value })} /></label>
              <label className="text-[13px] font-bold">Logo initials / text
                <input className="input mt-1" maxLength={4} value={custom.logoText} onChange={(e) => patch({ logoText: e.target.value.toUpperCase() })} /></label>
              <label className="text-[13px] font-bold sm:col-span-2">Tagline
                <input className="input mt-1" value={custom.tagline} onChange={(e) => patch({ tagline: e.target.value })} /></label>
              <label className="text-[13px] font-bold">Theme
                <select className="input mt-1" value={custom.theme} onChange={(e) => patch({ theme: e.target.value as OrgCustomisation['theme'] })}>
                  <option value="light">Light</option><option value="dark">Dark</option><option value="system">Match device</option>
                </select></label>
              <label className="text-[13px] font-bold">Corner style
                <select className="input mt-1" value={custom.cornerStyle} onChange={(e) => patch({ cornerStyle: e.target.value as OrgCustomisation['cornerStyle'] })}>
                  <option value="rounded">Rounded</option><option value="soft">Soft</option><option value="sharp">Sharp</option>
                </select></label>
            </div>
            <button className="btn-ghost mt-4" onClick={() => setTab('Appearance')}><Palette size={15} /> Open Appearance — colours, symbols, logo</button>
            <p className="text-xs mt-3" style={muted}>Your logo and name lead everywhere; ForgeSync stays as a small “Powered by ForgeSync” mark. Colours, symbols and logo upload live in Appearance — one place, one save button.</p>
          </div>
          <div>
            <div className="text-[12px] font-black tracking-widest mb-2" style={muted}>LIVE PREVIEW</div>
            <div className="rounded-[24px] text-white p-6" style={{ background: `linear-gradient(120deg,${ctx.appearance?.sidebarFrom ?? custom.primary},${ctx.appearance?.accent ?? custom.accent})`, boxShadow: '0 18px 40px rgba(15,42,90,.22)' }}>
              <div className="flex items-center gap-3">
<OrgLogo orgName={custom.displayName || ctx.orgName || 'Organisation'} appearance={ctx.appearance} size={52} logoText={custom.logoText} />
                <div className="min-w-0"><div className="text-xl font-black leading-none truncate">{custom.displayName}</div>
                  <div className="text-[13px] text-white/80 mt-1">{custom.tagline}</div>
                  <PoweredByForgeSync dark compact className="mt-2" /></div>
              </div>
              <div className="grid grid-cols-3 gap-3 mt-5">
                {[['Shifts today', '12'], ['Cover needed', '2'], ['Alerts', '3']].map(([l, v]) => (
                  <div key={l} className="hero-stat"><div className="text-2xl font-black">{v}</div><div className="text-[12px] text-white/80">{l}</div></div>
                ))}
              </div>
            </div>
            <div className={`${card} mt-4`}>
              <div className="font-extrabold">{custom.terminology.participant} dashboard</div>
              <p className="text-sm mt-1" style={muted}>
                {custom.terminology.coordinator} view · {custom.terminology.shift}s this week · {custom.terminology.family} updates on.
                Terminology and colours follow your organisation everywhere.
              </p>
              <button className="btn-primary mt-3" style={{ background: `linear-gradient(90deg,${ctx.appearance?.sidebarFrom ?? custom.primary},${ctx.appearance?.accent ?? custom.accent})` }} onClick={() => ctx.toast('success', 'Preview only — this shows your branding on a primary action.')}>Primary action (preview)</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'Appearance' && (
        ctx.appearance && ctx.onSaveAppearance && ctx.onPreviewAppearance ? (
          <AppearancePanel key={ctx.orgId ?? 'no-org'} orgId={ctx.orgId ?? undefined} orgName={ctx.orgName ?? 'Your organisation'}
            appearance={ctx.appearance} groups={ctx.appearanceGroups ?? []}
            readOnly={readOnly} demo={ctx.demo}
            onPreview={ctx.onPreviewAppearance} onSave={ctx.onSaveAppearance} />
        ) : (
          <div className={card}>
            <h2 className="font-extrabold">Appearance</h2>
            <p className="text-sm mt-1" style={muted}>
              Colours, section symbols and logo live in Organisation Settings for the
              selected organisation.
            </p>
            <button className="btn-primary mt-3" onClick={() => ctx.go('organisation-settings')}>
              Open Organisation Settings
            </button>
          </div>
        )
      )}

      {tab === 'Terminology' && (
        <div className={card}>
          <h2 className="font-extrabold">Your words</h2>
          <p className="text-sm mt-1" style={muted}>Rename core concepts for your sector — client, resident, young person, team member… Labels update across menus, dashboards and printables for your organisation only.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            {TERMINOLOGY_KEYS.map((k) => (
              <label key={k} className="text-[13px] font-bold capitalize">{k}
                <input className="input mt-1" value={custom.terminology[k] ?? ''}
                  onChange={(e) => patch({ terminology: { ...custom.terminology, [k]: e.target.value } })} /></label>
            ))}
          </div>
        </div>
      )}

      {tab === 'Modules' && (
        <div className={card}>
          <h2 className="font-extrabold">Enabled modules</h2>
          <p className="text-sm mt-1" style={muted}>Turn off what your organisation does not use. Disabled modules hide from menus; data is kept, never deleted. First Aid Hub and Alerts always stay available for safety.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-4">
            {MODULE_CATALOGUE.map((m) => (
              <label key={m} className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-sm font-semibold"
                style={{ borderColor: 'var(--border)' }}>
                {m}
                <input type="checkbox" className="w-5 h-5" checked={custom.enabledModules[m] !== false}
                  onChange={(e) => patch({ enabledModules: { ...custom.enabledModules, [m]: e.target.checked } })} />
              </label>
            ))}
          </div>
        </div>
      )}

      {tab === 'Dashboards' && (
        <div className={card}>
          <h2 className="font-extrabold">Dashboard widgets per role</h2>
          <p className="text-sm mt-1" style={muted}>Each role keeps its own dashboard. Choose its widgets and order — first ticked shows first.</p>
          <div className="flex flex-wrap gap-2 mt-3">
            {CUSTOM_ROLES.map((r) => (
              <button key={r} className={`pill ${widgetRole === r ? 'pill-active' : ''}`} onClick={() => setWidgetRole(r)}>{roleLabel(r)}</button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-4">
            {WIDGET_CATALOGUE.map((w) => {
              const list = custom.dashboardWidgets[widgetRole] ?? []
              const idx = list.indexOf(w)
              return (
                <label key={w} className="flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-semibold" style={{ borderColor: 'var(--border)' }}>
                  <input type="checkbox" className="w-5 h-5" checked={idx >= 0}
                    onChange={(e) => patch({ dashboardWidgets: { ...custom.dashboardWidgets,
                      [widgetRole]: e.target.checked ? [...list, w] : list.filter((x) => x !== w) } })} />
                  <span className="flex-1">{w}</span>
                  {idx >= 0 && <Pill text={`#${idx + 1}`} tone="blue" />}
                </label>
              )
            })}
          </div>
          <div className="flex flex-wrap gap-2 mt-4">
            {(custom.dashboardWidgets[widgetRole] ?? []).map((w, i, list) => (
              <span key={w} className="badge" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
                {i + 1}. {w}
                <button aria-label={`Move ${w} earlier`} className="ml-1 font-black" disabled={i === 0}
                  onClick={() => { const next = [...list]; [next[i - 1], next[i]] = [next[i], next[i - 1]]
                    patch({ dashboardWidgets: { ...custom.dashboardWidgets, [widgetRole]: next } }) }}>↑</button>
              </span>
            ))}
          </div>
        </div>
      )}

      {tab === 'Fields & Templates' && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <div className={card}>
            <h2 className="font-extrabold">Custom fields</h2>
            {custom.customFields.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center gap-2 py-2.5 border-b last:border-0 text-sm" style={{ borderColor: 'var(--border)' }}>
                <span className="font-bold flex-1 min-w-[160px]">{f.label}</span>
                <Pill text={f.entity} tone="blue" /><Pill text={f.type} tone="slate" />
                {f.required && <Pill text="required" tone="amber" />}
                <button className="btn-ghost !py-1" aria-label={`Remove ${f.label}`}
                  onClick={() => patch({ customFields: custom.customFields.filter((x) => x.id !== f.id) })}><Trash2 size={14} /></button>
              </div>
            ))}
            <AddFieldForm onAdd={(f) => patch({ customFields: [...custom.customFields, { id: uid(), ...f }] })} />
          </div>
          <div className={card}>
            <h2 className="font-extrabold">Document & report templates</h2>
            {custom.templates.map((t) => (
              <div key={t.id} className="py-3 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <div className="flex gap-2 items-center"><span className="font-bold text-sm flex-1">{t.name}</span><Pill text={t.kind} tone="purple" /></div>
                <textarea className="input mt-2" rows={3} value={t.body} aria-label={`${t.name} body`}
                  onChange={(e) => patch({ templates: custom.templates.map((x) => x.id === t.id ? { ...x, body: e.target.value } : x) })} />
              </div>
            ))}
            <button className="btn-ghost w-full mt-3" onClick={() => patch({ templates: [...custom.templates,
              { id: uid(), kind: 'Report', name: `Template ${custom.templates.length + 1}`, body: 'Heading:\nDetails:\nNext steps:' }] })}>
              + Add template
            </button>
            <p className="text-xs mt-2" style={muted}>Templates feed Printable Care Plans & Reports, progress notes and family updates. Live storage: document_templates (migration 0009).</p>
          </div>
        </div>
      )}

      {tab === 'Rules & Workflows' && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <div className={card}>
            <h2 className="font-extrabold">Notification rules</h2>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <label className="text-[13px] font-bold">Uncovered shift alert (hours ahead)
                <input type="number" min="1" className="input mt-1" value={custom.notificationRules.uncoveredShiftHours}
                  onChange={(e) => patch({ notificationRules: { ...custom.notificationRules, uncoveredShiftHours: Number(e.target.value) || 72 } })} /></label>
              <label className="text-[13px] font-bold">Credential alert (days ahead)
                <input type="number" min="1" className="input mt-1" value={custom.notificationRules.credentialDays}
                  onChange={(e) => patch({ notificationRules: { ...custom.notificationRules, credentialDays: Number(e.target.value) || 60 } })} /></label>
              <label className="text-[13px] font-bold">Quiet from
                <input type="time" className="input mt-1" value={custom.notificationRules.quietFrom}
                  onChange={(e) => patch({ notificationRules: { ...custom.notificationRules, quietFrom: e.target.value } })} /></label>
              <label className="text-[13px] font-bold">Quiet to
                <input type="time" className="input mt-1" value={custom.notificationRules.quietTo}
                  onChange={(e) => patch({ notificationRules: { ...custom.notificationRules, quietTo: e.target.value } })} /></label>
            </div>
            <label className="flex items-center justify-between gap-3 py-3 text-sm font-semibold">
              Critical alerts bypass quiet hours
              <input type="checkbox" className="w-5 h-5" checked={custom.notificationRules.criticalBypass}
                onChange={(e) => patch({ notificationRules: { ...custom.notificationRules, criticalBypass: e.target.checked } })} />
            </label>
          </div>
          <div className={card}>
            <h2 className="font-extrabold">Approval workflows</h2>
            {Object.entries(custom.approvalWorkflows).map(([k, v]) => (
              <label key={k} className="block text-[13px] font-bold mt-3">{k}
                <input className="input mt-1" value={v}
                  onChange={(e) => patch({ approvalWorkflows: { ...custom.approvalWorkflows, [k]: e.target.value } })} /></label>
            ))}
            <p className="text-xs mt-3" style={muted}>Access approval is fixed by design: owner approves and assigns the role. Workflows here tune the rest.</p>
          </div>
        </div>
      )}

      {tab === 'Permissions' && (
        <div className="card overflow-x-auto">
          <div className="p-5 pb-0">
            <h2 className="font-extrabold">Permissions matrix</h2>
            <p className="text-sm mt-1" style={muted}>What each assigned role may do in your organisation. Server RLS is the enforcement layer — this matrix is the owner’s policy view and can only tighten, never widen beyond RLS.</p>
          </div>
          <table className="w-full text-left text-sm min-w-[720px] mt-3">
            <thead><tr className="border-y" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
              <th className="p-3.5 font-bold">Action</th>
              {CUSTOM_ROLES.map((r) => <th key={r} className="p-3.5 font-bold">{roleLabel(r)}</th>)}
            </tr></thead>
            <tbody>
              {PERMISSION_ACTIONS.map((a) => (
                <tr key={a} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                  <td className="p-3.5 font-semibold">{a}</td>
                  {CUSTOM_ROLES.map((r) => (
                    <td key={r} className="p-3.5">
                      <input type="checkbox" className="w-5 h-5" aria-label={`${roleLabel(r)} can ${a}`}
                        checked={!!custom.permissions[r]?.[a]}
                        disabled={r === 'developer'}
                        onChange={(e) => patch({ permissions: { ...custom.permissions,
                          [r]: { ...custom.permissions[r], [a]: e.target.checked } } })} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'Locations & Services' && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <div className={card}>
            <h2 className="font-extrabold flex items-center gap-2"><MapPin size={17} /> Locations & hubs</h2>
            {custom.locations.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center gap-2 py-2.5 border-b last:border-0 text-sm" style={{ borderColor: 'var(--border)' }}>
                <span className="font-bold flex-1 min-w-[140px]">{l.name}</span>
                <Pill text={l.kind} tone="blue" /><span style={muted}>{l.suburb}</span>
                <button className="btn-ghost !py-1" aria-label={`Remove ${l.name}`}
                  onClick={() => patch({ locations: custom.locations.filter((x) => x.id !== l.id) })}><Trash2 size={14} /></button>
              </div>
            ))}
            <AddLocationForm onAdd={(l) => patch({ locations: [...custom.locations, { id: uid(), ...l }] })} />
          </div>
          <div className={card}>
            <h2 className="font-extrabold">Services & pricing defaults</h2>
            {custom.services.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-2 py-2.5 border-b last:border-0 text-sm" style={{ borderColor: 'var(--border)' }}>
                <span className="font-bold flex-1 min-w-[140px]">{s.name}</span>
                <span style={muted}>per {s.unit}</span>
                <input type="number" min="0" step="0.01" className="input !w-28" value={s.price} aria-label={`${s.name} price`}
                  onChange={(e) => patch({ services: custom.services.map((x) => x.id === s.id ? { ...x, price: Number(e.target.value) || 0 } : x) })} />
              </div>
            ))}
            <button className="btn-ghost w-full mt-3" onClick={() => patch({ services: [...custom.services,
              { id: uid(), name: `Service ${custom.services.length + 1}`, unit: 'hour', price: 70 }] })}>+ Add service</button>
            <p className="text-xs mt-2" style={muted}>Defaults feed quotes, NDIS claims validation and invoices. Always confirm against the current price guide.</p>
          </div>
        </div>
      )}
      {/* Appearance tab has its own single save path (Save appearance) —
          the studio-level save is hidden there so there is never a second,
          wrong save button (2026-12-23 persistence bug). */}
      {tab !== 'Appearance' && (
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={readOnly} onClick={save}><Save size={15} /> Save customisation</button>
        <button className="btn-ghost" onClick={() => { setCustom(defaultCustomisation(ctx.orgName ?? 'ForgeSync')); ctx.toast('success', 'Reset to defaults — Save to keep.') }}>
          Reset to defaults
        </button>
        <span className="text-sm self-center" style={muted}><Sparkles size={14} className="inline" /> Tenant-scoped: organisation_settings + RLS (migration 0009).</span>
      </div>
      )}
    </div>
  )
}
function AddFieldForm({ onAdd }: { onAdd: (f: { entity: string; label: string; type: string; required: boolean }) => void }) {
  const [label, setLabel] = useState('')
  const [entity, setEntity] = useState('Participant')
  const [type, setType] = useState('Text')
  const [required, setRequired] = useState(false)
  return (
    <div className="mt-4 space-y-2">
      <input className="input" placeholder="New field label" value={label} onChange={(e) => setLabel(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <select className="input !w-auto flex-1" value={entity} onChange={(e) => setEntity(e.target.value)} aria-label="Field entity">
          {['Participant', 'Worker', 'Shift', 'Incident', 'Organisation'].map((e) => <option key={e}>{e}</option>)}
        </select>
        <select className="input !w-auto flex-1" value={type} onChange={(e) => setType(e.target.value)} aria-label="Field type">
          {['Text', 'Number', 'Date', 'Yes/No', 'Dropdown', 'Long text'].map((t) => <option key={t}>{t}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="w-5 h-5" checked={required} onChange={(e) => setRequired(e.target.checked)} /> Required
        </label>
      </div>
      <button className="btn-ghost w-full" onClick={() => { if (label.trim()) { onAdd({ entity, label: label.trim(), type, required }); setLabel('') } }}>
        + Add custom field
      </button>
    </div>
  )
}
function AddLocationForm({ onAdd }: { onAdd: (l: { name: string; kind: string; suburb: string }) => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState('Hub')
  const [suburb, setSuburb] = useState('')
  return (
    <div className="mt-4 space-y-2">
      <input className="input" placeholder="Location name" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="flex gap-2">
        <select className="input flex-1" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Location kind">
          {['Hub', 'Supported living', 'Day program', 'Office', 'Community'].map((k) => <option key={k}>{k}</option>)}
        </select>
        <input className="input flex-1" placeholder="Suburb" value={suburb} onChange={(e) => setSuburb(e.target.value)} />
      </div>
      <button className="btn-ghost w-full" onClick={() => { if (name.trim()) { onAdd({ name: name.trim(), kind, suburb: suburb.trim() }); setName(''); setSuburb('') } }}>
        + Add location
      </button>
    </div>
  )
}

// ── 13. Access matrix & read-only impersonation preview ─────────────────────
export function AccessMatrixPage(ctx: AddCtx) {
  const [custom] = useOrgState<OrgCustomisation>(ctx, 'customisation',
    () => defaultCustomisation(ctx.orgName ?? 'ForgeSync'))
  const [compare, setCompare] = useState<string[]>(['org_admin', 'support_worker'])
  const members = ctx.members ?? []
  const toggleCompare = (r: string) => setCompare((c) =>
    c.includes(r) ? c.filter((x) => x !== r) : [...c.slice(-2), r])
  return (
    <div className="space-y-5">
      <Head ctx={ctx} title="Access Matrix"
        sub="Who is in this organisation, with what role, and exactly what each role can see and do. Preview any role or person read-only — you can look, never act as them." />
      <div className={card}>
        <h2 className="font-extrabold">People in {ctx.orgName ?? 'this organisation'}</h2>
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-left text-sm min-w-[620px]">
            <thead><tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
              <th className="py-2.5 pr-3 font-bold">Person</th><th className="py-2.5 pr-3 font-bold">Organisation</th>
              <th className="py-2.5 pr-3 font-bold">Role (owner-assigned)</th><th className="py-2.5 pr-3 font-bold">Status</th>
              <th className="py-2.5 font-bold">Preview</th></tr></thead>
            <tbody>
              {members.length ? members.map((m) => (
                <tr key={m.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                  <td className="py-2.5 pr-3"><span className="font-semibold">{m.name}</span>
                    <span className="block text-xs" style={muted}>{m.email}</span></td>
                  <td className="py-2.5 pr-3">{ctx.orgName ?? '—'}</td>
                  <td className="py-2.5 pr-3"><Pill text={roleLabel(m.role)} tone="purple" /></td>
                  <td className="py-2.5 pr-3"><Pill text={m.status} tone={m.status === 'active' ? 'green' : 'amber'} /></td>
                  <td className="py-2.5">
                    <button className="btn-ghost !py-1.5" disabled={!ctx.isAdmin && !ctx.demo}
                      onClick={() => ctx.onPreviewAs?.(m.role, m.name, m.user_id ?? m.id)}>
                      <Eye size={14} /> View as (read-only)
                    </button>
                  </td>
                </tr>
              )) : <tr><td className="py-3" colSpan={5} style={muted}>No members loaded for this organisation.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <span className="text-sm font-bold self-center">Preview role:</span>
          {CUSTOM_ROLES.map((r) => (
            <button key={r} className="pill" disabled={!ctx.isAdmin && !ctx.demo}
              onClick={() => ctx.onPreviewAs?.(r)}>{roleLabel(r)}</button>
          ))}
        </div>
        <p className="text-xs mt-3" style={muted}>
          Preview is read-only: dashboards, menus and data scope change to theirs, mutating actions are blocked,
          a banner stays visible, and starting/exiting preview is recorded in the audit trail. You never act as them.
        </p>
      </div>
      <div className={card}>
        <h2 className="font-extrabold">Compare roles</h2>
        <div className="flex flex-wrap gap-2 mt-3">
          {CUSTOM_ROLES.map((r) => (
            <button key={r} aria-pressed={compare.includes(r)}
              className={`pill ${compare.includes(r) ? 'pill-active' : ''}`}
              onClick={() => toggleCompare(r)}>{roleLabel(r)}</button>
          ))}
        </div>
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left text-sm min-w-[560px]">
            <thead><tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
              <th className="py-2.5 pr-3 font-bold">Action / module</th>
              {compare.map((r) => <th key={r} className="py-2.5 pr-3 font-bold">{roleLabel(r)}</th>)}
            </tr></thead>
            <tbody>
              {PERMISSION_ACTIONS.map((a) => (
                <tr key={a} className="border-b" style={{ borderColor: 'var(--border)' }}>
                  <td className="py-2.5 pr-3 font-semibold">{a}</td>
                  {compare.map((r) => <td key={r} className="py-2.5 pr-3">{custom.permissions[r]?.[a] ? '✓ Yes' : '— No'}</td>)}
                </tr>
              ))}
              <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                <td className="py-2.5 pr-3 font-semibold">Dashboard widgets</td>
                {compare.map((r) => <td key={r} className="py-2.5 pr-3">{(custom.dashboardWidgets[r] ?? []).join(', ') || '—'}</td>)}
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-semibold">Enabled modules (org)</td>
                <td className="py-2.5 pr-3" colSpan={Math.max(1, compare.length)}>
                  {MODULE_CATALOGUE.filter((m) => custom.enabledModules[m] !== false).join(', ')}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs mt-3" style={muted}>
          Matrix reflects Customisation Studio policy. Server RLS remains the enforcement layer and can only be tightened, never widened, by this view.
        </p>
      </div>
    </div>
  )
}
