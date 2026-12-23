import { useEffect, useState } from 'react'
import { WIDGET_LIBRARY, defaultLayout, widgetAllowed, type LayoutWidget } from '../lib/layout'
import { buildSandboxSrcdoc } from '../lib/customCode'

// Edit-layout mode: add / move (drag or ↑↓) / hide / duplicate / resize
// components. Org layout editing is Org Admin / platform owner only;
// everyone else may keep a personal device layout. Hiding never deletes data.

export interface LayoutData {
  orgName: string
  sector: string
  participants: number
  workers: number
  clockedIn: number
  upcomingShifts: number
  coverNeeded: number
  openIncidents: number
  completenessPct: number
  complianceDue: string[]
  recentIncidents: string[]
  upcomingShiftLines: string[]
  demo: boolean
  customJs: string
}

export function LayoutBoard({ pageKey, role, canEditOrg, safeMode, orgLayout, data, onSaveOrg, onNavigate, toast }: {
  pageKey: string
  role: string
  canEditOrg: boolean
  safeMode: boolean
  orgLayout?: LayoutWidget[]
  data: LayoutData
  onSaveOrg: (widgets: LayoutWidget[]) => Promise<void>
  onNavigate: (id: string) => void
  toast: (kind: 'success' | 'error', msg: string) => void
}) {
  const personalKey = `fs-layout-personal:${data.orgName}:${pageKey}:${role}`
  const [personal, setPersonal] = useState<LayoutWidget[] | null>(() => {
    try { const r = localStorage.getItem(personalKey); return r ? JSON.parse(r) : null } catch { return null }
  })
  const base = safeMode ? defaultLayout() : (personal ?? orgLayout ?? defaultLayout())
  const [widgets, setWidgets] = useState<LayoutWidget[]>(base)
  const [editing, setEditing] = useState(false)
  const [scope, setScope] = useState<'org' | 'personal'>(canEditOrg ? 'org' : 'personal')
  const [dragUid, setDragUid] = useState('')
  useEffect(() => { setWidgets(base) }, [pageKey, role, data.orgName, safeMode]) // eslint-disable-line react-hooks/exhaustive-deps

  const visible = widgets.filter((w) => widgetAllowed(w.kind, role) && (editing || !w.hidden))
  const move = (uid: string, dir: -1 | 1) => setWidgets((list) => {
    const i = list.findIndex((w) => w.uid === uid)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return list
    const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; return next
  })
  const patch = (uid: string, p: Partial<LayoutWidget>) =>
    setWidgets((list) => list.map((w) => w.uid === uid ? { ...w, ...p } : w))
  const add = (kind: string) => setWidgets((list) => [...list, {
    uid: `w-${Date.now().toString(36)}-${list.length}`, kind, width: 'half',
    text: kind === 'rich-text' ? 'Write your announcement here.' : undefined,
  }])
  const save = async () => {
    try {
      if (scope === 'org') {
        if (!canEditOrg) { toast('error', 'Only Org Admins / the platform owner can save the organisation layout.'); return }
        await onSaveOrg(widgets)
      } else {
        localStorage.setItem(personalKey, JSON.stringify(widgets))
        setPersonal(widgets)
        toast('success', 'Personal layout saved on this device. Organisation default unchanged.')
      }
      setEditing(false)
    } catch (e) { toast('error', e instanceof Error ? e.message : String(e)) }
  }
  const reset = () => {
    if (scope === 'personal') { localStorage.removeItem(personalKey); setPersonal(null) }
    setWidgets(orgLayout ?? defaultLayout())
    toast('success', scope === 'personal' ? 'Reset to the organisation default layout.' : 'Layout reset to defaults — Save to apply to the organisation.')
  }

  const stat = (label: string, value: string | number, sub: string) => (
    <div><div className="text-[12px] font-extrabold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>{label}</div>
      <div className="text-3xl font-black mt-1">{value}</div>
      <div className="text-sm" style={{ color: 'var(--muted)' }}>{sub}{data.demo ? ' · DEMO' : ''}</div></div>
  )
  const renderWidget = (w: LayoutWidget) => {
    switch (w.kind) {
      case 'stat-participants': return stat('Participants', data.participants, `In ${data.orgName}`)
      case 'stat-workers': return stat('Workers', data.workers, `${data.clockedIn} clocked in now`)
      case 'stat-shifts': return stat('Upcoming shifts', data.upcomingShifts, `${data.coverNeeded} need cover`)
      case 'stat-incidents': return stat('Open incidents', data.openIncidents, data.openIncidents ? 'Needs review' : 'All clear')
      case 'stat-compliance': return stat('Compliance due', data.complianceDue.length, data.complianceDue.join(' · ') || 'Nothing recorded due')
      case 'stat-funding': return stat('Funding', '—', 'Live funding totals appear when claiming is connected (demo placeholder)')
      case 'list-incidents': return <div><div className="font-extrabold mb-2">Recent incidents</div>
        {data.recentIncidents.length ? data.recentIncidents.map((x) => <div key={x} className="py-1 text-sm border-b last:border-0" style={{ borderColor: 'var(--border)' }}>{x}</div>)
          : <p className="text-sm" style={{ color: 'var(--muted)' }}>No incidents recorded for {data.orgName}.</p>}</div>
      case 'list-shifts': return <div><div className="font-extrabold mb-2">Upcoming shifts</div>
        {data.upcomingShiftLines.length ? data.upcomingShiftLines.map((x) => <div key={x} className="py-1 text-sm border-b last:border-0" style={{ borderColor: 'var(--border)' }}>{x}</div>)
          : <p className="text-sm" style={{ color: 'var(--muted)' }}>No upcoming shifts.</p>}</div>
      case 'list-announcements': return <div><div className="font-extrabold mb-2">Announcements</div>
        <button type="button" className="btn-ghost !py-2" onClick={() => onNavigate('Announcements')}>Open announcements</button></div>
      case 'list-tasks': return <div><div className="font-extrabold mb-2">Tasks</div>
        <button type="button" className="btn-ghost !py-2" onClick={() => onNavigate('TaskManagement')}>Open tasks</button></div>
      case 'chart-shifts': return <div><div className="font-extrabold mb-2">Shifts</div>
        {[['Upcoming', data.upcomingShifts], ['Need cover', data.coverNeeded], ['Clocked in', data.clockedIn]].map(([l, n]) => (
          <div key={String(l)} className="flex items-center gap-2 text-sm py-1">
            <span className="w-24">{l}</span>
            <span className="h-3 rounded-full" style={{ width: `${Math.min(100, Number(n) * 10)}%`, minWidth: Number(n) ? 12 : 0, background: '#0891b2' }} />
            <strong>{n}</strong></div>))}</div>
      case 'quick-actions': return <div className="flex flex-wrap gap-2">
        {[['Rostering', 'roster'], ['Participants', 'participants'], ['Incidents', 'incidents'], ['Forge AI', 'ai']].map(([l, id]) => (
          <button key={id} type="button" className="btn-ghost !py-2" onClick={() => onNavigate(id)}>{l}</button>))}</div>
      case 'rich-text': return editing
        ? <textarea value={w.text ?? ''} onChange={(e) => patch(w.uid, { text: e.target.value })} rows={3}
            className="w-full p-3 rounded-2xl border" style={{ borderColor: 'var(--border)' }} aria-label="Rich text block" />
        : <p className="font-semibold whitespace-pre-wrap">{w.text}</p>
      case 'custom-html': return <iframe title="Custom widget" sandbox="allow-scripts"
        className="w-full h-48 rounded-2xl border bg-white" style={{ borderColor: 'var(--border)' }}
        srcDoc={buildSandboxSrcdoc({ html: '<p>Custom widget</p>', css: '', js: data.customJs, orgName: data.orgName, sector: data.sector, role, theme: 'light' })} />
      case 'page-links': return <div className="flex flex-wrap gap-2">
        {[['Organisation Management', 'OrganizationManagement'], ['Code Studio', 'CodeStudio'], ['Customisation Studio', 'CustomisationStudio']].map(([l, id]) => (
          <button key={id} type="button" className="btn-ghost !py-2" onClick={() => onNavigate(id)}>{l}</button>))}</div>
      case 'org-snapshot': return stat(data.orgName, data.participants, `${data.sector} · ${data.workers} workers · ${data.upcomingShifts} upcoming shifts`)
      case 'completeness': return <div><div className="font-extrabold mb-2">Setup completeness — {data.completenessPct}%</div>
        <div className="h-3 rounded-full" style={{ background: 'var(--border)' }}>
          <div className="h-3 rounded-full" style={{ width: `${data.completenessPct}%`, background: '#0891b2' }} /></div></div>
      default: return <p className="text-sm" style={{ color: 'var(--muted)' }}>Unknown component {w.kind}</p>
    }
  }

  const btn = 'px-2.5 py-1.5 rounded-lg text-[13px] font-bold border'
  return (
    <section className="space-y-3" aria-label={`Customisable components for ${data.orgName}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-extrabold">Components</h2>
        <span className="text-[13px]" style={{ color: 'var(--muted)' }}>
          {safeMode ? 'Safe mode: default layout' : personal ? 'Your personal layout (device)' : 'Organisation layout'}
        </span>
        <button type="button" className={`${btn} ml-auto`} style={{ borderColor: 'var(--border)' }}
          onClick={() => setEditing((e) => !e)}>{editing ? 'Done editing' : 'Customise layout'}</button>
      </div>
      {editing && (
        <div className="rounded-3xl border p-4 space-y-3" style={{ borderColor: '#0891b2' }}>
          <p className="text-sm">
            Add, move (drag or ↑↓), hide, duplicate and resize components. Hiding never deletes data.
            {canEditOrg ? ' You can save this as the organisation default for your role, or as your personal layout.'
              : ' You are editing your personal layout only — the organisation default is set by an Org Admin.'}
          </p>
          <div className="flex flex-wrap gap-2 items-center">
            {canEditOrg && (
              <select value={scope} onChange={(e) => setScope(e.target.value as 'org' | 'personal')}
                className="px-3 py-2 rounded-xl border font-bold" style={{ borderColor: 'var(--border)' }} aria-label="Layout scope">
                <option value="org">Organisation default (this role)</option>
                <option value="personal">My personal layout (device)</option>
              </select>
            )}
            <button type="button" className={btn} style={{ background: '#0e7490', color: '#fff', borderColor: '#0e7490' }} onClick={() => void save()}>
              Save layout
            </button>
            <button type="button" className={btn} style={{ borderColor: 'var(--border)' }} onClick={reset}>Reset to default</button>
          </div>
          <div>
            <div className="font-extrabold text-sm mb-2">Component library — tap to add</div>
            <div className="flex flex-wrap gap-2">
              {WIDGET_LIBRARY.filter((w) => widgetAllowed(w.kind, role)).map((w) => (
                <button key={w.kind} type="button" title={w.description} className={btn}
                  style={{ borderColor: 'var(--border)' }} onClick={() => add(w.kind)}>+ {w.label}</button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        {visible.map((w) => (
          <div key={w.uid} draggable={editing}
            onDragStart={() => setDragUid(w.uid)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (!dragUid || dragUid === w.uid) return
              setWidgets((list) => {
                const from = list.findIndex((x) => x.uid === dragUid)
                const to = list.findIndex((x) => x.uid === w.uid)
                const next = [...list]; const [item] = next.splice(from, 1); next.splice(to, 0, item); return next
              })
            }}
            className={`card p-4 ${w.width === 'full' ? 'sm:col-span-2' : ''} ${w.hidden ? 'opacity-50' : ''}`}>
            {editing && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                <span className="text-[12px] font-extrabold uppercase mr-auto" style={{ color: 'var(--muted)' }}>
                  {WIDGET_LIBRARY.find((x) => x.kind === w.kind)?.label ?? w.kind}{w.hidden ? ' · hidden' : ''}
                </span>
                <button type="button" className={btn} style={{ borderColor: 'var(--border)' }} aria-label="Move up" onClick={() => move(w.uid, -1)}>↑</button>
                <button type="button" className={btn} style={{ borderColor: 'var(--border)' }} aria-label="Move down" onClick={() => move(w.uid, 1)}>↓</button>
                <button type="button" className={btn} style={{ borderColor: 'var(--border)' }}
                  onClick={() => patch(w.uid, { width: w.width === 'full' ? 'half' : 'full' })}>
                  {w.width === 'full' ? 'Half width' : 'Full width'}</button>
                <button type="button" className={btn} style={{ borderColor: 'var(--border)' }}
                  onClick={() => setWidgets((list) => [...list, { ...w, uid: `w-${Date.now().toString(36)}`, hidden: false }])}>Duplicate</button>
                <button type="button" className={btn} style={{ borderColor: 'var(--border)' }}
                  onClick={() => patch(w.uid, { hidden: !w.hidden })}>{w.hidden ? 'Restore' : 'Remove'}</button>
              </div>
            )}
            {renderWidget(w)}
          </div>
        ))}
      </div>
      {editing && widgets.some((w) => w.hidden) && (
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          Hidden components stay listed above in edit mode with Restore — nothing is deleted.
        </p>
      )}
    </section>
  )
}
