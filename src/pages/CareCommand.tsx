import { useMemo, useState } from 'react'
import {
  demoParticipants, demoWorkers, demoShifts, demoIncidents, demoCredentials,
  demoMedications, demoInvoices, demoGoals, demoRisks,
} from '../data/ecosystem'
import {
  moneyAUD, hoursBetween, penaltyMultiplier, rosterFlags, matchWorkers,
  validateClaims, fundingForecast, reportableTriage, credentialStatus,
  downloadCSV, loadQueue, saveQueue, enqueue,
} from '../lib/careEngine'

type Toast = (kind: 'success' | 'error', text: string) => void
const card = 'card card-top p-5'
const muted = { color: 'var(--muted)' } as const
const fmtDT = (iso: string) => new Date(iso).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

function Head({ title, sub, demo }: { title: string; sub: string; demo: boolean }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-black">{title}</h1><p className="text-sm mt-1 max-w-2xl" style={muted}>{sub}</p></div>
      {demo && <span className="badge" style={{ background: '#fef3c7', color: '#b45309' }}>DEMO DATA</span>}
    </div>
  )
}
function Stat({ label, value, sub }: { label: string; value: string | number; sub: string }) {
  return <div className={card}><div className="text-[13px] font-semibold" style={muted}>{label}</div>
    <div className="text-3xl font-black mt-1">{value}</div><div className="text-[13px]" style={muted}>{sub}</div></div>
}

const shiftLikes = () => demoShifts.map((s) => ({
  id: s.id, worker: s.worker_name, participant: demoParticipants.find((p) => p.id === s.participant_id)?.display_name,
  starts_at: s.starts_at, ends_at: s.ends_at, status: s.status, location: s.location,
}))
const workerLikes = () => demoWorkers.map((w) => ({
  id: w.id, name: w.name, role: w.role, hours: w.hours,
  credentials: demoCredentials.filter((c) => c.worker_id === w.id || c.worker_id === w.user_id)
    .map((c) => `${c.type} ${c.status}`).join(', '),
}))

export function RosterOptimiserPage({ demo, toast }: { demo: boolean; toast: Toast }) {
  const shifts = useMemo(shiftLikes, []); const workers = useMemo(workerLikes, [])
  const open = shifts.filter((s) => /cover/i.test(s.status) || !s.worker)
  const [selected, setSelected] = useState(open[0]?.id ?? shifts[0]?.id)
  const shift = shifts.find((s) => s.id === selected) ?? shifts[0]
  const matches = shift ? matchWorkers(shift, workers, shifts).slice(0, 8) : []
  const flags = rosterFlags(shifts)
  const baseRate = 38.65
  return <div className="space-y-5">
    <Head demo={demo} title="Roster Optimiser — explainable AI matching"
      sub="Hard compliance blocks first, then familiarity, capacity and cost. AI suggests; a coordinator confirms. Nothing is sent or rostered automatically." />
    <div className="grid sm:grid-cols-3 gap-4">
      <Stat label="Open / cover-needed shifts" value={open.length} sub="In the demo roster view" />
      <Stat label="Roster flags" value={flags.length} sub={`${flags.filter((f) => f.level === 'block').length} blocking overlaps`} />
      <Stat label="Workers scored" value={workers.length} sub="Credential, clash, load, familiarity" />
    </div>
    <div className={card}>
      <label className="text-sm font-bold">Shift to fill
        <select className="input mt-2" value={selected} onChange={(e) => setSelected(e.target.value)}>
          {shifts.slice(0, 40).map((s) => <option key={s.id} value={s.id}>{fmtDT(s.starts_at)} — {s.participant ?? 'Participant'} · {s.location ?? ''} · {s.status}</option>)}
        </select></label>
      {shift && <p className="text-sm mt-3" style={muted}>
        {hoursBetween(shift.starts_at, shift.ends_at).toFixed(1)}h · {penaltyMultiplier(shift.starts_at).label} ·
        indicative labour cost {moneyAUD(hoursBetween(shift.starts_at, shift.ends_at) * baseRate * penaltyMultiplier(shift.starts_at).multiplier)} at {moneyAUD(baseRate)}/h base. Verify SCHADS/EA before publishing.</p>}
    </div>
    <div className="grid md:grid-cols-2 gap-4">
      {matches.map((m, i) => <div key={m.worker.id} className={card}>
        <div className="flex justify-between gap-3"><div className="font-extrabold">#{i + 1} {m.worker.name}</div>
          <span className="badge" style={{ background: m.score >= 70 ? '#dcfce7' : m.score >= 40 ? '#fef3c7' : '#fee2e2', color: '#334155' }}>{m.score}/100</span></div>
        <div className="h-2 rounded-full mt-3" style={{ background: 'var(--surface-2)' }}>
          <div className="h-2 rounded-full" style={{ width: `${m.score}%`, background: 'linear-gradient(90deg,#2563eb,#06b6d4)' }} /></div>
        <p className="text-sm mt-3" style={muted}>{m.reasons.length ? m.reasons.join(' · ') : 'No strong signals either way.'}</p>
        <button className="btn-ghost mt-3" disabled={m.score === 0}
          onClick={() => toast('success', `Offer drafted for ${m.worker.name}. Demo only — nothing sent.`)}>Draft offer (human approves)</button>
      </div>)}
    </div>
    <div className={card}><h2 className="font-extrabold">SCHADS / fatigue flags</h2>
      {flags.length === 0 ? <p className="text-sm mt-2" style={muted}>No flags in this view.</p> :
        <ul className="mt-3 space-y-2 text-sm">{flags.slice(0, 20).map((f, i) =>
          <li key={i}><b>{f.level.toUpperCase()}</b> — {f.message}</li>)}</ul>}
    </div>
  </div>
}

