// ForgeSync "Ultimate Elite Centre" — security & trust, web push, offline
// sync, integrations, AI usage, onboarding & sales readiness in one page.
//
// Honesty rules baked in: nothing here pretends to send. Push subscriptions
// are created on-device and shown for a backend to store; invite drafts are
// copy-only; offline "retry" dispatches a real DOM event for the app's sync
// handler and never clears a queue it did not sync; AI meters read
// device-local counters and say so. Support workers only ever see the Push,
// Offline and Onboarding tabs — no finance, integrations or admin surface.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BadgeCheck, Bell, BellRing, CalendarRange, CheckCircle2, ClipboardCheck,
  Copy, Database, Download, FileDown, Fingerprint, Gauge, History, KeyRound,
  ListChecks, Lock, Mail, MessageSquare, Plug, RefreshCw, Rocket,
  ShieldCheck, Smartphone, Sparkles, Timer, Trash2, TriangleAlert, Upload, WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { Dialogue } from '../components/widgets'
import {
  backupFilename, backupKeyForOrg, buildOrgBackup, isBackupAdmin,
  logBackupAudit, previewRestore, restoreDeviceEntries,
  type RestorePreview,
} from '../lib/orgBackup'

export interface UltimateEliteProps {
  orgId?: string
  orgName?: string
  role?: string
  demo?: boolean
  readOnly?: boolean
}

type TabId = 'security' | 'push' | 'offline' | 'integrations' | 'ai' | 'onboarding'
type Notify = (kind: 'success' | 'error' | 'info', text: string) => void
interface TabCtx extends UltimateEliteProps { notify: Notify }

const card = 'card card-top p-5'
const muted = { color: 'var(--muted)' } as const
const orgScope = (orgId?: string) => orgId ?? 'no-org'
const ueKey = (orgId: string | undefined, area: string) => `fs-ultimate:${orgScope(orgId)}:${area}`
const isSupportWorker = (role?: string) => (role ?? '').toLowerCase().replace(/[\s-]+/g, '_') === 'support_worker'
const roleLabel = (r?: string) => r ? r.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Not set'
const fmtDT = (iso?: string | null) => iso
  ? new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  : '—'
