// Layout Builder — per-organisation + per-role + per-page component layouts,
// stored in organisation_settings.settings.layout (merged on save, never
// clobbering profile/customisation/customCode keys). A layout from Org A
// never applies in Org B. Removing a component only hides it — data is
// never deleted. ?safe-mode=1 disables custom layouts too.

export interface LayoutWidget {
  uid: string
  kind: string
  width: 'half' | 'full'
  hidden?: boolean
  text?: string
}

export type OrgLayouts = Record<string, Record<string, LayoutWidget[]>>
// layout[pageKey][role] = widgets

export interface WidgetDef {
  kind: string
  label: string
  description: string
  /** Roles that may see this widget's data. Admin widgets never leak to
   *  support workers/family through a layout. */
  roles: string[]
}

const STAFF = ['developer', 'org_admin', 'coordinator', 'support_worker']
const COORD = ['developer', 'org_admin', 'coordinator']
const ALL = [...STAFF, 'participant', 'family']

export const WIDGET_LIBRARY: WidgetDef[] = [
  { kind: 'stat-participants', label: 'Stat: Participants', description: 'Participant count for this organisation', roles: COORD },
  { kind: 'stat-workers', label: 'Stat: Workers', description: 'Team members and clocked-in count', roles: COORD },
  { kind: 'stat-shifts', label: 'Stat: Shifts today', description: 'Upcoming shifts and cover needed', roles: STAFF },
  { kind: 'stat-incidents', label: 'Stat: Open incidents', description: 'Open incident count', roles: STAFF },
  { kind: 'stat-compliance', label: 'Stat: Compliance due', description: 'Insurance / policy review dates', roles: COORD },
  { kind: 'stat-funding', label: 'Stat: Funding', description: 'Funding snapshot (labelled demo where not live)', roles: COORD },
  { kind: 'list-incidents', label: 'List: Recent incidents', description: 'Latest incidents in this organisation', roles: COORD },
  { kind: 'list-shifts', label: 'List: Upcoming shifts', description: 'Next shifts', roles: STAFF },
  { kind: 'list-announcements', label: 'List: Announcements', description: 'Organisation announcements', roles: ALL },
  { kind: 'list-tasks', label: 'List: Tasks', description: 'Open tasks', roles: STAFF },
  { kind: 'chart-shifts', label: 'Chart: Shifts by status', description: 'Simple bar chart', roles: COORD },
  { kind: 'quick-actions', label: 'Quick actions', description: 'Shortcuts to roster, participants, incidents, Forge AI', roles: STAFF },
  { kind: 'rich-text', label: 'Announcement / rich text', description: 'Your own text block', roles: ALL },
  { kind: 'custom-html', label: 'Custom HTML/JS widget', description: 'Sandboxed widget from Code Studio JS', roles: ALL },
  { kind: 'page-links', label: 'Page shortcuts', description: 'Links to key pages', roles: ALL },
  { kind: 'org-snapshot', label: 'Organisation snapshot', description: 'Org name, sector, counts', roles: COORD },
  { kind: 'completeness', label: 'Setup completeness meter', description: 'Organisation setup progress', roles: COORD },
]

export const defaultLayout = (): LayoutWidget[] => [
  { uid: 'w-participants', kind: 'stat-participants', width: 'half' },
  { uid: 'w-shifts', kind: 'stat-shifts', width: 'half' },
  { uid: 'w-incidents', kind: 'list-incidents', width: 'full' },
  { uid: 'w-actions', kind: 'quick-actions', width: 'full' },
]

export function layoutsFromSettings(settings: unknown): OrgLayouts {
  if (!settings || typeof settings !== 'object') return {}
  const raw = (settings as Record<string, unknown>).layout
  if (!raw || typeof raw !== 'object') return {}
  const out: OrgLayouts = {}
  for (const [page, byRole] of Object.entries(raw as Record<string, unknown>)) {
    if (!byRole || typeof byRole !== 'object') continue
    out[page] = {}
    for (const [role, widgets] of Object.entries(byRole as Record<string, unknown>)) {
      if (!Array.isArray(widgets)) continue
      out[page][role] = (widgets as LayoutWidget[])
        .filter((w) => w && typeof w.uid === 'string' && typeof w.kind === 'string')
        .map((w) => ({ ...w, width: w.width === 'full' ? 'full' : 'half' }))
    }
  }
  return out
}

export const widgetAllowed = (kind: string, role: string): boolean =>
  WIDGET_LIBRARY.find((w) => w.kind === kind)?.roles.includes(role) ?? false