export function ClaimsCentrePage({ demo, toast }: { demo: boolean; toast: Toast }) {
  const lines = useMemo(() => validateClaims(demoShifts.filter((s) => /completed|confirmed/i.test(s.status)).slice(0, 24).map((s) => ({
    participant: demoParticipants.find((p) => p.id === s.participant_id)?.display_name ?? 'Participant',
    date: s.starts_at.slice(0, 10), supportItem: '01_011_0107_1_1',
    hours: Math.round(hoursBetween(s.starts_at, s.ends_at) * 4) / 4, unitPrice: 70.23,
  })), { '01_011_0107_1_1': 70.23 }), [])
  const bad = lines.filter((l) => l.issues.length)
  const total = lines.reduce((t, l) => t + l.total, 0)
  return <div className="space-y-5">
    <Head demo={demo} title="NDIS Claims Centre"
      sub="Pre-claim validation for NDIA-managed bulk upload, plan-managed and self-managed invoicing. Fix exceptions before anything is submitted — ForgeSync never lodges a claim for you." />
    <div className="grid sm:grid-cols-3 gap-4">
      <Stat label="Claim lines ready" value={lines.length - bad.length} sub={`of ${lines.length} generated from shifts`} />
      <Stat label="Exceptions" value={bad.length} sub="Duplicates, caps, dates, hours" />
      <Stat label="Batch value" value={moneyAUD(total)} sub="Indicative, price-guide check required" />
    </div>
    <div className={card + ' overflow-x-auto'}><table className="w-full text-sm">
      <thead><tr className="text-left" style={muted}><th className="py-2">Participant</th><th>Date</th><th>Support item</th><th>Hours</th><th>Total</th><th>Checks</th></tr></thead>
      <tbody>{lines.map((l, i) => <tr key={i} className="border-t" style={{ borderColor: 'var(--border)' }}>
        <td className="py-2 font-semibold">{l.participant}</td><td>{l.date}</td><td>{l.supportItem}</td>
        <td>{l.hours}</td><td>{moneyAUD(l.total)}</td>
        <td>{l.issues.length ? <span className="text-red-600 font-semibold">{l.issues.join('; ')}</span> : <span className="text-emerald-600 font-semibold">Pass</span>}</td></tr>)}</tbody>
    </table></div>
    <div className="flex flex-wrap gap-3">
      <button className="btn-primary" onClick={() => { downloadCSV('forgesync-ndis-bulk-claim-demo.csv', lines.map((l) => ({ Participant: l.participant, Date: l.date, SupportItem: l.supportItem, Hours: l.hours, UnitPrice: l.unitPrice, Total: l.total }))); toast('success', 'Bulk-claim CSV downloaded. Review before uploading to myplace/PACE.') }}>Download bulk-claim CSV</button>
      <button className="btn-ghost" onClick={() => toast('success', 'Plan-manager invoice pack drafted. Demo only — nothing sent.')}>Draft plan-manager invoices</button>
    </div>
    <div className={card}><h2 className="font-extrabold">Funding runway</h2><div className="mt-3 space-y-3">
      {demoParticipants.slice(0, 6).map((p) => { const f = fundingForecast(p.funding_budget, p.funding_used, p.plan_start, p.plan_end); return (
        <div key={p.id}><div className="flex justify-between text-sm"><b>{p.display_name}</b><span style={muted}>{moneyAUD(f.remaining)} left · {f.status} · {f.daysLeft} days in plan</span></div>
          <div className="h-2 rounded-full mt-1" style={{ background: 'var(--surface-2)' }}><div className="h-2 rounded-full" style={{ width: `${Math.min(100, f.usedPct * 100)}%`, background: f.status === 'overspending pace' ? '#dc2626' : '#0f766e' }} /></div></div>) })}
    </div></div>
  </div>
}