const fmtBytes = (n: number) => n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch { return fallback }
}
function saveJSON(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full/blocked */ }
}
/** Persisted device-local state, keyed per organisation. Read-only previews never write. */
function useLocalState<T>(key: string, fallback: T, readOnly?: boolean) {
  const [value, setValue] = useState<T>(() => loadJSON(key, fallback))
  useEffect(() => { setValue(loadJSON(key, fallback)) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = useCallback((v: T | ((p: T) => T)) => {
    if (readOnly) return
    setValue((p) => {
      const next = typeof v === 'function' ? (v as (p: T) => T)(p) : v
      saveJSON(key, next)
      return next
    })
  }, [key, readOnly])
  return [value, set] as const
}

function downloadText(filename: string, text: string, mime = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch {
    const ta = document.createElement('textarea')
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
    document.body.appendChild(ta); ta.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    ta.remove()
    return ok
  }
}
async function sha256Hex(text: string): Promise<string> {
  if (crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Non-crypto fallback for insecure contexts — labelled wherever displayed.
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return `fnv1a-${(h >>> 0).toString(16).padStart(8, '0')}`
}
const csvCell = (v: string | number) => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const toCsv = (headers: string[], rows: (string | number)[][]) =>
  [headers.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n')

function Pill({ text, tone }: { text: string; tone: 'red' | 'amber' | 'green' | 'blue' | 'slate' }) {
  const bg = { red: '#fee2e2', amber: '#fef3c7', green: '#dcfce7', blue: '#dbeafe', slate: '#e2e8f0' }[tone]
  const fg = { red: '#b91c1c', amber: '#b45309', green: '#15803d', blue: '#1d4ed8', slate: '#475569' }[tone]
  return <span className="badge" style={{ background: bg, color: fg }}>{text}</span>
}
function Section({ title, sub, icon: Icon, children, badge }: {
  title: string; sub?: string; icon: LucideIcon; children: React.ReactNode; badge?: React.ReactNode
}) {
  return (
    <section className={card}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-lg font-extrabold flex items-center gap-2"><Icon size={19} />{title}</h2>
        {badge}
      </div>
      {sub && <p className="text-sm mt-1 max-w-3xl" style={muted}>{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}
function Stat({ label, value, sub, icon: Icon }: { label: string; value: string | number; sub: string; icon: LucideIcon }) {
  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-[13px] font-semibold" style={muted}><Icon size={16} />{label}</div>
      <div className="text-2xl font-black mt-1 break-words">{value}</div>
      <div className="text-[13px]" style={muted}>{sub}</div>
    </div>
  )
}
function Meter({ pct, label }: { pct: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const colour = clamped >= 100 ? '#dc2626' : clamped >= 80 ? '#f59e0b' : '#16a34a'
  return (
    <div>
      <div className="h-3 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}
        role="progressbar" aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full rounded-full" style={{ width: `${clamped}%`, background: colour }} />
      </div>
      <div className="text-[13px] font-semibold mt-1" style={muted}>{label} — {clamped.toFixed(0)}%</div>
    </div>
  )
}
function Toggle({ label, sub, checked, onChange, disabled }: {
  label: string; sub?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean
}) {
  return (
    <label className="flex items-start justify-between gap-3 py-2.5 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
      <span className="min-w-0">
        <span className="block text-sm font-bold">{label}</span>
        {sub && <span className="block text-[13px]" style={muted}>{sub}</span>}
      </span>
      <input type="checkbox" className="mt-1 shrink-0" style={{ width: 20, height: 20 }}
        checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
    </label>
  )
}
function CopyButton({ text, label = 'Copy', notify, className = 'btn-ghost' }: {
  text: string; label?: string; notify: Notify; className?: string
}) {
  return (
    <button type="button" className={className} onClick={async () => {
      const ok = await copyText(text)
      notify(ok ? 'success' : 'error', ok ? 'Copied to clipboard.' : 'Copy failed — select the text manually.')
    }}><Copy size={16} />{label}</button>
  )
}
function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  return online
}
interface StorageEntry { key: string; raw: string; bytes: number }
function scanStorage(match: (key: string) => boolean): StorageEntry[] {
  const out: StorageEntry[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !match(key)) continue
      const raw = localStorage.getItem(key) ?? ''
      out.push({ key, raw, bytes: new Blob([key + raw]).size })
    }
  } catch { /* storage blocked */ }
  return out.sort((a, b) => a.key.localeCompare(b.key))
}

// ── 1. Security & Trust ─────────────────────────────────────────────────────
const AUDIT_ROWS: { event: string; where: string; why: string }[] = [
  { event: 'Sign-in, sign-out, failed sign-in', where: 'Auth provider log + Audit Trail', why: 'Spot credential attacks and shared logins.' },
  { event: 'Role assigned / changed / revoked', where: 'Audit Trail', why: 'Proves who granted access, and when.' },
  { event: 'Participant record viewed or edited', where: 'Audit Trail', why: 'NDIS privacy accountability for care records.' },
  { event: 'Incident created, escalated, closed', where: 'Incidents + Audit Trail', why: 'Reportable-incident timelines must be provable.' },
  { event: 'Medication administered / refused / error', where: 'eMAR + Audit Trail', why: 'Medication safety and coronial-grade records.' },
  { event: 'Roster published, shift swapped or cancelled', where: 'Roster history', why: 'Pay disputes and continuity-of-care questions.' },
  { event: 'Export or download (CSV, PDF, backup)', where: 'Audit Trail', why: 'Data leaving the system should never be invisible.' },
  { event: 'Invite sent, accepted, expired', where: 'Members + Audit Trail', why: 'Owner-approved access needs a paper trail.' },
  { event: 'Billing plan or payment method changed', where: 'Stripe + Billing page', why: 'Money movement stays attributable.' },
  { event: 'AI assistant used (feature + org, not prompt text)', where: 'AI usage counters', why: 'Quota, cost and guardrail review without storing prompts.' },
]
interface SecurityPrefs {
  mfaPrompt: boolean; sessionMinutes: number; reauthSensitive: boolean
  deviceReview: boolean; lastReauthTest?: string; auditReviewed: Record<string, boolean>
}
// Backup export / restore preview logic lives in src/lib/orgBackup.ts:
// org-scoped, admin-only, secret-stripped, checksum-verified, and a backup
// for another organisation is refused rather than re-scoped.

function SecurityTab(ctx: TabCtx) {
  const online = useOnline()
  const [probe, setProbe] = useState(0)
  const [swState, setSwState] = useState('Checking…')
  const [storageEst, setStorageEst] = useState('—')
  const [prefs, setPrefs] = useLocalState<SecurityPrefs>(ueKey(ctx.orgId, 'security-prefs'),
    { mfaPrompt: true, sessionMinutes: 60, reauthSensitive: true, deviceReview: false, auditReviewed: {} }, ctx.readOnly)
  const [reauthOpen, setReauthOpen] = useState(false)
  const [importText, setImportText] = useState('')
  const [preview, setPreview] = useState<RestorePreview | null>(null)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [backupBusy, setBackupBusy] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const backupAdmin = isBackupAdmin(ctx.role)

  useEffect(() => {
    let live = true
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration()
        .then((r) => { if (live) setSwState(r ? `Registered (${r.scope})` : 'Not registered on this device yet') })
        .catch(() => { if (live) setSwState('Registration check failed') })
    } else setSwState('Not supported in this browser')
    navigator.storage?.estimate?.()
      .then((e) => { if (live) setStorageEst(`${fmtBytes(e.usage ?? 0)} used of ${fmtBytes(e.quota ?? 0)} available`) })
      .catch(() => { if (live) setStorageEst('Estimate unavailable') })
    return () => { live = false }
  }, [probe])

  const localEntries = useMemo(() => scanStorage((k) => backupKeyForOrg(k, ctx.orgId)), [probe, ctx.orgId]) // eslint-disable-line react-hooks/exhaustive-deps
  const reviewedCount = AUDIT_ROWS.filter((r) => prefs.auditReviewed[r.event]).length
  const patch = (p: Partial<SecurityPrefs>) => setPrefs((prev) => ({ ...prev, ...p }))

  const exportBackup = async () => {
    if (!backupAdmin) { ctx.notify('error', 'Organisation backup is admin only — a Developer or Org Admin must run it.'); return }
    setBackupBusy('export')
    try {
      const bundle = await buildOrgBackup({
        orgId: ctx.orgId, orgName: ctx.orgName, role: ctx.role, demo: ctx.demo,
        deviceEntries: scanStorage((k) => backupKeyForOrg(k, ctx.orgId))
          .map((e) => ({ key: e.key, value: e.raw })),
      })
      downloadText(backupFilename(ctx.orgName, ctx.orgId),
        JSON.stringify(bundle, null, 2), 'application/json')
      const audited = await logBackupAudit(ctx.orgId, 'backup_exported', {
        organisationName: ctx.orgName ?? null, totalRows: bundle.manifest.totalRows,
        deviceEntries: bundle.manifest.deviceEntryCount,
        skippedTables: bundle.manifest.skippedTables.map((t) => t.table),
        checksumSha256: bundle.checksumSha256,
      }, ctx.demo)
      ctx.notify('success',
        `Backup downloaded for ${ctx.orgName ?? 'this organisation'} — ${bundle.manifest.totalRows} live rows across ` +
        `${Object.keys(bundle.manifest.tableCounts).length} tables plus ${bundle.manifest.deviceEntryCount} device entries, ` +
        `checksum included${bundle.manifest.skippedTables.length ? `, ${bundle.manifest.skippedTables.length} table(s) skipped (see manifest in the file)` : ''}. ` +
        (ctx.demo ? 'Demo bundle: device/demo entries only. '
          : audited ? 'Export recorded in the audit log. '
            : 'Warning: the audit-log entry could not be recorded — check the Audit Trail. ') +
        'Store it somewhere private: it contains care records.')
    } catch (e) {
      ctx.notify('error', e instanceof Error ? e.message : 'Backup export failed.')
    } finally { setBackupBusy('') }
  }

  const validateImport = async (text: string) => {
    setBackupBusy('preview')
    try {
      const report = await previewRestore(text, {
        orgId: ctx.orgId, orgName: ctx.orgName, role: ctx.role, demo: ctx.demo,
      })
      setPreview(report)
      setRestoreOpen(false)
      await logBackupAudit(ctx.orgId,
        report.ok ? 'backup_restore_previewed' : 'backup_restore_refused', {
          backupOrganisationId: report.organisationId,
          totalRows: report.totalRows, deviceEntries: report.deviceEntries.length,
          conflicts: report.conflicts, fatal: report.fatal,
        }, ctx.demo)
    } catch (e) {
      ctx.notify('error', e instanceof Error ? e.message : 'Restore preview failed.')
    } finally { setBackupBusy('') }
  }

  const restore = async () => {
    if (!preview?.ok || ctx.readOnly || !backupAdmin) return
    const written = restoreDeviceEntries(preview.deviceEntries, ctx.orgId)
    const audited = await logBackupAudit(ctx.orgId, 'backup_restored_device_entries', {
      backupOrganisationId: preview.organisationId, exportedAt: preview.exportedAt,
      deviceEntriesWritten: written, liveRowsPreviewOnly: preview.totalRows,
    }, ctx.demo)
    setRestoreOpen(false)
    ctx.notify('success',
      `Restored ${written} device entries for ${ctx.orgName ?? 'this organisation'}. ` +
      (preview.totalRows
        ? `${preview.totalRows} live rows were previewed only and were NOT imported — live recovery uses Supabase backups / a reviewed import. `
        : '') +
      (ctx.demo ? '' : audited ? 'Restore recorded in the audit log. ' : 'Warning: the audit-log entry could not be recorded. ') +
      'Reload ForgeSync so every page picks the restored settings up.')
    setProbe((p) => p + 1)
  }

  const statusRows: { name: string; state: string; tone: 'green' | 'amber' | 'slate'; note: string }[] = [
    { name: 'App shell (this page)', state: 'Loaded', tone: 'green', note: 'You are looking at it — no fake uptime numbers here.' },
    { name: 'Connection', state: online ? 'Online' : 'Offline', tone: online ? 'green' : 'amber', note: online ? 'Live data can sync.' : 'Offline queue keeps capturing on-device.' },
    { name: 'Secure context (HTTPS)', state: window.isSecureContext ? 'Yes' : 'No', tone: window.isSecureContext ? 'green' : 'amber', note: 'Required for push, install and crypto features.' },
    { name: 'Service worker / PWA shell', state: swState.startsWith('Registered') ? 'Registered' : 'Not registered', tone: swState.startsWith('Registered') ? 'green' : 'amber', note: swState },
    { name: 'Notifications permission', state: 'Notification' in window ? Notification.permission : 'unsupported', tone: 'Notification' in window && Notification.permission === 'granted' ? 'green' : 'slate', note: 'Managed in the Push Notifications tab.' },
    { name: 'Device storage', state: storageEst, tone: 'slate', note: `${localEntries.length} ForgeSync device keys, ${fmtBytes(localEntries.reduce((s, e) => s + e.bytes, 0))} total.` },
    { name: 'Organisation scope', state: ctx.orgName ?? ctx.orgId ?? 'No organisation selected', tone: ctx.orgId ? 'green' : 'amber', note: `Role: ${roleLabel(ctx.role)}${ctx.demo ? ' · DEMO data' : ''}${ctx.readOnly ? ' · read-only preview' : ''}` },
  ]

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Connection" value={online ? 'Online' : 'Offline'} sub="Live from this device" icon={ShieldCheck} />
        <Stat label="Audit coverage reviewed" value={`${reviewedCount}/${AUDIT_ROWS.length}`} sub="Ticked off below, saved on device" icon={History} />
        <Stat label="Device data keys" value={localEntries.length} sub="Included in backup export" icon={Database} />
        <Stat label="Session prompt" value={`${prefs.sessionMinutes} min`} sub={prefs.mfaPrompt ? 'MFA prompt on' : 'MFA prompt off'} icon={Timer} />
      </div>

      <Section title="Status — checked on this device, right now" icon={ShieldCheck}
        sub="Real probes, not a marketing status page. Server-side health (database, AI providers, Stripe) is verified in their own consoles; this page never invents uptime."
        badge={<button type="button" className="btn-ghost" onClick={() => setProbe((p) => p + 1)}><RefreshCw size={16} />Re-check</button>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[620px]">
            <thead><tr className="text-left" style={muted}><th className="py-2 pr-3">Component</th><th className="py-2 pr-3">State</th><th className="py-2">What it means</th></tr></thead>
            <tbody>
              {statusRows.map((r) => (
                <tr key={r.name} className="border-t" style={{ borderColor: 'var(--border)' }}>
                  <td className="py-2.5 pr-3 font-bold">{r.name}</td>
                  <td className="py-2.5 pr-3"><Pill text={r.state} tone={r.tone} /></td>
                  <td className="py-2.5" style={muted}>{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Trust, privacy & where your data lives" icon={ShieldCheck}
        sub="Plain-English data map. This is a design statement to verify against the live system, not a certification, accreditation or legal privacy policy."
        badge={<Pill text="NO FALSE CLAIMS" tone="amber" />}>
        <div className="p-4 rounded-2xl border-2 mb-4" style={{ borderColor: '#f59e0b' }} role="note">
          <p className="font-extrabold flex items-center gap-2">
            <TriangleAlert size={17} color="#b45309" />Before real care data goes in
          </p>
          <p className="text-sm mt-1" style={muted}>
            The support-worker isolation, form and clock live test <b style={{ color: 'var(--text)' }}>passed on
            28 December 2026</b>: the test worker saw only the assigned participant, no unassigned participant,
            no other organisation and no admin/finance, and clock/progress-note saves persisted live. Real-data
            onboarding still waits for the backup drill, independent legal review and billing readiness. Migration
            0022 depth tables were applied 28 December 2026 with RLS and no anon access.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[620px]">
            <thead><tr className="text-left" style={muted}><th className="py-2 pr-3">What</th><th className="py-2 pr-3">Where it lives</th><th className="py-2">What that means</th></tr></thead>
            <tbody>
              {[
                ['Live care records, rosters, memberships', 'Supabase (Postgres + Auth)', 'Row-level security scopes every record to one organisation; support workers are further limited to assigned participants/shifts.'],
                ['The app itself (pages, code, PWA shell)', 'Cloudflare Pages', 'Cloudflare serves the app shell only. Care records are not stored in the app bundle; they are fetched from Supabase after sign-in.'],
                ['Offline queues, preferences, checklists', 'This device (browser storage)', 'Org-scoped keys on the device, included in the backup export below. Clearing browser data or losing the device loses unsynced queue items.'],
                ['Passwords, invite tokens, API keys', 'Supabase Auth / server secrets — never in exports', 'Backups exclude secret-bearing tables and strip secret-named fields. If a key ever appears in client code or a file, rotate it.'],
                ['Organisation custom code', 'Organisation settings, run sandboxed', 'Custom JS runs in a sandboxed iframe with no same-origin access; ?safe-mode=1 disables custom code, layouts and appearance.'],
                ['Backups you download here', 'Wherever you store the JSON file', 'The file contains care records for one organisation. Treat it like a care record: private storage, limited access, delete old copies.'],
              ].map(([what, where, means]) => (
                <tr key={what} className="border-t" style={{ borderColor: 'var(--border)' }}>
                  <td className="py-2.5 pr-3 font-bold">{what}</td>
                  <td className="py-2.5 pr-3">{where}</td>
                  <td className="py-2.5" style={muted}>{means}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="space-y-2 text-sm mt-4" style={muted}>
          <li>• <b style={{ color: 'var(--text)' }}>Not claimed:</b> no security certification, no penetration-test result, no data-residency guarantee and no point-in-time recovery promise is made on this page. Database backup/retention depends on the Supabase plan in use — check it in the Supabase console.</li>
          <li>• <b style={{ color: 'var(--text)' }}>Audit trail:</b> key actions (including backup export, restore preview/refusal and device restore) are written to the organisation audit log when live. It is evidence, not a guarantee that every screen view is recorded.</li>
          <li>• <b style={{ color: 'var(--text)' }}>Your obligations still apply:</b> privacy consent, NDIS Practice Standards, worker screening and reportable-incident duties sit with the provider; ForgeSync records the evidence, it does not discharge the obligation.</li>
        </ul>
      </Section>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <Section title="Privacy & security design" icon={Lock}
          sub="How ForgeSync is built to protect care data. Each line is a design commitment to verify in the live app — not a certification claim.">
          <ul className="space-y-2.5 text-sm">
            {[
              ['Owner-approved access', 'Nobody joins an organisation without an invite or owner approval; roles are assigned, never self-claimed. Invitations are bound to the invited email — a forwarded link cannot be accepted by a different account (migration 0018).'],
              ['Organisation isolation', 'Every live record is organisation-scoped and row-level-security (RLS) enforced in Supabase, so one provider cannot read another\u2019s data through the app or the API.'],
              ['Support workers see less', 'Support workers are assigned-only: their assigned participants and shifts, plus Forge AI and the First Aid Hub — no billing, no payroll exports, no admin centres (this page enforces that too).'],
              ['Custom code is sandboxed', 'Organisation custom JavaScript runs only inside a sandboxed iframe (allow-scripts, no same-origin access) and can talk to the app only through navigate/toast messages. Trusted main-thread JS is deliberately not shipped.'],
              ['Safe-mode escape hatch', 'Adding ?safe-mode=1 to the URL disables all custom code, custom layouts and organisation appearance for that visit — the way back in if an organisation\u2019s own customisation breaks its app.'],
              ['Secrets stay server-side', 'AI, Stripe and push private keys belong in server secrets, never in the browser bundle. If a key ever appears in client code, rotate it.'],
              ['Offline cache stays clean', 'The service worker caches the app shell only — API and auth responses are never cached on shared devices.'],
              ['Demo data is labelled', 'Sample rows always say DEMO. Nothing demo is ever presented as a real participant, worker or payment.'],
              ['No silent sends', 'Invites, messages and notifications are only sent by a real backend action you trigger — drafts on this page are copy-only.'],
            ].map(([t, d]) => (
              <li key={t} className="flex gap-2"><BadgeCheck size={17} color="#16a34a" className="shrink-0 mt-0.5" /><span><b>{t}.</b> <span style={muted}>{d}</span></span></li>
            ))}
          </ul>
        </Section>

        <Section title="MFA & session prompts" icon={Fingerprint}
          sub="Preferences saved on this device. Enforcement lives in the auth provider — use these prompts as the checklist for switching it on there."
          badge={<Pill text="DEVICE PREFERENCE" tone="blue" />}>
          <Toggle label="Prompt admins to enrol MFA (authenticator app)"
            sub="In Supabase: Authentication → Multi-Factor → enable TOTP, then require AAL2 for admin roles."
            checked={prefs.mfaPrompt} disabled={ctx.readOnly} onChange={(v) => patch({ mfaPrompt: v })} />
          <Toggle label="Re-authenticate before sensitive actions"
            sub="Exports, role changes, billing and backup restore should ask for password/MFA again."
            checked={prefs.reauthSensitive} disabled={ctx.readOnly} onChange={(v) => patch({ reauthSensitive: v })} />
          <Toggle label="Monthly device & session review reminder"
            sub="Review signed-in devices; revoke anything lost, shared or ex-staff."
            checked={prefs.deviceReview} disabled={ctx.readOnly} onChange={(v) => patch({ deviceReview: v })} />
          <label className="block text-sm font-bold mt-3">Idle session prompt after
            <select className="input mt-1.5" value={prefs.sessionMinutes} disabled={ctx.readOnly}
              onChange={(e) => patch({ sessionMinutes: Number(e.target.value) })}>
              {[15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <button type="button" className="btn-ghost" onClick={() => setReauthOpen(true)}><KeyRound size={16} />Test re-auth prompt</button>
            <span className="text-[13px]" style={muted}>Last test: {fmtDT(prefs.lastReauthTest)}</span>
          </div>
          {reauthOpen && (
            <div className="mt-4 p-4 rounded-2xl border-2" style={{ borderColor: '#f59e0b' }} role="alertdialog" aria-label="Re-authentication test">
              <p className="font-extrabold flex items-center gap-2"><TriangleAlert size={17} color="#b45309" />Confirm it\u2019s you</p>
              <p className="text-sm mt-1" style={muted}>
                This is the prompt shape sensitive actions should show. In production it must verify password or MFA
                with the auth provider — this test only proves the flow and records the time on this device.
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                <button type="button" className="btn-primary" onClick={() => { patch({ lastReauthTest: new Date().toISOString() }); setReauthOpen(false); ctx.notify('success', 'Re-auth prompt test recorded on this device.') }}>Yes, it\u2019s me</button>
                <button type="button" className="btn-ghost" onClick={() => setReauthOpen(false)}>Cancel</button>
              </div>
            </div>
          )}
        </Section>
      </div>

      <Section title="Audit coverage checklist" icon={History}
        sub="Tick each event type once you have seen it appear in the Audit Trail with actor, organisation and timestamp. Saved on this device; the audit log itself is the evidence.">
        <Meter pct={(reviewedCount / AUDIT_ROWS.length) * 100} label={`${reviewedCount} of ${AUDIT_ROWS.length} event types verified`} />
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-sm min-w-[720px]">
            <thead><tr className="text-left" style={muted}><th className="py-2 pr-3">Verified</th><th className="py-2 pr-3">Event</th><th className="py-2 pr-3">Captured where</th><th className="py-2">Why it matters</th></tr></thead>
            <tbody>
              {AUDIT_ROWS.map((r) => (
                <tr key={r.event} className="border-t" style={{ borderColor: 'var(--border)' }}>
                  <td className="py-2.5 pr-3">
                    <input type="checkbox" style={{ width: 19, height: 19 }} disabled={ctx.readOnly}
                      checked={!!prefs.auditReviewed[r.event]} aria-label={`Verified: ${r.event}`}
                      onChange={(e) => patch({ auditReviewed: { ...prefs.auditReviewed, [r.event]: e.target.checked } })} />
                  </td>
                  <td className="py-2.5 pr-3 font-bold">{r.event}</td>
                  <td className="py-2.5 pr-3" style={muted}>{r.where}</td>
                  <td className="py-2.5" style={muted}>{r.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Organisation backup & restore preview" icon={Database}
        sub="Admin-only JSON bundle for the selected organisation: its live rows from allowlisted tables (scoped by organisation, RLS-enforced, secrets/tokens/keys excluded) plus this device\u2019s org-scoped entries, with a SHA-256 checksum and a manifest of anything skipped. Restore previews counts and conflicts first and refuses a backup belonging to another organisation."
        badge={<Pill text={backupAdmin ? 'ADMIN ONLY · JSON · SHA-256' : 'ADMIN ONLY'} tone="blue" />}>
        {!backupAdmin && (
          <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-800 text-sm font-medium mb-4" role="note">
            Backup and restore are admin only. Your role ({roleLabel(ctx.role)}) can read this page, but a Developer
            or Org Admin of {ctx.orgName ?? 'this organisation'} must run an export or restore — the file contains care records.
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-primary" disabled={!backupAdmin || !!backupBusy} onClick={exportBackup}>
            <Download size={16} />{backupBusy === 'export' ? 'Exporting…' : `Download backup JSON${ctx.orgName ? ` — ${ctx.orgName}` : ''}`}
          </button>
          <button type="button" className="btn-ghost" disabled={!backupAdmin || ctx.readOnly || !!backupBusy}
            onClick={() => fileRef.current?.click()}><Upload size={16} />Choose backup file to preview…</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              if (f.size > 25 * 1024 * 1024) { ctx.notify('error', 'File is over 25 MB — refusing to load it in the browser.'); return }
              const text = await f.text()
              setImportText(text)
              await validateImport(text)
            }} />
        </div>
        <ol className="list-decimal pl-5 text-sm space-y-1.5 mt-4" style={muted}>
          <li><b style={{ color: 'var(--text)' }}>Export</b> before switching devices, clearing browser data, or handing a shared device to someone else. The file is named for this organisation and the export is audit-logged when live.</li>
          <li><b style={{ color: 'var(--text)' }}>Store privately</b> — the bundle contains this organisation\u2019s care records and queued offline notes. Treat the file like a care record. It contains no passwords, invite tokens or API keys.</li>
          <li><b style={{ color: 'var(--text)' }}>Preview before restore</b> — choose the file and read the counts, conflicts and warnings. A backup for a different organisation is refused outright; it is never merged or re-scoped into the selected organisation.</li>
          <li><b style={{ color: 'var(--text)' }}>Honest restore limit</b> — confirming a restore writes back <b style={{ color: 'var(--text)' }}>device entries only</b> (preferences, queues, checklists; demo bundles restore the same way). Live table rows are preview-only: a browser import cannot safely respect foreign-key order, memberships/roles or audit history. Live disaster recovery uses Supabase database backups or a deliberate, reviewed import.</li>
          <li><b style={{ color: 'var(--text)' }}>Reload</b> after restoring so every page re-reads its settings, then check the Offline tab for any queued items.</li>
        </ol>
        <label className="block text-sm font-bold mt-4">…or paste backup JSON to preview
          <textarea className="input mt-1.5" rows={4} value={importText} disabled={!backupAdmin || ctx.readOnly}
            onChange={(e) => setImportText(e.target.value)} placeholder='{"app":"forgesync-org-backup", …}' />
        </label>
        <button type="button" className="btn-ghost mt-3"
          disabled={!backupAdmin || ctx.readOnly || !importText.trim() || !!backupBusy}
          onClick={() => validateImport(importText)}>
          <ClipboardCheck size={16} />{backupBusy === 'preview' ? 'Previewing…' : 'Preview restore'}
        </button>
        {preview && (
          <div className="mt-4 p-4 rounded-2xl border" style={{ borderColor: preview.ok ? '#16a34a' : '#dc2626' }} role="status">
            <p className="font-extrabold flex items-center gap-2">
              {preview.ok ? <CheckCircle2 size={17} color="#16a34a" /> : <TriangleAlert size={17} color="#dc2626" />}
              {preview.ok ? 'Restore preview — check the counts, then confirm' : 'Restore refused — nothing was changed'}
            </p>
            <p className="text-sm mt-1" style={muted}>
              Backup for {preview.organisationName ?? preview.organisationId ?? 'unknown organisation'}
              {preview.demo ? ' (DEMO bundle)' : ''}, exported {fmtDT(preview.exportedAt)}.
              Checksum: {preview.checksum === 'verified' ? 'verified — file matches what was exported'
                : preview.checksum === 'mismatch' ? 'MISMATCH — edited or corrupted since export' : 'not present — integrity unverified'}.
            </p>
            {preview.fatal.map((l) => (
              <p key={l} className="text-sm font-semibold mt-2" style={{ color: '#b91c1c' }}>• {l}</p>
            ))}
            {preview.warnings.map((l) => (
              <p key={l} className="text-sm mt-2" style={{ color: '#b45309' }}>• {l}</p>
            ))}
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-sm min-w-[520px]">
                <thead><tr className="text-left" style={muted}><th className="py-2 pr-3">Section</th><th className="py-2 pr-3">Rows / entries</th><th className="py-2">Restore behaviour</th></tr></thead>
                <tbody>
                  {preview.sections.map((sec) => (
                    <tr key={sec.name} className="border-t" style={{ borderColor: 'var(--border)' }}>
                      <td className="py-2 pr-3 font-bold">{sec.name}</td>
                      <td className="py-2 pr-3">{sec.count}</td>
                      <td className="py-2" style={muted}>{sec.note ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="text-sm mt-3 space-y-1" style={muted}>
              <li>• Overwrite warning: {preview.deviceOverwrites} device entr{preview.deviceOverwrites === 1 ? 'y' : 'ies'} on this device would be overwritten with different values.</li>
              {preview.conflictsChecked
                ? preview.conflicts.length
                  ? preview.conflicts.map((c) => (
                    <li key={c.table}>• Conflict: {c.existing} of {c.incoming} incoming “{c.table}” rows already exist in {ctx.orgName ?? 'this organisation'} — a live import would clash/overwrite those records.</li>
                  ))
                  : <li>• No live id conflicts found in the selected organisation.</li>
                : <li>• Live conflict check not run ({ctx.demo ? 'demo mode' : 'no live rows to compare'}).</li>}
              <li>• Live rows ({preview.totalRows}) are preview-only and will not be imported by confirming below.</li>
            </ul>
            {preview.ok && (
              <button type="button" className="btn-primary mt-4" disabled={ctx.readOnly || !backupAdmin}
                onClick={() => setRestoreOpen(true)}>
                <Upload size={16} />Review & confirm restore…
              </button>
            )}
          </div>
        )}
        <Dialogue open={restoreOpen && !!preview?.ok} title="Confirm restore" size="medium" dirty={false}
          onClose={() => setRestoreOpen(false)}
          footer={(
            <div className="flex flex-wrap gap-2 justify-end">
              <button type="button" className="btn-ghost" onClick={() => setRestoreOpen(false)}>Cancel — change nothing</button>
              <button type="button" className="btn-primary" disabled={ctx.readOnly || !backupAdmin} onClick={restore}>
                <Upload size={16} />Restore device entries
              </button>
            </div>
          )}>
          {preview && (
            <div className="space-y-3 text-sm">
              <p>
                Restore the backup for <b>{preview.organisationName ?? ctx.orgName ?? 'this organisation'}</b>{' '}
                (exported {fmtDT(preview.exportedAt)}) into the selected organisation?
              </p>
              <ul className="space-y-1.5" style={muted}>
                <li>• <b style={{ color: 'var(--text)' }}>{preview.deviceEntries.length} device entries</b> will be written on this device; {preview.deviceOverwrites} overwrite different current values.</li>
                <li>• <b style={{ color: 'var(--text)' }}>{preview.totalRows} live rows</b> across {preview.sections.filter((x) => x.name !== 'device entries').length} sections are preview-only and will <b style={{ color: 'var(--text)' }}>not</b> be imported.</li>
                {preview.conflicts.map((c) => (
                  <li key={c.table}>• {c.existing} of {c.incoming} “{c.table}” rows already exist here — noted for a reviewed live import, not overwritten now.</li>
                ))}
                <li>• The restore is audit-logged when live. Reload ForgeSync afterwards.</li>
              </ul>
            </div>
          )}
        </Dialogue>
      </Section>
    </div>
  )
}

// ── 2. Push Notifications ───────────────────────────────────────────────────
interface PushPrefs {
  shiftReminders: boolean; rosterChanges: boolean; incidents: boolean
  messages: boolean; medication: boolean; leadMinutes: number
  quietFrom: string; quietTo: string
}
const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || ''
function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}

function PushTab(ctx: TabCtx) {
  const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window
  const [permission, setPermission] = useState<string>('Notification' in window ? Notification.permission : 'unsupported')
  const [subscription, setSubscription] = useState<PushSubscription | null>(null)
  const [endpointHash, setEndpointHash] = useState('')
  const [busy, setBusy] = useState('')
  const [testShown, setTestShown] = useState(false)
  const [prefs, setPrefs] = useLocalState<PushPrefs>(ueKey(ctx.orgId, 'push-prefs'),
    { shiftReminders: true, rosterChanges: true, incidents: true, messages: true, medication: false, leadMinutes: 60, quietFrom: '21:00', quietTo: '06:00' },
    ctx.readOnly)
  const patch = (p: Partial<PushPrefs>) => setPrefs((prev) => ({ ...prev, ...p }))

  const refreshSubscription = useCallback(async () => {
    if (!('serviceWorker' in navigator)) return
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      const sub = reg ? await reg.pushManager.getSubscription() : null
      setSubscription(sub)
      setEndpointHash(sub ? (await sha256Hex(sub.endpoint)).slice(0, 16) : '')
    } catch { setSubscription(null) }
  }, [])
  useEffect(() => { refreshSubscription() }, [refreshSubscription])

  const requestPermission = async () => {
    if (!('Notification' in window)) { ctx.notify('error', 'This browser does not support notifications.'); return }
    const result = await Notification.requestPermission()
    setPermission(result)
    ctx.notify(result === 'granted' ? 'success' : 'info',
      result === 'granted' ? 'Notification permission granted on this device.'
        : result === 'denied' ? 'Permission denied — re-enable it in the browser site settings, then come back.'
          : 'Permission not decided yet.')
  }

  const subscribe = async () => {
    if (!VAPID_PUBLIC_KEY) { ctx.notify('error', 'No VAPID public key configured yet — follow the setup steps below.'); return }
    setBusy('subscribe')
    try {
      if (Notification.permission !== 'granted') await requestPermission()
      if (Notification.permission !== 'granted') return
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'))
      await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      })
      setSubscription(sub)
      setEndpointHash((await sha256Hex(sub.endpoint)).slice(0, 16))
      ctx.notify('success', 'This device is subscribed. Copy the subscription JSON below to your backend so the server can actually send to it — nothing was sent anywhere by this page.')
    } catch (err) {
      ctx.notify('error', `Subscribe failed: ${err instanceof Error ? err.message : 'unknown error'}. Check the VAPID key matches the server private key.`)
    } finally { setBusy('') }
  }

  const unsubscribe = async () => {
    if (!subscription) return
    setBusy('unsubscribe')
    try {
      await subscription.unsubscribe()
      setSubscription(null); setEndpointHash('')
      ctx.notify('success', 'Unsubscribed on this device. Also delete the stored subscription server-side so sends stop cleanly.')
    } catch { ctx.notify('error', 'Unsubscribe failed — try again, or clear site data in browser settings.') }
    finally { setBusy('') }
  }

  const testLocal = async () => {
    setTestShown(true)
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      ctx.notify('info', 'Local test preview shown below. Grant permission to see a real device notification.')
      return
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg) await reg.showNotification('ForgeSync test notification', {
        body: 'Local test only — generated on this device, not sent by a server.',
        icon: '/icon.svg', tag: 'forgesync-test',
      })
      else new Notification('ForgeSync test notification', { body: 'Local test only — generated on this device, not sent by a server.' })
      ctx.notify('success', 'Local test notification shown. This proves permission + display, not server push delivery.')
    } catch { ctx.notify('error', 'Could not show a notification — check browser/OS notification settings for this site.') }
  }

  const subJson = subscription ? JSON.stringify(subscription.toJSON(), null, 2) : ''
  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Browser support" value={supported ? 'Supported' : 'Not supported'} sub="Notification + service worker + PushManager" icon={Smartphone} />
        <Stat label="Permission" value={permission} sub="For this site, on this device" icon={Bell} />
        <Stat label="Push subscription" value={subscription ? 'Active' : 'None'} sub={subscription ? `Endpoint hash ${endpointHash}…` : 'Subscribe below once VAPID is set'} icon={BellRing} />
        <Stat label="VAPID public key" value={VAPID_PUBLIC_KEY ? 'Configured' : 'Missing'} sub={VAPID_PUBLIC_KEY ? 'VITE_VAPID_PUBLIC_KEY is set' : 'Setup steps below'} icon={KeyRound} />
      </div>

      <Section title="This device" icon={BellRing}
        sub="Real Web Push subscription via the service worker. A subscription alone receives nothing until your server stores it and sends with the matching private VAPID key — this page never fakes a send."
        badge={<Pill text={window.isSecureContext ? 'HTTPS OK' : 'NEEDS HTTPS'} tone={window.isSecureContext ? 'green' : 'amber'} />}>
        {!supported && (
          <p className="text-sm font-semibold" role="alert">
            This browser cannot do Web Push (common in in-app webviews). Open ForgeSync in Chrome/Edge, or on iPhone
            add it to the Home Screen first (iOS 16.4+), then enable notifications from the installed app.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-ghost" disabled={!supported} onClick={requestPermission}><Bell size={16} />Request permission</button>
          <button type="button" className="btn-primary" disabled={!supported || !VAPID_PUBLIC_KEY || busy === 'subscribe' || ctx.readOnly} onClick={subscribe}>
            <BellRing size={16} />{busy === 'subscribe' ? 'Subscribing…' : subscription ? 'Re-subscribe this device' : 'Subscribe this device'}
          </button>
          {subscription && (
            <button type="button" className="btn-ghost" disabled={busy === 'unsubscribe' || ctx.readOnly} onClick={unsubscribe}>
              {busy === 'unsubscribe' ? 'Unsubscribing…' : 'Unsubscribe'}
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={testLocal}><CheckCircle2 size={16} />Send local test notification</button>
        </div>
        {testShown && (
          <div className="mt-4 p-4 rounded-2xl border max-w-md" style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }} role="status">
            <p className="font-extrabold text-sm flex items-center gap-2"><Bell size={15} />ForgeSync <span className="font-semibold" style={muted}>· now · local test</span></p>
            <p className="text-sm mt-1" style={muted}>Shift reminder preview — your next shift starts in {prefs.leadMinutes} minutes. (Preview only; no server sent this.)</p>
          </div>
        )}
        {subscription && (
          <div className="mt-4">
            <p className="text-sm font-bold">Subscription JSON for your backend <Pill text="TREAT AS PRIVATE" tone="amber" /></p>
            <p className="text-[13px] mt-1" style={muted}>
              Store this against the signed-in user + organisation server-side (with the preferences below), then send
              using the private VAPID key from server secrets. Anyone holding this endpoint can attempt to push to the device.
            </p>
            <pre className="mt-2 p-3 rounded-xl text-[12px] overflow-x-auto" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>{subJson}</pre>
            <CopyButton text={subJson} label="Copy subscription JSON" notify={ctx.notify} />
          </div>
        )}
      </Section>

      {!VAPID_PUBLIC_KEY && (
        <Section title="Push setup — do this once" icon={KeyRound}
          sub="Until the public key is configured the Subscribe button stays disabled, honestly. The private key must never ship in the browser bundle."
          badge={<Pill text="SETUP REQUIRED" tone="amber" />}>
          <ol className="list-decimal pl-5 text-sm space-y-2">
            <li>Generate a key pair once: <code>npx web-push generate-vapid-keys</code></li>
            <li>In Cloudflare Pages → Settings → Environment variables, add <code>VITE_VAPID_PUBLIC_KEY</code> = the public key (safe to expose), then redeploy.</li>
            <li>Store the private key only as a server secret (e.g. <code>VAPID_PRIVATE_KEY</code> in Pages secrets / Supabase Edge Function secrets) with a <code>mailto:</code> subject.</li>
            <li>Add <code>push</code> and <code>notificationclick</code> handlers to the service worker so incoming pushes display and deep-link to the right page.</li>
            <li>Create a subscriptions table (user, organisation, endpoint, keys, preferences, created/last-seen) with row-level security; save the JSON above on subscribe, delete on unsubscribe or HTTP 410 from the push service.</li>
            <li>Send from a server function only (roster publish, shift reminder job, incident escalation) — honour quiet hours and per-user preferences, and log every send in the audit trail.</li>
            <li>Test end-to-end on a real phone: subscribe here, trigger a server send, confirm it arrives with the app closed.</li>
          </ol>
        </Section>
      )}

      <Section title="Notification preferences" icon={Bell}
        sub="Saved on this device and labelled as such. When server push is live, sync these to the subscription record so the sender honours them."
        badge={<Pill text="SAVED ON THIS DEVICE" tone="blue" />}>
        <div className="grid lg:grid-cols-2 gap-x-8">
          <div>
            <Toggle label="Shift reminders" sub="Before a rostered shift starts" checked={prefs.shiftReminders} disabled={ctx.readOnly} onChange={(v) => patch({ shiftReminders: v })} />
            <Toggle label="Roster changes" sub="New, swapped or cancelled shifts" checked={prefs.rosterChanges} disabled={ctx.readOnly} onChange={(v) => patch({ rosterChanges: v })} />
            <Toggle label="Incidents & escalations" sub="Urgent — consider exempting from quiet hours server-side" checked={prefs.incidents} disabled={ctx.readOnly} onChange={(v) => patch({ incidents: v })} />
          </div>
          <div>
            <Toggle label="Messages & handover" sub="Team messages and handover notes" checked={prefs.messages} disabled={ctx.readOnly} onChange={(v) => patch({ messages: v })} />
            <Toggle label="Medication round reminders" sub="For workers rostered to administer" checked={prefs.medication} disabled={ctx.readOnly} onChange={(v) => patch({ medication: v })} />
            <label className="block text-sm font-bold mt-3">Remind me before a shift
              <select className="input mt-1.5" value={prefs.leadMinutes} disabled={ctx.readOnly}
                onChange={(e) => patch({ leadMinutes: Number(e.target.value) })}>
                {[15, 30, 60, 120, 720].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : m === 60 ? '1 hour' : m === 120 ? '2 hours' : '12 hours (night before)'}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4 mt-4 max-w-xl">
          <label className="block text-sm font-bold">Quiet hours from
            <input type="time" className="input mt-1.5" value={prefs.quietFrom} disabled={ctx.readOnly} onChange={(e) => patch({ quietFrom: e.target.value })} /></label>
          <label className="block text-sm font-bold">Quiet hours until
            <input type="time" className="input mt-1.5" value={prefs.quietTo} disabled={ctx.readOnly} onChange={(e) => patch({ quietTo: e.target.value })} /></label>
        </div>
        <p className="text-[13px] mt-3" style={muted}>Quiet hours {prefs.quietFrom}–{prefs.quietTo} apply to non-urgent categories once server sending honours them.</p>
      </Section>
    </div>
  )
}

// ── 3. Offline Sync ─────────────────────────────────────────────────────────
interface QueueItem { id: string; kind: string; label: string; at?: string; payload?: Record<string, unknown> }
interface QueueView { key: string; bytes: number; items: QueueItem[] | null; rawPreview: string }
type ConflictChoice = 'keep-mine' | 'keep-server' | 'ask-later'

function readQueues(): QueueView[] {
  return scanStorage((k) => /queue|offline/i.test(k)).map((e) => {
    let items: QueueItem[] | null = null
    try {
      const parsed = JSON.parse(e.raw) as unknown
      if (Array.isArray(parsed)) {
        items = parsed.map((p, i) => {
          const rec = (p ?? {}) as Record<string, unknown>
          return {
            id: typeof rec.id === 'string' ? rec.id : `${e.key}#${i}`,
            kind: typeof rec.kind === 'string' ? rec.kind : 'action',
            label: typeof rec.label === 'string' ? rec.label : (typeof rec.kind === 'string' ? rec.kind : `Item ${i + 1}`),
            at: typeof rec.at === 'string' ? rec.at : undefined,
            payload: (rec.payload ?? {}) as Record<string, unknown>,
          }
        })
      }
    } catch { items = null }
    return { key: e.key, bytes: e.bytes, items, rawPreview: e.raw.slice(0, 600) }
  })
}

function OfflineTab(ctx: TabCtx) {
  const online = useOnline()
  const [queues, setQueues] = useState<QueueView[]>(() => readQueues())
  const [showRaw, setShowRaw] = useState<Record<string, boolean>>({})
  const [testNote, setTestNote] = useState('')
  const [lastRetry, setLastRetry] = useLocalState<string>(ueKey(ctx.orgId, 'last-retry'), '', ctx.readOnly)
  const [conflicts, setConflicts] = useLocalState<Record<string, ConflictChoice>>(ueKey(ctx.orgId, 'conflicts'), {}, ctx.readOnly)
  const [defaultPolicy, setDefaultPolicy] = useLocalState<ConflictChoice>(ueKey(ctx.orgId, 'conflict-policy'), 'ask-later', ctx.readOnly)
  const refresh = useCallback(() => setQueues(readQueues()), [])
  useEffect(() => { refresh() }, [refresh, online])
  const totalItems = queues.reduce((s, q) => s + (q.items?.length ?? 0), 0)

  const retrySync = () => {
    if (!online) { ctx.notify('error', 'Still offline — queue kept safe on this device. Retry once you have coverage.'); return }
    const detail = { orgId: ctx.orgId ?? null, keys: queues.map((q) => q.key), itemCount: totalItems, at: new Date().toISOString(), source: 'ultimate-elite' }
    window.dispatchEvent(new CustomEvent('forgesync:retry-sync', { detail }))
    setLastRetry(detail.at)
    ctx.notify('info', `Retry requested for ${totalItems} queued item(s) across ${queues.length} queue(s). The app sync handler processes them — this page does not clear queues it did not sync, so refresh in a moment to see what landed.`)
    setTimeout(refresh, 1500)
  }

  const discardItem = (queueKey: string, itemId: string) => {
    if (ctx.readOnly) return
    try {
      const parsed = JSON.parse(localStorage.getItem(queueKey) ?? '[]') as unknown
      if (!Array.isArray(parsed)) return
      const next = parsed.filter((p, i) => {
        const rec = (p ?? {}) as Record<string, unknown>
        return (typeof rec.id === 'string' ? rec.id : `${queueKey}#${i}`) !== itemId
      })
      localStorage.setItem(queueKey, JSON.stringify(next))
      refresh()
      ctx.notify('success', 'Queued item discarded from this device. It will not sync.')
    } catch { ctx.notify('error', 'Could not update that queue — storage may be blocked.') }
  }

  const queueTestNote = () => {
    if (ctx.readOnly) { ctx.notify('error', 'Read-only preview — nothing was queued.'); return }
    if (testNote.trim().length < 3) { ctx.notify('error', 'Write a test note first (at least 3 characters).'); return }
    try {
      const key = 'fs-offline-queue'
      const existing = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown[]
      existing.push({ id: uid(), kind: 'note', label: 'Shift note (Ultimate Elite test)', at: new Date().toISOString(), payload: { text: testNote.trim() } })
      localStorage.setItem(key, JSON.stringify(existing))
      setTestNote(''); refresh()
      ctx.notify('success', 'Test note queued in fs-offline-queue — same shape the Offline Centre uses. Retry sync or discard it below.')
    } catch { ctx.notify('error', 'Could not write to device storage.') }
  }

  const allItems = queues.flatMap((q) => (q.items ?? []).map((item) => ({ queueKey: q.key, item })))
  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Connection" value={online ? 'Online' : 'Offline'} sub={online ? 'Retry sync is available' : 'Capturing on-device'} icon={WifiOff} />
        <Stat label="Queues found" value={queues.length} sub="Device keys containing queue/offline" icon={Database} />
        <Stat label="Queued items" value={totalItems} sub="Waiting to reach the server" icon={ListChecks} />
        <Stat label="Last retry requested" value={lastRetry ? fmtDT(lastRetry) : 'Never'} sub="Event: forgesync:retry-sync" icon={RefreshCw} />
      </div>

      <Section title="Offline queues on this device" icon={WifiOff}
        sub="Every localStorage key containing “queue” or “offline”, read live. Retry dispatches a forgesync:retry-sync event with the queue keys for the app\u2019s sync handler — items are only removed by a handler that actually synced them, or by you discarding them."
        badge={<Pill text={online ? 'ONLINE' : 'OFFLINE'} tone={online ? 'green' : 'amber'} />}>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-primary" onClick={retrySync} disabled={totalItems === 0}>
            <RefreshCw size={16} />Retry sync now
          </button>
          <button type="button" className="btn-ghost" onClick={refresh}><RefreshCw size={16} />Refresh queues</button>
        </div>
        {queues.length === 0 && (
          <p className="text-sm mt-4" style={muted}>
            No queue/offline keys on this device yet — nothing captured offline. Queue a test note below to prove the flow.
          </p>
        )}
        <div className="space-y-4 mt-4">
          {queues.map((q) => (
            <div key={q.key} className="p-4 rounded-2xl border" style={{ borderColor: 'var(--border)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold text-sm break-all"><code>{q.key}</code></p>
                <span className="flex items-center gap-2">
                  <Pill text={q.items ? `${q.items.length} item(s)` : 'not a list'} tone={q.items?.length ? 'amber' : 'slate'} />
                  <Pill text={fmtBytes(q.bytes)} tone="slate" />
                  <button type="button" className="btn-ghost !py-1.5 !px-3 text-[12px]"
                    onClick={() => setShowRaw((p) => ({ ...p, [q.key]: !p[q.key] }))}>
                    {showRaw[q.key] ? 'Hide raw' : 'View raw'}
                  </button>
                </span>
              </div>
              {q.items && q.items.length > 0 ? (
                <ul className="mt-3 space-y-2 text-sm">
                  {q.items.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0">
                        <b>{item.label}</b> <span style={muted}>· {item.kind}{item.at ? ` · ${fmtDT(item.at)}` : ''}</span>
                        {typeof item.payload?.text === 'string' && (
                          <span className="block break-words" style={muted}>“{String(item.payload.text).slice(0, 140)}”</span>
                        )}
                      </span>
                      <button type="button" className="btn-ghost !py-1.5 !px-3 text-[12px]" disabled={ctx.readOnly}
                        aria-label={`Discard queued ${item.label}`} onClick={() => discardItem(q.key, item.id)}>
                        <Trash2 size={13} />Discard
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm mt-2" style={muted}>{q.items ? 'Empty — everything in this queue has synced or been discarded.' : 'Stored value is not a JSON list, so items cannot be listed safely. Raw view below.'}</p>
              )}
              {showRaw[q.key] && (
                <pre className="mt-3 p-3 rounded-xl text-[12px] overflow-x-auto whitespace-pre-wrap break-all"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>{q.rawPreview || '(empty)'}</pre>
              )}
            </div>
          ))}
        </div>
        <label className="block text-sm font-bold mt-5 max-w-2xl">Queue a test note (proves capture → retry → discard)
          <textarea className="input mt-1.5" rows={2} value={testNote} disabled={ctx.readOnly}
            onChange={(e) => setTestNote(e.target.value)} placeholder="e.g. Arrived 9:02, participant settled, kettle on…" />
        </label>
        <button type="button" className="btn-ghost mt-3" disabled={ctx.readOnly} onClick={queueTestNote}>
          <ListChecks size={16} />Queue test note on device
        </button>
      </Section>

      <Section title="Conflict resolution" icon={ClipboardCheck}
        sub="When the same record changed on the server while you were offline, the sync handler needs a rule. Choices are saved on this device per item; the server copy is fetched at sync time, so it is not shown (or invented) here."
        badge={<Pill text="SAVED ON THIS DEVICE" tone="blue" />}>
        <label className="block text-sm font-bold max-w-md">Default policy for new conflicts
          <select className="input mt-1.5" value={defaultPolicy} disabled={ctx.readOnly}
            onChange={(e) => setDefaultPolicy(e.target.value as ConflictChoice)}>
            <option value="ask-later">Ask me later (safest — hold for review)</option>
            <option value="keep-mine">Keep mine (device version wins)</option>
            <option value="keep-server">Keep server (server version wins)</option>
          </select>
        </label>
        <div className="grid sm:grid-cols-3 gap-3 mt-4 text-sm">
          {([
            ['keep-mine', 'Keep mine', 'Your offline edit overwrites the server at sync. Right for notes only you could have written.'],
            ['keep-server', 'Keep server', 'Your offline edit is dropped at sync. Right when a coordinator already fixed the record.'],
            ['ask-later', 'Ask later', 'Item is held out of sync until a person reviews both versions. Default for care records.'],
          ] as [ConflictChoice, string, string][]).map(([v, t, d]) => (
            <div key={v} className="p-3.5 rounded-2xl border" style={{ borderColor: defaultPolicy === v ? 'var(--primary)' : 'var(--border)' }}>
              <p className="font-extrabold">{t}</p><p className="mt-1" style={muted}>{d}</p>
            </div>
          ))}
        </div>
        {allItems.length === 0 ? (
          <p className="text-sm mt-4" style={muted}>No queued items right now, so no per-item choices to make. They will appear here automatically when the queue has items.</p>
        ) : (
          <div className="overflow-x-auto mt-4">
            <table className="w-full text-sm min-w-[680px]">
              <thead><tr className="text-left" style={muted}><th className="py-2 pr-3">Queued item (your version)</th><th className="py-2 pr-3">Server version</th><th className="py-2">If they conflict</th></tr></thead>
              <tbody>
                {allItems.slice(0, 25).map(({ queueKey, item }) => {
                  const choice = conflicts[item.id] ?? defaultPolicy
                  return (
                    <tr key={`${queueKey}:${item.id}`} className="border-t" style={{ borderColor: 'var(--border)' }}>
                      <td className="py-2.5 pr-3"><b>{item.label}</b><span className="block text-[13px]" style={muted}>{item.kind}{item.at ? ` · ${fmtDT(item.at)}` : ''}</span></td>
                      <td className="py-2.5 pr-3" style={muted}>Fetched at sync — not guessed here</td>
                      <td className="py-2.5">
                        <select className="input !w-auto" value={choice} disabled={ctx.readOnly}
                          aria-label={`Conflict choice for ${item.label}`}
                          onChange={(e) => setConflicts((p) => ({ ...p, [item.id]: e.target.value as ConflictChoice }))}>
                          <option value="ask-later">Ask me later</option>
                          <option value="keep-mine">Keep mine</option>
                          <option value="keep-server">Keep server</option>
                        </select>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {allItems.length > 25 && <p className="text-[13px] mt-2" style={muted}>Showing first 25 of {allItems.length} items — sync or discard to work through the rest.</p>}
          </div>
        )}
      </Section>
    </div>
  )
}

// ── 4. Integrations ─────────────────────────────────────────────────────────
type PayrollSystem = 'xero' | 'myob' | 'employment-hero' | 'keypay'
interface PayrollRow {
  id: string; employee: string; employeeId: string; date: string
  start: string; finish: string; breakMinutes: number; hours: number
  category: string; costCentre: string
}
const PAYROLL_SYSTEMS: Record<PayrollSystem, { name: string; note: string; headers: string[]; map: (r: PayrollRow) => (string | number)[] }> = {
  xero: {
    name: 'Xero',
    note: 'Timesheet import shape. Match Employee and Earnings Rate names exactly to Xero before importing.',
    headers: ['Employee', 'Earnings Rate', 'Date', 'Hours', 'Tracking Category 1'],
    map: (r) => [r.employee, r.category, r.date, r.hours, r.costCentre],
  },
  myob: {
    name: 'MYOB',
    note: 'Timesheet import shape. Employee names and payroll categories must already exist in MYOB.',
    headers: ['Employee', 'Date', 'Payroll Category', 'Hours', 'Job'],
    map: (r) => [r.employee, r.date, r.category, r.hours, r.costCentre],
  },
  'employment-hero': {
    name: 'Employment Hero',
    note: 'Timesheet import shape with start/finish and break. Employee ID must match the HR record.',
    headers: ['Employee ID', 'Employee Name', 'Date', 'Start Time', 'Finish Time', 'Break (minutes)', 'Hours', 'Work Type', 'Location'],
    map: (r) => [r.employeeId, r.employee, r.date, r.start, r.finish, r.breakMinutes, r.hours, r.category, r.costCentre],
  },
  keypay: {
    name: 'KeyPay',
    note: 'Timesheet import shape. Pay category and location must match KeyPay configuration.',
    headers: ['Employee', 'Employee ID', 'Date', 'Start', 'Finish', 'Break (minutes)', 'Hours', 'Pay Category', 'Location'],
    map: (r) => [r.employee, r.employeeId, r.date, r.start, r.finish, r.breakMinutes, r.hours, r.category, r.costCentre],
  },
}
const DEMO_PAYROLL_ROWS: PayrollRow[] = [
  { id: 'demo-1', employee: 'DEMO Worker A', employeeId: 'DEMO-001', date: '2026-12-21', start: '09:00', finish: '13:00', breakMinutes: 0, hours: 4, category: 'Ordinary Hours', costCentre: 'DEMO — Devonport' },
  { id: 'demo-2', employee: 'DEMO Worker B', employeeId: 'DEMO-002', date: '2026-12-21', start: '14:00', finish: '22:00', breakMinutes: 30, hours: 7.5, category: 'Afternoon Shift', costCentre: 'DEMO — Devonport' },
  { id: 'demo-3', employee: 'DEMO Worker A', employeeId: 'DEMO-001', date: '2026-12-22', start: '22:00', finish: '06:00', breakMinutes: 30, hours: 7.5, category: 'Sleepover', costCentre: 'DEMO — Supported Living' },
]
const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
const icsStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

function IntegrationsTab(ctx: TabCtx) {
  const [system, setSystem] = useState<PayrollSystem>('xero')
  const [mode, setMode] = useState<'demo' | 'template' | 'custom'>('demo')
  const [rows, setRows] = useLocalState<PayrollRow[]>(ueKey(ctx.orgId, 'payroll-rows'), DEMO_PAYROLL_ROWS, ctx.readOnly)
  const [cal, setCal] = useState({ title: 'Support shift', date: new Date().toISOString().slice(0, 10), start: '09:00', end: '13:00', location: '', description: '', weeks: 1 })
  const [feed, setFeed] = useLocalState<{ hash: string; createdAt: string } | null>(ueKey(ctx.orgId, 'calendar-feed'), null, ctx.readOnly)
  const [freshToken, setFreshToken] = useState('')
  const [invite, setInvite] = useState({ name: '', contact: '', role: 'support_worker', channel: 'email' as 'email' | 'sms', expiryDays: 7 })

  const activeRows = mode === 'template' ? [] : rows
  const spec = PAYROLL_SYSTEMS[system]
  const csv = useMemo(() => toCsv(spec.headers, activeRows.map(spec.map)), [spec, activeRows])
  const totalHours = activeRows.reduce((s, r) => s + (Number(r.hours) || 0), 0)
  const patchRow = (id: string, p: Partial<PayrollRow>) => { setMode('custom'); setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...p } : r))) }

  const downloadIcs = () => {
    if (!cal.title.trim() || !cal.date) { ctx.notify('error', 'Give the calendar event a title and date first.'); return }
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ForgeSync//Ultimate Elite//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      `X-WR-CALNAME:${icsEscape(ctx.orgName ?? 'ForgeSync')}`]
    for (let w = 0; w < Math.max(1, Math.min(52, cal.weeks)); w++) {
      const start = new Date(`${cal.date}T${cal.start || '09:00'}:00`)
      start.setDate(start.getDate() + w * 7)
      const end = new Date(`${cal.date}T${cal.end || '13:00'}:00`)
      end.setDate(end.getDate() + w * 7)
      if (end <= start) end.setDate(end.getDate() + 1) // overnight shift
      lines.push('BEGIN:VEVENT', `UID:${uid()}@forgesync`, `DTSTAMP:${icsStamp(new Date())}`,
        `DTSTART:${icsStamp(start)}`, `DTEND:${icsStamp(end)}`,
        `SUMMARY:${icsEscape(cal.title)}`,
        ...(cal.location ? [`LOCATION:${icsEscape(cal.location)}`] : []),
        ...(cal.description ? [`DESCRIPTION:${icsEscape(cal.description)}`] : []),
        'END:VEVENT')
    }
    lines.push('END:VCALENDAR')
    downloadText(`forgesync-calendar-${cal.date}.ics`, lines.join('\r\n'), 'text/calendar')
    ctx.notify('success', `Calendar file downloaded (${Math.max(1, Math.min(52, cal.weeks))} event(s)). Import it into Google/Outlook/Apple Calendar — nothing was sent.`)
  }

  const generateFeedToken = async () => {
    if (ctx.readOnly) return
    const bytes = new Uint8Array(24)
    crypto.getRandomValues(bytes)
    const token = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
    const hash = await sha256Hex(token)
    setFeed({ hash, createdAt: new Date().toISOString() })
    setFreshToken(token)
    ctx.notify('success', 'Feed token generated. Copy it now — only its SHA-256 hash is kept on this device, so it cannot be shown again.')
  }

  const orgName = ctx.orgName ?? 'your organisation'
  const inviteDraft = invite.channel === 'email'
    ? [
        `Subject: You're invited to ${orgName} on ForgeSync`,
        '',
        `Hi ${invite.name.trim() || '[name]'},`,
        '',
        `You've been invited to join ${orgName} on ForgeSync as a ${roleLabel(invite.role)}.`,
        'ForgeSync is where rosters, shift notes, incidents and handover live — you will only see the participants and shifts assigned to you.',
        '',
        'Accept your invite: [paste the invite link generated by your admin here]',
        `This invite expires in ${invite.expiryDays} day(s). If it has expired, ask your coordinator to re-issue it.`,
        '',
        'If you were not expecting this invite, ignore this email and let the sender know.',
        '',
        `— ${orgName} (via ForgeSync)`,
      ].join('\n')
    : `${orgName} invited you to ForgeSync as a ${roleLabel(invite.role)}. Accept here: [paste invite link] (expires in ${invite.expiryDays}d). Only your assigned shifts/participants will be visible. Not expecting this? Ignore this message.`

  return (
    <div className="space-y-5">
      <Section title="Payroll CSV export — Xero · MYOB · Employment Hero · KeyPay" icon={FileDown}
        sub="Generates a real CSV download in each system\u2019s timesheet shape. Rows are demo-labelled samples or your own edits saved on this device — always reconcile hours and category names against the payroll system before importing. No payroll portal login is needed or asked for."
        badge={<Pill text={mode === 'demo' ? 'DEMO ROWS' : mode === 'template' ? 'EMPTY TEMPLATE' : 'YOUR ROWS · DEVICE'} tone={mode === 'custom' ? 'blue' : 'amber'} />}>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Payroll system">
          {(Object.keys(PAYROLL_SYSTEMS) as PayrollSystem[]).map((s) => (
            <button key={s} type="button" role="tab" aria-selected={system === s}
              className={`pill ${system === s ? 'pill-active' : ''}`} onClick={() => setSystem(s)}>
              {PAYROLL_SYSTEMS[s].name}
            </button>
          ))}
        </div>
        <p className="text-[13px] mt-2" style={muted}>{spec.note}</p>
        <div className="flex flex-wrap gap-2 mt-3" role="tablist" aria-label="Row source">
          {([['demo', 'Demo sample rows'], ['custom', 'Edit my rows'], ['template', 'Empty template']] as const).map(([m, label]) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m}
              className={`pill ${mode === m ? 'pill-active' : ''}`} onClick={() => setMode(m)}>{label}</button>
          ))}
          <span className="text-sm font-semibold self-center" style={muted}>
            {activeRows.length} row(s) · {totalHours.toFixed(2)} total hours
          </span>
        </div>

        {mode !== 'template' && (
          <div className="overflow-x-auto mt-4">
            <table className="w-full text-sm min-w-[860px]">
              <thead><tr className="text-left" style={muted}>
                <th className="py-2 pr-2">Employee</th><th className="py-2 pr-2">ID</th><th className="py-2 pr-2">Date</th>
                <th className="py-2 pr-2">Start</th><th className="py-2 pr-2">Finish</th><th className="py-2 pr-2">Break (min)</th>
                <th className="py-2 pr-2">Hours</th><th className="py-2 pr-2">Category</th><th className="py-2 pr-2">Cost centre</th><th className="py-2" />
              </tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t" style={{ borderColor: 'var(--border)' }}>
                    <td className="py-1.5 pr-2"><input className="input !py-1.5 min-w-[150px]" value={r.employee} disabled={ctx.readOnly} aria-label="Employee" onChange={(e) => patchRow(r.id, { employee: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><input className="input !py-1.5 !w-24" value={r.employeeId} disabled={ctx.readOnly} aria-label="Employee ID" onChange={(e) => patchRow(r.id, { employeeId: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><input type="date" className="input !py-1.5 !w-40" value={r.date} disabled={ctx.readOnly} aria-label="Date" onChange={(e) => patchRow(r.id, { date: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><input type="time" className="input !py-1.5 !w-28" value={r.start} disabled={ctx.readOnly} aria-label="Start" onChange={(e) => patchRow(r.id, { start: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><input type="time" className="input !py-1.5 !w-28" value={r.finish} disabled={ctx.readOnly} aria-label="Finish" onChange={(e) => patchRow(r.id, { finish: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><input type="number" min={0} className="input !py-1.5 !w-20" value={r.breakMinutes} disabled={ctx.readOnly} aria-label="Break minutes" onChange={(e) => patchRow(r.id, { breakMinutes: Number(e.target.value) })} /></td>
                    <td className="py-1.5 pr-2"><input type="number" min={0} step={0.25} className="input !py-1.5 !w-20" value={r.hours} disabled={ctx.readOnly} aria-label="Hours" onChange={(e) => patchRow(r.id, { hours: Number(e.target.value) })} /></td>
                    <td className="py-1.5 pr-2"><input className="input !py-1.5 min-w-[140px]" value={r.category} disabled={ctx.readOnly} aria-label="Category" onChange={(e) => patchRow(r.id, { category: e.target.value })} /></td>
                    <td className="py-1.5 pr-2"><input className="input !py-1.5 min-w-[150px]" value={r.costCentre} disabled={ctx.readOnly} aria-label="Cost centre" onChange={(e) => patchRow(r.id, { costCentre: e.target.value })} /></td>
                    <td className="py-1.5">
                      <button type="button" className="btn-ghost !py-1.5 !px-2.5" disabled={ctx.readOnly}
                        aria-label={`Remove row for ${r.employee}`}
                        onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap gap-3 mt-4">
          {mode !== 'template' && (
            <button type="button" className="btn-ghost" disabled={ctx.readOnly}
              onClick={() => { setMode('custom'); setRows((prev) => [...prev, { id: uid(), employee: '', employeeId: '', date: new Date().toISOString().slice(0, 10), start: '09:00', finish: '13:00', breakMinutes: 0, hours: 4, category: 'Ordinary Hours', costCentre: '' }]) }}>
              Add row
            </button>
          )}
          <button type="button" className="btn-primary"
            onClick={() => { downloadText(`forgesync-${system}-timesheets-${mode}.csv`, csv, 'text/csv;charset=utf-8'); ctx.notify('success', `${spec.name} CSV downloaded (${activeRows.length} row(s)). Verify category names in ${spec.name} before importing.`) }}>
            <Download size={16} />Download {spec.name} CSV
          </button>
          <CopyButton text={csv} label="Copy CSV" notify={ctx.notify} />
        </div>
        <pre className="mt-4 p-3 rounded-xl text-[12px] overflow-x-auto" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>{csv}</pre>
      </Section>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <Section title="Calendar export (.ics) & feed token" icon={CalendarRange}
          sub="Download a calendar file for shifts or events, and mint a feed token for a future subscribable roster feed. The token is shown once; only its hash is kept.">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block text-sm font-bold sm:col-span-2">Event title
              <input className="input mt-1.5" value={cal.title} onChange={(e) => setCal({ ...cal, title: e.target.value })} /></label>
            <label className="block text-sm font-bold">Date
              <input type="date" className="input mt-1.5" value={cal.date} onChange={(e) => setCal({ ...cal, date: e.target.value })} /></label>
            <label className="block text-sm font-bold">Repeat weekly (weeks)
              <input type="number" min={1} max={52} className="input mt-1.5" value={cal.weeks}
                onChange={(e) => setCal({ ...cal, weeks: Number(e.target.value) })} /></label>
            <label className="block text-sm font-bold">Start
              <input type="time" className="input mt-1.5" value={cal.start} onChange={(e) => setCal({ ...cal, start: e.target.value })} /></label>
            <label className="block text-sm font-bold">Finish (next day if earlier)
              <input type="time" className="input mt-1.5" value={cal.end} onChange={(e) => setCal({ ...cal, end: e.target.value })} /></label>
            <label className="block text-sm font-bold sm:col-span-2">Location
              <input className="input mt-1.5" value={cal.location} onChange={(e) => setCal({ ...cal, location: e.target.value })} placeholder="Optional" /></label>
            <label className="block text-sm font-bold sm:col-span-2">Description
              <textarea className="input mt-1.5" rows={2} value={cal.description} onChange={(e) => setCal({ ...cal, description: e.target.value })} placeholder="Optional — avoid participant-identifying detail in calendar files" /></label>
          </div>
          <button type="button" className="btn-primary mt-4" onClick={downloadIcs}><Download size={16} />Download .ics</button>

          <div className="border-t mt-5 pt-4" style={{ borderColor: 'var(--border)' }}>
            <p className="font-extrabold text-sm">Roster feed token</p>
            <p className="text-[13px] mt-1" style={muted}>
              For a subscribable feed URL (e.g. <code>/api/calendar-feed?token=…</code>) once the backend endpoint
              validates tokens against stored hashes. Generating here does not publish anything.
            </p>
            {feed ? (
              <p className="text-sm mt-2">Active hash: <code className="break-all">{feed.hash.slice(0, 24)}…</code>
                <span className="block text-[13px]" style={muted}>Created {fmtDT(feed.createdAt)} · full token is never stored</span></p>
            ) : <p className="text-sm mt-2" style={muted}>No feed token yet.</p>}
            {freshToken && (
              <div className="mt-3 p-3.5 rounded-2xl border-2" style={{ borderColor: '#f59e0b' }} role="status">
                <p className="text-sm font-extrabold">Copy this token now — shown once</p>
                <code className="block break-all text-[13px] mt-1">{freshToken}</code>
                <div className="flex flex-wrap gap-2 mt-3">
                  <CopyButton text={freshToken} label="Copy token" notify={ctx.notify} />
                  <button type="button" className="btn-ghost" onClick={() => setFreshToken('')}>I\u2019ve saved it — hide</button>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-3 mt-3">
              <button type="button" className="btn-ghost" disabled={ctx.readOnly} onClick={generateFeedToken}>
                <KeyRound size={16} />{feed ? 'Rotate token' : 'Generate token'}
              </button>
              {feed && (
                <button type="button" className="btn-ghost" disabled={ctx.readOnly}
                  onClick={() => { setFeed(null); setFreshToken(''); ctx.notify('success', 'Feed token revoked on this device. Revoke the stored hash server-side too when the endpoint exists.') }}>
                  Revoke token
                </button>
              )}
            </div>
          </div>
        </Section>

        <Section title="Invite draft generator" icon={Mail}
          sub="Writes the invite wording for you to paste into your own email or SMS. Copy-only by design — this page sends nothing, to anyone, ever."
          badge={<Pill text="NOT SENT · COPY ONLY" tone="amber" />}>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Invite channel">
            <button type="button" role="tab" aria-selected={invite.channel === 'email'}
              className={`pill ${invite.channel === 'email' ? 'pill-active' : ''}`}
              onClick={() => setInvite({ ...invite, channel: 'email' })}><Mail size={14} className="inline mr-1" />Email draft</button>
            <button type="button" role="tab" aria-selected={invite.channel === 'sms'}
              className={`pill ${invite.channel === 'sms' ? 'pill-active' : ''}`}
              onClick={() => setInvite({ ...invite, channel: 'sms' })}><MessageSquare size={14} className="inline mr-1" />SMS draft</button>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 mt-4">
            <label className="block text-sm font-bold">Invitee name
              <input className="input mt-1.5" value={invite.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} placeholder="e.g. Alex Taylor" /></label>
            <label className="block text-sm font-bold">{invite.channel === 'email' ? 'Their email (for your reference)' : 'Their mobile (for your reference)'}
              <input className="input mt-1.5" value={invite.contact} onChange={(e) => setInvite({ ...invite, contact: e.target.value })}
                placeholder={invite.channel === 'email' ? 'alex@example.com' : '04xx xxx xxx'} /></label>
            <label className="block text-sm font-bold">Role they will get
              <select className="input mt-1.5" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
                {['support_worker', 'coordinator', 'team_leader', 'admin', 'family'].map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
              </select></label>
            <label className="block text-sm font-bold">Invite expires in (days)
              <input type="number" min={1} max={30} className="input mt-1.5" value={invite.expiryDays}
                onChange={(e) => setInvite({ ...invite, expiryDays: Number(e.target.value) })} /></label>
          </div>
          <label className="block text-sm font-bold mt-4">Draft — review, paste your real invite link, then send from your own {invite.channel === 'email' ? 'mailbox' : 'phone'}
            <textarea className="input mt-1.5" rows={invite.channel === 'email' ? 12 : 4} readOnly value={inviteDraft} />
          </label>
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <CopyButton text={inviteDraft} label={`Copy ${invite.channel === 'email' ? 'email' : 'SMS'} draft`} notify={ctx.notify} className="btn-primary" />
            <span className="text-[13px] font-semibold" style={muted}>
              {inviteDraft.length} characters{invite.channel === 'sms' ? ` · ~${Math.max(1, Math.ceil(inviteDraft.length / 160))} SMS segment(s)` : ''} · not sent
            </span>
          </div>
        </Section>
      </div>
    </div>
  )
}

// ── 5. AI Usage ─────────────────────────────────────────────────────────────
interface AiSettings {
  plan: 'small' | 'standard' | 'high'; monthlyQuota: number; perUserDailyCap: number
  warnAtPct: number; hardStop: boolean
  features: Record<string, boolean>
}
interface AiCounter { month: string; actions: number; byFeature: Record<string, number> }
// AI quota presets only — ForgeSync pricing is not tiered:
// $499 founding setup ($999 standard) + $300/month per 10 workers.
const AI_PLANS = {
  small: { name: 'Small quota', defaultQuota: 500, blurb: 'Light AI use' },
  standard: { name: 'Standard quota', defaultQuota: 2500, blurb: 'Everyday AI use' },
  high: { name: 'High quota', defaultQuota: 10000, blurb: 'Heavy AI use' },
} as const
const AI_FEATURES = ['Progress-note assist', 'Roster optimiser suggestions', 'Incident summary drafting', 'Family update drafting', 'First Aid / medication Q&A']

function scanAiCounters(orgId?: string): { key: string; actions: number }[] {
  const ownKeys = new Set([ueKey(orgId, 'ai-counter'), ueKey(orgId, 'ai-settings')])
  return scanStorage((k) => !ownKeys.has(k) && /(^|[-_:])ai([-_:]|$)|ai-usage|usage-counter/i.test(k)).map((e) => {
    let actions = 0
    try {
      const parsed = JSON.parse(e.raw) as unknown
      if (typeof parsed === 'number') actions = parsed
      else if (parsed && typeof parsed === 'object') {
        const rec = parsed as Record<string, unknown>
        for (const field of ['actions', 'count', 'used', 'requests']) {
          if (typeof rec[field] === 'number') { actions = rec[field] as number; break }
        }
      }
    } catch { actions = 0 }
    return { key: e.key, actions }
  })
}

function AiTab(ctx: TabCtx) {
  const month = new Date().toISOString().slice(0, 7)
  const [settings, setSettings] = useLocalState<AiSettings>(ueKey(ctx.orgId, 'ai-settings'),
    { plan: 'standard', monthlyQuota: AI_PLANS.standard.defaultQuota, perUserDailyCap: 50, warnAtPct: 80, hardStop: false, features: Object.fromEntries(AI_FEATURES.map((f) => [f, true])) },
    ctx.readOnly)
  const [counter, setCounter] = useLocalState<AiCounter>(ueKey(ctx.orgId, 'ai-counter'), { month, actions: 0, byFeature: {} }, ctx.readOnly)
  const [testFeature, setTestFeature] = useState(AI_FEATURES[0])
  const [probe, setProbe] = useState(0)
  const external = useMemo(() => scanAiCounters(ctx.orgId), [ctx.orgId, probe])
  const externalTotal = external.reduce((s, e) => s + e.actions, 0)
  const ownActions = counter.month === month ? counter.actions : 0
  const used = ownActions + externalTotal
  const quota = Math.max(1, settings.monthlyQuota)
  const pct = (used / quota) * 100
  const dayOfMonth = new Date().getDate()
  const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()
  const projected = Math.round((used / Math.max(1, dayOfMonth)) * daysInMonth)
  const patch = (p: Partial<AiSettings>) => setSettings((prev) => ({ ...prev, ...p }))

  const recordTest = () => {
    setCounter((prev) => {
      const base = prev.month === month ? prev : { month, actions: 0, byFeature: {} }
      return { month, actions: base.actions + 1, byFeature: { ...base.byFeature, [testFeature]: (base.byFeature[testFeature] ?? 0) + 1 } }
    })
    ctx.notify('info', `Recorded one local test action (${testFeature}). This only moves this device\u2019s meter.`)
  }

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="AI actions this month" value={used.toLocaleString('en-AU')} sub="Device-local counters (see below)" icon={Sparkles} />
        <Stat label="Monthly quota" value={quota.toLocaleString('en-AU')} sub={`${AI_PLANS[settings.plan]?.name ?? 'Standard quota'} setting`} icon={Gauge} />
        <Stat label="Remaining" value={Math.max(0, quota - used).toLocaleString('en-AU')} sub={pct >= 100 ? 'Quota reached' : pct >= settings.warnAtPct ? 'Past warning threshold' : 'Within quota'} icon={ListChecks} />
        <Stat label="Projected month-end" value={projected.toLocaleString('en-AU')} sub={`Day ${dayOfMonth} of ${daysInMonth}, straight-line`} icon={History} />
      </div>

      <Section title="Usage meter" icon={Gauge}
        sub="Reads this device\u2019s AI counters (this page\u2019s counter plus any ai/usage keys other ForgeSync features wrote). Server-side metering is the billing truth — this meter is for spotting runaway use early on one device."
        badge={<Pill text="DEVICE-LOCAL COUNT" tone="amber" />}>
        <Meter pct={pct} label={`${used.toLocaleString('en-AU')} of ${quota.toLocaleString('en-AU')} actions`} />
        {pct >= 100 && (
          <p className="text-sm font-bold mt-3" role="alert">
            Quota reached. {settings.hardStop
              ? 'Hard stop is on: AI features should pause until the quota resets or the plan changes (enforce server-side).'
              : 'Hard stop is off: AI keeps working and overage is a billing conversation — consider enabling hard stop.'}
          </p>
        )}
        {pct >= settings.warnAtPct && pct < 100 && (
          <p className="text-sm font-bold mt-3" role="alert">Past your {settings.warnAtPct}% warning threshold — projected month-end is {projected.toLocaleString('en-AU')} actions.</p>
        )}
        <div className="grid lg:grid-cols-2 gap-x-8 mt-4">
          <div>
            <p className="text-sm font-extrabold">By feature (this device, {month})</p>
            {AI_FEATURES.map((f) => (
              <div key={f} className="flex items-center justify-between gap-3 py-2 border-b last:border-0 text-sm" style={{ borderColor: 'var(--border)' }}>
                <span>{f}{settings.features[f] ? '' : <span style={muted}> · disabled</span>}</span>
                <b>{counter.month === month ? (counter.byFeature[f] ?? 0) : 0}</b>
              </div>
            ))}
          </div>
          <div>
            <p className="text-sm font-extrabold">Other device counters found</p>
            {external.length === 0
              ? <p className="text-sm mt-2" style={muted}>No other ai/usage keys on this device yet. As AI features record usage locally they will be counted here automatically.</p>
              : external.map((e) => (
                <div key={e.key} className="flex items-center justify-between gap-3 py-2 border-b last:border-0 text-sm" style={{ borderColor: 'var(--border)' }}>
                  <code className="break-all text-[12px]">{e.key}</code><b>{e.actions}</b>
                </div>
              ))}
            <div className="flex flex-wrap items-end gap-3 mt-4">
              <label className="block text-sm font-bold">Test the meter
                <select className="input mt-1.5 !w-auto" value={testFeature} onChange={(e) => setTestFeature(e.target.value)}>
                  {AI_FEATURES.map((f) => <option key={f} value={f}>{f}</option>)}
                </select></label>
              <button type="button" className="btn-ghost" disabled={ctx.readOnly} onClick={recordTest}>Record test action</button>
              <button type="button" className="btn-ghost" disabled={ctx.readOnly}
                onClick={() => { setCounter({ month, actions: 0, byFeature: {} }); ctx.notify('success', 'Local AI counter reset for this month.') }}>Reset local counter</button>
              <button type="button" className="btn-ghost" onClick={() => setProbe((p) => p + 1)}><RefreshCw size={15} />Re-scan</button>
            </div>
          </div>
        </div>
      </Section>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <Section title="Per-organisation quota settings" icon={Sparkles}
          sub={`Saved on this device for ${ctx.orgName ?? 'this organisation'}. Mirror these into server config so every device and the AI gateway enforce the same limits.`}
          badge={<Pill text="DEVICE SETTING" tone="blue" />}>
          <label className="block text-sm font-bold">Plan
            <select className="input mt-1.5" value={settings.plan} disabled={ctx.readOnly}
              onChange={(e) => {
                const plan = e.target.value as AiSettings['plan']
                patch({ plan, monthlyQuota: AI_PLANS[plan].defaultQuota })
              }}>
              {(Object.keys(AI_PLANS) as AiSettings['plan'][]).map((p) => (
                <option key={p} value={p}>{AI_PLANS[p].name} · {AI_PLANS[p].defaultQuota.toLocaleString('en-AU')} AI actions/month</option>
              ))}
            </select></label>
          <div className="grid sm:grid-cols-3 gap-3 mt-4">
            <label className="block text-sm font-bold">Monthly quota (actions)
              <input type="number" min={1} className="input mt-1.5" value={settings.monthlyQuota} disabled={ctx.readOnly}
                onChange={(e) => patch({ monthlyQuota: Number(e.target.value) })} /></label>
            <label className="block text-sm font-bold">Per-user daily cap
              <input type="number" min={1} className="input mt-1.5" value={settings.perUserDailyCap} disabled={ctx.readOnly}
                onChange={(e) => patch({ perUserDailyCap: Number(e.target.value) })} /></label>
            <label className="block text-sm font-bold">Warn at (%)
              <input type="number" min={1} max={100} className="input mt-1.5" value={settings.warnAtPct} disabled={ctx.readOnly}
                onChange={(e) => patch({ warnAtPct: Number(e.target.value) })} /></label>
          </div>
          <Toggle label="Hard stop at quota" sub="Pause AI features at 100% instead of allowing overage. Needs server enforcement to be real."
            checked={settings.hardStop} disabled={ctx.readOnly} onChange={(v) => patch({ hardStop: v })} />
          <p className="text-[13px] mt-3" style={muted}>
            Fair-use guardrails worth enforcing server-side: per-user daily cap ({settings.perUserDailyCap}), prompt/response
            size limits, no participant-identifying text sent to external models without a data-processing agreement,
            and every AI action logged by feature + organisation (not prompt content) in the audit trail.
          </p>
        </Section>

        <Section title="Plan limits at a glance" icon={Gauge}
          sub="Included AI actions per organisation per month. Changing plan here only changes this device\u2019s quota setting — billing changes happen on the Billing page.">
          <div className="space-y-3">
            {(Object.keys(AI_PLANS) as AiSettings['plan'][]).map((p) => (
              <div key={p} className="p-4 rounded-2xl border" style={{ borderColor: settings.plan === p ? 'var(--primary)' : 'var(--border)', borderWidth: settings.plan === p ? 2 : 1 }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-extrabold">{AI_PLANS[p].name} {settings.plan === p && <Pill text="SELECTED" tone="green" />}</p>
                  <p className="font-black">{AI_PLANS[p].defaultQuota.toLocaleString('en-AU')}<span className="text-sm font-semibold" style={muted}> AI actions/month</span></p>
                </div>
                <p className="text-sm mt-1" style={muted}>{AI_PLANS[p].blurb} · quota setting only — pricing is $499 founding setup + $300/month per 10 workers</p>
              </div>
            ))}
          </div>
          <p className="text-sm font-extrabold mt-5">AI features for this organisation</p>
          {AI_FEATURES.map((f) => (
            <Toggle key={f} label={f} checked={!!settings.features[f]} disabled={ctx.readOnly}
              onChange={(v) => patch({ features: { ...settings.features, [f]: v } })} />
          ))}
        </Section>
      </div>
    </div>
  )
}

// ── 6. Onboarding & Sales ───────────────────────────────────────────────────
const ADMIN_CHECKLIST: { section: string; items: string[] }[] = [
  { section: 'Set up the organisation', items: [
    'Create the organisation and confirm you are the owner/admin',
    'Set branding (name, logo text, colours) in the Customisation Studio',
    'Add service types, locations and cost centres',
    'Invite the first coordinator and confirm they can sign in',
    'Confirm support workers cannot see billing, payroll or admin centres',
  ] },
  { section: 'People & access', items: [
    'Import or add participants with goals, risks and support plans',
    'Add workers, assign roles, and check credentials/expiry dates',
    'Turn on MFA prompts for admins (Security tab)',
    'Send invite drafts and track who has accepted',
  ] },
  { section: 'Go live', items: [
    'Publish the first real roster and check shift reminders',
    'Run a clock in/out + progress note with a test worker',
    'Run an incident drill and check escalation + audit trail',
    'Export a payroll CSV and reconcile it in your payroll system',
    'Download a backup JSON and store it privately',
    'Subscribe a phone to push and send a local test notification',
    'Queue an offline note, go back online, retry sync',
  ] },
]
const WORKER_CHECKLIST: { section: string; items: string[] }[] = [
  { section: 'Get set up', items: [
    'Sign in and confirm you can see only your assigned shifts and participants',
    'Add ForgeSync to your phone Home Screen (install the PWA)',
    'Enable notifications and send yourself a local test (Push tab)',
    'Set quiet hours and shift-reminder lead time',
  ] },
  { section: 'First shifts', items: [
    'Open your next shift and read the participant notes you are assigned',
    'Practise clock in/out and a progress note',
    'Queue a test offline note, then retry sync when back in coverage (Offline tab)',
    'Know where the First Aid Hub and incident reporting live',
  ] },
]
const LIVE_TESTS: string[] = [
  'Owner signs up, creates organisation, lands on admin dashboard',
  'Support worker invited, accepts, sees assigned-only portal',
  'Support worker cannot open billing / payroll / integrations (role guard)',
  'Roster published → worker sees shift → clock in/out records time',
  'Progress note saved live; second device sees it after refresh',
  'Incident created → coordinator notified → audit trail shows actor + time',
  'Offline: airplane mode → queue note → reconnect → retry sync lands it',
  'Push: subscribe phone → server send arrives with app closed',
  'Payroll CSV downloaded → imports into Xero/MYOB/EH/KeyPay test file',
  'Calendar .ics downloads and imports into Google/Outlook',
  'Organisation backup JSON exported → restore previewed (counts/conflicts) → device entries restored on a second browser; live-row recovery via Supabase backup tested',
  'AI assistant answers; usage meter moves; quota warning triggers',
  'Stripe test checkout completes; worker blocks apply; cancel returns to free state',
  'Second organisation created → zero data visible across organisations',
]
const SALES_SECTIONS: { title: string; body: string }[] = [
  { title: 'Hero headline', body: 'The care ecosystem that runs your whole provider — roster, notes, incidents, medication, payroll exports and AI, in one place.' },
  { title: 'Hero subheading', body: 'ForgeSync gives NDIS and community-care providers owner-approved access, organisation-isolated data, and a support-worker portal that only shows assigned shifts. Set up in an afternoon, not a migration project.' },
  { title: 'Primary call to action', body: 'Talk to us about setting up your organisation and invite your first coordinator today. Stripe test mode is connected and passed; live billing follows legal review and payout approval, so no real payment is taken yet.' },
  { title: 'Feature block: Roster & clocking', body: 'Publish rosters, fill gaps, and let workers clock in/out from their phones — even offline. Hours flow straight into payroll CSVs for Xero, MYOB, Employment Hero and KeyPay.' },
  { title: 'Feature block: Care records that hold up', body: 'Progress notes, incidents, behaviour support, eMAR and goals — with an audit trail that shows who did what, when. Built for reportable-incident timelines and NDIS audits.' },
  { title: 'Feature block: Support workers see less, on purpose', body: 'Assigned participants and shifts only. No billing, no payroll, no admin. Less risk, less training, fewer phone calls to the office.' },
  { title: 'Feature block: AI that knows its limits', body: 'Note assist, summaries and roster suggestions with per-organisation quotas, per-user caps and a usage meter you can actually read. Your data stays your data.' },
  { title: 'Trust & security block', body: 'Organisation-isolated data with row-level security in Supabase, owner-approved email-bound invites, support workers limited to assigned participants and shifts, sandboxed custom code with a safe-mode escape hatch, and demo data that is always labelled demo. No silent sends, no shared logins. Support-worker isolation live test passed 28 Dec 2026; backup drill and legal review remain real-data gates.' },
  { title: 'Pricing teaser', body: 'No tiers: $499 founding setup ($999 standard) covering organisation setup, branding, worker/participant import and training, then $300/month per 10 active workers. Every feature included. Prices in AUD. No GST is added while ForgeSync is not registered for GST. Stripe test mode connected and passed; setup due at checkout, monthly after the 14-day trial; live billing after legal review/payout approval.' },
  { title: 'FAQ: Can workers use it without coverage?', body: 'Yes. Notes, clocks and incident drafts queue on the device and sync when the worker is back in range, with clear conflict rules.' },
  { title: 'FAQ: Do we need to change payroll systems?', body: 'No. ForgeSync exports timesheet CSVs shaped for Xero, MYOB, Employment Hero and KeyPay — reconcile and import in the system you already pay for.' },
  { title: 'FAQ: Who can see participant records?', body: 'Only people the owner approves, in the role they were given. Support workers see assigned participants and shifts only, and key actions are written to the organisation audit log.' },
  { title: 'Testimonial placeholder (do not publish)', body: '[Replace with a real, permissioned quote from a pilot provider before publishing. Never invent testimonials, client counts or savings figures.]' },
]

function Checklist({ groups, done, onToggle, readOnly }: {
  groups: { section: string; items: string[] }[]
  done: Record<string, boolean>
  onToggle: (item: string, v: boolean) => void
  readOnly?: boolean
}) {
  const total = groups.reduce((s, g) => s + g.items.length, 0)
  const count = groups.flatMap((g) => g.items).filter((i) => done[i]).length
  return (
    <div>
      <Meter pct={total ? (count / total) * 100 : 0} label={`${count} of ${total} done`} />
      {groups.map((g) => (
        <div key={g.section} className="mt-4">
          <p className="text-sm font-extrabold">{g.section}</p>
          {g.items.map((item) => (
            <label key={item} className="flex items-start gap-2.5 py-2 border-b last:border-0 text-sm" style={{ borderColor: 'var(--border)' }}>
              <input type="checkbox" style={{ width: 19, height: 19 }} className="mt-0.5 shrink-0"
                checked={!!done[item]} disabled={readOnly} onChange={(e) => onToggle(item, e.target.checked)} />
              <span style={done[item] ? { ...muted, textDecoration: 'line-through' } : undefined}>{item}</span>
            </label>
          ))}
        </div>
      ))}
    </div>
  )
}

function OnboardingTab(ctx: TabCtx) {
  const worker = isSupportWorker(ctx.role)
  const [done, setDone] = useLocalState<Record<string, boolean>>(ueKey(ctx.orgId, worker ? 'onboarding-worker' : 'onboarding-admin'), {}, ctx.readOnly)
  const [tests, setTests] = useLocalState<Record<string, 'pass' | 'fail' | 'na'>>(ueKey(ctx.orgId, 'live-tests'), {}, ctx.readOnly)
  const groups = worker ? WORKER_CHECKLIST : ADMIN_CHECKLIST
  const passed = LIVE_TESTS.filter((t) => tests[t] === 'pass').length
  const failed = LIVE_TESTS.filter((t) => tests[t] === 'fail').length
  const report = [
    `ForgeSync live-test report — ${ctx.orgName ?? 'organisation'} — ${new Date().toLocaleString('en-AU')}`,
    `${passed} passed · ${failed} failed · ${LIVE_TESTS.length - passed - failed} not run`,
    ...LIVE_TESTS.map((t) => `[${(tests[t] ?? 'not run').toUpperCase()}] ${t}`),
  ].join('\n')

  return (
    <div className="space-y-5">
      <Section title={worker ? 'Your getting-started checklist' : 'Onboarding checklist'} icon={Rocket}
        sub={worker
          ? 'Everything a support worker needs for day one. Progress is saved on this device.'
          : 'From empty organisation to first real roster. Progress is saved on this device per organisation — work through it with your first coordinator.'}
        badge={<Pill text="SAVED ON THIS DEVICE" tone="blue" />}>
        <Checklist groups={groups} done={done} readOnly={ctx.readOnly}
          onToggle={(item, v) => setDone((p) => ({ ...p, [item]: v }))} />
        <button type="button" className="btn-ghost mt-4" disabled={ctx.readOnly}
          onClick={() => { setDone({}); ctx.notify('success', 'Checklist reset on this device.') }}>Reset checklist</button>
      </Section>

      {!worker && (
        <Section title="Landing-page sales copy" icon={Sparkles}
          sub="Ready-to-paste sections for the public landing page. Claims are deliberately honest — no invented testimonials, client counts or savings. Copy a section, or take the lot."
          badge={<CopyButton text={SALES_SECTIONS.map((s) => `## ${s.title}\n${s.body}`).join('\n\n')} label="Copy all sections" notify={ctx.notify} />}>
          <div className="grid lg:grid-cols-2 gap-4">
            {SALES_SECTIONS.map((s) => (
              <div key={s.title} className="p-4 rounded-2xl border" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-extrabold text-sm">{s.title}</p>
                  <CopyButton text={s.body} label="Copy" notify={ctx.notify} className="btn-ghost !py-1.5 !px-3 text-[12px]" />
                </div>
                <p className="text-sm mt-1.5" style={muted}>{s.body}</p>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Live-test checklist" icon={ClipboardCheck}
        sub={worker
          ? 'The checks that matter on a worker phone. Mark pass/fail as you try them; results save on this device.'
          : 'Run these against the real deployed app before inviting paying customers. Mark pass/fail honestly — a fail here is a fix-list, not a launch blocker to hide.'}
        badge={<Pill text={`${passed} PASS · ${failed} FAIL`} tone={failed ? 'red' : passed ? 'green' : 'slate'} />}>
        <Meter pct={(passed / LIVE_TESTS.length) * 100} label={`${passed} of ${LIVE_TESTS.length} live tests passing`} />
        <div className="mt-4">
          {LIVE_TESTS.map((t) => (
            <div key={t} className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-b last:border-0 text-sm" style={{ borderColor: 'var(--border)' }}>
              <span className="min-w-0 flex-1">{t}</span>
              <span className="flex gap-1.5" role="group" aria-label={`Result for: ${t}`}>
                {(['pass', 'fail', 'na'] as const).map((r) => (
                  <button key={r} type="button" disabled={ctx.readOnly} aria-pressed={tests[t] === r}
                    className={`pill !py-1.5 !px-3 text-[12px] ${tests[t] === r ? 'pill-active' : ''}`}
                    onClick={() => setTests((p) => ({ ...p, [t]: r }))}>
                    {r === 'na' ? 'N/A' : r[0].toUpperCase() + r.slice(1)}
                  </button>
                ))}
              </span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 mt-4">
          <CopyButton text={report} label="Copy test report" notify={ctx.notify} className="btn-primary" />
          <button type="button" className="btn-ghost" onClick={() => { downloadText(`forgesync-live-test-${new Date().toISOString().slice(0, 10)}.txt`, report); ctx.notify('success', 'Live-test report downloaded.') }}>
            <Download size={16} />Download report
          </button>
          <button type="button" className="btn-ghost" disabled={ctx.readOnly}
            onClick={() => { setTests({}); ctx.notify('success', 'Live-test results reset on this device.') }}>Reset results</button>
        </div>
      </Section>
    </div>
  )
}

// ── Page shell ──────────────────────────────────────────────────────────────
const TABS: { id: TabId; label: string; icon: LucideIcon; workerOk: boolean; blurb: string }[] = [
  { id: 'security', label: 'Security & Trust', icon: ShieldCheck, workerOk: false, blurb: 'Status probes, privacy design, MFA/session prompts, audit coverage, backup export & validated restore.' },
  { id: 'push', label: 'Push Notifications', icon: BellRing, workerOk: true, blurb: 'Real Web Push subscription, permission state, preferences and a local test — no fake sends.' },
  { id: 'offline', label: 'Offline Sync', icon: WifiOff, workerOk: true, blurb: 'Every device queue listed, retry-sync event, discard and conflict rules.' },
  { id: 'integrations', label: 'Integrations', icon: Plug, workerOk: false, blurb: 'Payroll CSVs, calendar .ics + feed token, copy-only invite drafts.' },
  { id: 'ai', label: 'AI Usage', icon: Gauge, workerOk: false, blurb: 'Per-organisation AI quotas and device usage meter.' },
  { id: 'onboarding', label: 'Onboarding & Sales', icon: Rocket, workerOk: true, blurb: 'Getting-started checklist, landing sales copy and the live-test runbook.' },
]

export function UltimateElitePage(props: UltimateEliteProps) {
  const { orgId, orgName, role, demo, readOnly } = props
  const worker = isSupportWorker(role)
  const visibleTabs = TABS.filter((t) => !worker || t.workerOk)
  const [tab, setTab] = useState<TabId>(worker ? 'push' : 'security')
  const [notice, setNotice] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null)
  const notify: Notify = useCallback((kind, text) => setNotice({ kind, text }), [])
  const active = visibleTabs.some((t) => t.id === tab) ? tab : visibleTabs[0].id
  const ctx: TabCtx = { orgId, orgName, role, demo, readOnly, notify }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">Ultimate Elite Centre</h1>
          <p className="text-sm mt-1 max-w-2xl" style={muted}>
            {orgName ? `${orgName} · ` : ''}Security, push, offline sync{worker ? '' : ', integrations and AI quotas'} and
            onboarding readiness — every control here does the real thing on this device, and anything that needs a
            server says so instead of pretending.
          </p>
        </div>
        <span className="flex flex-wrap gap-2">
          <Pill text={demo ? 'DEMO DATA' : 'LIVE'} tone={demo ? 'amber' : 'green'} />
          <Pill text={roleLabel(role).toUpperCase()} tone="blue" />
          {readOnly && <Pill text="READ-ONLY PREVIEW" tone="slate" />}
        </span>
      </div>

      {worker && (
        <p className="text-sm font-semibold p-3.5 rounded-2xl border" style={{ borderColor: 'var(--border)' }} role="note">
          Support-worker view: notifications, offline sync and getting started only. Billing, payroll exports and
          organisation admin stay with coordinators and owners.
        </p>
      )}
      {readOnly && (
        <p className="text-sm font-semibold p-3.5 rounded-2xl border" style={{ borderColor: '#f59e0b' }} role="note">
          Read-only preview — you can explore and download, but settings, queues and checklists will not be changed.
        </p>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Ultimate Elite sections">
        {visibleTabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={active === t.id}
            className={`pill ${active === t.id ? 'pill-active' : ''}`} onClick={() => { setTab(t.id); setNotice(null) }}>
            <t.icon size={15} className="inline mr-1.5" />{t.label}
          </button>
        ))}
      </div>
      <p className="text-sm -mt-2" style={muted}>{visibleTabs.find((t) => t.id === active)?.blurb}</p>

      {notice && (
        <div className="p-3.5 rounded-2xl border text-sm font-semibold flex items-start gap-2" role="status"
          style={{ borderColor: notice.kind === 'error' ? '#dc2626' : notice.kind === 'success' ? '#16a34a' : 'var(--primary)' }}>
          {notice.kind === 'error'
            ? <TriangleAlert size={17} color="#dc2626" className="shrink-0 mt-0.5" />
            : <CheckCircle2 size={17} color={notice.kind === 'success' ? '#16a34a' : 'var(--primary)'} className="shrink-0 mt-0.5" />}
          <span>{notice.text}</span>
        </div>
      )}

      {active === 'security' && !worker && <SecurityTab {...ctx} />}
      {active === 'push' && <PushTab {...ctx} />}
      {active === 'offline' && <OfflineTab {...ctx} />}
      {active === 'integrations' && !worker && <IntegrationsTab {...ctx} />}
      {active === 'ai' && !worker && <AiTab {...ctx} />}
      {active === 'onboarding' && <OnboardingTab {...ctx} />}
    </div>
  )
}
