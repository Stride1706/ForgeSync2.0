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
}

export const defaultAppearance = (): OrgAppearance => ({
  preset: 'forge-blue',
  sidebarFrom: '#1e3a8a', sidebarTo: '#0891b2',
  headerFrom: '#1d4ed8', headerTo: '#06b6d4',
  accent: '#22d3ee',
  groupIcons: {},
  logoUrl: '', logoSource: '', logoShape: 'rounded',
  logoSize: 44, logoBg: '', logoPadding: 4,
})

export interface AppearancePreset {
  id: string; label: string
  sidebarFrom: string; sidebarTo: string
  headerFrom: string; headerTo: string; accent: string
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
]

const HEX = /^#[0-9a-fA-F]{6}$/
export const isHexColour = (v: string) => HEX.test(v.trim())

/** Extract appearance from an organisation_settings.settings object. */
export function appearanceFromSettings(settings: unknown): OrgAppearance {
  const base = defaultAppearance()
  if (!settings || typeof settings !== 'object') return base
  const raw = (settings as Record<string, unknown>).appearance
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  const colour = (k: keyof OrgAppearance) =>
    typeof r[k] === 'string' && isHexColour(r[k] as string) ? r[k] as string : base[k] as string
  const num = (k: keyof OrgAppearance, lo: number, hi: number) =>
    typeof r[k] === 'number' && Number.isFinite(r[k] as number)
      ? Math.min(hi, Math.max(lo, r[k] as number)) : base[k] as number
  return {
    preset: typeof r.preset === 'string' ? r.preset : base.preset,
    sidebarFrom: colour('sidebarFrom'), sidebarTo: colour('sidebarTo'),
    headerFrom: colour('headerFrom'), headerTo: colour('headerTo'),
    accent: colour('accent'),
    groupIcons: (r.groupIcons && typeof r.groupIcons === 'object' && !Array.isArray(r.groupIcons))
      ? Object.fromEntries(Object.entries(r.groupIcons as Record<string, unknown>)
          .filter(([, v]) => typeof v === 'string' && (v as string).length <= 40)) as Record<string, string>
      : {},
    logoUrl: typeof r.logoUrl === 'string' && /^(https:\/\/|data:image\/)/.test(r.logoUrl) ? r.logoUrl : '',
    logoSource: r.logoSource === 'storage' || r.logoSource === 'data' ? r.logoSource : '',
    logoShape: r.logoShape === 'square' || r.logoShape === 'circle' ? r.logoShape : 'rounded',
    logoSize: num('logoSize', 32, 64),
    logoBg: typeof r.logoBg === 'string' && (r.logoBg === '' || isHexColour(r.logoBg)) ? r.logoBg : '',
    logoPadding: num('logoPadding', 0, 12),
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
] as const

/** Apply the selected organisation's appearance as CSS variables.
 *  enabled=false (safe mode / sign-out / no org) removes every variable so
 *  the shell falls back to the default ForgeSync blue. */
export function applyAppearance(a: OrgAppearance, enabled: boolean) {
  const root = document.documentElement
  if (!enabled) { VARS.forEach((v) => root.style.removeProperty(v)); return }
  root.style.setProperty('--fs-sidebar-from', a.sidebarFrom)
  root.style.setProperty('--fs-sidebar-to', a.sidebarTo)
  root.style.setProperty('--fs-header-from', a.headerFrom)
  root.style.setProperty('--fs-header-to', a.headerTo)
  root.style.setProperty('--fs-accent', a.accent)
  root.style.setProperty('--fs-accent-text', textOn(a.accent))
  // Auto light/dark text: pick whichever reads better on the darker stop.
  root.style.setProperty('--fs-sidebar-text',
    textOn(luminance(a.sidebarFrom) < luminance(a.sidebarTo) ? a.sidebarTo : a.sidebarFrom))
  root.style.setProperty('--fs-header-text',
    textOn(luminance(a.headerFrom) < luminance(a.headerTo) ? a.headerTo : a.headerFrom))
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
