// Code Studio — per-organisation custom code, stored in
// organisation_settings.settings.customCode (merged on save, never clobbering
// profile/customisation keys). Code belongs to ONE organisation and is only
// applied while that organisation is selected.
//
// Safety model:
// - Custom CSS is injected into <style id="fs-custom-css"> for that org only.
// - Custom HTML slots are sanitised: no <script>, no event handlers, no
//   javascript: URLs. JavaScript belongs in the JS tab / custom pages.
// - Custom JS and custom pages run ONLY in a sandboxed iframe
//   (sandbox="allow-scripts", no allow-same-origin): no access to the app's
//   auth session, localStorage, cookies or DOM. A small postMessage bridge
//   provides org name/sector/role/theme and navigate/toast actions.
// - There is deliberately NO trusted main-thread JS in this pass. That is a
//   follow-up decision for the platform owner, documented in
//   docs/TENANT-ISOLATION-AND-ORG-DETAILS-2026-12-23.md.
// - Escape hatch: append ?safe-mode=1 to the URL to disable ALL custom code.

export interface CustomPage {
  id: string
  title: string
  group: string
  icon: string
  roles: string[]
  html: string
  css: string
  js: string
  enabled: boolean
}

export interface CodeVersion {
  at: string
  author: string
  note: string
  bundle: Omit<CustomCodeBundle, 'versions'>
}

export interface CustomCodeBundle {
  css: string
  htmlBanner: string
  htmlFooter: string
  js: string
  configJson: string
  customPages: CustomPage[]
  versions: CodeVersion[]
}

export const emptyCustomCode = (): CustomCodeBundle => ({
  css: '', htmlBanner: '', htmlFooter: '', js: '',
  configJson: JSON.stringify(defaultConfig(), null, 2),
  customPages: [], versions: [],
})

export function customCodeFromSettings(settings: unknown): CustomCodeBundle {
  const base = emptyCustomCode()
  if (!settings || typeof settings !== 'object') return base
  const raw = (settings as Record<string, unknown>).customCode
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  return {
    css: str(r.css), htmlBanner: str(r.htmlBanner), htmlFooter: str(r.htmlFooter),
    js: str(r.js), configJson: str(r.configJson) || base.configJson,
    customPages: Array.isArray(r.customPages)
      ? (r.customPages as CustomPage[]).filter((p) => p && typeof p.id === 'string' && typeof p.title === 'string')
      : [],
    versions: Array.isArray(r.versions) ? (r.versions as CodeVersion[]).slice(0, 10) : [],
  }
}

export interface AppConfig {
  maintenance: { on: boolean; text: string }
  announcement: { on: boolean; text: string }
  featureFlags: Record<string, boolean>
  modules: Record<string, boolean>
  terminology: Record<string, string>
  navLabels: Record<string, string>
  hidePages: string[]
  dashboardWidgets: string[]
  landingPageByRole: Record<string, string>
}

export const defaultConfig = (): AppConfig => ({
  maintenance: { on: false, text: '' },
  announcement: { on: false, text: '' },
  featureFlags: {}, modules: {}, terminology: {}, navLabels: {},
  hidePages: [], dashboardWidgets: [], landingPageByRole: {},
})

const CONFIG_KEYS = new Set(Object.keys(defaultConfig()))

/** Feature flags the shell actually honours (default ON; set false to hide).
 *  Unknown flag keys are reported as warnings, never silently pretended. */
export const FEATURE_FLAGS: { key: string; label: string; effect: string }[] = [
  { key: 'aiAssistant', label: 'Forge AI', effect: 'Hides the Forge AI nav group and pages' },
  { key: 'layoutBuilder', label: 'Layout Builder', effect: 'Hides “Customise layout” buttons' },
  { key: 'customPages', label: 'Custom Pages', effect: 'Hides custom pages from nav and blocks opening them' },
  { key: 'customJsPanel', label: 'Custom JS panel', effect: 'Hides the sandboxed Custom JS panel on Home' },
  { key: 'announcements', label: 'Announcements', effect: 'Hides the config announcement bar and Announcements pages' },
]
export const featureOn = (config: AppConfig, key: string): boolean =>
  config.featureFlags[key] !== false

