// In-app Medication Reference viewer — search and read medicine information
// inside ForgeSync (openFDA / RxNorm / DailyMed + bundled offline summaries).
// Only the medicine name is sent to those public APIs; never participant data.
// Drugs.com stays an optional outbound link (no scraping/embedding its content).
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlarmClock, BookOpen, ExternalLink, Loader2, Pill as PillIcon, Plus,
  Search, ShieldAlert, Trash2, WifiOff,
} from 'lucide-react'
import type { AddCtx } from './AddAll'
import {
  OFFLINE_MEDS, crossCheck, lookupMedicine, offlineSuggestions, rxNormSuggestions,
  type InteractionCheck, type MedResult,
} from '../lib/medicationReference'

const card = 'card card-top p-5'
const muted = { color: 'var(--muted)' } as const

function Badge({ text, tone }: { text: string; tone: 'red' | 'amber' | 'green' | 'blue' | 'slate' }) {
  const bg = { red: '#fee2e2', amber: '#fef3c7', green: '#dcfce7', blue: '#dbeafe', slate: '#e2e8f0' }[tone]
  const fg = { red: '#b91c1c', amber: '#b45309', green: '#15803d', blue: '#1d4ed8', slate: '#475569' }[tone]
  return <span className="badge" style={{ background: bg, color: fg }}>{text}</span>
}

function Section({ title, body }: { title: string; body: string }) {
  const [open, setOpen] = useState(body.length <= 900)
  const shown = open ? body : body.slice(0, 900) + '…'
  const danger = /boxed|warning|contraindication|overdose/i.test(title)
  return (
    <section className="rounded-2xl border p-4" style={{ borderColor: danger ? '#fca5a5' : 'var(--border)', background: 'var(--surface)' }}>
      <h3 className="font-extrabold text-sm flex items-center gap-2">
        {danger && <ShieldAlert size={15} color="#dc2626" />}{title}
      </h3>
      <p className="text-sm mt-2 whitespace-pre-wrap leading-relaxed">{shown}</p>
      {body.length > 900 && (
        <button className="btn-ghost mt-2 !py-1.5 text-xs" onClick={() => setOpen(!open)}>
          {open ? 'Show less' : 'Show full label text'}
        </button>
      )}
    </section>
  )
}

