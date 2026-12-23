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

/** Validate App Config JSON. Unknown keys / wrong types are rejected with
 *  clear errors; the shell always falls back to defaults, never crashes. */
export function parseConfig(json: string): { config: AppConfig; errors: string[] } {
  const config = defaultConfig()
  const errors: string[] = []
  let raw: unknown
  try { raw = JSON.parse(json || '{}') } catch (e) {
    return { config, errors: [`Invalid JSON: ${e instanceof Error ? e.message : String(e)}`] }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { config, errors: ['Config must be a JSON object.'] }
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
  return { config, errors }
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

/** Sandboxed document for custom JS / custom pages. The bridge exposes only
 *  window.FORGE = { orgName, sector, role, theme, navigate(pageId), toast(msg) }. */
export function buildSandboxSrcdoc(opts: {
  html: string; css: string; js: string
  orgName: string; sector: string; role: string; theme: string
}): string {
  const bridge = `
    window.FORGE = {
      orgName: ${JSON.stringify(opts.orgName)}, sector: ${JSON.stringify(opts.sector)},
      role: ${JSON.stringify(opts.role)}, theme: ${JSON.stringify(opts.theme)},
      navigate: function(pageId){ parent.postMessage({type:'fs-custom-navigate', pageId:String(pageId)}, '*'); },
      toast: function(message){ parent.postMessage({type:'fs-custom-toast', message:String(message)}, '*'); }
    };`
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{font-family:system-ui,sans-serif;margin:16px;color:#0f172a} ${opts.css}</style>
</head><body>${opts.html}
<script>${bridge}<\/script>
<script>${opts.js}<\/script>
</body></html>`
}

export const CODE_TEMPLATES: { id: string; label: string; tab: 'css' | 'htmlBanner' | 'js' | 'configJson' | 'page'; code: string }[] = [
  { id: 'rebrand', label: 'Rebrand colours', tab: 'css', code: `/* Rebrand: change the accent colour app-wide for this organisation */\n:root { --accent: #0e7490; }\n.btn-primary { background: #0e7490 !important; }` },
  { id: 'big-text', label: 'Bigger text', tab: 'css', code: `/* Accessibility: larger base text for this organisation */\nhtml { font-size: 18px; }\n.sidebar, nav { font-size: 1.05rem; }` },
  { id: 'hide-group', label: 'Hide a nav group', tab: 'configJson', code: `{\n  "hidePages": ["DevAPIExplorer", "DevEventSimulator"],\n  "navLabels": { "Participants": "People We Support" }\n}` },
  { id: 'print', label: 'Print tweaks', tab: 'css', code: `@media print {\n  .sidebar, header, nav { display: none !important; }\n  body { font-size: 11pt; }\n}` },
  { id: 'announcement', label: 'Announcement bar', tab: 'htmlBanner', code: `<div style="background:#fef3c7;color:#92400e;padding:10px 16px;border-radius:12px;font-weight:700">Team meeting Friday 2pm — bring your roster questions.</div>` },
  { id: 'widget', label: 'Custom dashboard widget (JS)', tab: 'js', code: `// Runs sandboxed. window.FORGE has orgName, sector, role, theme,\n// navigate(pageId) and toast(message). No access to app data/session.\ndocument.body.innerHTML = '<h2>' + FORGE.orgName + '</h2>' +\n  '<p>Sector: ' + FORGE.sector + ' · Your role: ' + FORGE.role + '</p>' +\n  '<button onclick="FORGE.navigate(\\'Rostering\\')">Open Rostering</button>';` },
  { id: 'terminology', label: 'Terminology rename', tab: 'configJson', code: `{\n  "terminology": { "Participant": "Client", "Shift": "Support visit" },\n  "announcement": { "on": true, "text": "Welcome to our new ForgeSync workspace." }\n}` },
  { id: 'page-starter', label: 'Custom page starter', tab: 'page', code: `<h1>Our page</h1><p>Edit this HTML, add CSS/JS, choose who sees it in the nav.</p>` },
]
