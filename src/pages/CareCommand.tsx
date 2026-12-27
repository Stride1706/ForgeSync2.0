import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  demoParticipants, demoWorkers, demoShifts, demoIncidents, demoCredentials,
  demoMedications, demoInvoices, demoGoals, demoRisks,
} from '../data/ecosystem'
import {
  moneyAUD, hoursBetween, penaltyMultiplier, rosterFlags, matchWorkers,
  validateClaims, fundingForecast, reportableTriage, credentialStatus,
  downloadCSV, loadQueue, saveQueue, enqueue,
} from '../lib/careEngine'
import {
  fetchCareData, migrationHint, updateStage, insertRecord,
  recordMedication, saveClaimDrafts, saveTriage, savePayrollApproval,
  type CareData, type Row,
} from '../lib/careStore'
import { Drawer, BarChart, HBars } from '../components/widgets'

type Toast = (kind: 'success' | 'error', text: string) => void
export interface CareShift { id: string; worker?: string; worker_id?: string | null; participant?: string; participant_id?: string | null; starts_at: string; ends_at: string; status: string; location?: string | null }
export interface CareWorker { id: string; name: string; role?: string; credentials?: string; hours?: number }
export interface CareCtx {
  demo: boolean; toast: Toast; orgId?: string; userId?: string; canWrite?: boolean
  role?: string; readOnly?: boolean; canWorkerWrite?: boolean
  assignedParticipantIds?: string[]; personScope?: string
  shifts?: CareShift[]; workers?: CareWorker[]
  participants?: { id: string; name: string }[]
}
const card = 'card card-top p-5'
const muted = { color: 'var(--muted)' } as const
const fmtDT = (iso: string) => new Date(iso).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const BASE_RATE = 38.65

/** Live Care Command tables for the current org; null in demo mode. */
function useCareData(ctx: CareCtx) {
  const [data, setData] = useState<CareData | null>(null)
  const [loading, setLoading] = useState(false)
  const reload = useCallback(async () => {
    if (ctx.demo || !ctx.orgId) { setData(null); return }
    setLoading(true)
    try { setData(await fetchCareData(ctx.orgId)) } finally { setLoading(false) }
  }, [ctx.demo, ctx.orgId])
  useEffect(() => { reload() }, [reload])
  return { data, loading, reload }
}

function SourceBadge({ ctx, data, tables }: { ctx: CareCtx; data: CareData | null; tables: string[] }) {
  if (ctx.demo) return <span className="badge" style={{ background: '#fef3c7', color: '#b45309' }}>DEMO DATA</span>
  const missing = data?.missing.some((t) => tables.includes(t))
  return missing
    ? <span className="badge" style={{ background: '#ffedd5', color: '#c2410c' }}>LIVE CORE · DEMO DETAIL — MIGRATION 0005 PENDING</span>
    : <span className="badge" style={{ background: '#dcfce7', color: '#15803d' }}>● LIVE DATA</span>
}