export function MedicationReferencePage(ctx: AddCtx) {
  const [term, setTerm] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<MedResult | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [tab, setTab] = useState<'medicine' | 'interactions' | 'offline'>('medicine')
  const [combo, setCombo] = useState<string[]>([])
  const [comboTerm, setComboTerm] = useState('')
  const [checks, setChecks] = useState<InteractionCheck[] | null>(null)
  const [comboBusy, setComboBusy] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const localSug = useMemo(() => offlineSuggestions(term).map((m) => m.name), [term])

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    if (term.trim().length < 3) { setSuggestions([]); return }
    timer.current = setTimeout(async () => {
      const rx = await rxNormSuggestions(term)
      setSuggestions([...new Set([...localSug, ...rx])].slice(0, 10))
    }, 450)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [term, localSug])

  async function search(name?: string) {
    const q = (name ?? term).trim()
    if (!q) return
    setTerm(q); setBusy(true); setSuggestions([]); setTab('medicine')
    try { setResult(await lookupMedicine(q)) } finally { setBusy(false) }
  }

  async function runCombo() {
    if (combo.length < 2) return
    setComboBusy(true)
    try {
      const results = await Promise.all(combo.map((c) => lookupMedicine(c)))
      setChecks(crossCheck(results))
    } finally { setComboBusy(false) }
  }

  const q = encodeURIComponent((result?.query ?? term).trim())

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black">Medication Reference</h1>
        <p className="text-sm mt-1 max-w-2xl" style={muted}>
          Search and read medicine information <strong>inside ForgeSync</strong> — uses, warnings, side effects,
          interactions text and product/pill details from openFDA, RxNorm and DailyMed, plus offline Australian
          summaries. Only the medicine name is sent; <strong>no participant data ever leaves the app</strong>.
        </p>
      </div>

      <div className="card p-4 text-sm font-medium" role="note" style={{ borderColor: '#f59e0b' }}>
        <strong>Not medical advice:</strong> reference information only — never use it to start, stop or change a
        dose. Always follow your organisation’s medication policy and the participant’s medication chart, and check
        with the prescriber or pharmacist. US label text can differ from Australian products — prefer Australian
        CMI (TGA/NPS). Poisoning/overdose: <a className="font-black underline" href="tel:131126">Poisons 13 11 26</a>;
        in an emergency call <a className="font-black underline" href="tel:000">000</a>.
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Medication reference sections">
        {([['medicine', 'Medicine lookup'], ['interactions', 'Interaction cross-check'], ['offline', `Offline library (${OFFLINE_MEDS.length})`]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id}
            className={tab === id ? 'btn-primary !py-2' : 'btn-ghost !py-2'} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'medicine' && (
        <>
          <div className={card}>
            <label className="text-[13px] font-bold">Medicine name (generic or brand — no participant details)
              <span className="flex gap-2 mt-1">
                <span className="relative flex-1">
                  <Search size={16} className="absolute left-3 top-3.5" color="#64748b" />
                  <input className="input !pl-9" placeholder="e.g. paracetamol, sertraline, Ventolin, warfarin"
                    value={term} onChange={(e) => setTerm(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') search() }} />
                </span>
                <button className="btn-primary" disabled={busy || !term.trim()} onClick={() => search()}>
                  {busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Look up
                </button>
              </span></label>
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3" aria-label="Suggestions">
                {suggestions.map((s) => (
                  <button key={s} className="btn-ghost !py-1.5 text-xs" onClick={() => search(s)}>{s}</button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-2 mt-4">
              <button className="btn-ghost" onClick={() => ctx.go('emar')}>Back to Medication eMAR</button>
              <button className="btn-ghost" onClick={() => ctx.go('first-aid-hub')}>First Aid Hub</button>
              <a className="btn-ghost" href="tel:1300633424">Medicines Line 1300 633 424</a>
            </div>
          </div>

          {busy && <p className="text-sm flex items-center gap-2" style={muted}><Loader2 size={15} className="animate-spin" /> Fetching label information…</p>}

          {result && !busy && (
            <div className="space-y-4">
              <div className={card}>
                <h2 className="text-xl font-black flex flex-wrap items-center gap-2">
                  <PillIcon size={20} color="#2563eb" /> {result.displayName}
                  {result.genericName && result.genericName.toLowerCase() !== result.displayName.toLowerCase() && (
                    <span className="text-sm font-bold" style={muted}>({result.genericName})</span>)}
                  {result.offline ? <Badge text="Offline summary" tone="amber" /> : <Badge text="Live label data" tone="green" />}
                  {result.fromCache && <Badge text="Cached" tone="blue" />}
                </h2>
                {result.brandNames.length > 0 && (
                  <p className="text-sm mt-1" style={muted}>Also known as: {result.brandNames.join(', ')}</p>)}
                {result.rxcuis.length > 0 && (
                  <p className="text-xs mt-1" style={muted}>RxCUI: {result.rxcuis.join(', ')}</p>)}
                <p className="text-xs mt-2" style={muted}>
                  Sources: {result.sources.join(' · ') || 'No source returned'} · {new Date(result.fetchedAt).toLocaleString('en-AU')}
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  <button className="btn-ghost !py-1.5 text-xs" onClick={() => {
                    setCombo((c) => [...new Set([...c, result.query])]); setTab('interactions')
                  }}><Plus size={13} /> Add to interaction cross-check</button>
                  <a className="btn-ghost !py-1.5 text-xs" target="_blank" rel="noreferrer"
                    href={`https://www.drugs.com/search.php?searchterm=${q}`}>
                    Drugs.com page (optional external) <ExternalLink size={12} /></a>
                  <a className="btn-ghost !py-1.5 text-xs" target="_blank" rel="noreferrer"
                    href="https://www.nps.org.au/medicine-finder">NPS Medicine Finder (AU) <ExternalLink size={12} /></a>
                  <a className="btn-ghost !py-1.5 text-xs" target="_blank" rel="noreferrer"
                    href="https://www.tga.gov.au/products/medicines/find-information-about-medicine/consumer-medicines-information-cmi">
                    TGA CMI (AU) <ExternalLink size={12} /></a>
                </div>
              </div>

              {result.sections.length === 0 && (
                <div className={card}>
                  <p className="font-bold flex items-center gap-2"><WifiOff size={16} /> No label information found for “{result.query}”.</p>
                  <p className="text-sm mt-1" style={muted}>
                    Check spelling, try the generic name, or browse the offline library. Australian-only brands may not
                    appear in US sources — use NPS/TGA links above or ask a pharmacist.
                  </p>
                </div>
              )}
              {result.sections.map((s) => <Section key={s.title} title={s.title} body={s.body} />)}

              {result.products.length > 0 && (
                <div className={card}>
                  <h3 className="font-extrabold">Products & pill details (openFDA NDC directory, US)</h3>
                  <div className="grid sm:grid-cols-2 gap-3 mt-3">
                    {result.products.map((p, i) => (
                      <div key={i} className="rounded-2xl border p-3 text-sm" style={{ borderColor: 'var(--border)' }}>
                        <p className="font-bold">{p.name}</p>
                        <p style={muted}>{[p.form, p.route, p.productType].filter(Boolean).join(' · ')}</p>
                        {p.strength && <p style={muted}>{p.strength}</p>}
                        <p className="text-xs" style={muted}>{[p.labeler, p.ndc ? `NDC ${p.ndc}` : ''].filter(Boolean).join(' · ')}</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs mt-3" style={muted}>
                    US product listings for identification reference only — Australian packaging/strengths may differ.
                    Never identify a loose tablet by appearance alone; ask a pharmacist.
                  </p>
                </div>
              )}

              {result.dailyMedLabels.length > 0 && (
                <div className={card}>
                  <h3 className="font-extrabold flex items-center gap-2"><BookOpen size={16} /> DailyMed labels</h3>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {result.dailyMedLabels.map((d) => (
                      <li key={d.setId}>
                        <a className="underline font-medium" target="_blank" rel="noreferrer"
                          href={`https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${encodeURIComponent(d.setId)}`}>
                          {d.title}</a>
                        {d.published && <span style={muted}> · {d.published}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'interactions' && (
        <div className={card}>
          <h2 className="font-extrabold">Interaction cross-check (label text)</h2>
          <p className="text-sm mt-1" style={muted}>
            Add two or more medicines. ForgeSync reads each medicine’s official label interaction text and flags where
            one medicine is <strong>mentioned</strong> in another’s label. This is <strong>not</strong> a severity-rated
            interaction checker — no mention does <strong>not</strong> mean a combination is safe. Always confirm with a
            pharmacist, GP or a licensed checker before acting.
          </p>
          <div className="flex gap-2 mt-4">
            <input className="input flex-1" placeholder="Add a medicine, e.g. warfarin" value={comboTerm}
              onChange={(e) => setComboTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && comboTerm.trim()) {
                  setCombo((c) => [...new Set([...c, comboTerm.trim()])]); setComboTerm(''); setChecks(null)
                }
              }} />
            <button className="btn-ghost" disabled={!comboTerm.trim()} onClick={() => {
              setCombo((c) => [...new Set([...c, comboTerm.trim()])]); setComboTerm(''); setChecks(null)
            }}><Plus size={15} /> Add</button>
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            {combo.map((c) => (
              <span key={c} className="badge flex items-center gap-1" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
                {c}
                <button aria-label={`Remove ${c}`} onClick={() => { setCombo(combo.filter((x) => x !== c)); setChecks(null) }}>
                  <Trash2 size={12} /></button>
              </span>
            ))}
            {combo.length === 0 && <span className="text-sm" style={muted}>No medicines added yet.</span>}
          </div>
          <button className="btn-primary mt-4" disabled={combo.length < 2 || comboBusy} onClick={runCombo}>
            {comboBusy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Cross-check label text
          </button>
          {checks && (
            <div className="space-y-3 mt-4">
              {checks.map((c, i) => (
                <div key={i} className="rounded-2xl border p-4 text-sm"
                  style={{ borderColor: c.mentioned ? '#fca5a5' : 'var(--border)' }}>
                  <p className="font-bold flex flex-wrap items-center gap-2">
                    {c.a} label → mentions {c.b}?
                    {c.mentioned ? <Badge text="Mentioned — pharmacist check" tone="red" /> : <Badge text="Not mentioned in label text" tone="slate" />}
                  </p>
                  {c.excerpt && <p className="mt-2 whitespace-pre-wrap" style={muted}>“…{c.excerpt}…”</p>}
                </div>
              ))}
              <p className="text-xs" style={muted}>
                Optional external checkers: <a className="underline font-bold" target="_blank" rel="noreferrer"
                  href="https://www.drugs.com/drug_interactions.html">Drugs.com Interactions Checker</a> (opens external site;
                enter medicine names only, never participant details).
              </p>
            </div>
          )}
        </div>
      )}

      {tab === 'offline' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {OFFLINE_MEDS.map((m) => (
            <button key={m.name} className="card p-4 text-left hover:-translate-y-0.5 transition-transform" onClick={() => search(m.name)}>
              <p className="font-extrabold flex items-center gap-2"><PillIcon size={16} color="#2563eb" />{m.name}</p>
              <p className="text-xs font-bold mt-0.5" style={muted}>{m.group}</p>
              <p className="text-sm mt-2 line-clamp-3" style={muted}>{m.uses}</p>
              <p className="text-xs mt-2" style={muted}>Also: {m.aliases.join(', ')}</p>
            </button>
          ))}
        </div>
      )}

      <p className="text-xs" style={muted}>
        <AlarmClock size={13} className="inline" /> Suspected adverse reaction? Tell the prescriber/pharmacist and report
        via the TGA. Suspected poisoning: Poisons Information Centre 13 11 26, 24/7. Data: openFDA (US FDA),
        RxNorm/DailyMed (US National Library of Medicine) — public sources, cached on this device for offline reading.
      </p>
    </div>
  )
}