/** Modules = nav groups. modules: { "Money & Funding": false } hides that
 *  whole group for this organisation (Code Studio + Organisation
 *  Management always stay reachable so you can undo it). */
export const MODULE_KEYS = [
  'Home', 'Today', 'People', 'Operations', 'Safety & Compliance',
  'Money & Funding', 'Learning & Training', 'Communication & Documents',
  'Forge AI', 'Administration', 'Developer Tools',
]

/** Terminology rename applied to nav labels, breadcrumbs and page titles:
 *  { "Participant": "Client" } turns Participants into Clients. */
export function applyTerminology(label: string, terminology: Record<string, string>): string {
  let out = label
  for (const [term, replacement] of Object.entries(terminology)) {
    if (!term.trim() || !replacement.trim()) continue
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`\\b${esc}(s)?\\b`, 'gi'), (_m, plural: string | undefined) => {
      if (!plural) return replacement
      return /s$/i.test(replacement) ? replacement : `${replacement}s`
    })
  }
  return out
}

/** Validate App Config JSON. Unknown keys / wrong types are rejected with
 *  clear errors; the shell always falls back to defaults, never crashes. */
export function parseConfig(json: string): { config: AppConfig; errors: string[]; warnings: string[] } {
  const config = defaultConfig()
  const errors: string[] = []
  const warnings: string[] = []
  let raw: unknown
  try { raw = JSON.parse(json || '{}') } catch (e) {
    return { config, errors: [`Invalid JSON: ${e instanceof Error ? e.message : String(e)}`], warnings }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { config, errors: ['Config must be a JSON object.'], warnings }
  }
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!CONFIG_KEYS.has(key)) { errors.push(`Unknown key "${key}" — allowed: ${[...CONFIG_KEYS].join(', ')}`); continue }
    if (key === 'maintenance' || key === 'announcement') {
      const v = value as Record<string, unknown>
      if (!v || typeof v !== 'object' || typeof v.on !== 'boolean' || typeof v.text !== 'string') {
        errors.push(`"${key}" must be { "on": true/false, "text": "..." }`); continue
      }
      config[key] = { on: v.on, text: v.text }
    } else if (key === 'hidePages' || key === 'dashboardWidgets') {
      if (!Array.isArray(value) || value.some((x) => typeof x !== 'string')) {
        errors.push(`"${key}" must be an array of page-id strings`); continue
      }
      config[key] = value as string[]
    } else {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`"${key}" must be an object`); continue
      }
      const entries = Object.entries(value as Record<string, unknown>)
      const boolMap = key === 'featureFlags' || key === 'modules'
      if (entries.some(([, v]) => boolMap ? typeof v !== 'boolean' : typeof v !== 'string')) {
        errors.push(`"${key}" values must be ${boolMap ? 'true/false' : 'strings'}`); continue
      }
      ;(config as unknown as Record<string, unknown>)[key] = Object.fromEntries(entries)
    }
  }
  for (const key of Object.keys(config.featureFlags)) {
    if (!FEATURE_FLAGS.some((f) => f.key === key)) {
      warnings.push(`Unknown feature flag "${key}" — it does nothing. Known flags: ${FEATURE_FLAGS.map((f) => f.key).join(', ')}`)
    }
  }
  for (const key of Object.keys(config.modules)) {
    if (!MODULE_KEYS.includes(key)) {
      warnings.push(`Unknown module "${key}" — it does nothing. Modules are nav groups: ${MODULE_KEYS.join(', ')}`)
    }
  }
  return { config, errors, warnings }
}