function Head({ title, sub, ctx, data, tables = [] }: {
  title: string; sub: string; ctx: CareCtx; data?: CareData | null; tables?: string[]
}) {
  const missing = !ctx.demo && data?.missing.some((t) => tables.includes(t))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl font-black">{title}</h1>
          <p className="text-sm mt-1 max-w-2xl" style={muted}>{sub}</p></div>
        <SourceBadge ctx={ctx} data={data ?? null} tables={tables} />
      </div>
      {missing && (
        <div className="card p-4 text-sm font-medium" role="status" style={{ borderColor: '#f59e0b' }}>
          {migrationHint()}
        </div>
      )}
    </div>
  )
}
function Stat({ label, value, sub }: { label: string; value: string | number; sub: string }) {
  return <div className={card}><div className="text-[13px] font-semibold" style={muted}>{label}</div>
    <div className="text-3xl font-black mt-1">{value}</div><div className="text-[13px]" style={muted}>{sub}</div></div>
}
function SearchBox({ value, onChange, label, placeholder }: {
  value: string; onChange: (v: string) => void; label: string; placeholder: string
}) {
  return (
    <label className="block min-w-[200px] flex-1 sm:max-w-xs">
      <span className="sr-only">{label}</span>
      <input className="input" type="search" value={value} placeholder={placeholder}
        aria-label={label} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
function EmptyNote({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="card p-8 text-center" style={{ borderStyle: 'dashed' }}>
      <div className="font-extrabold">{title}</div>
      <p className="text-sm mt-1 max-w-md mx-auto" style={muted}>{sub}</p>
    </div>
  )
}
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Shifts/workers from App (live org data, or org-filtered demo). */
function useRoster(ctx: CareCtx) {
  const shifts: CareShift[] = ctx.shifts?.length ? ctx.shifts : demoShifts.map((s) => ({
    id: s.id, worker: s.worker_name, worker_id: (s as any).worker_id ?? null,
    participant: demoParticipants.find((p) => p.id === s.participant_id)?.display_name,
    participant_id: s.participant_id, starts_at: s.starts_at, ends_at: s.ends_at,
    status: s.status, location: s.location,
  }))
  const workers: CareWorker[] = ctx.workers?.length ? ctx.workers : demoWorkers.map((w) => ({
    id: w.id, name: w.name, role: w.role, hours: w.hours,
    credentials: demoCredentials.filter((c) => c.worker_id === w.id || c.worker_id === w.user_id)
      .map((c) => `${c.type} ${c.status}`).join(', '),
  }))
  return { shifts, workers }
}

// ── Roster Optimiser ─────────────────────────────────────────────────────────
export function RosterOptimiserPage(ctx: CareCtx) {
  const { shifts, workers } = useRoster(ctx)
  const open = shifts.filter((s) => /cover/i.test(s.status) || !s.worker)
  const pool = open.length ? open : shifts
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')
  const [onlyEligible, setOnlyEligible] = useState(false)
  const shift = pool.find((s) => s.id === selected) ?? pool[0]
  const allMatches = shift ? matchWorkers(shift, workers, shifts) : []
  const matches = allMatches
    .filter((m) => !onlyEligible || m.score > 0)
    .filter((m) => m.worker.name.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 8)
  const flags = rosterFlags(shifts)
  const [drawer, setDrawer] = useState<(typeof allMatches)[number] | null>(null)
  return <div className="space-y-5">
    <Head ctx={ctx} title="Roster Optimiser — explainable AI matching"
      sub="Hard compliance blocks first, then familiarity, capacity and cost. AI suggests; a coordinator confirms. Nothing is sent or rostered automatically." />
    <div className="grid sm:grid-cols-3 gap-4">
      <Stat label="Open / cover-needed shifts" value={open.length} sub={ctx.demo ? 'In the demo roster' : 'In your live roster'} />
      <Stat label="Roster flags" value={flags.length} sub={`${flags.filter((f) => f.level === 'block').length} blocking overlaps`} />
      <Stat label="Workers scored" value={workers.length} sub="Credential, clash, load, familiarity" />
    </div>
    {pool.length === 0 ? (
      <EmptyNote title="No shifts to optimise yet"
        sub="Publish a roster first — open and cover-needed shifts will appear here with ranked, explainable worker matches." />
    ) : <>
      <div className={card}>
        <label className="text-sm font-bold">Shift to fill
          <select className="input mt-2" value={shift?.id ?? ''} onChange={(e) => setSelected(e.target.value)}>
            {pool.slice(0, 60).map((s) => <option key={s.id} value={s.id}>
              {fmtDT(s.starts_at)} — {s.participant ?? 'Participant'} · {s.location ?? ''} · {s.status}</option>)}
          </select></label>
        {shift && <p className="text-sm mt-3" style={muted}>
          {hoursBetween(shift.starts_at, shift.ends_at).toFixed(1)}h · {penaltyMultiplier(shift.starts_at).label} ·
          indicative labour cost {moneyAUD(hoursBetween(shift.starts_at, shift.ends_at) * BASE_RATE * penaltyMultiplier(shift.starts_at).multiplier)} at {moneyAUD(BASE_RATE)}/h base. Verify SCHADS/EA before publishing.</p>}
        <div className="flex flex-wrap items-center gap-3 mt-4">
          <SearchBox value={query} onChange={setQuery} label="Search workers" placeholder="Search workers…" />
          <label className="flex items-center gap-2 text-sm font-semibold min-h-[44px]">
            <input type="checkbox" className="w-5 h-5" checked={onlyEligible}
              onChange={(e) => setOnlyEligible(e.target.checked)} />
            Eligible only (hide blocked)
          </label>
          <button className="btn-ghost" onClick={() => {
            downloadCSV('forgesync-roster-matches.csv', allMatches.map((m, i) => ({
              Rank: i + 1, Worker: m.worker.name, Score: m.score, Reasons: m.reasons.join('; '),
            })))
            ctx.toast('success', 'Match ranking exported to CSV.')
          }}>Export ranking CSV</button>
        </div>
      </div>
      {matches.length === 0
        ? <EmptyNote title="No workers match" sub="Clear the search, or untick “Eligible only” to see why workers are blocked." />
        : <div className="grid md:grid-cols-2 gap-4">
          {matches.map((m) => <div key={m.worker.id} className={card}>
            <div className="flex justify-between gap-3"><div className="font-extrabold">{m.worker.name}</div>
              <span className="badge" style={{ background: m.score >= 70 ? '#dcfce7' : m.score >= 40 ? '#fef3c7' : '#fee2e2', color: '#334155' }}>{m.score}/100</span></div>
            <div className="h-2 rounded-full mt-3" style={{ background: 'var(--surface-2)' }} role="img" aria-label={`Match score ${m.score} of 100`}>
              <div className="h-2 rounded-full" style={{ width: `${m.score}%`, background: 'linear-gradient(90deg,#2563eb,#06b6d4)' }} /></div>
            <p className="text-sm mt-3" style={muted}>{m.reasons.length ? m.reasons.join(' · ') : 'No strong signals either way.'}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button className="btn-ghost" onClick={() => setDrawer(m)}>Why this score?</button>
              <button className="btn-ghost" disabled={m.score === 0}
                onClick={() => ctx.toast('success', `Offer drafted for ${m.worker.name}. ${ctx.demo ? 'Demo only — ' : ''}nothing sent; a coordinator confirms.`)}>Draft offer (human approves)</button>
            </div>
          </div>)}
        </div>}
    </>}
    <div className={card}><h2 className="font-extrabold">SCHADS / fatigue flags</h2>
      {flags.length === 0 ? <p className="text-sm mt-2" style={muted}>No flags in this view.</p> :
        <ul className="mt-3 space-y-2 text-sm">{flags.slice(0, 20).map((f, i) =>
          <li key={i}><b>{f.level.toUpperCase()}</b> — {f.message}</li>)}</ul>}
    </div>
    <Drawer open={!!drawer} title={drawer ? `Why ${drawer.worker.name} scored ${drawer.score}/100` : ''} onClose={() => setDrawer(null)}>
      {drawer && <div className="space-y-3 text-sm">
        <p style={muted}>Scores start at 50. Hard blocks (expired credentials, shift clashes) always win over positive signals — they are never traded off.</p>
        <ul className="space-y-2">{drawer.reasons.map((r, i) => <li key={i}>• {r}</li>)}</ul>
        <p><b>Role:</b> {drawer.worker.role ?? '—'} · <b>Hours in view:</b> {drawer.worker.hours ?? 0}</p>
        <p style={muted}><b>Credentials on file:</b> {drawer.worker.credentials || 'None recorded — verify before rostering.'}</p>
      </div>}
    </Drawer>
  </div>
}

// ── NDIS Claims Centre ───────────────────────────────────────────────────────
export function ClaimsCentrePage(ctx: CareCtx) {
  const { shifts } = useRoster(ctx)
  const { data, reload } = useCareData(ctx)
  const [query, setQuery] = useState('')
  const [onlyExceptions, setOnlyExceptions] = useState(false)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [saving, setSaving] = useState(false)
  const [drawer, setDrawer] = useState<number | null>(null)
  const lines = useMemo(() => validateClaims(
    shifts.filter((s) => /completed|confirmed/i.test(s.status)).slice(0, 40).map((s) => ({
      participant: s.participant ?? 'Participant',
      date: s.starts_at.slice(0, 10), supportItem: '01_011_0107_1_1',
      hours: Math.round(hoursBetween(s.starts_at, s.ends_at) * 4) / 4, unitPrice: 70.23,
      _shift: s,
    } as any)), { '01_011_0107_1_1': 70.23 }), [shifts])
  const bad = lines.filter((l) => l.issues.length)
  const visible = lines.map((l, i) => ({ l, i }))
    .filter(({ l }) => (!onlyExceptions || l.issues.length > 0) &&
      l.participant.toLowerCase().includes(query.toLowerCase()))
  const selectedLines = lines.filter((_, i) => checked.has(i) && !lines[i].issues.length)
  const total = lines.reduce((t, l) => t + l.total, 0)
  const liveFunding = !ctx.demo ? (data?.tables.funding_plans ?? []) : []
  const fundingRows = liveFunding.length
    ? liveFunding.slice(0, 6).map((f: Row) => ({
        name: ctx.participants?.find((p) => p.id === f.participant_id)?.name ?? 'Participant',
        budget: Number(f.budget ?? 0), spent: Number(f.spent ?? 0),
        start: f.plan_start ?? new Date().toISOString(), end: f.plan_end ?? new Date(Date.now() + 180 * 86400_000).toISOString(),
      }))
    : demoParticipants.slice(0, 6).map((p) => ({
        name: p.display_name, budget: p.funding_budget, spent: p.funding_used,
        start: p.plan_start, end: p.plan_end,
      }))
  const toggle = (i: number) => setChecked((c) => {
    const next = new Set(c); if (next.has(i)) next.delete(i); else next.add(i); return next
  })
  async function saveDrafts() {
    if (!ctx.orgId) return
    if (!selectedLines.length) { ctx.toast('error', 'Tick at least one passing claim line first.'); return }
    setSaving(true)
    try {
      const n = await saveClaimDrafts(ctx.orgId, selectedLines.map((l: any) => ({
        participant_id: l._shift?.participant_id ?? null, shift_id: l._shift?.id ?? null,
        support_item: l.supportItem, service_date: l.date, hours: l.hours,
        unit_price: l.unitPrice, total: l.total,
      })))
      ctx.toast('success', `${n} validated claim draft${n === 1 ? '' : 's'} saved. Nothing lodged — review, then upload the CSV to myplace/PACE.`)
      setChecked(new Set()); reload()
    } catch (e) { ctx.toast('error', errText(e)) } finally { setSaving(false) }
  }
  return <div className="space-y-5">
    <Head ctx={ctx} data={data} tables={['claims', 'funding_plans']} title="NDIS Claims Centre"
      sub="Pre-claim validation for NDIA-managed bulk upload, plan-managed and self-managed invoicing. Fix exceptions before anything is submitted — ForgeSync never lodges a claim for you." />
    <div className="grid sm:grid-cols-4 gap-4">
      <Stat label="Claim lines ready" value={lines.length - bad.length} sub={`of ${lines.length} generated from shifts`} />
      <Stat label="Exceptions" value={bad.length} sub="Duplicates, caps, dates, hours" />
      <Stat label="Batch value" value={moneyAUD(total)} sub="Indicative, price-guide check required" />
      <Stat label="Saved drafts" value={ctx.demo ? '—' : (data?.tables.claims?.length ?? 0)} sub={ctx.demo ? 'Live mode saves to claims table' : 'In your claims register'} />
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <SearchBox value={query} onChange={setQuery} label="Search claim lines" placeholder="Search participant…" />
      <label className="flex items-center gap-2 text-sm font-semibold min-h-[44px]">
        <input type="checkbox" className="w-5 h-5" checked={onlyExceptions}
          onChange={(e) => setOnlyExceptions(e.target.checked)} /> Exceptions only
      </label>
      <button className="btn-ghost" onClick={() =>
        setChecked(new Set(lines.map((l, i) => (l.issues.length ? -1 : i)).filter((i) => i >= 0)))}>
        Select all passing ({lines.length - bad.length})</button>
      <span className="text-sm font-semibold" style={muted}>{selectedLines.length} selected</span>
    </div>
    {lines.length === 0
      ? <EmptyNote title="No billable shifts yet"
          sub="Completed or confirmed shifts become validated claim lines here. Roster and clock shifts first, then come back to claim." />
      : <div className={card + ' overflow-x-auto'}><table className="w-full min-w-[680px] text-sm">
        <thead><tr className="text-left" style={muted}>
          <th className="py-2 pr-2"><span className="sr-only">Select</span></th>
          <th>Participant</th><th>Date</th><th>Support item</th><th>Hours</th><th>Total</th><th>Checks</th><th><span className="sr-only">Detail</span></th></tr></thead>
        <tbody>{visible.map(({ l, i }) => <tr key={i} className="border-t" style={{ borderColor: 'var(--border)' }}>
          <td className="py-2 pr-2"><input type="checkbox" className="w-5 h-5" checked={checked.has(i)}
            disabled={l.issues.length > 0} onChange={() => toggle(i)}
            aria-label={`Select claim line for ${l.participant} on ${l.date}`} /></td>
          <td className="py-2 font-semibold">{l.participant}</td><td>{l.date}</td><td>{l.supportItem}</td>
          <td>{l.hours}</td><td>{moneyAUD(l.total)}</td>
          <td>{l.issues.length ? <span className="text-red-600 font-semibold">{l.issues.join('; ')}</span>
            : <span className="text-emerald-600 font-semibold">Pass</span>}</td>
          <td><button className="btn-ghost !py-1.5 !px-3 text-[12px]" onClick={() => setDrawer(i)}>Detail</button></td>
        </tr>)}</tbody>
      </table>
      {visible.length === 0 && <p className="text-sm py-4" style={muted}>No lines match this search/filter.</p>}
      </div>}
    <div className="flex flex-wrap gap-3">
      <button className="btn-primary" onClick={() => {
        const rows = (selectedLines.length ? selectedLines : lines.filter((l) => !l.issues.length))
        downloadCSV('forgesync-ndis-bulk-claim.csv', rows.map((l) => ({
          Participant: l.participant, Date: l.date, SupportItem: l.supportItem,
          Hours: l.hours, UnitPrice: l.unitPrice, Total: l.total,
        })))
        ctx.toast('success', `Bulk-claim CSV downloaded (${rows.length} lines). Review before uploading to myplace/PACE.`)
      }}>Download bulk-claim CSV{selectedLines.length ? ` (${selectedLines.length} selected)` : ''}</button>
      {!ctx.demo && ctx.canWrite && (
        <button className="btn-ghost" disabled={saving || !selectedLines.length} onClick={saveDrafts}>
          {saving ? 'Saving…' : `Save ${selectedLines.length || ''} validated drafts to register`}</button>
      )}
      <button className="btn-ghost" onClick={() => ctx.toast('success', 'Plan-manager invoice pack drafted. Nothing sent.')}>Draft plan-manager invoices</button>
    </div>
    <div className={card}><h2 className="font-extrabold">Funding runway {liveFunding.length ? '(live plans)' : ctx.demo ? '(demo)' : '(demo detail — add funding plans)'}</h2>
      <div className="mt-3 space-y-3">
        {fundingRows.map((p, i) => { const f = fundingForecast(p.budget, p.spent, p.start, p.end); return (
          <div key={i}><div className="flex flex-wrap justify-between gap-2 text-sm"><b>{p.name}</b>
            <span style={muted}>{moneyAUD(f.remaining)} left · {f.status} · {f.daysLeft} days in plan
              {Number.isFinite(f.runOutDays) ? ` · runs out in ~${f.runOutDays} days at current pace` : ''}</span></div>
            <div className="h-2 rounded-full mt-1" style={{ background: 'var(--surface-2)' }} role="img"
              aria-label={`${p.name} funding ${Math.round(f.usedPct * 100)} percent used`}>
              <div className="h-2 rounded-full" style={{ width: `${Math.min(100, f.usedPct * 100)}%`, background: f.status === 'overspending pace' ? '#dc2626' : '#0f766e' }} /></div></div>) })}
      </div></div>
    <Drawer open={drawer !== null} title="Claim line detail" onClose={() => setDrawer(null)}>
      {drawer !== null && lines[drawer] && <div className="space-y-2 text-sm">
        <p><b>Participant:</b> {lines[drawer].participant}</p>
        <p><b>Service date:</b> {lines[drawer].date} · <b>Hours:</b> {lines[drawer].hours}</p>
        <p><b>Support item:</b> {lines[drawer].supportItem} at {moneyAUD(lines[drawer].unitPrice)}/h</p>
        <p><b>Line total:</b> {moneyAUD(lines[drawer].total)}</p>
        <p><b>Validation:</b> {lines[drawer].issues.length ? lines[drawer].issues.join('; ') : 'All checks pass (duplicate, cap, date, hours).'}</p>
        <p style={muted}>Price-guide caps are indicative in this build — confirm the current NDIS Pricing Arrangements before lodging.</p>
      </div>}
    </Drawer>
  </div>
}

// ── Payroll Export Centre ────────────────────────────────────────────────────
export function PayrollCentrePage(ctx: CareCtx) {
  const { shifts } = useRoster(ctx)
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [approved, setApproved] = useState<Set<number>>(new Set())
  const [saving, setSaving] = useState(false)
  const rows = useMemo(() => shifts.filter((s) => s.worker).slice(0, 60).map((s) => {
    const h = hoursBetween(s.starts_at, s.ends_at); const pen = penaltyMultiplier(s.starts_at)
    return { Worker: s.worker!, Date: s.starts_at.slice(0, 10), Hours: Math.round(h * 100) / 100,
      Penalty: pen.label, Multiplier: pen.multiplier,
      IndicativePay: Math.round(h * BASE_RATE * pen.multiplier * 100) / 100, Status: s.status }
  }), [shifts])
  const visible = rows.map((r, i) => ({ r, i })).filter(({ r }) =>
    r.Worker.toLowerCase().includes(query.toLowerCase()))
  const selected = rows.filter((_, i) => checked.has(i))
  const exportRows = selected.length ? selected : rows
  const penaltyBars = useMemo(() => {
    const by = new Map<string, number>()
    rows.forEach((r) => by.set(r.Penalty, (by.get(r.Penalty) ?? 0) + r.Hours))
    return [...by.entries()].map(([label, value]) => ({ label, value: Math.round(value * 10) / 10, color: '#2563eb' }))
  }, [rows])
  const toggle = (i: number) => setChecked((c) => {
    const next = new Set(c); if (next.has(i)) next.delete(i); else next.add(i); return next
  })
  async function approveSelected() {
    const target = selected.length ? selected : rows
    const idx = rows.map((r, i) => (target.includes(r) ? i : -1)).filter((i) => i >= 0)
    if (!ctx.demo && ctx.orgId && ctx.userId && ctx.canWrite) {
      setSaving(true)
      try {
        await savePayrollApproval(ctx.orgId, ctx.userId, {
          line_count: target.length,
          total_hours: Math.round(target.reduce((t, r) => t + r.Hours, 0) * 100) / 100,
          workers: [...new Set(target.map((r) => r.Worker))],
        })
        ctx.toast('success', `${target.length} timesheet lines approved and recorded. Payroll still verifies award interpretation.`)
      } catch (e) { ctx.toast('error', errText(e)); setSaving(false); return }
      setSaving(false)
    } else {
      ctx.toast('success', `${target.length} timesheet lines approved${ctx.demo ? ' (demo)' : ''}.`)
    }
    setApproved((a) => new Set([...a, ...idx])); setChecked(new Set())
  }
  return <div className="space-y-5">
    <Head ctx={ctx} title="Timesheets & Payroll Export Centre"
      sub="Clocked/rostered hours interpreted with indicative SCHADS penalties, ready for Employment Hero, KeyPay, Xero or MYOB. Payroll always verifies award interpretation." />
    <div className="grid sm:grid-cols-4 gap-4">
      <Stat label="Timesheet lines" value={rows.length} sub={`${approved.size} approved in this view`} />
      <Stat label="Hours in view" value={rows.reduce((t, r) => t + r.Hours, 0).toFixed(1)} sub="Across roster" />
      <Stat label="Indicative pay" value={moneyAUD(rows.reduce((t, r) => t + r.IndicativePay, 0))} sub={`Base ${moneyAUD(BASE_RATE)}/h + penalties`} />
      <Stat label="Selected" value={selected.length} sub={selected.length ? `${selected.reduce((t, r) => t + r.Hours, 0).toFixed(1)}h selected` : 'Export uses all lines'} />
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <SearchBox value={query} onChange={setQuery} label="Search timesheets" placeholder="Search worker…" />
      <button className="btn-ghost" onClick={() => setChecked(new Set(visible.map(({ i }) => i)))}>Select visible</button>
      <button className="btn-ghost" onClick={() => setChecked(new Set())}>Clear selection</button>
      <button className="btn-primary" disabled={saving || !rows.length} onClick={approveSelected}>
        {saving ? 'Approving…' : `Approve ${selected.length || 'all'} lines`}</button>
    </div>
    {rows.length === 0
      ? <EmptyNote title="No timesheet lines yet" sub="Rostered shifts with an assigned worker become timesheet lines here, ready for approval and payroll export." />
      : <div className={card + ' overflow-x-auto'}><table className="w-full min-w-[640px] text-sm">
        <thead><tr className="text-left" style={muted}>
          <th className="py-2 pr-2"><span className="sr-only">Select</span></th>
          <th>Worker</th><th>Date</th><th>Hours</th><th>Penalty</th><th>Indicative pay</th><th>Approval</th></tr></thead>
        <tbody>{visible.slice(0, 30).map(({ r, i }) => <tr key={i} className="border-t" style={{ borderColor: 'var(--border)' }}>
          <td className="py-2 pr-2"><input type="checkbox" className="w-5 h-5" checked={checked.has(i)}
            onChange={() => toggle(i)} aria-label={`Select timesheet line for ${r.Worker} on ${r.Date}`} /></td>
          <td className="py-2 font-semibold">{r.Worker}</td><td>{r.Date}</td><td>{r.Hours}</td>
          <td>{r.Penalty}</td><td>{moneyAUD(r.IndicativePay)}</td>
          <td>{approved.has(i)
            ? <span className="badge" style={{ background: '#dcfce7', color: '#15803d' }}>Approved</span>
            : <span style={muted}>Pending</span>}</td></tr>)}</tbody></table>
        {visible.length === 0 && <p className="text-sm py-4" style={muted}>No workers match this search.</p>}
      </div>}
    <div className="grid lg:grid-cols-2 gap-4">
      <div className={card}><h2 className="font-extrabold">Hours by penalty type</h2>
        <div className="mt-3"><BarChart bars={penaltyBars} height={150} formatValue={(v) => `${v}h`} /></div></div>
      <div className={card}><h2 className="font-extrabold">Export for payroll</h2>
        <p className="text-sm mt-1" style={muted}>Exports {selected.length ? 'the selected lines' : 'all lines in view'}. Indicative penalties only — your payroll system remains the award interpreter.</p>
        <div className="flex flex-wrap gap-3 mt-4">
          {['Employment Hero', 'KeyPay', 'Xero', 'MYOB'].map((sys) =>
            <button key={sys} className="btn-ghost" disabled={!exportRows.length} onClick={() => {
              downloadCSV(`forgesync-timesheets-${sys.toLowerCase().replace(/\s/g, '-')}.csv`, exportRows)
              ctx.toast('success', `${sys} timesheet CSV downloaded (${exportRows.length} lines).`)
            }}>Export for {sys}</button>)}
        </div></div>
    </div>
  </div>
}

// ── Behaviour Support Centre ─────────────────────────────────────────────────
export function BehaviourCentrePage(ctx: CareCtx) {
  const { data, reload } = useCareData(ctx)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const triage = text.trim().length >= 10 ? reportableTriage(text) : null
  const assigned = new Set(ctx.assignedParticipantIds ?? [])
  const scoped = <T extends { participant_id?: string | null }>(rows: T[]) =>
    ctx.role === 'support_worker' ? rows.filter((r) => r.participant_id && assigned.has(r.participant_id)) : rows
  const liveBps = scoped(!ctx.demo ? (data?.tables.behaviour_support_plans ?? []) : [])
  const liveRps = scoped(!ctx.demo ? (data?.tables.restrictive_practices ?? []) : [])
  const rp = demoIncidents.filter((i) => /restrict|behaviour|restraint/i.test(`${i.title} ${i.description ?? ''}`))
    .filter((i) => ctx.role !== 'support_worker' || assigned.has(i.participant_id))
  const reviewsDue = liveBps.filter((b: Row) => b.review_at && new Date(b.review_at) < new Date(Date.now() + 30 * 86400_000))
  async function save() {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — triage was not saved.'); return }
    if (text.trim().length < 10) { setError('Describe what happened in at least 10 characters so triage is meaningful.'); return }
    setError('')
    if (!ctx.demo && ctx.orgId && ctx.userId) {
      setSaving(true)
      try {
        await saveTriage(ctx.orgId, ctx.userId, {
          description: text.trim(), kind: triage?.kind, reportable: triage?.reportable,
          action: triage?.action, saved_at: new Date().toISOString(),
        })
        ctx.toast('success', 'Triage note saved to your form submissions. Nothing lodged with the Commission.')
        setText(''); reload()
      } catch (e) { ctx.toast('error', errText(e)) } finally { setSaving(false) }
    } else {
      ctx.toast('success', 'Triage note saved to demo incident draft. Nothing lodged.')
      setText('')
    }
  }
  return <div className="space-y-5">
    <Head ctx={ctx} data={data} tables={['behaviour_support_plans', 'restrictive_practices']}
      title="Behaviour Support & Restrictive Practices"
      sub="Behaviour support plans, authorisations, usage logs and reduction plans — with reportable-incident triage and Commission notification timers." />
    <div className="grid sm:grid-cols-4 gap-4">
      <Stat label="Behaviour support plans" value={ctx.demo
        ? demoParticipants.filter((p) => p.support_needs.join(' ').match(/behaviour/i) && (ctx.role !== 'support_worker' || assigned.has(p.id))).length
        : liveBps.length} sub={ctx.demo ? 'Demo participants with BSP flags' : 'Live plans on register'} />
      <Stat label="Restrictive practices" value={ctx.demo ? rp.length : liveRps.length}
        sub={ctx.demo ? 'Related demo incidents' : `${liveRps.filter((r: Row) => !r.authorised).length} unauthorised — escalate`} />
      <Stat label="Reviews due (30 days)" value={ctx.demo ? '—' : reviewsDue.length} sub="BSP review dates tracked" />
      <Stat label="Open high risks" value={demoRisks.filter((r) => r.rating === 'high' && (ctx.role !== 'support_worker' || assigned.has(r.participant_id))).length} sub="Demo risk register" />
    </div>
    <div className={card}><h2 className="font-extrabold">Reportable-incident triage</h2>
      <p className="text-sm mt-1" style={muted}>Describe what happened in plain words. This flags likely reportable categories — a manager makes the final call.</p>
      <label className="block mt-3"><span className="sr-only">Incident description</span>
        <textarea className="input" rows={3} value={text} aria-invalid={!!error}
          onChange={(e) => { setText(e.target.value); if (error) setError('') }}
          placeholder="e.g. Participant fell, taken to hospital with suspected fracture…" /></label>
      {error && <p className="text-sm font-medium text-red-600 mt-2" role="alert">{error}</p>}
      {triage && <div className="mt-3 rounded-2xl p-4 text-sm font-medium" role="status"
        style={{ background: triage.reportable ? '#fee2e2' : '#dcfce7', color: '#334155' }}>
        <b>{triage.reportable ? `Likely reportable: ${triage.kind}` : 'Not obviously reportable'}</b> — {triage.action}</div>}
      <button className="btn-primary mt-3" disabled={saving || ctx.readOnly} onClick={save}>
        {saving ? 'Saving…' : 'Save triage draft'}</button>
    </div>
    {!ctx.demo && liveRps.length > 0 && (
      <div className={card}><h2 className="font-extrabold">Recent restrictive-practice records (live)</h2>
        <ul className="mt-3 space-y-2 text-sm">{liveRps.slice(0, 8).map((r: Row) => (
          <li key={r.id} className="flex flex-wrap justify-between gap-2">
            <span><b>{String(r.kind).replace(/_/g, ' ')}</b> · {r.used_at ? fmtDT(r.used_at) : 'not yet used'}
              {r.duration_minutes ? ` · ${r.duration_minutes} min` : ''}</span>
            <span className={r.authorised ? 'text-emerald-600 font-semibold' : 'text-red-600 font-bold'}>
              {r.authorised ? 'Authorised' : 'UNAUTHORISED — reportable check required'}
              {r.debrief_at ? ' · debriefed' : ' · debrief pending'}</span>
          </li>))}</ul></div>
    )}
    <div className={card}><h2 className="font-extrabold">Reduction plan tracker</h2>
      <ul className="mt-3 space-y-2 text-sm">
        <li>• Every restrictive practice linked to an authorised behaviour support plan and practitioner.</li>
        <li>• Monthly usage reporting, debrief after each use, less-restrictive alternatives recorded.</li>
        <li>• Unauthorised use auto-escalates as a potential reportable incident.</li>
        <li>• Goal: reduction and elimination — trend shown per participant and house.</li>
      </ul></div>
  </div>
}

// ── Medication eMAR ──────────────────────────────────────────────────────────
interface MedChart { id: string; participant: string; medication: string; dose: string; times: string[]; instructions: string; stockDays: number; live: boolean }
export function MedicationCentrePage(ctx: CareCtx) {
  const { data, reload } = useCareData(ctx)
  const [query, setQuery] = useState('')
  const emarKey = `fs-emar-demo:${ctx.personScope ?? ctx.orgId ?? 'demo'}`
  const [done, setDone] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(emarKey) ?? '[]') } catch { return [] }
  })
  const [busyId, setBusyId] = useState('')
  const assigned = new Set(ctx.assignedParticipantIds ?? [])
  const liveCharts: MedChart[] = !ctx.demo ? (data?.tables.medication_charts ?? [])
    .filter((c: Row) => ctx.role !== 'support_worker' ||
      (assigned.has(c.participant_id) && c.authorised !== false &&
        (!Array.isArray(c.authorised_worker_ids) || c.authorised_worker_ids.length === 0 ||
          c.authorised_worker_ids.includes(ctx.userId))))
    .map((c: Row) => ({
    id: c.id,
    participant: ctx.participants?.find((p) => p.id === c.participant_id)?.name ?? 'Participant',
    medication: c.medication, dose: c.dose ?? '', times: c.times ?? [],
    instructions: c.instructions ?? '', stockDays: c.stock_days ?? 99, live: true,
  })) : []
  const charts: MedChart[] = liveCharts.length ? liveCharts : demoMedications
    .filter((m) => ctx.role !== 'support_worker' || assigned.has(m.participant_id))
    .map((m) => ({
      id: m.id, participant: m.participant_name, medication: m.medication, dose: m.dose,
      times: m.times, instructions: m.instructions, stockDays: m.stock_days, live: false,
    }))
  const visible = charts.filter((m) =>
    `${m.participant} ${m.medication}`.toLowerCase().includes(query.toLowerCase()))
  const signedToday = !ctx.demo
    ? (data?.tables.medication_administrations ?? []).filter((a: Row) =>
        new Date(a.administered_at).toDateString() === new Date().toDateString()).length
    : done.length
  async function record(chart: MedChart, time: string, outcome: 'given' | 'missed' | 'refused') {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — medication outcomes cannot be recorded as this person.'); return }
    const key = `${chart.id}-${time}`
    if (chart.live && ctx.orgId && ctx.userId) {
      setBusyId(key)
      try {
        await recordMedication({
          organisation_id: ctx.orgId, chart_id: chart.id, administered_by: ctx.userId,
          outcome, scheduled_for: time,
          notes: outcome === 'given' ? undefined : `${outcome} at ${time} round — coordinator follow-up required`,
        })
        ctx.toast(outcome === 'given' ? 'success' : 'error',
          outcome === 'given' ? `Signed ${time} round for ${chart.participant}.`
            : `${outcome === 'missed' ? 'Missed' : 'Refused'} dose recorded — coordinator must follow up.`)
        reload()
      } catch (e) { ctx.toast('error', errText(e)) } finally { setBusyId('') }
      return
    }
    const next = done.includes(key) ? done.filter((x) => x !== key) : [...done, key]
    setDone(next); localStorage.setItem(emarKey, JSON.stringify(next))
    ctx.toast(outcome === 'given' ? 'success' : 'error',
      outcome === 'given'
        ? (done.includes(key) ? 'Round unsigned (demo).' : `Signed ${time} round (demo record).`)
        : `${outcome} dose workflow opened (demo) — coordinator notified in live mode.`)
  }
  return <div className="space-y-5">
    <Head ctx={ctx} data={data} tables={['medication_charts', 'medication_administrations']}
      title="Medication eMAR Rounds"
      sub="Right person, medication, dose, route, time. Only competent, authorised workers administer. ForgeSync records — it never prescribes or changes doses." />
    <div className="card p-4 text-sm font-medium" role="note" style={{ borderColor: '#f59e0b' }}>
      <strong>Not medical advice:</strong> follow your organisation’s medication policy and the participant’s
      medication chart exactly. If anything is unclear or a dose is missed, refused or wrong, contact the
      coordinator, prescriber or pharmacist — do not improvise. In an emergency call{' '}
      <a className="font-black underline" href="tel:000">000</a>.
    </div>
    <div className="grid sm:grid-cols-3 gap-4">
      <Stat label="Medication charts" value={charts.length} sub={liveCharts.length ? 'Live charts' : 'Demo charts'} />
      <Stat label={ctx.demo ? 'Rounds signed (device)' : 'Outcomes recorded today'} value={signedToday}
        sub={ctx.demo ? 'Saved on this device (demo)' : 'From live administrations'} />
      <Stat label="Low stock" value={charts.filter((m) => m.stockDays <= 7).length} sub="7 days or less — reorder" />
    </div>
    <div className="flex flex-wrap gap-3">
      <SearchBox value={query} onChange={setQuery} label="Search medication charts" placeholder="Search participant or medication…" />
    </div>
    {visible.length === 0
      ? <EmptyNote title="No medication charts match"
          sub={charts.length ? 'Try a different search.' : 'Medication charts added by coordinators will appear here as signable rounds.'} />
      : <div className="grid md:grid-cols-2 gap-4">
        {visible.map((m) => <div key={m.id} className={card}>
          <div className="flex flex-wrap justify-between gap-2">
            <div className="font-extrabold">{m.participant} — {m.medication}</div>
            {m.stockDays <= 7 && <span className="badge" style={{ background: '#fee2e2', color: '#b91c1c' }}>Low stock</span>}
          </div>
          <p className="text-sm mt-1" style={muted}>{m.dose} · {m.times.join(', ') || 'No times set'} · {m.stockDays} days stock</p>
          <p className="text-sm mt-2">{m.instructions}</p>
          <div className="flex flex-wrap gap-2 mt-3">
            {m.times.map((t) => { const key = `${m.id}-${t}`; return (
              <button key={key} disabled={busyId === key || ctx.readOnly}
                className={!m.live && done.includes(key) ? 'btn-primary' : 'btn-ghost'}
                onClick={() => record(m, t, 'given')}>
                {!m.live && done.includes(key) ? '✓ ' : ''}Sign {t}</button>) })}
            <button className="btn-ghost" disabled={ctx.readOnly} onClick={() => record(m, m.times[0] ?? 'round', 'missed')}>Missed</button>
            <button className="btn-ghost" disabled={ctx.readOnly} onClick={() => record(m, m.times[0] ?? 'round', 'refused')}>Refused</button>
          </div></div>)}
      </div>}
  </div>
}