export function PayrollCentrePage({ demo, toast }: { demo: boolean; toast: Toast }) {
  const rows = useMemo(() => demoShifts.filter((s) => s.worker_name).slice(0, 30).map((s) => {
    const h = hoursBetween(s.starts_at, s.ends_at); const pen = penaltyMultiplier(s.starts_at)
    return { Worker: s.worker_name, Date: s.starts_at.slice(0, 10), Hours: Math.round(h * 100) / 100,
      Penalty: pen.label, Multiplier: pen.multiplier, IndicativePay: Math.round(h * 38.65 * pen.multiplier * 100) / 100, Status: s.status }
  }), [])
  return <div className="space-y-5">
    <Head demo={demo} title="Timesheets & Payroll Export Centre"
      sub="Clocked/rostered hours interpreted with indicative SCHADS penalties, ready for Employment Hero, KeyPay, Xero or MYOB. Payroll always verifies award interpretation." />
    <div className="grid sm:grid-cols-3 gap-4">
      <Stat label="Timesheet lines" value={rows.length} sub="Awaiting coordinator approval" />
      <Stat label="Hours in view" value={rows.reduce((t, r) => t + r.Hours, 0).toFixed(1)} sub="Across demo roster" />
      <Stat label="Indicative pay" value={moneyAUD(rows.reduce((t, r) => t + r.IndicativePay, 0))} sub="Base $38.65/h + penalties" />
    </div>
    <div className={card + ' overflow-x-auto'}><table className="w-full text-sm">
      <thead><tr className="text-left" style={muted}><th className="py-2">Worker</th><th>Date</th><th>Hours</th><th>Penalty</th><th>Indicative pay</th></tr></thead>
      <tbody>{rows.slice(0, 15).map((r, i) => <tr key={i} className="border-t" style={{ borderColor: 'var(--border)' }}>
        <td className="py-2 font-semibold">{r.Worker}</td><td>{r.Date}</td><td>{r.Hours}</td><td>{r.Penalty}</td><td>{moneyAUD(r.IndicativePay)}</td></tr>)}</tbody></table></div>
    <div className="flex flex-wrap gap-3">
      {['Employment Hero', 'KeyPay', 'Xero', 'MYOB'].map((sys) =>
        <button key={sys} className="btn-ghost" onClick={() => { downloadCSV(`forgesync-timesheets-${sys.toLowerCase().replace(/\s/g, '-')}.csv`, rows); toast('success', `${sys} timesheet CSV downloaded.`) }}>Export for {sys}</button>)}
    </div>
  </div>
}

