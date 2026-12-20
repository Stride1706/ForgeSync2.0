import { useEffect, useMemo, useState } from 'react'
import { ClipboardList, Copy, Download, Heart, Printer, Search, Send, Save, Clock3, FileCheck2 } from 'lucide-react'
import { Dialogue } from '../components/widgets'
import { supabase } from '../lib/supabase'
import {
  FORM_TEMPLATES, FORM_CATEGORIES, FORM_SECTORS,
  type FormTemplate, type FormSubmission, type SubmissionStatus,
} from '../lib/formTemplates'

type Toast = (kind: 'success' | 'error', text: string) => void

export interface FormLibraryCtx {
  demo: boolean
  toast: Toast
  orgId?: string
  orgName?: string
  userId?: string
  userName?: string
  role: string
  canWrite: boolean
  readOnly: boolean
  participants: { id: string; name: string }[]
  workers: { id: string; name: string; role?: string }[]
  assignedParticipantIds?: string[]
}

const STATUSES: SubmissionStatus[] = ['draft', 'submitted', 'in-review', 'approved', 'returned', 'archived']
const PAGE = 60

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}
const csvCell = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`

export function FormLibraryPage(ctx: FormLibraryCtx) {
  const storeKey = `forgesync-forms-${ctx.orgId ?? 'demo'}-${ctx.userId ?? 'me'}`
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All categories')
  const [sector, setSector] = useState('All sectors')
  const [audience, setAudience] = useState('All audiences')
  const [tab, setTab] = useState<'library' | 'mine' | 'favourites' | 'recent'>('library')
  const [shown, setShown] = useState(PAGE)
  const [favourites, setFavourites] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(`${storeKey}-fav`) ?? '[]') } catch { return [] }
  })
  const [recent, setRecent] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(`${storeKey}-recent`) ?? '[]') } catch { return [] }
  })
  const [submissions, setSubmissions] = useState<FormSubmission[]>(() => {
    try { return JSON.parse(localStorage.getItem(storeKey) ?? '[]') } catch { return [] }
  })
  const [open, setOpen] = useState<{ template: FormTemplate; sub?: FormSubmission } | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [assignedTo, setAssignedTo] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => { localStorage.setItem(`${storeKey}-fav`, JSON.stringify(favourites)) }, [favourites, storeKey])
  useEffect(() => { localStorage.setItem(`${storeKey}-recent`, JSON.stringify(recent)) }, [recent, storeKey])
  const persist = (next: FormSubmission[]) => {
    setSubmissions(next)
    localStorage.setItem(storeKey, JSON.stringify(next))
  }

  const isWorker = ctx.role === 'support_worker'
  const visibleTemplates = useMemo(
    () => FORM_TEMPLATES.filter((t) => !(isWorker && t.adminOnly)),
    [isWorker],
  )
  const assignableParticipants = isWorker && ctx.assignedParticipantIds?.length
    ? ctx.participants.filter((p) => ctx.assignedParticipantIds!.includes(p.id))
    : ctx.participants

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = visibleTemplates.filter((t) =>
      (category === 'All categories' || t.category === category) &&
      (sector === 'All sectors' || t.sector === sector) &&
      (audience === 'All audiences' || t.audience === audience) &&
      (!q || `${t.name} ${t.category} ${t.sector} ${t.code}`.toLowerCase().includes(q)))
    if (tab === 'favourites') list = list.filter((t) => favourites.includes(t.id))
    if (tab === 'recent') list = recent.map((id) => list.find((t) => t.id === id)).filter(Boolean) as FormTemplate[]
    return list
  }, [visibleTemplates, query, category, sector, audience, tab, favourites, recent])

  const startForm = (template: FormTemplate, sub?: FormSubmission) => {
    setRecent((r) => [template.id, ...r.filter((id) => id !== template.id)].slice(0, 30))
    setValues(sub?.values ?? { date: new Date().toISOString().slice(0, 10), completedBy: ctx.userName ?? '' })
    setAssignedTo(sub?.assignedTo ?? '')
    setErrors([])
    setOpen({ template, sub })
  }

  const validate = (template: FormTemplate) =>
    template.fields.filter((fld) => fld.required && !(values[fld.key] ?? '').trim())
      .map((fld) => fld.label)

  const save = async (status: SubmissionStatus) => {
    if (!open) return
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — exit preview to save forms.'); return }
    if (!ctx.canWrite) { ctx.toast('error', 'Your role cannot submit forms in this organisation.'); return }
    const missing = status === 'draft' ? [] : validate(open.template)
    if (missing.length) { setErrors(missing); ctx.toast('error', `Missing required fields: ${missing.join(', ')}`); return }
    setBusy(true)
    const now = new Date().toISOString()
    const sub: FormSubmission = {
      id: open.sub?.id ?? `form-${Date.now()}`,
      templateId: open.template.id,
      templateName: open.template.name,
      category: open.template.category,
      status,
      assignedTo,
      values,
      createdAt: open.sub?.createdAt ?? now,
      updatedAt: now,
      submittedAt: status === 'draft' ? open.sub?.submittedAt : now,
      liveId: open.sub?.liveId,
      history: [...(open.sub?.history ?? []), { at: now, event: status === 'draft' ? 'Draft saved' : `Submitted (${status})` }],
    }
    // Live: write to Supabase form_submissions (0005). Demo/local: device only, labelled.
    if (!ctx.demo && supabase && ctx.orgId && status !== 'draft') {
      const participant = assignableParticipants.find((p) => p.name === assignedTo)
      const { data, error } = await supabase.from('form_submissions').insert({
        organisation_id: ctx.orgId,
        form_key: open.template.id,
        participant_id: participant && /^[0-9a-f-]{36}$/.test(participant.id) ? participant.id : null,
        payload: { template: open.template.name, category: open.template.category, status, assignedTo, values, version: open.template.version },
        submitted_by: ctx.userId && /^[0-9a-f-]{36}$/.test(ctx.userId) ? ctx.userId : null,
      }).select('id').single()
      if (error) {
        setBusy(false)
        ctx.toast('error', `Live submit failed: ${error.message}. Draft kept on this device.`)
        persist([sub, ...submissions.filter((s) => s.id !== sub.id)])
        return
      }
      sub.liveId = data?.id
    }
    persist([sub, ...submissions.filter((s) => s.id !== sub.id)])
    setBusy(false)
    setOpen(null)
    ctx.toast('success', status === 'draft'
      ? `Draft saved on this device${ctx.demo ? ' (DEMO DATA)' : ''}.`
      : `${open.template.name} submitted${sub.liveId ? ' to your organisation' : ' (saved on this device)'}${ctx.demo ? ' — DEMO DATA' : ''}.`)
  }

  const setStatus = (sub: FormSubmission, status: SubmissionStatus) => {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — exit preview to change status.'); return }
    persist(submissions.map((s) => s.id === sub.id
      ? { ...s, status, updatedAt: new Date().toISOString(), history: [...s.history, { at: new Date().toISOString(), event: `Status → ${status}` }] }
      : s))
    ctx.toast('success', `${sub.templateName} → ${status}.`)
  }

  const duplicate = (sub: FormSubmission) => {
    const copy: FormSubmission = {
      ...sub, id: `form-${Date.now()}`, status: 'draft', liveId: undefined,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      history: [{ at: new Date().toISOString(), event: `Duplicated from ${sub.id}` }],
    }
    persist([copy, ...submissions])
    ctx.toast('success', 'Duplicated as a new draft.')
  }

  const exportSub = (sub: FormSubmission, kind: 'csv' | 'json') => {
    if (kind === 'json') download(`${sub.templateId}.json`, JSON.stringify(sub, null, 2), 'application/json')
    else download(`${sub.templateId}.csv`,
      ['field,value', ...Object.entries(sub.values).map(([k, v]) => `${csvCell(k)},${csvCell(v)}`)].join('\n'), 'text/csv')
  }

  const printSub = (template: FormTemplate, vals: Record<string, string>, status: string) => {
    const w = window.open('', '_blank')
    if (!w) { ctx.toast('error', 'Print window blocked — allow pop-ups, or export CSV/JSON instead.'); return }
    const rows = template.fields.map((fld) =>
      `<tr><td style="padding:6px;border:1px solid #ccc"><b>${fld.label}</b></td><td style="padding:6px;border:1px solid #ccc">${(vals[fld.key] ?? '').replace(/</g, '&lt;') || '—'}</td></tr>`).join('')
    w.document.write(`<html><head><title>${template.name}</title></head><body style="font-family:sans-serif">
      <h1>${template.name}</h1><p>${ctx.orgName ?? 'ForgeSync'} · ${template.code} · v${template.version} · Status: ${status}${ctx.demo ? ' · DEMO DATA' : ''}</p>
      <table style="border-collapse:collapse;width:100%">${rows}</table>
      <p style="color:#666">Confidential — ForgeSync form record. Use Print → Save as PDF for a PDF copy.</p></body></html>`)
    w.document.close(); w.focus(); w.print()
  }

  const toggleFav = (id: string) =>
    setFavourites((fav) => fav.includes(id) ? fav.filter((x) => x !== id) : [...fav, id])

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2"><ClipboardList size={22} /> Form Template Library</h2>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            <b>{visibleTemplates.length.toLocaleString()}</b> fillable templates across {FORM_CATEGORIES.length} categories
            {isWorker ? ' (admin/HR/finance forms hidden for support workers)' : ''}.
            {ctx.demo ? ' DEMO DATA — submissions save on this device.' : ' Submissions save to your organisation.'}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap" role="tablist" aria-label="Form library views">
          {(['library', 'favourites', 'recent', 'mine'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t}
              className={tab === t ? 'btn-primary' : 'btn-ghost'}
              onClick={() => { setTab(t); setShown(PAGE) }}>
              {t === 'library' ? 'All templates' : t === 'mine' ? `My forms (${submissions.length})` : t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {tab !== 'mine' ? (
        <>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <label className="relative block">
              <Search size={16} className="absolute left-3 top-3" aria-hidden />
              <input className="input !pl-9 w-full" type="search" placeholder="Search 1,092 templates…"
                aria-label="Search form templates" value={query}
                onChange={(e) => { setQuery(e.target.value); setShown(PAGE) }} />
            </label>
            <select className="input" aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setShown(PAGE) }}>
              <option>All categories</option>{FORM_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select className="input" aria-label="Sector" value={sector} onChange={(e) => { setSector(e.target.value); setShown(PAGE) }}>
              <option>All sectors</option>{FORM_SECTORS.map((s) => <option key={s}>{s}</option>)}
            </select>
            <select className="input" aria-label="Audience" value={audience} onChange={(e) => { setAudience(e.target.value); setShown(PAGE) }}>
              <option>All audiences</option><option>participant</option><option>worker</option><option>organisation</option><option>admin</option>
            </select>
          </div>
          <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>{filtered.length.toLocaleString()} templates match.</p>
          {filtered.length === 0 ? (
            <div className="card mt-4 p-6 text-center">
              <p>No templates match those filters.</p>
              <button type="button" className="btn-primary mt-3" onClick={() => { setQuery(''); setCategory('All categories'); setSector('All sectors'); setAudience('All audiences'); setTab('library') }}>
                Clear filters — show all {visibleTemplates.length.toLocaleString()}
              </button>
            </div>
          ) : (
            <>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.slice(0, shown).map((t) => (
                  <article key={t.id} className="card p-4 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold leading-snug">{t.name}</h3>
                      <button type="button" aria-label={favourites.includes(t.id) ? 'Remove favourite' : 'Add favourite'}
                        onClick={() => toggleFav(t.id)} className="shrink-0 p-1">
                        <Heart size={18} fill={favourites.includes(t.id) ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <p className="text-xs" style={{ color: 'var(--muted)' }}>{t.code} · {t.category} · {t.sector} · v{t.version} · ~{t.estimatedMinutes} min · {t.fields.length} fields</p>
                    <button type="button" className="btn-primary mt-auto" onClick={() => startForm(t)}>
                      <FileCheck2 size={16} /> Fill out form
                    </button>
                  </article>
                ))}
              </div>
              {shown < filtered.length && (
                <button type="button" className="btn-ghost mt-4" onClick={() => setShown((s) => s + PAGE)}>
                  Show more ({(filtered.length - shown).toLocaleString()} remaining)
                </button>
              )}
            </>
          )}
        </>
      ) : submissions.length === 0 ? (
        <div className="card mt-4 p-6 text-center">
          <p>No forms yet. Pick any of the {visibleTemplates.length.toLocaleString()} templates and fill it out — drafts and submissions land here.</p>
          <button type="button" className="btn-primary mt-3" onClick={() => setTab('library')}>Browse templates</button>
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          {submissions.map((sub) => {
            const template = FORM_TEMPLATES.find((t) => t.id === sub.templateId)
            return (
              <article key={sub.id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{sub.templateName}</h3>
                  <span className="badge">{sub.status}</span>
                </div>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  {sub.category} · {sub.assignedTo ? `Assigned: ${sub.assignedTo} · ` : ''}
                  Updated {new Date(sub.updatedAt).toLocaleString('en-AU')}
                  {sub.liveId ? ' · saved to organisation' : ' · on this device'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {template && <button type="button" className="btn-primary" onClick={() => startForm(template, sub)}>Open / edit</button>}
                  <select className="input !w-auto" aria-label="Change status" value={sub.status}
                    onChange={(e) => setStatus(sub, e.target.value as SubmissionStatus)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button type="button" className="btn-ghost" onClick={() => duplicate(sub)}><Copy size={15} /> Duplicate</button>
                  {template && <button type="button" className="btn-ghost" onClick={() => printSub(template, sub.values, sub.status)}><Printer size={15} /> Print / PDF</button>}
                  <button type="button" className="btn-ghost" onClick={() => exportSub(sub, 'csv')}><Download size={15} /> CSV</button>
                  <button type="button" className="btn-ghost" onClick={() => exportSub(sub, 'json')}><Download size={15} /> JSON</button>
                </div>
                <details className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>
                  <summary><Clock3 size={13} className="inline" /> History</summary>
                  {sub.history.map((h, i) => <div key={i}>{new Date(h.at).toLocaleString('en-AU')} — {h.event}</div>)}
                </details>
              </article>
            )
          })}
        </div>
      )}

      <Dialogue open={!!open} title={open?.template.name ?? 'Form'} size="large"
        onClose={() => setOpen(null)}
        footer={open ? (
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" className="btn-ghost" onClick={() => printSub(open.template, values, open.sub?.status ?? 'draft')}>
              <Printer size={15} /> Print / PDF
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => save('draft')}>
              <Save size={15} /> Save draft
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => save('submitted')}>
              <Send size={15} /> {busy ? 'Submitting…' : 'Submit form'}
            </button>
          </div>
        ) : undefined}>
        {open && (
          <div className="grid gap-3">
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              {open.template.code} · {open.template.category} · v{open.template.version}
              {ctx.demo ? ' · DEMO DATA' : ''}
            </p>
            {errors.length > 0 && (
              <div role="alert" className="card p-3 text-sm">Please complete: {errors.join(', ')}</div>
            )}
            <label className="block text-sm font-medium">Assign to
              <select className="input mt-1 w-full" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                <option value="">Organisation (no specific person)</option>
                {assignableParticipants.map((p) => <option key={p.id} value={p.name}>Participant: {p.name}</option>)}
                {!isWorker && ctx.workers.map((w) => <option key={w.id} value={w.name}>Worker: {w.name}</option>)}
              </select>
            </label>
            {open.template.fields.map((fld) => (
              <label key={fld.key} className="block text-sm font-medium">
                {fld.label}{fld.required ? ' *' : ''}
                {fld.type === 'textarea' ? (
                  <textarea className="input mt-1 w-full" rows={3} value={values[fld.key] ?? ''}
                    onChange={(e) => setValues({ ...values, [fld.key]: e.target.value })} />
                ) : fld.type === 'select' || fld.type === 'yesno' || fld.type === 'rating' ? (
                  <select className="input mt-1 w-full" value={values[fld.key] ?? ''}
                    onChange={(e) => setValues({ ...values, [fld.key]: e.target.value })}>
                    <option value="">Select…</option>
                    {(fld.options ?? (fld.type === 'yesno' ? ['Yes', 'No'] : ['1', '2', '3', '4', '5']))
                      .map((o) => <option key={o}>{o}</option>)}
                  </select>
                ) : fld.type === 'checkbox' ? (
                  <input type="checkbox" className="ml-2" checked={values[fld.key] === 'Yes'}
                    onChange={(e) => setValues({ ...values, [fld.key]: e.target.checked ? 'Yes' : '' })} />
                ) : (
                  <input className="input mt-1 w-full"
                    type={fld.type === 'date' ? 'date' : fld.type === 'number' ? 'number' : 'text'}
                    value={values[fld.key] ?? ''}
                    onChange={(e) => setValues({ ...values, [fld.key]: e.target.value })} />
                )}
                {fld.help && <span className="block text-xs" style={{ color: 'var(--muted)' }}>{fld.help}</span>}
              </label>
            ))}
          </div>
        )}
      </Dialogue>
    </div>
  )
}
