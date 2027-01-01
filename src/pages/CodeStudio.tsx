import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CODE_TEMPLATES, FEATURE_FLAGS, MODULE_KEYS, emptyCustomCode, insertTemplateCode, parseConfig, sanitiseHtml,
  type CustomCodeBundle, type CustomPage,
} from '../lib/customCode'
import { GroupIcon } from '../components/appearance'
import { SandboxFrame } from '../components/SandboxFrame'
import { Dialogue } from '../components/widgets'
import { PAGE_GROUPS } from './registry'

// Code Studio: full control for the selected organisation only.
// Org Admin / platform owner only (route guard in App.tsx + registry roles).
// Customisation Studio remains the no-code surface; this is the code surface.

export interface CodeStudioCtx {
  orgId?: string
  orgName?: string
  sector?: string
  role: string
  demo: boolean
  readOnly: boolean
  isPlatformOwner: boolean
  bundle: CustomCodeBundle
  pageCount: number
  onSave: (bundle: CustomCodeBundle, note: string) => Promise<void>
  onPreview?: (p: { css: string; htmlBanner: string; htmlFooter: string } | null) => void
  onNavigate: (id: string) => void
  toast: (kind: 'success' | 'error', msg: string) => void
}

type Tab = 'css' | 'htmlBanner' | 'htmlFooter' | 'js' | 'configJson' | 'pages' | 'control'
const TABS: { id: Tab; label: string; hint: string; icon: string }[] = [
  { id: 'css', label: 'Custom CSS', icon: 'Palette', hint: 'Injected live into this organisation only (<style id="fs-custom-css">). Escape hatch: add ?safe-mode=1 to the URL.' },
  { id: 'htmlBanner', label: 'HTML banner', icon: 'Megaphone', hint: 'Shown under the header for this organisation. Scripts/event handlers are stripped — JavaScript belongs in the JS tab.' },
  { id: 'htmlFooter', label: 'HTML footer', icon: 'FileText', hint: 'Shown at the foot of every page for this organisation. Same sanitising rule as the banner.' },
  { id: 'js', label: 'Custom JS (sandboxed)', icon: 'Zap', hint: 'Runs in a sandboxed iframe: no access to sign-in, storage or app data. window.FORGE gives orgName, sector, role, theme, navigate(pageId), toast(msg).' },
  { id: 'configJson', label: 'App Config JSON', icon: 'Settings', hint: 'Whole-app control without code: maintenance, announcement, feature flags, modules, terminology, nav labels, hidePages, dashboardWidgets, landingPageByRole. Unknown keys are rejected.' },
  { id: 'pages', label: 'Custom Pages', icon: 'LayoutGrid', hint: 'Create pages that appear in the nav for chosen roles, rendered sandboxed, scoped to this organisation.' },
  { id: 'control', label: 'Full Control', icon: 'KeyRound', hint: 'Feature flags, maintenance, status, export/import, reset, and the GitHub / VS Code path for real source changes.' },
]
const ROLES = ['developer', 'org_admin', 'coordinator', 'support_worker', 'participant', 'family']

function Editor({ value, onChange, wrap }: { value: string; onChange: (v: string) => void; wrap: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const lines = value.split('\n').length
  return (
    <div className="flex rounded-2xl border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
      <div aria-hidden className="text-right px-2 py-3 select-none text-[12px] leading-5 font-mono"
        style={{ color: 'var(--muted)', background: 'var(--surface-muted, rgba(100,116,139,.08))', minWidth: 44 }}>
        {Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}
      </div>
      <textarea ref={ref} value={value} spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return
          e.preventDefault()
          const el = e.currentTarget
          const { selectionStart: a, selectionEnd: b } = el
          const next = value.slice(0, a) + '  ' + value.slice(b)
          onChange(next)
          requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = a + 2 })
        }}
        className="flex-1 min-h-[320px] p-3 font-mono text-[13px] leading-5 bg-transparent outline-none"
        style={{ whiteSpace: wrap ? 'pre-wrap' : 'pre', overflowX: wrap ? 'hidden' : 'auto' }}
        aria-label="Code editor" />
    </div>
  )
}

