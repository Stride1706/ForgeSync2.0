// ForgeSync First Aid Hub + Medication Reference.
// General information only — NOT medical advice and not a substitute for
// first aid training or the participant's own action plan. In an emergency
// call Triple Zero (000) first and follow the operator's instructions.
// Guides follow Australian DRSABCD practice (St John / Red Cross /
// healthdirect). Videos are legitimate public embeds/links only; every
// visual has alt text and a full text fallback that works offline.
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlarmClock, BadgeCheck, BookOpen, CheckCircle2, ClipboardList, HeartPulse,
  Phone, Pill as PillIcon, Play, Search, ShieldAlert, Siren, Square, Timer, Trash2,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { loadOrg, saveOrg } from '../lib/addAll'
import { demoCredentials, demoWorkers, demoParticipants } from '../data/ecosystem'
import type { AddCtx } from './AddAll'

const card = 'card card-top p-5'
const muted = { color: 'var(--muted)' } as const
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
function Pill({ text, tone }: { text: string; tone: 'red' | 'amber' | 'green' | 'blue' | 'slate' | 'purple' }) {
  const bg = { red: '#fee2e2', amber: '#fef3c7', green: '#dcfce7', blue: '#dbeafe', slate: '#e2e8f0', purple: '#ede9fe' }[tone]
  const fg = { red: '#b91c1c', amber: '#b45309', green: '#15803d', blue: '#1d4ed8', slate: '#475569', purple: '#6d28d9' }[tone]
  return <span className="badge" style={{ background: bg, color: fg }}>{text}</span>
}
function useOrgState<T>(ctx: AddCtx, area: string, fallback: () => T) {
  const [value, setValue] = useState<T>(() => loadOrg(ctx.orgId, area, fallback()))
  useEffect(() => { setValue(loadOrg(ctx.orgId, area, fallback())) }, [ctx.orgId]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (v: T | ((p: T) => T)) => setValue((p) => {
    const next = typeof v === 'function' ? (v as (p: T) => T)(p) : v
    saveOrg(ctx.orgId, area, next)
    return next
  })
  return [value, set] as const
}

// ── Visual step diagrams (inline SVG, offline, alt text) ────────────────────
export function StepDiagram({ kind, label }: { kind: string; label: string }) {
  const common = 'w-full h-28 rounded-xl'
  const bg = { background: 'var(--surface-2)' } as const
  const person = (x: number, y: number, c = '#2563eb') => (
    <g key={`${x}-${y}`}><circle cx={x} cy={y} r="7" fill={c} />
      <path d={`M${x} ${y + 7} v16 M${x - 10} ${y + 13} h20 M${x} ${y + 23} l-8 14 M${x} ${y + 23} l8 14`} stroke={c} strokeWidth="4" strokeLinecap="round" fill="none" /></g>
  )
  return (
    <svg viewBox="0 0 220 110" role="img" aria-label={label} className={common} style={bg}>
      <title>{label}</title>
      {kind === 'drsabcd' && (<>
        {['D', 'R', 'S', 'A', 'B', 'C', 'D'].map((l, i) => (
          <g key={i}><circle cx={22 + i * 30} cy="45" r="13" fill={i === 2 ? '#dc2626' : '#2563eb'} />
            <text x={22 + i * 30} y="50" textAnchor="middle" fill="#fff" fontWeight="800" fontSize="13">{l}</text>
            {i < 6 && <path d={`M${37 + i * 30} 45 h6`} stroke="#94a3b8" strokeWidth="3" />}</g>
        ))}
        <text x="110" y="82" textAnchor="middle" fontSize="11" fill="#64748b">Danger · Response · Send 000 · Airway · Breathing · CPR · Defib</text>
      </>)}
      {kind === 'cpr' && (<>
        <ellipse cx="95" cy="72" rx="58" ry="16" fill="#bfdbfe" />
        <circle cx="42" cy="64" r="11" fill="#f59e0b" />
        <path d="M88 30 v30 M76 44 l12 16 12-16" stroke="#2563eb" strokeWidth="6" strokeLinecap="round" fill="none" />
        <circle cx="88" cy="66" r="8" fill="#dc2626" />
        <text x="160" y="48" fontSize="15" fontWeight="800" fill="#0f172a">30 : 2</text>
        <text x="160" y="68" fontSize="11" fill="#64748b">100–120/min</text>
        <text x="160" y="84" fontSize="11" fill="#64748b">⅓ chest depth</text>
      </>)}
      {kind === 'recovery' && (<>
        <path d="M35 78 q45-26 95-14 l45 10" stroke="#2563eb" strokeWidth="9" strokeLinecap="round" fill="none" />
        <circle cx="34" cy="70" r="11" fill="#f59e0b" />
        <path d="M95 66 l18 16 M128 72 l20 8" stroke="#2563eb" strokeWidth="6" strokeLinecap="round" />
        <text x="110" y="28" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0f172a">On their side · airway open · monitor breathing</text>
      </>)}
      {kind === 'choking' && (<>{person(80, 28)}{person(140, 28, '#0891b2')}
        <path d="M118 48 h-22 M104 40 l-10 8 10 8" stroke="#dc2626" strokeWidth="4" fill="none" strokeLinecap="round" />
        <text x="110" y="100" textAnchor="middle" fontSize="11" fill="#64748b">5 back blows → 5 chest thrusts → repeat · call 000</text></>)}
      {kind === 'bleeding' && (<>
        <path d="M30 70 h110" stroke="#f59e0b" strokeWidth="16" strokeLinecap="round" />
        <rect x="78" y="52" width="34" height="26" rx="5" fill="#fff" stroke="#dc2626" strokeWidth="3" />
        <path d="M95 18 v26 M84 34 l11 12 11-12" stroke="#2563eb" strokeWidth="6" fill="none" strokeLinecap="round" />
        <text x="168" y="55" fontSize="12" fontWeight="800" fill="#b91c1c">PRESS</text>
        <text x="168" y="73" fontSize="11" fill="#64748b">don’t lift pad</text>
      </>)}
      {kind === 'aed' && (<>
        <rect x="55" y="25" width="70" height="58" rx="10" fill="#dc2626" />
        <path d="M92 35 l-14 22 h11 l-6 18 20-26 h-12 z" fill="#fde68a" />
        <circle cx="165" cy="42" r="12" fill="#f59e0b" />
        <path d="M165 54 v24 M150 64 h30" stroke="#2563eb" strokeWidth="6" strokeLinecap="round" />
        <circle cx="156" cy="60" r="5" fill="#dc2626" /><circle cx="176" cy="74" r="5" fill="#dc2626" />
        <text x="110" y="102" textAnchor="middle" fontSize="11" fill="#64748b">Turn on · pads on bare chest · follow voice prompts</text>
      </>)}
      {kind === 'epipen' && (<>
        <path d="M70 20 v55 M70 75 l-14 24 M70 75 l16 22" stroke="#2563eb" strokeWidth="7" strokeLinecap="round" fill="none" />
        <circle cx="70" cy="14" r="9" fill="#f59e0b" />
        <rect x="92" y="48" width="13" height="38" rx="6" transform="rotate(35 98 67)" fill="#f97316" />
        <text x="145" y="48" fontSize="12" fontWeight="800" fill="#0f172a">Outer mid-thigh</text>
        <text x="145" y="66" fontSize="11" fill="#64748b">Push · click · hold</text>
        <text x="145" y="82" fontSize="11" fill="#64748b">Then call 000</text>
      </>)}
      {kind === 'spacer' && (<>
        <circle cx="55" cy="45" r="16" fill="#f59e0b" />
        <path d="M70 48 h42 l10-14 h22" stroke="#0891b2" strokeWidth="9" fill="none" strokeLinecap="round" />
        <rect x="140" y="16" width="18" height="30" rx="4" fill="#2563eb" />
        <text x="110" y="92" textAnchor="middle" fontSize="11" fill="#64748b">1 puff → 4 breaths · repeat to 4 puffs · wait 4 min</text>
      </>)}
      {!['drsabcd', 'cpr', 'recovery', 'choking', 'bleeding', 'aed', 'epipen', 'spacer'].includes(kind) && (<>
        <circle cx="110" cy="45" r="24" fill="#fee2e2" />
        <path d="M110 30 v20 M110 60 v2" stroke="#dc2626" strokeWidth="7" strokeLinecap="round" />
        <text x="110" y="94" textAnchor="middle" fontSize="11" fill="#64748b">Follow the steps · call 000 if unsure</text>
      </>)}
    </svg>
  )
}

// ── Emergency guides ─────────────────────────────────────────────────────────
interface Guide {
  id: string; title: string; diagram: string; call000: string
  steps: string[]; child?: string; dont: string[]
}
const GUIDES: Guide[] = [
  { id: 'drsabcd', title: 'DRSABCD action plan', diagram: 'drsabcd',
    call000: 'Send for help at step S — call 000 or send a specific person.',
    steps: ['D — Danger: check safety for you, bystanders and the person. Do not become the second casualty.',
      'R — Response: call their name, squeeze shoulders. No response = emergency.',
      'S — Send for help: call Triple Zero (000), speaker on, follow operator instructions.',
      'A — Airway: tilt head back, lift chin. Clear visible foreign material only.',
      'B — Breathing: look, listen, feel for normal breathing, up to 10 seconds.',
      'C — CPR: not breathing normally → start compressions (30:2).',
      'D — Defibrillation: attach an AED as soon as available, follow voice prompts.'],
    child: 'Same plan for children/infants. If alone with a child, give 1 minute of CPR before leaving to call 000.',
    dont: ['Don’t delay CPR to find a pulse.', 'Don’t put anything in the mouth of an unconscious person.'] },
  { id: 'cpr', title: 'CPR & AED', diagram: 'cpr',
    call000: 'Call 000 first (or send someone), send another person for the AED, then start.',
    steps: ['Heel of hand centre of chest, other hand on top, arms straight, shoulders over hands.',
      'Push hard and fast: 100–120/min, about ⅓ chest depth, full recoil.',
      '30 compressions : 2 breaths if trained and willing; compression-only is fine for adults.',
      'AED: turn on, bare dry chest, pads as pictured, stand clear when told, resume CPR immediately after shock/no-shock.',
      'Swap compressors every 2 minutes if help is available. Continue until help arrives, they breathe normally, or you cannot continue.'],
    child: 'Child: one hand, ⅓ depth, 30:2. Infant: two fingers (or two thumbs encircling), ⅓ depth, 30:2; breaths cover mouth+nose.',
    dont: ['Don’t stop to check for a pulse.', 'Don’t use an AED in water / on a wet chest — dry first.', 'Don’t touch during analysis/shock.'] },
  { id: 'recovery', title: 'Recovery position', diagram: 'recovery',
    call000: 'Unresponsive but breathing normally → 000, recovery position, monitor breathing continuously.',
    steps: ['Roll onto their side, top knee bent, head tilted back with mouth facing down so fluid drains.',
      'Keep airway open; check breathing every minute.',
      'If breathing stops or becomes abnormal, roll onto back and start CPR.',
      'Keep warm; treat severe bleeding; note the time.'],
    child: 'Infant: hold on their side along your forearm, head supported and slightly down, airway clear; monitor breathing.',
    dont: ['Don’t leave them alone.', 'Don’t give food/drink.'] },
  { id: 'choking', title: 'Choking', diagram: 'choking',
    call000: 'Call 000. Encourage coughing while they can cough effectively.',
    steps: ['Lean them well forward; up to 5 sharp back blows between shoulder blades, check after each.',
      'Still blocked: up to 5 chest thrusts (heel of hand, lower breastbone, back supported).',
      'Alternate 5 back blows / 5 chest thrusts until clear or they become unresponsive.',
      'Unresponsive → lower to ground, start CPR, check mouth before breaths.'],
    child: 'Infant: face-down along forearm, head lower than body, 5 back blows; turn over, 5 chest thrusts with two fingers. Never abdominal thrusts / finger sweeps.',
    dont: ['No blind finger sweeps.', 'No abdominal (Heimlich) thrusts in Australian guidance.'] },
  { id: 'bleeding', title: 'Severe bleeding', diagram: 'bleeding',
    call000: 'Call 000 for severe, spurting, or uncontrolled bleeding.',
    steps: ['Firm direct pressure on the wound with pad/cloth/gloved hand — press and keep pressing.',
      'Blood soaks through? Add another pad on top; never remove the first.',
      'Lay them down, keep warm and still; raise limb if no fracture suspected.',
      'Embedded object: pad around it, press either side, do not remove.',
      'Tourniquet only if trained and bleeding from a limb cannot be controlled — note the time.'],
    dont: ['Don’t remove soaked dressings.', 'Don’t give food/drink if surgery may be needed.'] },
  { id: 'burns', title: 'Burns & scalds', diagram: 'generic',
    call000: 'Call 000 for large/deep burns, face/hands/genitals, electrical/chemical burns, or a child.',
    steps: ['Stop the burning; remove jewellery/tight items before swelling (not stuck clothing).',
      'Cool with cool running water for 20 minutes. Start within 3 hours.',
      'Cover loosely with cling film or clean non-fluffy dressing.',
      'Keep the person warm; monitor for shock.'],
    child: 'Children burn deeper/faster — lower threshold to call 000 / seek care.',
    dont: ['No ice, butter, creams or toothpaste.', 'Don’t burst blisters.'] },
  { id: 'seizure', title: 'Seizure', diagram: 'generic',
    call000: 'Call 000 if first seizure, >5 minutes, repeated, injured, breathing trouble, in water, or not recovering. Follow their seizure plan.',
    steps: ['Time it (use the seizure timer). Protect from injury: move hazards, cushion head, loosen tight clothing.',
      'Do not restrain. Roll onto side when jerking stops / if vomiting.',
      'Stay until fully recovered; reassure; note duration, movements, recovery.',
      'Give prescribed rescue medication only if trained and it is in their plan.'],
    dont: ['Nothing in the mouth.', 'Don’t restrain movements.'] },
  { id: 'anaphylaxis', title: 'Anaphylaxis (EpiPen)', diagram: 'epipen',
    call000: 'Adrenaline first, then call 000. Follow their ASCIA action plan.',
    steps: ['Lay flat (sit if breathing is difficult; left side if pregnant/vomiting). Do not stand/walk.',
      'EpiPen: fist grip, blue safety release off, orange end outer mid-thigh, push until click, hold 3 seconds (through clothing is OK).',
      'Call 000. Note the time. Second dose after 5 minutes if no improvement and another injector is available.',
      'Start CPR if unresponsive and not breathing normally.'],
    child: 'Use the child injector/plan if prescribed; same thigh placement. If in doubt, give adrenaline — delay is the danger.',
    dont: ['Don’t delay adrenaline for antihistamines.', 'Don’t stand them up.'] },
  { id: 'asthma', title: 'Asthma attack (spacer)', diagram: 'spacer',
    call000: 'Call 000 if severe, no reliever, lips blue, can’t talk in sentences, or no improvement.',
    steps: ['Sit upright, stay calm, follow their asthma action plan.',
      '4×4×4: 4 separate puffs of reliever via spacer (shake, 1 puff, 4 breaths each).',
      'Wait 4 minutes. No improvement → another 4 puffs.',
      'Still no improvement → call 000 and keep giving 4 puffs every 4 minutes until help arrives.',
      'Asthma + allergy with sudden breathing difficulty: adrenaline first, then reliever.'],
    dont: ['Don’t leave them alone.', 'Don’t delay 000 if getting worse.'] },
  { id: 'stroke', title: 'Stroke — FAST', diagram: 'generic',
    call000: 'Call 000 immediately — time is brain. Note the time symptoms started.',
    steps: ['F — Face: has their face drooped? A — Arms: can they lift both?',
      'S — Speech: slurred / hard to understand? T — Time: call 000 now.',
      'Keep them comfortable, nil by mouth, monitor breathing; recovery position if unresponsive but breathing.'],
    dont: ['Don’t give aspirin/food/drink unless directed.', 'Don’t drive them yourself if an ambulance is coming.'] },
  { id: 'heart', title: 'Heart attack / chest pain', diagram: 'generic',
    call000: 'Call 000 for chest pain/pressure, pain spreading to arm/jaw/back, sweating, nausea, breathlessness.',
    steps: ['Stop activity, sit/lie comfortably, loosen clothing, reassure.',
      'Help them take their prescribed angina medication if they have it.',
      'Aspirin only if directed by 000 / not allergic and advised.',
      'Be ready to start CPR + AED if they become unresponsive and stop breathing normally.'],
    dont: ['Don’t let them drive.', 'Don’t delay calling 000 to “see if it passes”.'] },
  { id: 'falls', title: 'Falls & fractures', diagram: 'generic',
    call000: 'Call 000 for head injury, deformity, hip pain/can’t move, bleeding, or if they can’t get up safely.',
    steps: ['Don’t move them if neck/back/hip injury is possible — keep still and warm.',
      'Control bleeding, support/immobilise the injured part in the position found.',
      'Cold pack for sprains (barrier cloth, 15–20 min), rest, elevate.',
      'Check for head-injury signs; monitor; document what happened.'],
    dont: ['Don’t straighten a deformed limb.', 'Don’t lift someone with a suspected hip/spinal injury.'] },
  { id: 'poisoning', title: 'Poisoning / overdose', diagram: 'generic',
    call000: 'Call 000 if unresponsive, breathing trouble, seizure — otherwise Poisons Information Centre 13 11 26 (24/7).',
    steps: ['Remove danger if safe; note substance, amount, time; keep container/packet for paramedics.',
      'Follow Poisons 13 11 26 / 000 instructions exactly.',
      'Unresponsive but breathing → recovery position, monitor. Not breathing normally → CPR.'],
    dont: ['Don’t induce vomiting.', 'Don’t give milk/food/drink unless directed.'] },
  { id: 'mental-health', title: 'Mental health crisis', diagram: 'generic',
    call000: 'Call 000 if immediate risk to life. Lifeline 13 11 14 (24/7). Follow their safety/support plan.',
    steps: ['Stay calm, listen without judgement, give space, remove hazards if safe.',
      'Ask directly and kindly about safety; involve their nominated contact / clinician per plan.',
      'Do not leave alone if risk is immediate; hand over to paramedics/police/clinical team.',
      'Document factually; debrief and follow up.'],
    dont: ['Don’t promise secrecy where safety is at risk.', 'Don’t physically intervene beyond safety.'] },
]

const VIDEOS = [
  { title: 'CPR steps — St John Ambulance Victoria (public embed)', embed: 'https://www.youtube-nocookie.com/embed/EBag_U721RU?rel=0',
    transcript: 'Transcript summary: check danger and response, call 000, open airway, check breathing, start 30 compressions : 2 breaths at 100–120/min, attach an AED and follow prompts. Turn on YouTube captions (CC) in the player for full captions.' },
]
const VIDEO_LINKS = [
  { label: 'St John Victoria — First Aid Resources & videos', url: 'https://www.stjohnvic.com.au/community-programs/first-aid-resources/' },
  { label: 'St John NSW — DRSABCD action plan', url: 'https://stjohnnsw.com.au/first-aid-guides/drsabcd-action-plan/' },
  { label: 'healthdirect — First aid basics (Australian Government)', url: 'https://www.healthdirect.gov.au/treatments-and-self-care/first-aid/first-aid' },
]

// ── Interactive tools: CPR metronome/counter, seizure timer, checklists ─────
function useTicker(running: boolean, ms: number, fn: () => void) {
  const ref = useRef(fn); ref.current = fn
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => ref.current(), ms)
    return () => clearInterval(t)
  }, [running, ms])
}
function CprTool() {
  const [running, setRunning] = useState(false)
  const [count, setCount] = useState(0)
  const [cycles, setCycles] = useState(0)
  const [bpm, setBpm] = useState(110)
  const [sound, setSound] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const audioRef = useRef<AudioContext | null>(null)
  const phase = count >= 30 ? 'breaths' : 'compressions'
  useTicker(running, Math.round(60000 / bpm), () => {
    setCount((c) => {
      const next = c + 1
      if (next > 32) { setCycles((cy) => cy + 1); return 1 }
      return next
    })
    if (sound) {
      try {
        audioRef.current ??= new AudioContext()
        const ac = audioRef.current
        const o = ac.createOscillator(); const g = ac.createGain()
        o.frequency.value = count >= 30 ? 660 : 880
        g.gain.setValueAtTime(0.12, ac.currentTime)
        g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.09)
        o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.1)
      } catch { /* audio blocked — visual beat continues */ }
    }
  })
  useTicker(running, 1000, () => setElapsed((e) => e + 1))
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')
  return (
    <div className={card} aria-live="polite">
      <h2 className="font-extrabold flex items-center gap-2"><HeartPulse size={18} color="#dc2626" /> CPR metronome & counter</h2>
      <div className="flex items-center gap-5 mt-4">
        <div className="w-28 h-28 rounded-full flex flex-col items-center justify-center shrink-0 transition-transform"
          style={{ background: phase === 'breaths' ? '#dbeafe' : '#fee2e2', transform: running ? 'scale(1.04)' : undefined }}>
          <span className="text-4xl font-black">{phase === 'breaths' ? count - 30 : count}</span>
          <span className="text-[11px] font-bold" style={muted}>{phase === 'breaths' ? 'OF 2 BREATHS' : 'OF 30 PUSHES'}</span>
        </div>
        <div className="text-sm space-y-1">
          <div><strong>{phase === 'breaths' ? 'Give 2 breaths' : 'Push hard & fast'}</strong> · cycle {cycles + 1}</div>
          <div style={muted}>Elapsed {mm}:{ss} · swap compressor every 2 min</div>
          <div style={muted}>Compression-only is fine for adults if breaths aren’t possible.</div>
        </div>
      </div>
      <label className="block text-[13px] font-bold mt-4">Rate: {bpm}/min (100–120)
        <input type="range" min="100" max="120" value={bpm} className="w-full"
          onChange={(e) => setBpm(Number(e.target.value))} aria-label="Compressions per minute" /></label>
      <div className="flex flex-wrap gap-2 mt-3">
        <button className="btn-primary" onClick={() => setRunning((r) => !r)}>
          {running ? <><Square size={15} /> Pause</> : <><Play size={15} /> Start CPR pacing</>}
        </button>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="w-5 h-5" checked={sound} onChange={(e) => setSound(e.target.checked)} /> Beat sound
        </label>
        <button className="btn-ghost" onClick={() => { setRunning(false); setCount(0); setCycles(0); setElapsed(0) }}>Reset</button>
      </div>
    </div>
  )
}
function SeizureTimer() {
  const [running, setRunning] = useState(false)
  const [secs, setSecs] = useState(0)
  const [log, setLog] = useState<string[]>([])
  useTicker(running, 1000, () => setSecs((s) => s + 1))
  const mm = String(Math.floor(secs / 60)).padStart(2, '0')
  const ss = String(secs % 60).padStart(2, '0')
  return (
    <div className={card} aria-live="polite">
      <h2 className="font-extrabold flex items-center gap-2"><Timer size={18} color="#7c3aed" /> Seizure timer</h2>
      <div className="text-5xl font-black mt-3 tabular-nums">{mm}:{ss}</div>
      {secs >= 300 && <Pill text="5 MINUTES — CALL 000 NOW" tone="red" />}
      <p className="text-sm mt-2" style={muted}>Protect from injury, cushion head, nothing in the mouth, do not restrain. Follow their seizure plan.</p>
      <div className="flex flex-wrap gap-2 mt-3">
        <button className="btn-primary" onClick={() => setRunning((r) => !r)}>{running ? 'Pause' : secs ? 'Resume' : 'Start timing'}</button>
        <button className="btn-ghost" onClick={() => setLog((l) => [`${new Date().toLocaleTimeString('en-AU')} — ${mm}:${ss}`, ...l])}>Mark event</button>
        <button className="btn-ghost" onClick={() => { setRunning(false); setSecs(0) }}>Reset</button>
      </div>
      {log.map((l) => <div key={l} className="text-sm py-1.5 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>{l}</div>)}
    </div>
  )
}
function Checklist({ title, items, ctx, area }: { title: string; items: string[]; ctx: AddCtx; area: string }) {
  const [done, setDone] = useOrgState<string[]>(ctx, area, () => [])
  return (
    <div className={card}>
      <h2 className="font-extrabold">{title}</h2>
      <div className="text-sm mt-1" style={muted}>{done.length}/{items.length} done</div>
      {items.map((item) => (
        <label key={item} className="flex items-start gap-2.5 py-2 border-b last:border-0 text-sm font-medium" style={{ borderColor: 'var(--border)' }}>
          <input type="checkbox" className="w-5 h-5 mt-0.5 shrink-0" checked={done.includes(item)}
            onChange={(e) => setDone((d) => e.target.checked ? [...d, item] : d.filter((x) => x !== item))} />
          <span style={done.includes(item) ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>{item}</span>
        </label>
      ))}
      <button className="btn-ghost w-full mt-3" onClick={() => setDone([])}>Reset checklist</button>
    </div>
  )
}

// ── Kit / AED register, emergency plans, training matrix, quiz ──────────────
interface Asset { id: string; kind: string; location: string; expiry: string; lastChecked: string; nextCheck: string; status: string }
interface EPlan { id: string; participant: string; allergies: string; conditions: string; plan: string; contacts: string; review: string }
const QUIZ = [
  { q: 'Unresponsive and not breathing normally. First actions?', options: ['Call 000, start CPR, send for AED', 'Give water and wait', 'Drive them to hospital'], answer: 0 },
  { q: 'CPR rate and ratio (adult)?', options: ['60/min, 15:2', '100–120/min, 30:2', 'As fast as possible, no breaths ever'], answer: 1 },
  { q: 'Anaphylaxis — what comes first?', options: ['Antihistamine', 'Adrenaline injector, then 000', 'Wait and watch'], answer: 1 },
  { q: 'Seizure lasting 5 minutes?', options: ['Put something in their mouth', 'Restrain them', 'Call 000, protect, time it'], answer: 2 },
  { q: 'Severe bleeding soaking through a pad?', options: ['Remove pad and check', 'Add another pad, keep pressing, call 000', 'Apply ice'], answer: 1 },
  { q: 'Asthma 4×4×4 means?', options: ['4 puffs, 4 breaths each, wait 4 minutes', '4 hours rest', '4 people helping'], answer: 0 },
]

export function FirstAidHubPage(ctx: AddCtx) {
  const [guideId, setGuideId] = useState('drsabcd')
  const guide = GUIDES.find((g) => g.id === guideId) ?? GUIDES[0]
  const [tab, setTab] = useState('Guides')
  const participants = ctx.participants?.length ? ctx.participants
    : demoParticipants.filter((p) => !ctx.orgId || p.organisation_id === ctx.orgId)
      .map((p) => ({ id: p.id, name: p.display_name }))
  const [assets, setAssets] = useOrgState<Asset[]>(ctx, 'first-aid-assets', () => ctx.demo ? [
    { id: 'a1', kind: 'AED', location: 'Main hub — foyer wall', expiry: '2027-03-01', lastChecked: '2026-12-01', nextCheck: '2027-01-01', status: 'ready' },
    { id: 'a2', kind: 'Kit', location: 'SIL house 1 — kitchen', expiry: '2026-12-28', lastChecked: '2026-11-15', nextCheck: '2026-12-28', status: 'check_due' },
  ] : [])
  const [plans, setPlans] = useOrgState<EPlan[]>(ctx, 'emergency-plans', () => [])
  const [assetForm, setAssetForm] = useState({ kind: 'Kit', location: '', expiry: '', nextCheck: '' })
  const [planForm, setPlanForm] = useState({ participant: '', allergies: '', conditions: '', plan: '', contacts: '', review: '' })
  const [sbar, setSbar] = useState({ s: '', b: '', a: '', r: '' })
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({})
  const [quizDone, setQuizDone] = useState(false)
  const creds = ctx.demo ? demoCredentials.filter((c) => !ctx.orgId || c.organisation_id === ctx.orgId)
    .filter((c) => ['CPR', 'First Aid'].includes(c.type)) : []
  const expiring = creds.filter((c) => new Date(c.expires_at).getTime() - Date.now() < 90 * 86400_000)
  const tabs = ['Guides', 'Tools', 'Emergency Plans', 'Kits & AED', 'Training & Drills', 'Handover']

  async function addAsset() {
    if (!assetForm.location.trim()) { ctx.toast('error', 'Add the kit/AED location.'); return }
    const row: Asset = { id: uid(), ...assetForm, lastChecked: new Date().toISOString().slice(0, 10), status: 'ready' }
    setAssets((a) => [row, ...a]); setAssetForm({ kind: 'Kit', location: '', expiry: '', nextCheck: '' })
    if (!ctx.demo && supabase && ctx.orgId) {
      const { error } = await supabase.from('first_aid_assets').insert({
        organisation_id: ctx.orgId, kind: row.kind.toLowerCase(), location: row.location,
        expiry_at: row.expiry || null, next_check_at: row.nextCheck || null, status: 'ready',
      })
      ctx.toast(error ? 'error' : 'success', error ? 'Saved on device — live register needs migration 0009.' : 'Asset saved live.')
    } else ctx.toast('success', 'Asset added (demo).')
  }
  async function addPlan() {
    if (!planForm.participant || !planForm.plan.trim()) { ctx.toast('error', 'Choose a participant and write the action plan.'); return }
    const row: EPlan = { id: uid(), ...planForm }
    setPlans((p) => [row, ...p])
    setPlanForm({ participant: '', allergies: '', conditions: '', plan: '', contacts: '', review: '' })
    const pid = participants.find((p) => p.name === row.participant)?.id
    if (!ctx.demo && supabase && ctx.orgId && pid) {
      const { error } = await supabase.from('emergency_plans').upsert({
        organisation_id: ctx.orgId, participant_id: pid, allergies: row.allergies,
        conditions: row.conditions, action_plan: row.plan, review_at: row.review || null,
      }, { onConflict: 'organisation_id,participant_id' })
      ctx.toast(error ? 'error' : 'success', error ? 'Saved on device — live plans need migration 0009.' : 'Emergency plan saved live.')
    } else ctx.toast('success', 'Emergency plan saved (demo).')
  }
  const sbarText = `SBAR HANDOVER — ${ctx.orgName ?? 'ForgeSync'}\nS (Situation): ${sbar.s}\nB (Background): ${sbar.b}\nA (Assessment): ${sbar.a}\nR (Recommendation): ${sbar.r}\nTime: ${new Date().toLocaleString('en-AU')}`
  const quizScore = QUIZ.filter((q, i) => quizAnswers[i] === q.answer).length

  return (
    <div className="space-y-5">
      <div className="rounded-[24px] text-white p-5 sm:p-6" style={{ background: 'linear-gradient(120deg,#7f1d1d,#dc2626 55%,#ea580c)', boxShadow: '0 18px 40px rgba(153,27,27,.3)' }}>
        <div className="flex flex-wrap items-center gap-4">
          <span className="rounded-2xl p-3" style={{ background: 'rgba(255,255,255,.18)' }}><Siren size={30} /></span>
          <div className="flex-1 min-w-[220px]">
            <h1 className="text-2xl sm:text-3xl font-black">First Aid Hub</h1>
            <p className="text-white/85 text-sm mt-1">Emergency? Call Triple Zero first, follow the operator, then use the guide. Participant action plans always win over general guidance.</p>
          </div>
          <a href="tel:000" className="btn-white !text-lg !px-6 !py-3.5"><Phone size={20} /> CALL 000</a>
          <a href="tel:131126" className="btn-white !py-3.5">Poisons 13 11 26</a>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <span className="badge" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }}>{ctx.demo ? 'DEMO DATA' : 'Your organisation only'}</span>
          <span className="badge" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }}>Works offline once loaded (app shell cached)</span>
          <span className="badge" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }}>Lifeline 13 11 14</span>
        </div>
      </div>
      <div className="card p-4 text-sm font-medium" role="note" style={{ borderColor: '#f59e0b' }}>
        <strong>Disclaimer:</strong> general information only — not medical advice, not a substitute for first aid
        training, the participant’s action plan, or emergency services. If in doubt, call <strong>000</strong>.
      </div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="First Aid Hub sections">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t}
            className={`pill ${tab === t ? 'pill-active' : ''}`} onClick={() => setTab(t)}>{t}</button>
        ))}
        <button className="btn-ghost !py-2 ml-auto" onClick={() => ctx.go('incidents')}>
          <ClipboardList size={15} /> Log incident
        </button>
      </div>

      {tab === 'Guides' && (
        <div className="grid lg:grid-cols-3 gap-5 items-start">
          <div className="flex lg:flex-col flex-wrap gap-2">
            {GUIDES.map((g) => (
              <button key={g.id} onClick={() => setGuideId(g.id)} aria-pressed={guideId === g.id}
                className={`pill text-left ${guideId === g.id ? 'pill-active' : ''}`}>{g.title}</button>
            ))}
          </div>
          <div className={`${card} lg:col-span-2`}>
            <h2 className="text-xl font-black">{guide.title}</h2>
            <div className="mt-3"><StepDiagram kind={guide.diagram} label={`${guide.title} step diagram`} /></div>
            <div className="rounded-2xl border border-red-300 bg-red-50 text-red-800 p-4 text-sm font-semibold mt-4">
              {guide.call000}
            </div>
            <ol className="mt-4 space-y-2.5">
              {guide.steps.map((s, i) => (
                <li key={s} className="flex gap-3 text-[15px]">
                  <span className="w-7 h-7 rounded-full flex items-center justify-center font-black text-[13px] shrink-0 text-white"
                    style={{ background: 'var(--primary)' }}>{i + 1}</span><span>{s}</span>
                </li>
              ))}
            </ol>
            {guide.child && (
              <div className="rounded-2xl p-4 text-sm mt-4" style={{ background: 'var(--surface-2)' }}>
                <strong>Child / infant:</strong> {guide.child}
              </div>
            )}
            <div className="mt-4">
              <div className="font-extrabold text-sm">Don’t</div>
              {guide.dont.map((d) => <div key={d} className="text-sm mt-1" style={muted}>✕ {d}</div>)}
            </div>
            <div className="grid sm:grid-cols-4 gap-3 mt-5">
              {(['drsabcd', 'cpr', 'recovery', 'aed'] as const).map((k) => (
                <figure key={k}>
                  <StepDiagram kind={k} label={`${k} diagram`} />
                  <figcaption className="text-xs text-center mt-1 font-semibold" style={muted}>{k.toUpperCase()}</figcaption>
                </figure>
              ))}
              {(['choking', 'bleeding', 'epipen', 'spacer'] as const).map((k) => (
                <figure key={k}>
                  <StepDiagram kind={k} label={`${k} diagram`} />
                  <figcaption className="text-xs text-center mt-1 font-semibold" style={muted}>{k.toUpperCase()}</figcaption>
                </figure>
              ))}
            </div>
            <h3 className="font-extrabold mt-6">Watch & learn (legitimate public training)</h3>
            {VIDEOS.map((v) => (
              <div key={v.embed} className="mt-3">
                <div className="rounded-2xl overflow-hidden border" style={{ borderColor: 'var(--border)' }}>
                  <iframe title={v.title} src={v.embed} className="w-full aspect-video" loading="lazy"
                    allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen />
                </div>
                <p className="text-sm mt-2" style={muted}><strong>{v.title}.</strong> {v.transcript}</p>
                <p className="text-xs mt-1" style={muted}>Offline? The step text and diagrams above are the full fallback — no video needed in an emergency.</p>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 mt-4">
              {VIDEO_LINKS.map((l) => (
                <a key={l.url} className="btn-ghost !py-2" href={l.url} target="_blank" rel="noreferrer">{l.label}</a>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'Tools' && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <CprTool />
          <SeizureTimer />
          <Checklist ctx={ctx} area="recovery-checklist" title="Recovery position checklist"
            items={['000 called / help sent', 'Airway open, mouth facing down', 'Breathing checked — normal', 'Top knee bent, stable on side', 'Keep warm, monitor breathing every minute', 'Time noted, handover ready']} />
          <Checklist ctx={ctx} area="after-incident-checklist" title="After the emergency"
            items={['Participant safe and monitored', 'Family/guardian notified per plan', 'Incident report started (auto-draft in Handover)', 'Kit restocked / AED pads replaced', 'Debrief booked for workers involved', 'Emergency plan reviewed']} />
        </div>
      )}

      {tab === 'Emergency Plans' && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <div className={card}>
            <h2 className="font-extrabold">Participant emergency plan</h2>
            <p className="text-sm mt-1" style={muted}>Allergies, conditions, action plan and contacts — staff see their organisation’s plans; family see only their granted participant.</p>
            <label className="block text-[13px] font-bold mt-3">Participant
              <select className="input mt-1" value={planForm.participant}
                onChange={(e) => setPlanForm((f) => ({ ...f, participant: e.target.value }))}>
                <option value="">Choose…</option>
                {participants.map((p) => <option key={p.id}>{p.name}</option>)}
              </select></label>
            {([['allergies', 'Allergies (e.g. peanuts — EpiPen in bag)'], ['conditions', 'Conditions (e.g. epilepsy, asthma, diabetes)'],
              ['contacts', 'Emergency contacts (role + number on file)']] as const).map(([k, l]) => (
              <input key={k} className="input mt-3" placeholder={l} value={planForm[k]}
                onChange={(e) => setPlanForm((f) => ({ ...f, [k]: e.target.value }))} />
            ))}
            <textarea className="input mt-3" rows={4} placeholder="Action plan — exactly what to do, in order…"
              value={planForm.plan} onChange={(e) => setPlanForm((f) => ({ ...f, plan: e.target.value }))} />
            <label className="block text-[13px] font-bold mt-3">Review date
              <input type="date" className="input mt-1" value={planForm.review}
                onChange={(e) => setPlanForm((f) => ({ ...f, review: e.target.value }))} /></label>
            <button className="btn-primary w-full mt-4" onClick={addPlan}>Save emergency plan</button>
          </div>
          <div className="space-y-4">
            {plans.length ? plans.map((p) => (
              <div key={p.id} className={card} style={{ borderColor: '#fca5a5' }}>
                <div className="flex flex-wrap gap-2 items-center">
                  <span className="font-extrabold flex-1">{p.participant}</span>
                  {p.allergies && <Pill text={`⚠ ${p.allergies}`} tone="red" />}
                  {p.review && <Pill text={`Review ${p.review}`} tone="amber" />}
                </div>
                {p.conditions && <p className="text-sm mt-2"><strong>Conditions:</strong> {p.conditions}</p>}
                <p className="text-sm mt-1 whitespace-pre-wrap"><strong>Plan:</strong> {p.plan}</p>
                {p.contacts && <p className="text-sm mt-1" style={muted}>{p.contacts}</p>}
                <button className="btn-ghost !py-1.5 mt-3" onClick={() => setPlans((l) => l.filter((x) => x.id !== p.id))}>
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            )) : (
              <div className="card p-8 text-center" style={{ borderStyle: 'dashed' }}>
                <div className="font-extrabold">No emergency plans yet</div>
                <p className="text-sm mt-1" style={muted}>Add one per participant with allergies, seizure/asthma/anaphylaxis plans, or complex health needs.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'Kits & AED' && (
        <div className="grid lg:grid-cols-3 gap-5 items-start">
          <div className={card}>
            <h2 className="font-extrabold">Add kit / AED</h2>
            <label className="block text-[13px] font-bold mt-3">Type
              <select className="input mt-1" value={assetForm.kind} onChange={(e) => setAssetForm((f) => ({ ...f, kind: e.target.value }))}>
                <option>Kit</option><option>AED</option>
              </select></label>
            <input className="input mt-3" placeholder="Location (house / hub / vehicle)" value={assetForm.location}
              onChange={(e) => setAssetForm((f) => ({ ...f, location: e.target.value }))} />
            <label className="block text-[13px] font-bold mt-3">Expiry (pads / contents)
              <input type="date" className="input mt-1" value={assetForm.expiry}
                onChange={(e) => setAssetForm((f) => ({ ...f, expiry: e.target.value }))} /></label>
            <label className="block text-[13px] font-bold mt-3">Next check due
              <input type="date" className="input mt-1" value={assetForm.nextCheck}
                onChange={(e) => setAssetForm((f) => ({ ...f, nextCheck: e.target.value }))} /></label>
            <button className="btn-primary w-full mt-4" onClick={addAsset}>Add to register</button>
          </div>
          <div className="lg:col-span-2 space-y-4">
            {assets.length ? assets.map((a) => {
              const due = a.nextCheck && new Date(a.nextCheck) <= new Date(Date.now() + 14 * 86400_000)
              const expired = a.expiry && new Date(a.expiry) < new Date()
              return (
                <div key={a.id} className={card}>
                  <div className="flex flex-wrap gap-2 items-center">
                    <span className="font-extrabold flex-1">{a.kind} — {a.location}</span>
                    <Pill text={expired ? 'EXPIRED' : due ? 'CHECK DUE' : 'READY'} tone={expired ? 'red' : due ? 'amber' : 'green'} />
                  </div>
                  <div className="text-sm mt-1" style={muted}>
                    Last checked {a.lastChecked} · next {a.nextCheck || '—'} · expiry {a.expiry || '—'}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <button className="btn-primary !py-1.5" onClick={() => setAssets((l) => l.map((x) => x.id === a.id
                      ? { ...x, lastChecked: new Date().toISOString().slice(0, 10), status: 'ready',
                          nextCheck: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10) } : x))}>
                      <CheckCircle2 size={14} /> Checked today
                    </button>
                    <button className="btn-ghost !py-1.5" onClick={() => setAssets((l) => l.filter((x) => x.id !== a.id))}>
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                </div>
              )
            }) : <div className="card p-8 text-center" style={{ borderStyle: 'dashed' }}>
              <div className="font-extrabold">No kits or AEDs registered</div>
              <p className="text-sm mt-1" style={muted}>Register every house, hub and vehicle kit plus each AED with pad expiry.</p>
            </div>}
            <Checklist ctx={ctx} area="kit-checklist" title="Monthly kit & AED checklist"
              items={['AED green ready light / self-test OK', 'AED pads in date, spare pads present', 'Kit contents in date (dressings, gloves, mask)', 'EpiPen / reliever + spacer where plan requires', 'Torch, scissors, emergency blanket present', 'Location signage visible, access unobstructed']} />
          </div>
        </div>
      )}

      {tab === 'Training & Drills' && (
        <div className="space-y-5">
          <div className={card}>
            <h2 className="font-extrabold flex items-center gap-2"><BadgeCheck size={18} /> CPR / first-aid training matrix</h2>
            {expiring.length > 0 && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 text-amber-800 p-3.5 text-sm font-semibold mt-3">
                {expiring.length} credential(s) expired or expiring within 90 days — book refresher training and update Workers.
              </div>
            )}
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left text-sm min-w-[520px]">
                <thead><tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                  <th className="py-2.5 pr-3 font-bold">Worker</th><th className="py-2.5 pr-3 font-bold">Credential</th>
                  <th className="py-2.5 pr-3 font-bold">Expires</th><th className="py-2.5 font-bold">Status</th></tr></thead>
                <tbody>
                  {creds.length ? creds.map((c) => (
                    <tr key={c.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                      <td className="py-2.5 pr-3 font-semibold">{demoWorkers.find((w) => w.id === c.worker_id)?.name ?? 'Worker'}</td>
                      <td className="py-2.5 pr-3">{c.type}</td><td className="py-2.5 pr-3">{c.expires_at}</td>
                      <td className="py-2.5"><Pill text={c.status}
                        tone={c.status === 'expired' ? 'red' : c.status === 'expiring' ? 'amber' : 'green'} /></td>
                    </tr>
                  )) : <tr><td className="py-3" colSpan={4} style={muted}>
                    {ctx.demo ? 'No demo CPR/first-aid credentials for this organisation.'
                      : 'Live matrix loads from credentials (migration 0004). Expiry alerts also appear in the Alerts Centre.'}
                  </td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <button className="btn-ghost" onClick={() => ctx.go('alerts-centre')}>Open expiry alerts</button>
              <button className="btn-ghost" onClick={() => ctx.go('workers')}>Open Workers</button>
            </div>
          </div>
          <div className={card}>
            <h2 className="font-extrabold">Drill quiz — 2 minutes</h2>
            <p className="text-sm mt-1" style={muted}>Team drill, not an assessment. Discuss answers at handover.</p>
            {QUIZ.map((q, i) => (
              <fieldset key={q.q} className="mt-4">
                <legend className="font-bold text-sm">{i + 1}. {q.q}</legend>
                <div className="flex flex-col gap-1.5 mt-2">
                  {q.options.map((o, j) => (
                    <label key={o} className="flex items-center gap-2.5 text-sm rounded-xl border px-3.5 py-2.5 cursor-pointer"
                      style={{ borderColor: quizDone ? (j === q.answer ? '#16a34a' : quizAnswers[i] === j ? '#dc2626' : 'var(--border)') : 'var(--border)' }}>
                      <input type="radio" name={`quiz-${i}`} className="w-4 h-4" checked={quizAnswers[i] === j}
                        onChange={() => setQuizAnswers((a) => ({ ...a, [i]: j }))} />{o}
                      {quizDone && j === q.answer && <CheckCircle2 size={16} color="#16a34a" />}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="flex flex-wrap items-center gap-3 mt-5">
              <button className="btn-primary" onClick={() => setQuizDone(true)}>Check answers</button>
              {quizDone && <Pill text={`Score ${quizScore}/${QUIZ.length}`} tone={quizScore === QUIZ.length ? 'green' : 'amber'} />}
              <button className="btn-ghost" onClick={() => { setQuizAnswers({}); setQuizDone(false) }}>Reset drill</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'Handover' && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <div className={card}>
            <h2 className="font-extrabold">SBAR handover</h2>
            {([['s', 'S — Situation (what is happening now)'], ['b', 'B — Background (relevant history / plan)'],
              ['a', 'A — Assessment (what you found / did)'], ['r', 'R — Recommendation (what you need)']] as const).map(([k, l]) => (
              <label key={k} className="block text-[13px] font-bold mt-3">{l}
                <textarea className="input mt-1" rows={2} value={sbar[k]}
                  onChange={(e) => setSbar((s) => ({ ...s, [k]: e.target.value }))} /></label>
            ))}
            <div className="flex flex-wrap gap-2 mt-4">
              <button className="btn-primary" onClick={async () => {
                try { await navigator.clipboard.writeText(sbarText); ctx.toast('success', 'SBAR handover copied.') }
                catch { ctx.toast('error', 'Copy blocked — select the preview text instead.') }
              }}>Copy handover</button>
              <button className="btn-ghost" onClick={() => {
                saveOrg(ctx.orgId, 'incident-auto-draft', { text: sbarText, at: new Date().toISOString() })
                ctx.toast('success', 'Incident auto-draft saved — opening Incidents to complete it.')
                ctx.go('incidents')
              }}>Save as incident draft</button>
            </div>
          </div>
          <div className={card}>
            <h2 className="font-extrabold">Preview</h2>
            <pre className="text-sm whitespace-pre-wrap mt-3 rounded-2xl p-4" style={{ background: 'var(--surface-2)' }}>{sbarText}</pre>
            <p className="text-xs mt-3" style={muted}>
              Incident auto-draft stores this text per organisation on the device for the Incidents screen.
              Nothing is submitted or sent automatically — a person reviews and files it.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Medication Reference (Drugs.com + Australian sources, links only) ───────
export function MedicationReferencePage(ctx: AddCtx) {
  const [term, setTerm] = useState('')
  const q = encodeURIComponent(term.trim())
  const links = useMemo(() => [
    { label: 'Drugs.com — search this medicine', url: `https://www.drugs.com/search.php?searchterm=${q}`, show: !!term.trim() },
    { label: 'Drugs.com — Interactions Checker', url: 'https://www.drugs.com/drug_interactions.html', show: true },
    { label: 'Drugs.com — Pill Identifier', url: 'https://www.drugs.com/pill_identification.html', show: true },
    { label: 'NPS MedicineWise — Medicine Finder (AU)', url: 'https://www.nps.org.au/medicine-finder', show: true },
    { label: 'TGA — Consumer Medicine Information (AU)', url: 'https://www.tga.gov.au/products/medicines/find-information-about-medicine/consumer-medicines-information-cmi', show: true },
    { label: 'healthdirect — Medicines (AU Government)', url: 'https://www.healthdirect.gov.au/medicines', show: true },
  ].filter((l) => l.show), [q, term])
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Medication Reference</h1>
        <p className="text-sm mt-1 max-w-2xl" style={muted}>
          Legitimate deep links only — no scraping, no fake API, and <strong>no participant data is ever sent</strong>.
          Only the medicine name you type leaves ForgeSync, in the link you choose to open.
        </p>
      </div>
      <div className="card p-4 text-sm font-medium" role="note" style={{ borderColor: '#f59e0b' }}>
        <strong>Disclaimer:</strong> reference information only, not medical advice. Drugs.com is US-focused —
        Australian product names, doses and CMIs can differ, so prefer NPS/TGA/healthdirect and the participant’s
        medication chart. Poisoning/overdose: <a className="font-black underline" href="tel:131126">Poisons 13 11 26</a>;
        emergency <a className="font-black underline" href="tel:000">000</a>.
      </div>
      <div className={card}>
        <label className="text-[13px] font-bold">Medicine name (generic or brand — no participant details)
          <span className="flex gap-2 mt-1">
            <span className="relative flex-1">
              <Search size={16} className="absolute left-3 top-3.5" color="#64748b" />
              <input className="input !pl-9" placeholder="e.g. paracetamol, sertraline, Ventolin"
                value={term} onChange={(e) => setTerm(e.target.value)} />
            </span>
          </span></label>
        <div className="grid sm:grid-cols-2 gap-3 mt-4">
          {links.map((l) => (
            <a key={l.label} href={l.url} target="_blank" rel="noreferrer"
              className="rounded-2xl border p-4 font-bold text-sm flex items-center gap-3 hover:-translate-y-0.5 transition-transform"
              style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
              <PillIcon size={19} color="#2563eb" /><span className="flex-1">{l.label}</span><span aria-hidden>↗</span>
            </a>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <button className="btn-ghost" onClick={() => ctx.go('emar')}>Back to Medication eMAR</button>
          <button className="btn-ghost" onClick={() => ctx.go('first-aid-hub')}>First Aid Hub</button>
          <a className="btn-ghost" href="tel:1300633424">Medicines Line 1300 633 424</a>
        </div>
      </div>
      <div className={card}>
        <h2 className="font-extrabold flex items-center gap-2"><BookOpen size={17} /> Licensed API — placeholder</h2>
        <p className="text-sm mt-2" style={muted}>
          In-app interaction checking needs a licensed medicines database (e.g. a commercial AU dataset such as
          MIMS, or a licensed Drugs.com/Multum feed) with its own agreement, keys in server secrets, and clinical
          governance. ForgeSync deliberately does not scrape Drugs.com or pretend an API exists. Until a licence
          is in place, use the links above plus pharmacist/GP advice, and record decisions on the medication chart.
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          <Pill text="No scraping" tone="green" /><Pill text="No participant data sent" tone="green" />
          <Pill text="API: licence required" tone="amber" />
        </div>
      </div>
      <p className="text-xs" style={muted}>
        <AlarmClock size={13} className="inline" /> Suspected adverse reaction? Tell the prescriber/pharmacist and
        report via the TGA. Suspected poisoning: Poisons Information Centre 13 11 26, 24/7.
      </p>
    </div>
  )
}