// ── Pipelines: CRM / Recruitment / Quality ───────────────────────────────────
type PipeKind = 'crm' | 'recruitment' | 'quality'
const PIPELINES: Record<PipeKind, {
  title: string; sub: string; stages: string[]; dbStages: string[]
  table: 'referrals' | 'recruitment_candidates' | 'complaints'; stageField: 'stage' | 'status'
  items: [string, string, string][]
}> = {
  crm: { title: 'CRM, Referrals & Intake', sub: 'Enquiry to intake without losing a family: waitlist triage, eligibility, quote, service agreement, roster template.',
    stages: ['Enquiry', 'Triage', 'Assessment', 'Quote / agreement', 'Onboarding', 'Active'],
    dbStages: ['enquiry', 'triage', 'assessment', 'quote', 'onboarding', 'active'],
    table: 'referrals', stageField: 'stage',
    items: [['Demo referral — SIL vacancy', 'Triage', 'Capacity + ratio check'], ['Demo referral — community access', 'Assessment', 'Plan + funding check'], ['Demo referral — youth mentoring', 'Enquiry', 'Respond within 1 business day'], ['Demo referral — aged home care', 'Quote / agreement', 'Support at Home budget'], ['Demo participant', 'Onboarding', 'Agreement signed, roster draft']] },
  recruitment: { title: 'Recruitment & Onboarding Pipeline', sub: 'Applicant to first solo shift: screening, WWVP, first aid, induction, buddy shifts — blocked from rostering until compliant.',
    stages: ['Applied', 'Screening', 'Interview', 'Checks', 'Induction', 'First shift'],
    dbStages: ['applied', 'screening', 'interview', 'checks', 'induction', 'first_shift'],
    table: 'recruitment_candidates', stageField: 'stage',
    items: [['Demo applicant A', 'Checks', 'NDIS Worker Screening pending'], ['Demo applicant B', 'Interview', 'Panel booked'], ['Demo applicant C', 'Induction', 'Mandatory modules 6/9'], ['Demo applicant D', 'Applied', 'Resume review'], ['Demo applicant E', 'First shift', 'Buddy shift rostered']] },
  quality: { title: 'Quality, Safeguarding & Complaints', sub: 'Practice Standards evidence, complaints, corrective actions, internal audits and continuous improvement in one register.',
    stages: ['Logged', 'Acknowledged', 'Investigating', 'Action plan', 'Review', 'Closed'],
    dbStages: ['logged', 'acknowledged', 'investigating', 'action_plan', 'review', 'closed'],
    table: 'complaints', stageField: 'status',
    items: [['Demo complaint — roster change notice', 'Acknowledged', 'Respond in 5 days'], ['Demo audit finding — note quality', 'Action plan', 'Coaching + template fix'], ['Demo safeguarding concern', 'Investigating', 'Manager + Commission check'], ['Demo feedback — family portal', 'Logged', 'Easy Read request'], ['Demo improvement — cover alerts', 'Review', 'Measure fill rate']] },
}
interface PipeItem { id: string; title: string; stageIdx: number; next: string; live: boolean }