/** Strip script/event-handler injection from HTML slots. */
export function sanitiseHtml(html: string): string {
  return html
    .replace(/<\s*(script|iframe|object|embed|form|link|meta|base)[\s\S]*?(?:<\/\s*\1\s*>|\/>|>)/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1="#"')
    .replace(/style\s*=\s*("|')[^"']*expression\([^"']*\1/gi, '')
}

export const isSafeMode = (): boolean => {
  try { return new URLSearchParams(window.location.search).get('safe-mode') === '1' }
  catch { return false }
}

/** Inject/remove the selected organisation's custom CSS. */
export function applyCustomCss(css: string, enabled: boolean) {
  const id = 'fs-custom-css'
  let el = document.getElementById(id) as HTMLStyleElement | null
  if (!enabled || !css.trim()) { el?.remove(); return }
  if (!el) {
    el = document.createElement('style')
    el.id = id
    document.head.appendChild(el)
  }
  el.textContent = css
}

/** Dedicated sandbox page for custom JS / custom pages / custom widgets.
 *  Served by public/_worker.js with its own CSP (inline script/eval allowed
 *  there only) and embedded via SandboxFrame with sandbox="allow-scripts"
 *  (opaque origin). Code is delivered by postMessage — srcDoc cannot be
 *  used because the app CSP (script-src 'self') is inherited by srcdoc
 *  documents and blocks their inline scripts (blank JS panel, 2026-12-23).
 *  The bridge exposes only window.FORGE = { orgName, sector, role, theme,
 *  navigate(pageId) -> fs-custom-navigate, toast(msg) -> fs-custom-toast },
 *  and errors come back as fs-custom-error. */
export const SANDBOX_URL = '/sandbox.html?v=3'

/** Deep-merge a config template into the current App Config JSON.
 *  Template keys win, nested objects merge, arrays union without dupes.
 *  Invalid current JSON is replaced by the template (never appended —
 *  appending produced "Unexpected non-whitespace character after JSON"). */
export function mergeConfigTemplate(current: string, template: string): string {
  let tpl: unknown
  try { tpl = JSON.parse(template) } catch { return template }
  let cur: unknown
  try { cur = JSON.parse(current || '{}') } catch { return JSON.stringify(tpl, null, 2) }
  const merge = (a: unknown, b: unknown): unknown => {
    if (Array.isArray(a) && Array.isArray(b)) return [...new Set([...a, ...b])]
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      const out: Record<string, unknown> = { ...(a as Record<string, unknown>) }
      for (const [k, v] of Object.entries(b as Record<string, unknown>)) out[k] = merge(out[k], v)
      return out
    }
    return b
  }
  return JSON.stringify(merge(cur, tpl), null, 2)
}

/** Insert a template into an editor tab without duplicating it.
 *  configJson merges keys; other tabs append once — inserting the same
 *  template again is a no-op reported via `inserted: false`. */
export function insertTemplateCode(
  current: string, template: string, tab: string,
): { code: string; inserted: boolean } {
  if (tab === 'configJson') {
    const code = mergeConfigTemplate(current, template)
    return { code, inserted: code !== current }
  }
  if (current.includes(template.trim())) return { code: current, inserted: false }
  return { code: current.trim() ? `${current}\n\n${template}` : template, inserted: true }
}

/** Stable shell hooks custom CSS can target (asserted in smoke-isolation):
 *  .fs-sidebar, .fs-header, .fs-main, .fs-bottom-nav, .btn-primary,
 *  .btn-ghost, .card, .nav-item, :root --primary / --cyan. */