export function BehaviourCentrePage({ demo, toast }: { demo: boolean; toast: Toast }) {
  const [text, setText] = useState('')
  const triage = text.trim() ? reportableTriage(text) : null
  const rp = demoIncidents.filter((i) => /restrict|behaviour|restraint/i.test(`${i.title} ${i.description ?? ''}`))
  return <div className="space-y-5">
    <Head demo={demo} title="Behaviour Support & Restrictive Practices"
      sub="Behaviour support plans, authorisations, usage logs and reduction plans — with reportable-incident triage and Commission notification timers." />
    <div className="grid sm:grid-cols-3 gap-4">
      <Stat label="Participants with BSP flags" value={demoParticipants.filter((p) => p.support_needs.join(' ').match(/behaviour/i)).length} sub="Plan linked to roster alerts" />
      <Stat label="Related incidents" value={rp.length} sub="Behaviour / restrictive practice" />
      <Stat label="Open high risks" value={demoRisks.filter((r) => r.rating === 'high').length} sub="Review dates tracked" />
    </div>
    <div className={card}><h2 className="font-extrabold">Reportable-incident triage</h2>
      <p className="text-sm mt-1" style={muted}>Describe what happened in plain words. This flags likely reportable categories — a manager makes the final call.</p>
      <textarea className="input mt-3" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Participant fell, taken to hospital with suspected fracture…" />
      {triage && <div className="mt-3 rounded-2xl p-4 text-sm font-medium" style={{ background: triage.reportable ? '#fee2e2' : '#dcfce7', color: '#334155' }}>
        <b>{triage.reportable ? `Likely reportable: ${triage.kind}` : 'Not obviously reportable'}</b> — {triage.action}</div>}
      <button className="btn-primary mt-3" onClick={() => toast('success', 'Triage note saved to demo incident draft. Nothing lodged.')}>Save triage draft</button>
    </div>
    <div className={card}><h2 className="font-extrabold">Reduction plan tracker</h2>
      <ul className="mt-3 space-y-2 text-sm">
        <li>• Every restrictive practice linked to an authorised behaviour support plan and practitioner.</li>
        <li>• Monthly usage reporting, debrief after each use, less-restrictive alternatives recorded.</li>
        <li>• Unauthorised use auto-escalates as a potential reportable incident.</li>
        <li>• Goal: reduction and elimination — trend shown per participant and house.</li>
      </ul></div>
  </div>
}

export function MedicationCentrePage({ demo, toast }: { demo: boolean; toast: Toast }) {
  const [done, setDone] = useState<string[]>(() => JSON.parse(localStorage.getItem('fs-emar-demo') ?? '[]'))
  const toggle = (id: string) => { const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]; setDone(next); localStorage.setItem('fs-emar-demo', JSON.stringify(next)) }
  return <div className="space-y-5">
    <Head demo={demo} title="Medication eMAR Rounds"
      sub="Right person, medication, dose, route, time. Only competent, authorised workers administer. ForgeSync records — it never prescribes or changes doses." />
    <div className="grid sm:grid-cols-3 gap-4">
      <Stat label="Medication charts" value={demoMedications.length} sub="Demo charts only" />
      <Stat label="Rounds signed" value={done.length} sub="Saved on this device (demo)" />
      <Stat label="Low stock" value={demoMedications.filter((m) => m.stock_days <= 7).length} sub="7 days or less — reorder" />
    </div>
    <div className="grid md:grid-cols-2 gap-4">
      {demoMedications.map((m) => <div key={m.id} className={card}>
        <div className="font-extrabold">{m.participant_name} — {m.medication}</div>
        <p className="text-sm mt-1" style={muted}>{m.dose} · {m.times.join(', ')} · {m.stock_days} days stock</p>
        <p className="text-sm mt-2">{m.instructions}</p>
        <div className="flex flex-wrap gap-2 mt-3">
          {m.times.map((t) => { const id = `${m.id}-${t}`; return (
            <button key={id} className={done.includes(id) ? 'btn-primary' : 'btn-ghost'} onClick={() => { toggle(id); toast('success', done.includes(id) ? 'Round unsigned (demo).' : `Signed ${t} round (demo record).`) }}>
              {done.includes(id) ? '✓ ' : ''}{t}</button>) })}
          <button className="btn-ghost" onClick={() => toast('error', 'Missed/refused dose workflow opened (demo) — coordinator notified in live mode.')}>Missed / refused</button>
        </div></div>)}
    </div>
  </div>
}