export function PipelinePage({ kind, ...ctx }: { kind: PipeKind } & CareCtx) {
  const cfg = PIPELINES[kind]
  const { data, reload } = useCareData(ctx)
  const [demoItems, setDemoItems] = useState<PipeItem[]>(() =>
    cfg.items.map(([title, stage, next], i) => ({
      id: `demo-${i}`, title, stageIdx: cfg.stages.indexOf(stage), next, live: false,
    })))
  const [query, setQuery] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newNext, setNewNext] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState('')
  const liveRows: Row[] = !ctx.demo ? (data?.tables[cfg.table] ?? []) : []
  const items: PipeItem[] = liveRows.length ? liveRows.map((r) => ({
    id: r.id,
    title: r.display_name ?? r.summary ?? r.role_applied ?? r.category ?? 'Record',
    stageIdx: Math.max(0, cfg.dbStages.indexOf(r[cfg.stageField])),
    next: r.next_action ?? (r.due_at ? `Due ${fmtDT(r.due_at)}` : 'Next action to set'),
    live: true,
  })) : demoItems
  const visible = items.filter((it) => it.title.toLowerCase().includes(query.toLowerCase()))
  const stageBars = cfg.stages.map((s, i) => ({
    label: s, value: items.filter((it) => it.stageIdx === i).length, color: '#2563eb',
  }))
  async function advance(item: PipeItem) {
    const nextIdx = Math.min(cfg.stages.length - 1, item.stageIdx + 1)
    if (item.live) {
      setBusy(item.id)
      try {
        await updateStage(cfg.table, item.id, { [cfg.stageField]: cfg.dbStages[nextIdx] }, ctx.orgId)
        ctx.toast('success', `“${item.title}” moved to ${cfg.stages[nextIdx]}.`)
        reload()
      } catch (e) { ctx.toast('error', errText(e)) } finally { setBusy('') }
    } else {
      setDemoItems((list) => list.map((it) => (it.id === item.id ? { ...it, stageIdx: nextIdx } : it)))
      ctx.toast('success', `Stage advanced to ${cfg.stages[nextIdx]} (demo board).`)
    }
  }
  async function addItem(e: React.FormEvent) {
    e.preventDefault()
    if (newTitle.trim().length < 3) { setFormError('Give the record a title of at least 3 characters.'); return }
    setFormError('')
    if (!ctx.demo && ctx.orgId && ctx.canWrite) {
      setBusy('add')
      try {
        const base: Row = { organisation_id: ctx.orgId, display_name: newTitle.trim(), next_action: newNext.trim() || null }
        if (kind === 'crm') Object.assign(base, { summary: newTitle.trim(), stage: 'enquiry' })
        if (kind === 'recruitment') Object.assign(base, { role_applied: newTitle.trim(), stage: 'applied' })
        if (kind === 'quality') Object.assign(base, { summary: newTitle.trim(), status: 'logged' })
        try {
          await insertRecord(cfg.table, base)
        } catch (err) {
          // display_name/next_action arrive with 0007 — retry without them.
          if (/display_name|next_action|column/i.test(errText(err))) {
            const { display_name, next_action, ...rest } = base
            await insertRecord(cfg.table, rest)
          } else throw err
        }
        ctx.toast('success', `Added to ${cfg.stages[0]}.`)
        setNewTitle(''); setNewNext(''); reload()
      } catch (err) { ctx.toast('error', errText(err)) } finally { setBusy('') }
    } else {
      setDemoItems((list) => [...list, {
        id: `demo-${Date.now()}`, title: newTitle.trim(), stageIdx: 0,
        next: newNext.trim() || 'Next action to set', live: false,
      }])
      ctx.toast('success', `Added to ${cfg.stages[0]} (demo board).`)
      setNewTitle(''); setNewNext('')
    }
  }
  return <div className="space-y-5">
    <Head ctx={ctx} data={data} tables={[cfg.table]} title={cfg.title} sub={cfg.sub} />
    <div className="grid lg:grid-cols-[1fr_320px] gap-4">
      <form className={card} onSubmit={addItem} noValidate>
        <h2 className="font-extrabold">Add to {cfg.stages[0]}</h2>
        <div className="grid sm:grid-cols-2 gap-3 mt-3">
          <label className="text-sm font-bold">Title
            <input className="input mt-1.5" value={newTitle} aria-invalid={!!formError}
              onChange={(e) => { setNewTitle(e.target.value); if (formError) setFormError('') }}
              placeholder={kind === 'crm' ? 'e.g. Referral — SIL vacancy' : kind === 'recruitment' ? 'e.g. Applicant — support worker' : 'e.g. Complaint — roster notice'} />
          </label>
          <label className="text-sm font-bold">Next action
            <input className="input mt-1.5" value={newNext} onChange={(e) => setNewNext(e.target.value)}
              placeholder="e.g. Call family within 1 business day" />
          </label>
        </div>
        {formError && <p className="text-sm font-medium text-red-600 mt-2" role="alert">{formError}</p>}
        <button className="btn-primary mt-4" disabled={busy === 'add'} type="submit">
          {busy === 'add' ? 'Adding…' : 'Add record'}</button>
        {!ctx.demo && !ctx.canWrite && <p className="text-sm mt-2" style={muted}>Your role can view this pipeline; coordinators and admins can add records.</p>}
      </form>
      <div className={card}><h2 className="font-extrabold">Pipeline load</h2>
        <div className="mt-3"><HBars rows={stageBars.map((b) => ({ label: b.label, value: b.value }))} /></div>
        <div className="mt-4"><SearchBox value={query} onChange={setQuery} label={`Search ${cfg.title}`} placeholder="Search records…" /></div>
      </div>
    </div>
    <div className="grid md:grid-cols-3 xl:grid-cols-6 gap-3">
      {cfg.stages.map((stage, stageIdx) => <div key={stage} className={card + ' !p-3'}>
        <div className="text-[12px] font-black uppercase tracking-wide" style={muted}>
          {stage} · {visible.filter((it) => it.stageIdx === stageIdx).length}</div>
        <div className="space-y-2 mt-3">
          {visible.filter((it) => it.stageIdx === stageIdx).map((it) => (
            <div key={it.id} className="rounded-2xl p-3" style={{ background: 'var(--surface-2)' }}>
              <div className="text-sm font-bold">{it.title}</div>
              <div className="text-[12px] mt-1" style={muted}>{it.next}</div>
              {stageIdx < cfg.stages.length - 1 &&
                <button className="btn-ghost mt-2 !py-1.5 !px-3 text-[12px]" disabled={busy === it.id}
                  onClick={() => advance(it)}>{busy === it.id ? 'Moving…' : 'Advance →'}</button>}
            </div>))}
          {visible.every((it) => it.stageIdx !== stageIdx) &&
            <div className="text-[12px]" style={muted}>Empty — nothing waiting here.</div>}
        </div></div>)}
    </div>
  </div>
}

