// ForgeSync appearance — per-organisation colours, nav-group symbols and
// logo, stored in organisation_settings.settings.appearance (merged on
// save, never clobbering profile/customCode/layout/customisation keys).
// Appearance belongs to ONE organisation and is applied only while that
// organisation is selected; org switch / sign-out / ?safe-mode=1 removes it.
//
// A personal colour override (device-local, per user + organisation) may
// sit on top of the organisation colours for that user only — it never
// changes what anyone else sees.

export type LogoShape = 'rounded' | 'square' | 'circle'
export type Density = 'compact' | 'comfortable' | 'spacious'
/** How the sidebar / header surface is painted. */
export type SurfaceStyle = 'gradient' | 'solid' | 'light'
export type ButtonStyle = 'rounded' | 'pill' | 'square'

/** Font choices are system stacks only — no web-font download, works
 *  offline and on locked-down work phones. Stored value is the id. */
export interface FontStack { id: string; label: string; stack: string }
export const FONT_STACKS: FontStack[] = [
  { id: 'system', label: 'System (device default)', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  { id: 'humanist', label: 'Humanist (Verdana / Tahoma)', stack: 'Verdana, Tahoma, "Segoe UI", system-ui, sans-serif' },
  { id: 'geometric', label: 'Geometric (Futura / Century Gothic)', stack: 'Futura, "Century Gothic", "Trebuchet MS", system-ui, sans-serif' },
  { id: 'rounded', label: 'Rounded (SF Rounded / Nunito fallback)', stack: 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", system-ui, sans-serif' },
  { id: 'serif', label: 'Serif (Georgia)', stack: 'Georgia, "Times New Roman", Times, serif' },
  { id: 'mono', label: 'Monospace (SF Mono / Consolas)', stack: 'ui-monospace, "SF Mono", Consolas, "Liberation Mono", monospace' },
]
export const fontStackFor = (id: string): string =>
  FONT_STACKS.find((f) => f.id === id)?.stack ?? FONT_STACKS[0].stack

/** Roles that can carry their own accent colour. Keys match the app's
 *  role ids; unknown keys in stored data are kept only if well-formed. */
export const ROLE_ACCENT_ROLES: { id: string; label: string }[] = [
  { id: 'owner', label: 'Owner' },
  { id: 'org_admin', label: 'Org Admin' },
  { id: 'coordinator', label: 'Coordinator' },
  { id: 'support_worker', label: 'Support Worker' },
  { id: 'participant', label: 'Participant' },
  { id: 'family', label: 'Family' },
  { id: 'developer', label: 'Developer' },
]

export interface Wordmark {
  /** '' = use the organisation name */
  text: string
  /** FONT_STACKS id */
  font: string
  /** hex colour, '' = inherit surrounding text colour */
  colour: string
  show: boolean
}

/** A named, reusable colour + style scheme saved inside this
 *  organisation's appearance. Applying one never touches the logo,
 *  group symbols or the saved-schemes library itself. */
export interface SavedScheme {
  id: string
  name: string
  sidebarFrom: string
  sidebarTo: string
  headerFrom: string
  headerTo: string
  accent: string
  fontFamily: string
  fontScale: number
  density: Density
  cornerRadius: number
  sidebarStyle: SurfaceStyle
  headerStyle: SurfaceStyle
  buttonStyle: ButtonStyle
  roleAccents: Record<string, string>
}

export interface OrgAppearance {
  preset: string
  sidebarFrom: string
  sidebarTo: string
  headerFrom: string
  headerTo: string
  accent: string
  /** group name -> lucide icon name, or "emoji:🔥" for a symbol */
  groupIcons: Record<string, string>
  logoUrl: string
  /** 'storage' = org-branding bucket, 'data' = compressed data URL in
   *  settings (fallback), '' = no logo */
  logoSource: 'storage' | 'data' | ''
  logoShape: LogoShape
  logoSize: number // px in sidebar/header, 32–64
  logoBg: string // background behind logo, '' = transparent/white-18
  logoPadding: number // px, 0–12
  // ── Personalisation (all optional in stored data; defaults below keep
  //    pre-existing organisations looking exactly as before) ──
  /** Saved custom schemes for this organisation (max 24). */
  savedSchemes: SavedScheme[]
  /** FONT_STACKS id */
  fontFamily: string
  /** 0.85–1.3 multiplier on the base font size */
  fontScale: number
  density: Density
  /** card corner radius, px 0–28 */
  cornerRadius: number
  sidebarStyle: SurfaceStyle
  headerStyle: SurfaceStyle
  buttonStyle: ButtonStyle
  /** role id -> hex accent override for people in that role */
  roleAccents: Record<string, string>
  /** Preset id (or saved-scheme id) whose colours apply in dark mode.
   *  '' = keep the same colours in dark mode. */
  darkPresetId: string
  /** Logo variant for dark surfaces, '' = use logoUrl everywhere */
  logoUrlDark: string
  /** Use the organisation logo as the browser-tab favicon */
  faviconFromLogo: boolean
  wordmark: Wordmark
}

export const defaultAppearance = (): OrgAppearance => ({
  preset: 'forge-blue',
  sidebarFrom: '#1e3a8a', sidebarTo: '#0891b2',
  headerFrom: '#1d4ed8', headerTo: '#06b6d4',
  accent: '#22d3ee',
  groupIcons: {},
  logoUrl: '', logoSource: '', logoShape: 'rounded',
  logoSize: 44, logoBg: '', logoPadding: 4,
  savedSchemes: [],
  fontFamily: 'system', fontScale: 1, density: 'comfortable',
  cornerRadius: 20, sidebarStyle: 'gradient', headerStyle: 'gradient',
  buttonStyle: 'rounded', roleAccents: {}, darkPresetId: '',
  logoUrlDark: '', faviconFromLogo: false,
  wordmark: { text: '', font: 'system', colour: '', show: false },
})

export interface AppearancePreset {
  id: string; label: string
  sidebarFrom: string; sidebarTo: string
  headerFrom: string; headerTo: string; accent: string
  /** True for schemes designed as the dark-mode pairing. */
  dark?: boolean
}

export const APPEARANCE_PRESETS: AppearancePreset[] = [
  { id: 'forge-blue', label: 'Forge blue (default)', sidebarFrom: '#1e3a8a', sidebarTo: '#0891b2', headerFrom: '#1d4ed8', headerTo: '#06b6d4', accent: '#22d3ee' },
  { id: 'teal', label: 'Teal lagoon', sidebarFrom: '#134e4a', sidebarTo: '#0d9488', headerFrom: '#0f766e', headerTo: '#2dd4bf', accent: '#5eead4' },
  { id: 'purple', label: 'Purple care', sidebarFrom: '#4c1d95', sidebarTo: '#9333ea', headerFrom: '#7c3aed', headerTo: '#ec4899', accent: '#e879f9' },
  { id: 'charcoal', label: 'Charcoal', sidebarFrom: '#111827', sidebarTo: '#374151', headerFrom: '#1f2937', headerTo: '#4b5563', accent: '#f59e0b' },
  { id: 'forest', label: 'Forest', sidebarFrom: '#14532d', sidebarTo: '#15803d', headerFrom: '#166534', headerTo: '#65a30d', accent: '#a3e635' },
  { id: 'burgundy', label: 'Burgundy', sidebarFrom: '#4c0519', sidebarTo: '#9f1239', headerFrom: '#881337', headerTo: '#e11d48', accent: '#fda4af' },
  { id: 'sunset', label: 'Sunset', sidebarFrom: '#7c2d12', sidebarTo: '#ea580c', headerFrom: '#c2410c', headerTo: '#f59e0b', accent: '#fde68a' },
  { id: 'light', label: 'Light & clean', sidebarFrom: '#e0f2fe', sidebarTo: '#bae6fd', headerFrom: '#38bdf8', headerTo: '#818cf8', accent: '#2563eb' },
  { id: 'indigo', label: 'Indigo night shift', sidebarFrom: '#312e81', sidebarTo: '#4f46e5', headerFrom: '#4338ca', headerTo: '#7c3aed', accent: '#a5b4fc' },
  { id: 'rose', label: 'Rose', sidebarFrom: '#881337', sidebarTo: '#e11d48', headerFrom: '#be123c', headerTo: '#fb7185', accent: '#fecdd3' },
  { id: 'honey', label: 'Honey amber', sidebarFrom: '#78350f', sidebarTo: '#b45309', headerFrom: '#92400e', headerTo: '#f59e0b', accent: '#fde68a' },
  { id: 'mint-light', label: 'Mint light', sidebarFrom: '#d1fae5', sidebarTo: '#a7f3d0', headerFrom: '#10b981', headerTo: '#34d399', accent: '#047857' },
  { id: 'sand-light', label: 'Warm sand light', sidebarFrom: '#fef3c7', sidebarTo: '#fde68a', headerFrom: '#d97706', headerTo: '#f59e0b', accent: '#92400e' },
  { id: 'midnight', label: 'Midnight (dark)', sidebarFrom: '#020617', sidebarTo: '#0f172a', headerFrom: '#0f172a', headerTo: '#1e3a8a', accent: '#38bdf8', dark: true },
  { id: 'ocean-dark', label: 'Deep ocean (dark)', sidebarFrom: '#042f2e', sidebarTo: '#134e4a', headerFrom: '#0f766e', headerTo: '#155e75', accent: '#2dd4bf', dark: true },
  { id: 'plum-dark', label: 'Plum (dark)', sidebarFrom: '#2e1065', sidebarTo: '#4c1d95', headerFrom: '#5b21b6', headerTo: '#86198f', accent: '#e879f9', dark: true },
  { id: 'slate-dark', label: 'Slate (dark)', sidebarFrom: '#0f172a', sidebarTo: '#1e293b', headerFrom: '#1e293b', headerTo: '#334155', accent: '#facc15', dark: true },
  { id: 'ember-dark', label: 'Ember (dark)', sidebarFrom: '#1c0a00', sidebarTo: '#431407', headerFrom: '#7c2d12', headerTo: '#9a3412', accent: '#fb923c', dark: true },
]

const HEX = /^#[0-9a-fA-F]{6}$/
export const isHexColour = (v: string) => HEX.test(v.trim())

const clampNum = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback
const hexOr = (v: unknown, fallback: string) =>
  typeof v === 'string' && isHexColour(v) ? v : fallback
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? v as T : fallback
const fontIdOr = (v: unknown, fallback: string) =>
  typeof v === 'string' && FONT_STACKS.some((f) => f.id === v) ? v : fallback
const imageUrlOr = (v: unknown) =>
  typeof v === 'string' && /^(https:\/\/|data:image\/)/.test(v) ? v : ''

/** role id -> hex accent; malformed keys/values dropped, capped. */
function parseRoleAccents(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  return Object.fromEntries(Object.entries(v as Record<string, unknown>)
    .filter(([k, val]) => /^[a-z0-9_-]{1,40}$/.test(k)
      && typeof val === 'string' && isHexColour(val))
    .slice(0, 16)) as Record<string, string>
}

export const MAX_SAVED_SCHEMES = 24

export const newSchemeId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `scheme-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

/** Parse one saved scheme from stored/imported data. Returns null when
 *  the colours are missing or invalid — a scheme is never half-applied. */
export function parseSavedScheme(v: unknown): SavedScheme | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const r = v as Record<string, unknown>
  const base = defaultAppearance()
  const colours = ['sidebarFrom', 'sidebarTo', 'headerFrom', 'headerTo', 'accent'] as const
  if (!colours.every((k) => typeof r[k] === 'string' && isHexColour(r[k] as string))) return null
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 60) : ''
  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 80) : newSchemeId(),
    name: name || 'Untitled scheme',
    sidebarFrom: r.sidebarFrom as string, sidebarTo: r.sidebarTo as string,
    headerFrom: r.headerFrom as string, headerTo: r.headerTo as string,
    accent: r.accent as string,
    fontFamily: fontIdOr(r.fontFamily, base.fontFamily),
    fontScale: clampNum(r.fontScale, 0.85, 1.3, base.fontScale),
    density: oneOf(r.density, ['compact', 'comfortable', 'spacious'] as const, base.density),
    cornerRadius: clampNum(r.cornerRadius, 0, 28, base.cornerRadius),
    sidebarStyle: oneOf(r.sidebarStyle, ['gradient', 'solid', 'light'] as const, base.sidebarStyle),
    headerStyle: oneOf(r.headerStyle, ['gradient', 'solid', 'light'] as const, base.headerStyle),
    buttonStyle: oneOf(r.buttonStyle, ['rounded', 'pill', 'square'] as const, base.buttonStyle),
    roleAccents: parseRoleAccents(r.roleAccents),
  }
}

function parseSavedSchemes(v: unknown): SavedScheme[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const out: SavedScheme[] = []
  for (const item of v) {
    const scheme = parseSavedScheme(item)
    if (!scheme || seen.has(scheme.id)) continue
    seen.add(scheme.id); out.push(scheme)
    if (out.length >= MAX_SAVED_SCHEMES) break
  }
  return out
}

/** Snapshot the current draft's colours + style as a named scheme. */
export function schemeFromAppearance(name: string, a: OrgAppearance): SavedScheme {
  return {
    id: newSchemeId(),
    name: name.trim().slice(0, 60) || 'Untitled scheme',
    sidebarFrom: a.sidebarFrom, sidebarTo: a.sidebarTo,
    headerFrom: a.headerFrom, headerTo: a.headerTo, accent: a.accent,
    fontFamily: a.fontFamily, fontScale: a.fontScale, density: a.density,
    cornerRadius: a.cornerRadius, sidebarStyle: a.sidebarStyle,
    headerStyle: a.headerStyle, buttonStyle: a.buttonStyle,
    roleAccents: { ...a.roleAccents },
  }
}

/** Apply a saved scheme onto an appearance, keeping logo, symbols,
 *  wordmark, dark pairing and the scheme library itself. */
export function applySavedScheme(a: OrgAppearance, s: SavedScheme): OrgAppearance {
  return {
    ...a, preset: `scheme:${s.id}`,
    sidebarFrom: s.sidebarFrom, sidebarTo: s.sidebarTo,
    headerFrom: s.headerFrom, headerTo: s.headerTo, accent: s.accent,
    fontFamily: s.fontFamily, fontScale: s.fontScale, density: s.density,
    cornerRadius: s.cornerRadius, sidebarStyle: s.sidebarStyle,
    headerStyle: s.headerStyle, buttonStyle: s.buttonStyle,
    roleAccents: { ...s.roleAccents },
  }
}

/** Validate an imported scheme file: a single scheme, { scheme },
 *  { schemes: [...] }, { forgesyncScheme: 1, scheme } or a bare array.
 *  Throws with a plain-English reason; never returns partial junk. */
export function parseSchemeImport(data: unknown): SavedScheme[] {
  if (!data || typeof data !== 'object') {
    throw new Error('That file is not a ForgeSync scheme export.')
  }
  const r = data as Record<string, unknown>
  const list: unknown[] = Array.isArray(data) ? data
    : Array.isArray(r.schemes) ? r.schemes
    : r.scheme ? [r.scheme]
    : [data]
  if (!list.length) throw new Error('That file contains no schemes.')
  if (list.length > MAX_SAVED_SCHEMES) {
    throw new Error(`That file has ${list.length} schemes — the limit is ${MAX_SAVED_SCHEMES} per organisation.`)
  }
  const schemes = list.map(parseSavedScheme)
  if (schemes.some((s) => s === null)) {
    throw new Error('One or more schemes in that file have missing or invalid colours (hex like #2563eb). Nothing was imported.')
  }
  return schemes as SavedScheme[]
}

function parseWordmark(v: unknown, base: Wordmark): Wordmark {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...base }
  const r = v as Record<string, unknown>
  return {
    text: typeof r.text === 'string' ? r.text.slice(0, 80) : base.text,
    font: fontIdOr(r.font, base.font),
    colour: typeof r.colour === 'string' && (r.colour === '' || isHexColour(r.colour))
      ? r.colour : base.colour,
    show: typeof r.show === 'boolean' ? r.show : base.show,
  }
}

/** Extract appearance from an organisation_settings.settings object.
 *  Every field is validated/clamped; anything missing or malformed
 *  falls back to the backward-compatible default. */
export function appearanceFromSettings(settings: unknown): OrgAppearance {
  const base = defaultAppearance()
  if (!settings || typeof settings !== 'object') return base
  const raw = (settings as Record<string, unknown>).appearance
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  return {
    preset: typeof r.preset === 'string' ? r.preset.slice(0, 100) : base.preset,
    sidebarFrom: hexOr(r.sidebarFrom, base.sidebarFrom),
    sidebarTo: hexOr(r.sidebarTo, base.sidebarTo),
    headerFrom: hexOr(r.headerFrom, base.headerFrom),
    headerTo: hexOr(r.headerTo, base.headerTo),
    accent: hexOr(r.accent, base.accent),
    groupIcons: (r.groupIcons && typeof r.groupIcons === 'object' && !Array.isArray(r.groupIcons))
      ? Object.fromEntries(Object.entries(r.groupIcons as Record<string, unknown>)
          .filter(([, v]) => typeof v === 'string' && (v as string).length <= 40)) as Record<string, string>
      : {},
    logoUrl: imageUrlOr(r.logoUrl),
    logoSource: r.logoSource === 'storage' || r.logoSource === 'data' ? r.logoSource : '',
    logoShape: oneOf(r.logoShape, ['rounded', 'square', 'circle'] as const, 'rounded'),
    logoSize: clampNum(r.logoSize, 32, 64, base.logoSize),
    logoBg: typeof r.logoBg === 'string' && (r.logoBg === '' || isHexColour(r.logoBg)) ? r.logoBg : '',
    logoPadding: clampNum(r.logoPadding, 0, 12, base.logoPadding),
    savedSchemes: parseSavedSchemes(r.savedSchemes),
    fontFamily: fontIdOr(r.fontFamily, base.fontFamily),
    fontScale: clampNum(r.fontScale, 0.85, 1.3, base.fontScale),
    density: oneOf(r.density, ['compact', 'comfortable', 'spacious'] as const, base.density),
    cornerRadius: clampNum(r.cornerRadius, 0, 28, base.cornerRadius),
    sidebarStyle: oneOf(r.sidebarStyle, ['gradient', 'solid', 'light'] as const, base.sidebarStyle),
    headerStyle: oneOf(r.headerStyle, ['gradient', 'solid', 'light'] as const, base.headerStyle),
    buttonStyle: oneOf(r.buttonStyle, ['rounded', 'pill', 'square'] as const, base.buttonStyle),
    roleAccents: parseRoleAccents(r.roleAccents),
    darkPresetId: typeof r.darkPresetId === 'string' ? r.darkPresetId.slice(0, 100) : '',
    logoUrlDark: imageUrlOr(r.logoUrlDark),
    faviconFromLogo: r.faviconFromLogo === true,
    wordmark: parseWordmark(r.wordmark, base.wordmark),
  }
}

// ── Contrast helpers (WCAG relative luminance) ──────────────────────────────
function luminance(hex: string): number {
  if (!isHexColour(hex)) return 0
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
/** Readable text colour on a background: near-white or near-black. */
export const textOn = (bg: string): string =>
  contrastRatio(bg, '#ffffff') >= contrastRatio(bg, '#0f172a') ? '#ffffff' : '#0f172a'
/** Worst contrast of white text across a two-stop gradient. */
export const gradientWhiteContrast = (from: string, to: string): number =>
  Math.min(contrastRatio(from, '#ffffff'), contrastRatio(to, '#ffffff'))

// ── Apply / remove ──────────────────────────────────────────────────────────
const VARS = [
  '--fs-sidebar-from', '--fs-sidebar-to', '--fs-header-from', '--fs-header-to',
  '--fs-accent', '--fs-accent-text', '--fs-sidebar-text', '--fs-header-text',
  '--fs-font-family', '--fs-font-scale', '--fs-density-pad', '--fs-radius',
  '--fs-button-radius', '--fs-role-accent', '--fs-role-accent-text',
  '--fs-wordmark-font', '--fs-wordmark-colour',
] as const
const DATA_ATTRS = [
  'data-fs-density', 'data-fs-sidebar', 'data-fs-header', 'data-fs-button',
] as const

/** Default ForgeSync favicon/logo, restored when no org logo favicon. */
export const DEFAULT_FAVICON =
  'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/698d38df04fe7972e8dde764/e16e90c46_Designer.png'

export const DENSITY_PAD: Record<Density, number> = {
  compact: 8, comfortable: 12, spacious: 16,
}
export const buttonRadiusFor = (a: OrgAppearance): string =>
  a.buttonStyle === 'pill' ? '999px'
    : a.buttonStyle === 'square' ? '4px'
    : `${Math.min(16, Math.max(6, Math.round(a.cornerRadius * 0.6)))}px`

/** The appearance actually in force: in dark mode the paired dark
 *  preset/saved scheme supplies the colours (and, for a saved scheme,
 *  its style fields); a role accent overrides the organisation accent
 *  for that role. Exported so previews render the same thing. */
export function effectiveAppearance(
  a: OrgAppearance, dark = false, role?: string,
): OrgAppearance {
  let eff = a
  if (dark && a.darkPresetId) {
    const preset = APPEARANCE_PRESETS.find((p) => p.id === a.darkPresetId)
    const scheme = a.savedSchemes.find((s) => s.id === a.darkPresetId)
    if (scheme) eff = applySavedScheme(a, scheme)
    else if (preset) {
      eff = {
        ...a,
        sidebarFrom: preset.sidebarFrom, sidebarTo: preset.sidebarTo,
        headerFrom: preset.headerFrom, headerTo: preset.headerTo,
        accent: preset.accent,
      }
    }
  }
  const roleAccent = role ? eff.roleAccents[role] : undefined
  if (roleAccent && isHexColour(roleAccent)) eff = { ...eff, accent: roleAccent }
  return eff
}

/** Blend two hex colours; t=0 gives a, t=1 gives b. */
export function mixHex(a: string, b: string, t: number): string {
  if (!isHexColour(a) || !isHexColour(b)) return a
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
  const mix = (i: number) =>
    Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t)
      .toString(16).padStart(2, '0')
  return `#${mix(1)}${mix(3)}${mix(5)}`
}

/** Gradient stops for a surface style: gradient as picked, solid uses
 *  the first colour only, light is a pale tint of the picked colours.
 *  Used by applyAppearance and the panel previews so they agree. */
export function surfaceStops(
  from: string, to: string, style: SurfaceStyle,
): [string, string] {
  if (style === 'solid') return [from, from]
  if (style === 'light') return [mixHex(from, '#ffffff', 0.88), mixHex(to, '#ffffff', 0.8)]
  return [from, to]
}

function setFavicon(href: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  if (link.getAttribute('href') !== href) link.href = href
  if (href.startsWith('data:image/png') || href.endsWith('.png')) link.type = 'image/png'
  else link.removeAttribute('type')
}

/** Apply the selected organisation's appearance as CSS variables.
 *  enabled=false (safe mode / sign-out / no org) removes every variable
 *  and data attribute and restores the default favicon, so the shell
 *  falls back to the default ForgeSync look. dark=true applies the
 *  paired dark scheme's colours; role applies that role's accent.
 *  Both extra parameters are optional — existing two-argument calls
 *  behave exactly as before. */
export function applyAppearance(
  a: OrgAppearance, enabled: boolean, dark = false, role?: string,
) {
  const root = document.documentElement
  if (!enabled) {
    VARS.forEach((v) => root.style.removeProperty(v))
    DATA_ATTRS.forEach((attr) => root.removeAttribute(attr))
    setFavicon(DEFAULT_FAVICON)
    return
  }
  const eff = effectiveAppearance(a, dark, role)
  const [sidebarFrom, sidebarTo] = surfaceStops(eff.sidebarFrom, eff.sidebarTo, eff.sidebarStyle)
  const [headerFrom, headerTo] = surfaceStops(eff.headerFrom, eff.headerTo, eff.headerStyle)
  root.style.setProperty('--fs-sidebar-from', sidebarFrom)
  root.style.setProperty('--fs-sidebar-to', sidebarTo)
  root.style.setProperty('--fs-header-from', headerFrom)
  root.style.setProperty('--fs-header-to', headerTo)
  root.style.setProperty('--fs-accent', eff.accent)
  root.style.setProperty('--fs-accent-text', textOn(eff.accent))
  root.style.setProperty('--fs-role-accent', eff.accent)
  root.style.setProperty('--fs-role-accent-text', textOn(eff.accent))
  // Auto light/dark text: pick whichever reads better on the darker stop.
  root.style.setProperty('--fs-sidebar-text',
    textOn(luminance(sidebarFrom) < luminance(sidebarTo) ? sidebarTo : sidebarFrom))
  root.style.setProperty('--fs-header-text',
    textOn(luminance(headerFrom) < luminance(headerTo) ? headerTo : headerFrom))
  root.style.setProperty('--fs-font-family', fontStackFor(eff.fontFamily))
  root.style.setProperty('--fs-font-scale', String(eff.fontScale))
  root.style.setProperty('--fs-density-pad', `${DENSITY_PAD[eff.density]}px`)
  root.style.setProperty('--fs-radius', `${eff.cornerRadius}px`)
  root.style.setProperty('--fs-button-radius', buttonRadiusFor(eff))
  root.style.setProperty('--fs-wordmark-font', fontStackFor(eff.wordmark.font))
  if (eff.wordmark.colour) {
    root.style.setProperty('--fs-wordmark-colour', eff.wordmark.colour)
  } else root.style.removeProperty('--fs-wordmark-colour')
  root.setAttribute('data-fs-density', eff.density)
  root.setAttribute('data-fs-sidebar', eff.sidebarStyle)
  root.setAttribute('data-fs-header', eff.headerStyle)
  root.setAttribute('data-fs-button', eff.buttonStyle)
  const faviconLogo = dark && a.logoUrlDark ? a.logoUrlDark : a.logoUrl
  setFavicon(a.faviconFromLogo && faviconLogo ? faviconLogo : DEFAULT_FAVICON)
}

// ── Nav-group symbols ───────────────────────────────────────────────────────
/** Default lucide icon per nav group (11 IA groups + support-worker groups
 *  + Pinned/Recent). Org Admins can override per group in Appearance. */
export const DEFAULT_GROUP_ICONS: Record<string, string> = {
  'Home': 'Home',
  'Today': 'Sun',
  'People': 'Users',
  'Operations': 'CalendarRange',
  'Safety & Compliance': 'ShieldCheck',
  'Money & Funding': 'Wallet',
  'Learning & Training': 'GraduationCap',
  'Communication & Documents': 'MessagesSquare',
  'Forge AI': 'Sparkles',
  'Administration': 'Settings',
  'Developer Tools': 'Code2',
  // Support-worker job-shaped groups
  'My work': 'ClipboardList',
  'People I support': 'HeartHandshake',
  'Safety': 'ShieldAlert',
  'Learning': 'BookOpen',
  'Account': 'CircleUserRound',
  'Pinned': 'Star',
  'Recent': 'History',
}

export const groupIconFor = (a: OrgAppearance, group: string): string =>
  a.groupIcons[group] || DEFAULT_GROUP_ICONS[group] || 'LayoutGrid'

/** Lucide choices offered in the symbol picker. */
export const GROUP_ICON_CHOICES = [
  'Home', 'Sun', 'Users', 'CalendarRange', 'ShieldCheck', 'Wallet',
  'GraduationCap', 'MessagesSquare', 'Sparkles', 'Settings', 'Code2',
  'Heart', 'HeartHandshake', 'Stethoscope', 'Pill', 'Siren', 'ClipboardList',
  'CalendarClock', 'Clock3', 'Bell', 'FileText', 'FolderOpen', 'BarChart3',
  'TrendingUp', 'HandCoins', 'Receipt', 'BookOpen', 'Award', 'Briefcase',
  'Building2', 'MapPin', 'Car', 'Home', 'Baby', 'Accessibility', 'Brain',
  'Flame', 'Leaf', 'Star', 'Zap', 'Wrench', 'KeyRound', 'Lock', 'Eye',
  'MessageCircle', 'Phone', 'Mail', 'Video', 'Camera', 'Image', 'Palette',
  'LayoutGrid', 'LayoutDashboard', 'ListChecks', 'Target', 'Flag', 'Globe',
] as const

/** Emoji/symbol choices offered beside the lucide icons. */
export const GROUP_SYMBOL_CHOICES = [
  '🏠', '☀️', '👥', '📅', '🛡️', '💰', '🎓', '💬', '✨', '⚙️', '💻',
  '❤️', '🤝', '🩺', '💊', '🚨', '📋', '⏰', '🔔', '📄', '📊', '🌿',
  '🔥', '⭐', '⚡', '🔧', '🔑', '👁️', '📞', '✉️', '🎥', '🎨', '🎯',
  '🚩', '🌏', '♿', '🧠', '👶', '🚗', '🏢', '📍',
] as const