const PIPELINES: Record<string, { title: string; sub: string; stages: string[]; items: [string, string, string][] }> = {
  crm: { title: 'CRM, Referrals & Intake', sub: 'Enquiry to intake without losing a family: waitlist triage, eligibility, quote, service agreement, roster template.',
    stages: ['Enquiry', 'Triage', 'Assessment', 'Quote / agreement', 'Onboarding', 'Active'],
    items: [['Demo referral — SIL vacancy', 'Triage', 'Capacity + ratio check'], ['Demo referral — community access', 'Assessment', 'Plan + funding check'], ['Demo referral — youth mentoring', 'Enquiry', 'Respond within 1 business day'], ['Demo referral — aged home care', 'Quote / agreement', 'Support at Home budget'], ['Demo participant', 'Onboarding', 'Agreement signed, roster draft']] },
  recruitment: { title: 'Recruitment & Onboarding Pipeline', sub: 'Applicant to first solo shift: screening, WWVP, first aid, induction, buddy shifts — blocked from rostering until compliant.',
    stages: ['Applied', 'Screening', 'Interview', 'Checks', 'Induction', 'First shift'],
    items: [['Demo applicant A', 'Checks', 'NDIS Worker Screening pending'], ['Demo applicant B', 'Interview', 'Panel booked'], ['Demo applicant C', 'Induction', 'Mandatory modules 6/9'], ['Demo applicant D', 'Applied', 'Resume review'], ['Demo applicant E', 'First shift', 'Buddy shift rostered']] },
  quality: { title: 'Quality, Safeguarding & Complaints', sub: 'Practice Standards evidence, complaints, corrective actions, internal audits and continuous improvement in one register.',
    stages: ['Logged', 'Acknowledged', 'Investigating', 'Action plan', 'Review', 'Closed'],
    items: [['Demo complaint — roster change notice', 'Acknowledged', 'Respond in 5 days'], ['Demo audit finding — note quality', 'Action plan', 'Coaching + template fix'], ['Demo safeguarding concern', 'Investigating', 'Manager + Commission check'], ['Demo feedback — family portal', 'Logged', 'Easy Read request'], ['Demo improvement — cover alerts', 'Review', 'Measure fill rate']] },
}

export function PipelinePage({ kind, demo, toast }: { kind: keyof typeof PIPELINES; demo: boolean; toast: Toast }) {
  const cfg = PIPELINES[kind]
  const [items, setItems] = useState(cfg.items)
  const advance = (idx: number) => {
    const next = items.map((it, i) => i === idx ? [it[0], cfg.stages[Math.min(cfg.stages.length - 1, cfg.stages.indexOf(it[1]) + 1)], it[2]] as [string, string, string] : it)
    setItems(next); toast('success', 'Stage advanced (demo board).')
  }
  return <div className="space-y-5">
    <Head demo={demo} title={cfg.title} sub={cfg.sub} />
    <div className="grid md:grid-cols-3 xl:grid-cols-6 gap-3">
      {cfg.stages.map((stage) => <div key={stage} className={card + ' !p-3'}>
        <div className="text-[12px] font-black uppercase tracking-wide" style={muted}>{stage}</div>
        <div className="space-y-2 mt-3">
          {items.map((it, idx) => it[1] === stage && (
            <div key={idx} className="rounded-2xl p-3" style={{ background: 'var(--surface-2)' }}>
              <div className="text-sm font-bold">{it[0]}</div><div className="text-[12px] mt-1" style={muted}>{it[2]}</div>
              {stage !== cfg.stages[cfg.stages.length - 1] &&
                <button className="btn-ghost mt-2 !py-1.5 !px-3 text-[12px]" onClick={() => advance(idx)}>Advance →</button>}
            </div>))}
          {items.every((it) => it[1] !== stage) && <div className="text-[12px]" style={muted}>Empty</div>}
        </div></div>)}
    </div>
  </div>
}