export const CODE_TEMPLATES: { id: string; label: string; tab: 'css' | 'htmlBanner' | 'htmlFooter' | 'js' | 'configJson' | 'page'; code: string }[] = [
  { id: 'test-css', label: '▶ Test change: purple buttons', tab: 'css', code: `/* TEST: primary buttons go purple + sidebar gets a gold outline.\n   Save, then look at any page. Delete this and Save to undo. */\n.btn-primary { background: #7c3aed !important; }\n.fs-sidebar { outline: 4px solid #f59e0b; outline-offset: -4px; }` },
  { id: 'rebrand', label: 'Rebrand colours', tab: 'css', code: `/* Rebrand: change the main colour app-wide for this organisation */\n:root { --primary: #0e7490; --cyan: #155e75; }\n.btn-primary { background: #0e7490 !important; }` },
  { id: 'big-text', label: 'Bigger text', tab: 'css', code: `/* Accessibility: larger base text for this organisation */\nhtml { font-size: 18px; }\n.fs-sidebar, .fs-main { font-size: 1.05rem; }` },
  { id: 'hide-group', label: 'Hide pages + rename nav', tab: 'configJson', code: `{\n  "hidePages": ["DevAPIExplorer", "DevEventSimulator"],\n  "modules": { "Developer Tools": true },\n  "navLabels": { "Participants": "People We Support" }\n}` },
  { id: 'print', label: 'Print tweaks', tab: 'css', code: `@media print {\n  .fs-sidebar, .fs-header, .fs-bottom-nav { display: none !important; }\n  body { font-size: 11pt; }\n}` },
  { id: 'test-banner', label: '▶ Test change: banner', tab: 'htmlBanner', code: `<div style="background:#7c3aed;color:#fff;padding:12px 16px;border-radius:12px;font-weight:800">TEST BANNER — Code Studio works. Delete this and Save to remove.</div>` },
  { id: 'announcement', label: 'Announcement bar', tab: 'htmlBanner', code: `<div style="background:#fef3c7;color:#92400e;padding:10px 16px;border-radius:12px;font-weight:700">Team meeting Friday 2pm — bring your roster questions.</div>` },
  { id: 'test-footer', label: '▶ Test change: footer', tab: 'htmlFooter', code: `<div style="text-align:center;font-weight:800;color:#7c3aed;padding:8px">TEST FOOTER — Code Studio works.</div>` },
  { id: 'test-js', label: '▶ Test change: JS panel', tab: 'js', code: `// TEST: appears in the Custom JS panel on Home after Save.\ndocument.body.innerHTML = '<h2 style="color:#7c3aed">Custom JS works in ' + FORGE.orgName + '</h2>' +\n  '<p>Role: ' + FORGE.role + ' · Sector: ' + FORGE.sector + '</p>' +\n  '<button onclick="FORGE.toast(\\'Hello from sandboxed JS\\')">Test toast</button> ' +\n  '<button onclick="FORGE.navigate(\\'Participants\\')">Open Participants</button>';` },
  { id: 'widget', label: 'Custom dashboard widget (JS)', tab: 'js', code: `// Runs sandboxed on Home + as a Layout Builder widget.\n// window.FORGE: orgName, sector, role, theme, navigate(pageId), toast(msg).\ndocument.body.innerHTML = '<h2>' + FORGE.orgName + '</h2>' +\n  '<p>Sector: ' + FORGE.sector + ' · Your role: ' + FORGE.role + '</p>' +\n  '<button onclick="FORGE.navigate(\\'Rostering\\')">Open Rostering</button>';` },
  { id: 'test-config', label: '▶ Test change: announcement + rename', tab: 'configJson', code: `{\n  "announcement": { "on": true, "text": "TEST: config announcement — Code Studio works." },\n  "terminology": { "Participant": "Client" },\n  "hidePages": ["DevEventSimulator"]\n}` },
  { id: 'terminology', label: 'Terminology rename', tab: 'configJson', code: `{\n  "terminology": { "Participant": "Client", "Shift": "Support visit" },\n  "announcement": { "on": true, "text": "Welcome to our new ForgeSync workspace." }\n}` },
  { id: 'page-starter', label: 'Custom page starter', tab: 'page', code: `<h1>Our page</h1><p>Edit this HTML, add CSS/JS, choose who sees it in the nav.</p>` },
]