export function CodeStudioPage(ctx: CodeStudioCtx) {
  const [tab, setTab] = useState<Tab>('css')
  const [draft, setDraft] = useState<CustomCodeBundle>(ctx.bundle)
  const [wrap, setWrap] = useState(true)
  const [find, setFind] = useState('')
  const [saving, setSaving] = useState(false)
  const [apiStatus, setApiStatus] = useState('Checking…')
  const dirty = JSON.stringify(draft) !== JSON.stringify(ctx.bundle)

  useEffect(() => { setDraft(ctx.bundle) }, [ctx.orgId]) // eslint-disable-line react-hooks/exhaustive-deps
  // Live preview: CSS/banner/footer draft applies while editing here;
  // leaving without saving reverts to the saved bundle (App holds preview).
  useEffect(() => {
    ctx.onPreview?.({ css: draft.css, htmlBanner: draft.htmlBanner, htmlFooter: draft.htmlFooter })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.css, draft.htmlBanner, draft.htmlFooter])
  useEffect(() => () => ctx.onPreview?.(null), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault() }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  useEffect(() => {
    fetch('/api/status').then((r) => r.json())
      .then((d) => setApiStatus(`ok:${String(d.ok)} ai:${String(d.ai)} billing:${String(d.billing)}`))
      .catch(() => setApiStatus('Unavailable'))
  }, [])

  const configCheck = useMemo(() => parseConfig(draft.configJson), [draft.configJson])
  const patchConfig = (fn: (c: ReturnType<typeof parseConfig>['config']) => void) => {
    const { config } = parseConfig(draft.configJson)
    fn(config)
    setDraft((d) => ({ ...d, configJson: JSON.stringify(config, null, 2) }))
  }
  const findCount = useMemo(() => {
    if (!find || tab === 'pages' || tab === 'control') return 0
    const text = String(draft[tab] ?? '')
    return text.split(find).length - 1
  }, [find, draft, tab])

  const save = async (note = 'Saved from Code Studio') => {
    if (ctx.readOnly) { ctx.toast('error', 'Read-only preview — exit preview to save code.'); return }
    if (configCheck.errors.length) { ctx.toast('error', `App Config JSON: ${configCheck.errors[0]}`); return }
    setSaving(true)
    try {
      const { versions, ...rest } = draft
      const next: CustomCodeBundle = {
        ...draft,
        htmlBanner: sanitiseHtml(draft.htmlBanner),
        htmlFooter: sanitiseHtml(draft.htmlFooter),
        versions: [{ at: new Date().toISOString(), author: ctx.role, note, bundle: rest }, ...versions].slice(0, 10),
      }
      await ctx.onSave(next, note)
      setDraft(next)
    } catch (e) {
      ctx.toast('error', e instanceof Error ? e.message : String(e))
    } finally { setSaving(false) }
  }

  const exportBundle = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `forgesync-custom-code-${(ctx.orgName ?? 'organisation').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
    a.click(); URL.revokeObjectURL(a.href)
  }
  const importBundle = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as CustomCodeBundle
      if (typeof parsed.css !== 'string' || !Array.isArray(parsed.customPages)) throw new Error('Not a Code Studio bundle.')
      setDraft({ ...emptyCustomCode(), ...parsed })
      ctx.toast('success', 'Bundle imported into the editor — review, then Save to apply to this organisation.')
    } catch (e) { ctx.toast('error', e instanceof Error ? e.message : String(e)) }
  }

  const [selectedPageId, setSelectedPageId] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const setPage = (id: string, patch: Partial<CustomPage>) =>
    setDraft((d) => ({ ...d, customPages: d.customPages.map((p) => p.id === id ? { ...p, ...patch } : p) }))
  const NEW_PAGE_HTML = '<h1>Our page</h1><p>Edit me in Code Studio.</p>'
  const addPage = (html = NEW_PAGE_HTML) => {
    // Dedupe: an untouched "New custom page" already waiting gets selected
    // for editing instead of stacking duplicates (live proof 2026-12-23).
    const waiting = draft.customPages.find((p) => p.title === 'New custom page' && p.html === NEW_PAGE_HTML)
    if (waiting && html === NEW_PAGE_HTML) {
      setSelectedPageId(waiting.id)
      ctx.toast('success', '“New custom page” is already there — selected for editing instead of adding a duplicate.')
      return waiting.id
    }
    const id = `page-${Date.now().toString(36)}`
    setDraft((d) => ({
      ...d,
      customPages: [...d.customPages, {
        id, title: 'New custom page', group: 'Home',
        icon: 'Sparkles', roles: ['developer', 'org_admin', 'coordinator'],
        html, css: '', js: '', enabled: true,
      }],
    }))
    setSelectedPageId(id)
    return id
  }
  // Starter template FILLS the selected (or waiting new) page — it never
  // creates a second duplicate page.
  const applyPageStarter = (html: string) => {
    const existing = draft.customPages.find((p) => p.html === html)
    if (existing) {
      setSelectedPageId(existing.id)
      ctx.toast('success', 'Starter is already on a page — selected it instead of duplicating.')
      return
    }
    const target = draft.customPages.find((p) => p.id === selectedPageId)
      ?? draft.customPages.find((p) => p.title === 'New custom page' && p.html === NEW_PAGE_HTML)
    if (target) {
      setPage(target.id, { html })
      setSelectedPageId(target.id)
      ctx.toast('success', `Starter filled into “${target.title}” — edit it below, then Save.`)
    } else {
      addPage(html)
      ctx.toast('success', 'Custom page created from the starter — edit it below, then Save.')
    }
  }

  const btn = 'px-3 py-2 min-h-11 rounded-xl text-sm font-bold border'
  return (
    <div className="space-y-5">
      <div className="rounded-3xl p-5 text-white" style={{ background: 'linear-gradient(120deg,#0f172a,#155e75)' }}>
        <div className="text-[11px] font-extrabold tracking-[.18em] uppercase opacity-80">Developer Tools · Full control</div>
        <h1 className="text-2xl font-black mt-1">Code Studio</h1>
        <p className="text-sm opacity-90 mt-1">
          Put in code and change the whole app — for <strong>{ctx.orgName ?? 'the selected organisation'}</strong> only.
          Code saved here never applies in another organisation. {ctx.demo ? 'Demo mode: saved on this device only.' : 'Saved live to this organisation’s settings.'}
          {' '}No-code branding lives in <button type="button" className="underline font-bold" onClick={() => ctx.onNavigate('CustomisationStudio')}>Customisation Studio</button>.
        </p>
        <p className="text-[13px] mt-2 opacity-90">
          Safety: Org Admin / platform owner only · JS and custom pages are sandboxed (no sign-in or data access) ·
          escape hatch <code>?safe-mode=1</code> disables all custom code · every save is versioned{ctx.demo ? ' on this device' : ' and audit-logged'}.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Code Studio tabs">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`${btn} inline-flex items-center gap-1.5`} style={tab === t.id
              ? { background: '#0e7490', color: '#fff', borderColor: '#0e7490' }
              : { borderColor: 'var(--border)' }}>
            <GroupIcon symbol={t.icon} size={14} />{t.label}</button>
        ))}
      </div>
      <p className="text-sm" style={{ color: 'var(--muted)' }}>{TABS.find((t) => t.id === tab)?.hint}</p>
      <div className="rounded-2xl border px-4 py-3 text-sm" style={{ borderColor: 'var(--border)' }} role="status">
        <strong>Currently applied to {ctx.orgName}:</strong>{' '}
        CSS {ctx.bundle.css.trim() ? `active (${ctx.bundle.css.split('}').length - 1} rules)` : 'none'} ·
        Banner {ctx.bundle.htmlBanner.trim() ? 'showing' : 'none'} ·
        Footer {ctx.bundle.htmlFooter.trim() ? 'showing' : 'none'} ·
        JS {ctx.bundle.js.trim() ? 'panel on Home' : 'none'} ·
        Maintenance {configCheck.config.maintenance.on ? 'ON' : 'off'} ·
        Announcement {configCheck.config.announcement.on ? 'ON' : 'off'} ·
        Hidden pages {configCheck.config.hidePages.length} ·
        Custom pages {ctx.bundle.customPages.filter((p) => p.enabled).length} enabled.
        {dirty && <span className="font-bold" style={{ color: '#b45309' }}> CSS/banner/footer preview is live now — Save to keep, leave without saving to revert.</span>}
      </div>

      {(tab === 'css' || tab === 'htmlBanner' || tab === 'htmlFooter' || tab === 'js' || tab === 'configJson') && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find in editor…"
              className="px-3 py-2 rounded-xl border text-sm" style={{ borderColor: 'var(--border)' }} aria-label="Find in editor" />
            {find && <span className="text-sm" style={{ color: 'var(--muted)' }}>{findCount} match{findCount === 1 ? '' : 'es'}</span>}
            <label className="text-sm font-semibold flex items-center gap-2">
              <input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.target.checked)} /> Word wrap
            </label>
            {tab === 'configJson' && (
              <button type="button" className={btn} style={{ borderColor: 'var(--border)' }}
                onClick={() => {
                  try { setDraft((d) => ({ ...d, configJson: JSON.stringify(JSON.parse(d.configJson), null, 2) })) }
                  catch (e) { ctx.toast('error', `Invalid JSON: ${e instanceof Error ? e.message : String(e)}`) }
                }}>Format JSON</button>
            )}
            <button type="button" className={btn} style={{ borderColor: 'var(--border)' }}
              onClick={() => { void navigator.clipboard?.writeText(String(draft[tab] ?? '')); ctx.toast('success', 'Copied to clipboard.') }}>
              Copy
            </button>
            <span className="text-sm font-bold" style={{ color: dirty ? '#b45309' : 'var(--muted)' }}>
              {dirty ? 'Unsaved changes' : 'Saved'}
            </span>
          </div>
          <Editor value={String(draft[tab] ?? '')} wrap={wrap}
            onChange={(v) => setDraft((d) => ({ ...d, [tab]: v }))} />
          {tab === 'configJson' && configCheck.warnings.length > 0 && (
            <div className="rounded-2xl p-3 text-sm font-semibold" style={{ background: '#fffbeb', color: '#92400e' }}>
              {configCheck.warnings.map((e) => <div key={e}>⚠ {e}</div>)}
            </div>
          )}
          {tab === 'configJson' && configCheck.errors.length > 0 && (
            <div className="rounded-2xl p-3 text-sm font-semibold" style={{ background: '#fef2f2', color: '#991b1b' }}>
              {configCheck.errors.map((e) => <div key={e}>{e}</div>)}
            </div>
          )}
          {tab === 'js' && (
            <div>
              <p className="text-sm mb-2" style={{ color: 'var(--muted)' }}>
                After Save, this JS appears as a <strong>Custom JS panel on Home</strong> for {ctx.orgName},
                and in any Layout Builder “Custom HTML/JS widget”. Buttons inside it can navigate and toast
                via window.FORGE. Try the ▶ Test change template, Save, then open Home.
              </p>
              <div className="font-extrabold mb-2">Sandbox preview (live as you type)</div>
              <SandboxFrame title="Custom JS sandbox preview" html="<p>Custom JS output appears here.</p>" css="" js={draft.js}
                orgName={ctx.orgName ?? ''} sector={ctx.sector ?? ''} role={ctx.role} theme="light"
                className="w-full h-64 rounded-2xl border bg-white" style={{ borderColor: 'var(--border)' }} />
            </div>
          )}
        </>
      )}

      {tab === 'pages' && (
        <div className="space-y-4">
          <button type="button" className={btn} style={{ background: '#0e7490', color: '#fff', borderColor: '#0e7490' }} onClick={() => addPage()}>
            + Add custom page
          </button>
          {draft.customPages.length === 0 && <p className="text-sm" style={{ color: 'var(--muted)' }}>No custom pages yet for {ctx.orgName}. Add one — it appears in the nav for the roles you choose, only in this organisation.</p>}
          {draft.customPages.map((p) => (
            <div key={p.id} className="rounded-3xl border p-4 space-y-3"
              style={{ borderColor: selectedPageId === p.id ? '#0e7490' : 'var(--border)', borderWidth: selectedPageId === p.id ? 2 : 1 }}
              onClick={() => setSelectedPageId(p.id)}>
              <div className="flex flex-wrap gap-2 items-center">
                {selectedPageId === p.id && (
                  <span className="text-[11px] font-extrabold uppercase tracking-wider px-2 py-1 rounded-full text-white" style={{ background: '#0e7490' }}>Selected</span>
                )}
                <input value={p.title} onChange={(e) => setPage(p.id, { title: e.target.value })}
                  className="px-3 py-2 rounded-xl border font-bold" style={{ borderColor: 'var(--border)' }} aria-label="Page title" />
                <select value={p.group} onChange={(e) => setPage(p.id, { group: e.target.value })}
                  className="px-3 py-2 rounded-xl border" style={{ borderColor: 'var(--border)' }} aria-label="Nav group">
                  {PAGE_GROUPS.map((g) => <option key={g}>{g}</option>)}
                </select>
                <input value={p.icon} onChange={(e) => setPage(p.id, { icon: e.target.value })}
                  className="px-3 py-2 rounded-xl border w-32" style={{ borderColor: 'var(--border)' }} aria-label="Icon name" />
                <label className="text-sm font-semibold flex gap-2 items-center">
                  <input type="checkbox" checked={p.enabled} onChange={(e) => setPage(p.id, { enabled: e.target.checked })} /> Enabled
                </label>
                <button type="button" className={btn} style={{ borderColor: '#fecaca', color: '#b91c1c' }}
                  onClick={() => setDraft((d) => ({ ...d, customPages: d.customPages.filter((x) => x.id !== p.id) }))}>Delete</button>
              </div>
              <div className="flex flex-wrap gap-3">
                {ROLES.map((r) => (
                  <label key={r} className="text-sm font-semibold flex gap-1 items-center">
                    <input type="checkbox" checked={p.roles.includes(r)}
                      onChange={(e) => setPage(p.id, { roles: e.target.checked ? [...p.roles, r] : p.roles.filter((x) => x !== r) })} />
                    {r.replace('_', ' ')}
                  </label>
                ))}
              </div>
              <label className="block text-sm font-bold">HTML
                <textarea value={p.html} onChange={(e) => setPage(p.id, { html: e.target.value })} rows={5}
                  className="w-full mt-1 p-3 rounded-2xl border font-mono text-[13px]" style={{ borderColor: 'var(--border)' }} /></label>
              <label className="block text-sm font-bold">CSS
                <textarea value={p.css} onChange={(e) => setPage(p.id, { css: e.target.value })} rows={3}
                  className="w-full mt-1 p-3 rounded-2xl border font-mono text-[13px]" style={{ borderColor: 'var(--border)' }} /></label>
              <label className="block text-sm font-bold">JS (sandboxed)
                <textarea value={p.js} onChange={(e) => setPage(p.id, { js: e.target.value })} rows={3}
                  className="w-full mt-1 p-3 rounded-2xl border font-mono text-[13px]" style={{ borderColor: 'var(--border)' }} /></label>
              <SandboxFrame title={`Preview ${p.title}`} html={p.html} css={p.css} js={p.js}
                orgName={ctx.orgName ?? ''} sector={ctx.sector ?? ''} role={ctx.role} theme="light"
                className="w-full h-56 rounded-2xl border bg-white" style={{ borderColor: 'var(--border)' }} />
            </div>
          ))}
        </div>
      )}

      {tab === 'control' && (
        <div className="space-y-4">
        <div className="rounded-3xl border p-4 space-y-4" style={{ borderColor: 'var(--border)' }}>
          <div>
            <div className="font-extrabold">Switches — real effects, saved with the bundle</div>
            <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
              These edit the App Config JSON for you. Press “Save & apply” below to make them live for {ctx.orgName}.
            </p>
          </div>
          {(['maintenance', 'announcement'] as const).map((key) => (
            <div key={key} className="flex flex-wrap gap-2 items-center">
              <label className="text-sm font-bold flex gap-2 items-center min-w-40">
                <input type="checkbox" checked={configCheck.config[key].on}
                  onChange={(e) => patchConfig((c) => { c[key] = { ...c[key], on: e.target.checked } })} />
                {key === 'maintenance' ? 'Maintenance banner' : 'Announcement bar'}
              </label>
              <input value={configCheck.config[key].text} placeholder={`${key} text…`}
                onChange={(e) => patchConfig((c) => { c[key] = { ...c[key], text: e.target.value } })}
                className="flex-1 min-w-56 px-3 py-2 rounded-xl border text-sm" style={{ borderColor: 'var(--border)' }}
                aria-label={`${key} text`} />
            </div>
          ))}
          <div>
            <div className="text-sm font-extrabold mb-1">Feature flags (off = hidden for {ctx.orgName})</div>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {FEATURE_FLAGS.map((f) => (
                <label key={f.key} className="text-sm font-semibold flex gap-2 items-center" title={f.effect}>
                  <input type="checkbox" checked={configCheck.config.featureFlags[f.key] !== false}
                    onChange={(e) => patchConfig((c) => { c.featureFlags = { ...c.featureFlags, [f.key]: e.target.checked } })} />
                  {f.label}
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className="text-sm font-extrabold mb-1">Modules / nav groups (off = group hidden; Code Studio always stays)</div>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {MODULE_KEYS.map((m) => (
                <label key={m} className="text-sm font-semibold flex gap-2 items-center">
                  <input type="checkbox" checked={configCheck.config.modules[m] !== false}
                    onChange={(e) => patchConfig((c) => { c.modules = { ...c.modules, [m]: e.target.checked } })} />
                  {m}
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-3xl border p-4 space-y-2" style={{ borderColor: 'var(--border)' }}>
            <div className="font-extrabold">Environment & status</div>
            <p className="text-sm">Organisation: <strong>{ctx.orgName}</strong> · Role: {ctx.role} · {ctx.demo ? 'Demo (device)' : 'Live'}</p>
            <p className="text-sm">App pages: {ctx.pageCount} · /api/status: {apiStatus}</p>
            <p className="text-sm">Maintenance: {configCheck.config.maintenance.on ? `ON — ${configCheck.config.maintenance.text}` : 'off'} ·
              Announcement: {configCheck.config.announcement.on ? 'on' : 'off'} ·
              Flags: {Object.keys(configCheck.config.featureFlags).length} · Hidden pages: {configCheck.config.hidePages.length}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className={btn} style={{ borderColor: 'var(--border)' }} onClick={() => ctx.onNavigate('AccessMatrix')}>Permission matrix</button>
              <button type="button" className={btn} style={{ borderColor: 'var(--border)' }} onClick={() => ctx.onNavigate('CustomisationStudio')}>Customisation Studio (no-code)</button>
              <button type="button" className={`${btn} inline-flex items-center gap-1.5`} style={{ borderColor: 'var(--border)' }} onClick={() => ctx.onNavigate('organisation-settings')}>
                <GroupIcon symbol="Palette" size={14} />Appearance — colours, symbols, logo
              </button>
              <a className={btn} style={{ borderColor: 'var(--border)' }} href="https://github.com/Stride1706/ForgeSync2.0" target="_blank" rel="noreferrer">GitHub repo</a>
            </div>
            <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
              Real source changes: clone Stride1706/ForgeSync2.0, open in VS Code, edit src/, push to main — Cloudflare deploys.
              Code Studio changes this organisation’s live customisation without a deploy.
            </p>
          </div>
          <div className="rounded-3xl border p-4 space-y-3" style={{ borderColor: 'var(--border)' }}>
            <div className="font-extrabold">Bundle & reset</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn} style={{ borderColor: 'var(--border)' }} onClick={exportBundle}>Export bundle JSON</button>
              <label className={btn} style={{ borderColor: 'var(--border)', cursor: 'pointer' }}>
                Import bundle
                <input type="file" accept="application/json" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBundle(f) }} />
              </label>
              <button type="button" className={btn} style={{ borderColor: '#fecaca', color: '#b91c1c' }}
                onClick={() => setConfirmReset(true)}>Reset to defaults</button>
            </div>
            <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
              Kill switch: open the app with <code>?safe-mode=1</code> to disable every customisation for that visit,
              then fix or reset here. Trusted main-thread JS is deliberately not shipped — sandboxed JS only.
            </p>
          </div>
        </div>
        </div>
      )}

      <div className="rounded-3xl border p-4" style={{ borderColor: 'var(--border)' }}>
        <div className="font-extrabold mb-2">Templates & snippets — ▶ Test change proves it visibly</div>
        <div className="flex flex-wrap gap-2">
          {CODE_TEMPLATES.map((t) => (
            <button key={t.id} type="button" className={btn} style={{ borderColor: 'var(--border)' }}
              onClick={() => {
                if (t.tab === 'page') { applyPageStarter(t.code); setTab('pages'); return }
                setTab(t.tab)
                const k = t.tab as 'css' | 'htmlBanner' | 'htmlFooter' | 'js' | 'configJson'
                const { code, inserted } = insertTemplateCode(draft[k], t.code, k)
                if (!inserted) {
                  ctx.toast('success', k === 'configJson'
                    ? 'That config is already merged in — nothing duplicated.'
                    : 'That template is already in the editor — not duplicated.')
                  return
                }
                setDraft((d) => ({ ...d, [k]: code }))
                if (k === 'configJson') ctx.toast('success', 'Config template merged into your JSON — valid and ready to Save.')
              }}>{t.label}</button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" disabled={saving || !dirty} onClick={() => void save()}
          className="px-5 py-3 rounded-2xl font-black text-white disabled:opacity-50" style={{ background: '#0e7490' }}>
          {saving ? 'Saving…' : `Save & apply to ${ctx.orgName ?? 'this organisation'}`}
        </button>
        <button type="button" disabled={!dirty} className={btn} style={{ borderColor: 'var(--border)' }}
          onClick={() => setDraft(ctx.bundle)}>Revert unsaved</button>
        <span className="text-sm" style={{ color: 'var(--muted)' }}>
          Applies only while {ctx.orgName} is selected. Switching organisation removes it.
        </span>
      </div>

      {draft.versions.length > 0 && (
        <div className="rounded-3xl border p-4" style={{ borderColor: 'var(--border)' }}>
          <div className="font-extrabold mb-2">Version history (last {draft.versions.length})</div>
          {draft.versions.map((v, i) => (
            <div key={`${v.at}-${i}`} className="flex flex-wrap gap-2 items-center py-2 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
              <span className="text-sm font-semibold">{new Date(v.at).toLocaleString('en-AU')}</span>
              <span className="text-sm" style={{ color: 'var(--muted)' }}>{v.author} · {v.note}</span>
              <button type="button" className={btn} style={{ borderColor: 'var(--border)' }}
                onClick={() => setDraft((d) => ({ ...v.bundle, versions: d.versions }))}>Restore into editor</button>
            </div>
          ))}
        </div>
      )}

      <Dialogue open={confirmReset} title="Reset custom code to defaults?" dirty={false}
        onClose={() => setConfirmReset(false)}
        footer={(
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" className={btn} style={{ borderColor: 'var(--border)' }}
              onClick={() => setConfirmReset(false)}>Cancel</button>
            <button type="button" className="px-4 py-2 rounded-xl text-sm font-black text-white" style={{ background: '#b91c1c' }}
              onClick={() => {
                setDraft((d) => ({ ...emptyCustomCode(), versions: d.versions }))
                setConfirmReset(false)
                ctx.toast('success', `Editor reset to defaults for ${ctx.orgName} — press Save & apply to make it live. Version history kept.`)
              }}>Reset to defaults</button>
          </div>
        )}>
        <p className="text-sm">
          Reset <strong>all</strong> custom code for <strong>{ctx.orgName}</strong> to defaults?
          CSS, banner, footer, JS, config and custom pages clear in the editor;
          nothing changes live until you press Save &amp; apply. Version history is kept,
          and other organisations are untouched.
        </p>
      </Dialogue>
    </div>
  )
}