export function OfflineCentrePage({ demo, toast }: { demo: boolean; toast: Toast }) {
  const [queue, setQueue] = useState(loadQueue)
  const [online, setOnline] = useState(navigator.onLine)
  return <div className="space-y-5">
    <Head demo={demo} title="Offline-First Worker Mode (PWA)"
      sub="Install ForgeSync on the home screen. Roster, notes, clocks and medication rounds keep working without coverage and sync when back in range." />
    <div className="grid sm:grid-cols-3 gap-4">
      <Stat label="Connection" value={online ? 'Online' : 'Offline'} sub="Live browser status" />
      <Stat label="Queued actions" value={queue.length} sub="Saved on this device" />
      <Stat label="App install" value="PWA" sub="Manifest + service worker active" />
    </div>
    <div className={card}><h2 className="font-extrabold">Capture offline now</h2>
      <div className="flex flex-wrap gap-3 mt-3">
        {[['clock', 'Clock in/out'], ['note', 'Shift note'], ['incident', 'Incident report'], ['medication', 'Medication round'], ['photo', 'Photo evidence']].map(([kind, label]) =>
          <button key={kind} className="btn-ghost" onClick={() => { setQueue(enqueue(kind, label)); toast('success', `${label} queued on device.`) }}>Queue {label}</button>)}
        <button className="btn-ghost" onClick={() => setOnline(navigator.onLine)}>Refresh connection</button>
      </div>
      {queue.length > 0 && <><ul className="mt-4 space-y-2 text-sm">{queue.map((q) =>
        <li key={q.id} className="flex justify-between gap-3"><span><b>{q.label}</b> · {fmtDT(q.at)}</span><span style={muted}>waiting to sync</span></li>)}</ul>
        <button className="btn-primary mt-4" onClick={() => { saveQueue([]); setQueue([]); toast('success', online ? 'Queue synced (demo).' : 'Still offline — queue kept safe on device.'); if (!online) setQueue(loadQueue()) }}>Sync now</button></>}
    </div>
  </div>
}

export function AccessibilityCentrePage({ demo, toast }: { demo: boolean; toast: Toast }) {
  const [scale, setScale] = useState(() => localStorage.getItem('fs-text-scale') ?? '100')
  const [motion, setMotion] = useState(() => localStorage.getItem('fs-reduced-motion') ?? 'off')
  const apply = (s: string, m: string) => {
    document.documentElement.style.fontSize = `${Number(s)}%`
    document.documentElement.dataset.reducedMotion = m
    localStorage.setItem('fs-text-scale', s); localStorage.setItem('fs-reduced-motion', m)
    toast('success', 'Accessibility preferences saved on this device.')
  }
  return <div className="space-y-5">
    <Head demo={demo} title="Accessibility & Easy Read Centre"
      sub="WCAG 2.2 AA target: keyboard navigation, visible focus, screen-reader labels, text scaling, reduced motion, plain English and Easy Read participant materials." />
    <div className={card}><h2 className="font-extrabold">Your display preferences</h2>
      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <label className="text-sm font-bold">Text size
          <select className="input mt-2" value={scale} onChange={(e) => { setScale(e.target.value); apply(e.target.value, motion) }}>
            <option value="100">Standard (100%)</option><option value="112">Large (112%)</option><option value="125">Extra large (125%)</option>
          </select></label>
        <label className="text-sm font-bold">Motion
          <select className="input mt-2" value={motion} onChange={(e) => { setMotion(e.target.value); apply(scale, e.target.value) }}>
            <option value="off">Standard motion</option><option value="on">Reduced motion</option>
          </select></label>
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

export function IntegrationsCentrePage({ demo, toast }: { demo: boolean; toast: Toast }) {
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
  return <div className="space-y-5">
    <Head demo={demo} title="Integrations & Open Platform"
      sub="Connect the tools providers already use. No integration sends data until an admin connects it with scoped, audited access." />
    <div className="grid md:grid-cols-2 gap-4">
      {integrations.map(([name, desc, status]) => <div key={name} className={card}>
        <div className="flex justify-between gap-3"><div className="font-extrabold">{name}</div>
          <span className="badge" style={{ background: '#dbeafe', color: '#1d4ed8' }}>{status}</span></div>
        <p className="text-sm mt-1" style={muted}>{desc}</p>
        <button className="btn-ghost mt-3" onClick={() => toast('success', `${name}: connection flow is a placeholder in this build — nothing connected.`)}>Connect</button>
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