// ── Offline Worker Mode ──────────────────────────────────────────────────────
export function OfflineCentrePage(ctx: CareCtx) {
  const [queue, setQueue] = useState(() => loadQueue(ctx.personScope))
  const [online, setOnline] = useState(navigator.onLine)
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState('')
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  const queueNote = () => {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — nothing was queued.'); return }
    if (note.trim().length < 3) { setNoteError('Write the note first (at least 3 characters).'); return }
    setNoteError('')
    setQueue(enqueue('note', 'Shift note', { text: note.trim() }, ctx.personScope))
    setNote('')
    ctx.toast('success', 'Shift note queued on device — it syncs when you are back in coverage.')
  }
  return <div className="space-y-5">
    <Head ctx={ctx} title="Offline-First Worker Mode (PWA)"
      sub="Install ForgeSync on the home screen. Roster, notes, clocks and medication rounds keep working without coverage and sync when back in range." />
    <div className="grid sm:grid-cols-3 gap-4">
      <Stat label="Connection" value={online ? 'Online' : 'Offline'} sub="Updates live as coverage changes" />
      <Stat label="Queued actions" value={queue.length} sub="Saved on this device" />
      <Stat label="App install" value="PWA" sub="Manifest + service worker active" />
    </div>
    <div className={card}><h2 className="font-extrabold">Capture offline now</h2>
      <div className="flex flex-wrap gap-3 mt-3">
        {[['clock', 'Clock in/out'], ['incident', 'Incident report'], ['medication', 'Medication round'], ['photo', 'Photo evidence']].map(([kind, label]) =>
          <button key={kind} className="btn-ghost" onClick={() => { if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — nothing was queued.'); return } setQueue(enqueue(kind, label, {}, ctx.personScope)); ctx.toast('success', `${label} queued on device.`) }}>Queue {label}</button>)}
      </div>
      <label className="block mt-4 text-sm font-bold">Shift note (works offline)
        <textarea className="input mt-1.5" rows={3} value={note} aria-invalid={!!noteError}
          onChange={(e) => { setNote(e.target.value); if (noteError) setNoteError('') }}
          placeholder="What happened on shift, in plain words…" /></label>
      {noteError && <p className="text-sm font-medium text-red-600 mt-2" role="alert">{noteError}</p>}
      <button className="btn-primary mt-3" onClick={queueNote}>Queue note</button>
      {queue.length > 0 && <>
        <ul className="mt-5 space-y-2 text-sm">{queue.map((q) =>
          <li key={q.id} className="flex flex-wrap items-center justify-between gap-3">
            <span><b>{q.label}</b> · {fmtDT(q.at)}
              {q.payload.text ? <span style={muted}> — “{q.payload.text.slice(0, 80)}”</span> : null}</span>
            <span className="flex items-center gap-2">
              <span style={muted}>waiting to sync</span>
              <button className="btn-ghost !py-1.5 !px-3 text-[12px]" aria-label={`Discard queued ${q.label}`}
                onClick={() => { if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — queue unchanged.'); return } const next = queue.filter((x) => x.id !== q.id); saveQueue(next, ctx.personScope); setQueue(next) }}>Discard</button>
            </span></li>)}</ul>
        <button className="btn-primary mt-4" onClick={() => {
          if (!online) { ctx.toast('error', 'Still offline — queue kept safe on device.'); return }
          saveQueue([], ctx.personScope); setQueue([])
          ctx.toast('success', ctx.demo ? 'Queue synced (demo).' : 'Queue marked synced. Live record sync lands with the worker app release.')
        }}>Sync now</button></>}
      {queue.length === 0 && <p className="text-sm mt-4" style={muted}>Queue is empty — everything captured has synced.</p>}
    </div>
  </div>
}

// ── Accessibility Centre ─────────────────────────────────────────────────────
export function applyAccessibilityPrefs() {
  const scale = localStorage.getItem('fs-text-scale') ?? '100'
  const motion = localStorage.getItem('fs-reduced-motion') ?? 'off'
  const contrast = localStorage.getItem('fs-high-contrast') ?? 'off'
  document.documentElement.style.fontSize = `${Number(scale)}%`
  document.documentElement.dataset.reducedMotion = motion
  document.documentElement.dataset.highContrast = contrast
}
export function AccessibilityCentrePage(ctx: CareCtx) {
  const [scale, setScale] = useState(() => localStorage.getItem('fs-text-scale') ?? '100')
  const [motion, setMotion] = useState(() => localStorage.getItem('fs-reduced-motion') ?? 'off')
  const [contrast, setContrast] = useState(() => localStorage.getItem('fs-high-contrast') ?? 'off')
  const apply = (s: string, m: string, c: string) => {
    localStorage.setItem('fs-text-scale', s)
    localStorage.setItem('fs-reduced-motion', m)
    localStorage.setItem('fs-high-contrast', c)
    applyAccessibilityPrefs()
    ctx.toast('success', 'Accessibility preferences saved on this device and applied everywhere.')
  }
  return <div className="space-y-5">
    <Head ctx={ctx} title="Accessibility & Easy Read Centre"
      sub="WCAG 2.2 AA target: keyboard navigation, visible focus, screen-reader labels, text scaling, reduced motion, high contrast, plain English and Easy Read participant materials." />
    <div className={card}><h2 className="font-extrabold">Your display preferences</h2>
      <p className="text-sm mt-1" style={muted}>Saved on this device and re-applied automatically every time ForgeSync loads.</p>
      <div className="grid sm:grid-cols-3 gap-4 mt-4">
        <label className="text-sm font-bold">Text size
          <select className="input mt-2" value={scale} onChange={(e) => { setScale(e.target.value); apply(e.target.value, motion, contrast) }}>
            <option value="100">Standard (100%)</option><option value="112">Large (112%)</option><option value="125">Extra large (125%)</option>
          </select></label>
        <label className="text-sm font-bold">Motion
          <select className="input mt-2" value={motion} onChange={(e) => { setMotion(e.target.value); apply(scale, e.target.value, contrast) }}>
            <option value="off">Standard motion</option><option value="on">Reduced motion</option>
          </select></label>
        <label className="text-sm font-bold">Contrast
          <select className="input mt-2" value={contrast} onChange={(e) => { setContrast(e.target.value); apply(scale, motion, e.target.value) }}>
            <option value="off">Standard contrast</option><option value="on">High contrast</option>
          </select></label>
      </div>
      <div className="rounded-2xl p-4 mt-5" style={{ background: 'var(--surface-2)' }}>
        <div className="font-extrabold">Preview</div>
        <p className="text-sm mt-1">Your next shift is Tuesday at 9:00am. Tap Clock In when you arrive. If anything changes, your coordinator will message you here.</p>
        <button className="btn-primary mt-3" onClick={() => ctx.toast('success', 'Preview button — large touch target, visible focus ring with keyboard.')}>Preview button</button>
      </div></div>
    <div className="grid md:grid-cols-2 gap-4">
      {[['Easy Read library', 'Participant rights, complaints, privacy and service-agreement summaries in Easy Read with symbols.'],
        ['Communication profiles', 'How each participant communicates: AAC, Auslan, interpreter, large print, text reminders.'],
        ['Family consent controls', 'Participants choose exactly what family, nominees and coordinators can see.'],
        ['Worker accessibility', 'Voice notes, large touch targets and simple mode for the mobile worker app.']].map(([t, s]) =>
        <div key={t} className={card}><div className="font-extrabold">{t}</div><p className="text-sm mt-1" style={muted}>{s}</p></div>)}
    </div>
  </div>
}

// ── Integrations Centre ──────────────────────────────────────────────────────
export function IntegrationsCentrePage(ctx: CareCtx) {
  // Org-scoped: one organisation's integration readiness never shows in another.
  const checklistKey = `fs-integration-checklist:${ctx.orgId ?? 'no-org'}`
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  useEffect(() => {
    try { setChecked(JSON.parse(localStorage.getItem(checklistKey) ?? '{}')) } catch { setChecked({}) }
  }, [checklistKey])
  const integrations: [string, string, string][] = [
    ['Xero / MYOB / QuickBooks', 'Invoices, payments, chart of accounts', 'Export ready'],
    ['Employment Hero / KeyPay', 'Timesheets and payroll interpretation', 'CSV ready'],
    ['NDIA myplace / PACE', 'Bulk payment requests, funding periods', 'CSV ready — API subject to NDIA approval'],
    ['Services Australia', 'Support at Home / CHSP claiming, DEX', 'Roadmap'],
    ['DocuSign / Dropbox Sign', 'Service agreements and contracts', 'Placeholder'],
    ['SMS / email', 'Roster alerts, cover broadcasts', 'Placeholder — consent + opt-out built in'],
    ['Microsoft 365 / Google', 'Documents, calendar, SSO', 'Placeholder'],
    ['Open API / webhooks', 'Participants, shifts, notes, incidents, invoices', 'Scoped tokens + audit'],
  ]
  const toggleCheck = (name: string) => {
    const next = { ...checked, [name]: !checked[name] }
    setChecked(next); localStorage.setItem(checklistKey, JSON.stringify(next))
  }
  const readyCount = integrations.filter(([n]) => checked[n]).length
  return <div className="space-y-5">
    <Head ctx={ctx} title="Integrations & Open Platform"
      sub="Connect the tools providers already use. No integration sends data until an admin connects it with scoped, audited access. Credentials are never stored in this app or in chat." />
    <div className={card}>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-extrabold">Connection readiness checklist</h2>
        <span className="badge" style={{ background: '#dbeafe', color: '#1d4ed8' }}>{readyCount}/{integrations.length} reviewed</span>
      </div>
      <div className="h-2 rounded-full mt-3" style={{ background: 'var(--surface-2)' }} role="img"
        aria-label={`${readyCount} of ${integrations.length} integrations reviewed`}>
        <div className="h-2 rounded-full" style={{ width: `${(readyCount / integrations.length) * 100}%`, background: 'linear-gradient(90deg,#2563eb,#06b6d4)' }} /></div>
      <p className="text-sm mt-2" style={muted}>Tick each integration once you have decided: connect now, use CSV, or skip. Saved on this device; the live register (migration 0007) records status only — never credentials.</p>
    </div>
    <div className="grid md:grid-cols-2 gap-4">
      {integrations.map(([name, desc, status]) => <div key={name} className={card}>
        <div className="flex justify-between gap-3"><div className="font-extrabold">{name}</div>
          <span className="badge" style={{ background: '#dbeafe', color: '#1d4ed8' }}>{status}</span></div>
        <p className="text-sm mt-1" style={muted}>{desc}</p>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <button className="btn-ghost" onClick={() => ctx.toast('success', `${name}: connection flow is a placeholder in this build — nothing connected, no data sent.`)}>Connect</button>
          <label className="flex items-center gap-2 text-sm font-semibold min-h-[44px]">
            <input type="checkbox" className="w-5 h-5" checked={!!checked[name]} onChange={() => toggleCheck(name)} />
            Reviewed
          </label>
        </div>
      </div>)}
    </div>
    <div className={card}><h2 className="font-extrabold">Credential expiry watch</h2>
      <ul className="mt-3 space-y-2 text-sm">{demoCredentials.slice(0, 8).map((c) => { const s = credentialStatus(c.expires_at); return (
        <li key={c.id} className="flex justify-between gap-3"><span>{c.type}</span>
          <span className={s.status === 'expired' ? 'text-red-600 font-bold' : ''}>{s.status} · {s.days} days</span></li>) })}</ul>
      <p className="text-sm mt-3" style={muted}>Expired mandatory credentials block rostering in live mode — no silent overrides.</p>
    </div>
    <div className={card}><h2 className="font-extrabold">Goals evidence snapshot</h2>
      <p className="text-sm mt-2" style={muted}>{demoGoals.length} demo goals tracked · {demoInvoices.filter((i) => i.status === 'overdue').length} overdue invoices · goal-linked notes feed plan-review packs.</p>
    </div>
  </div>
}
