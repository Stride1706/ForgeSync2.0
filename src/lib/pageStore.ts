// ForgeSync page overlay store — per-organisation, per-page local edits.
//
// Every registry page (src/pages/registry.ts) can carry a local overlay:
// rows the user created on that page, edits/deletes applied to demo or live
// rows, free-text notes per record, page settings and checklist ticks.
// Overlays live in localStorage only — they never touch Supabase and are
// scoped by organisation so switching orgs never leaks another org's edits.
// All functions are defensive: corrupt storage, quota errors and non-browser
// environments degrade to an empty overlay / no-op instead of throwing.

export type PageOverlay = {
  /** Rows created locally on this page, newest first (caller maintains order). */
  created: Record<string, any>[]
  /** Field patches keyed by row id, merged over the underlying row. */
  edits: Record<string, Record<string, any>>
  /** Row ids hidden on this page. */
  deleted: string[]
  /** Notes keyed by row id, oldest first. */
  notes: Record<string, { at: string; by: string; body: string }[]>
  /** Arbitrary per-page settings (filters, view mode, column choices…). */
  settings: Record<string, any>
  /** Checklist tick state keyed by checklist item text/index key. */
  checklist: Record<string, boolean>
}

export function emptyOverlay(): PageOverlay {
  return { created: [], edits: {}, deleted: [], notes: {}, settings: {}, checklist: {} }
}

function storageKey(orgId: string | undefined, pageId: string): string {
  return `forgesync:page:${orgId ?? 'demo'}:${pageId}`
}

function isRecord(v: unknown): v is Record<string, any> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Coerce unknown parsed JSON into a well-formed overlay, dropping bad parts. */
function sanitise(raw: unknown): PageOverlay {
  const out = emptyOverlay()
  if (!isRecord(raw)) return out
  if (Array.isArray(raw.created)) out.created = raw.created.filter(isRecord)
  if (isRecord(raw.edits)) {
    for (const [id, patch] of Object.entries(raw.edits)) if (isRecord(patch)) out.edits[id] = patch
  }
  if (Array.isArray(raw.deleted)) out.deleted = raw.deleted.filter((d): d is string => typeof d === 'string')
  if (isRecord(raw.notes)) {
    for (const [id, list] of Object.entries(raw.notes)) {
      if (!Array.isArray(list)) continue
      out.notes[id] = list.filter(
        (n): n is { at: string; by: string; body: string } =>
          isRecord(n) && typeof n.body === 'string',
      ).map((n) => ({ at: String(n.at ?? ''), by: String(n.by ?? ''), body: n.body }))
    }
  }
  if (isRecord(raw.settings)) out.settings = raw.settings
  if (isRecord(raw.checklist)) {
    for (const [k, v] of Object.entries(raw.checklist)) if (typeof v === 'boolean') out.checklist[k] = v
  }
  return out
}

/** Load the overlay for one organisation + page. Never throws. */
export function loadOverlay(orgId: string | undefined, pageId: string): PageOverlay {
  try {
    if (typeof localStorage === 'undefined') return emptyOverlay()
    const raw = localStorage.getItem(storageKey(orgId, pageId))
    if (!raw) return emptyOverlay()
    return sanitise(JSON.parse(raw))
  } catch {
    return emptyOverlay()
  }
}

/** Persist an overlay. Silently no-ops on quota/private-mode errors. */
export function saveOverlay(orgId: string | undefined, pageId: string, overlay: PageOverlay): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(storageKey(orgId, pageId), JSON.stringify(sanitise(overlay)))
  } catch {
    // Storage full or unavailable — the in-memory overlay still works for
    // this session; losing persistence must never crash the page.
  }
}

/**
 * Apply an overlay to a row set: locally created rows first, edits merged
 * by id (over both created and underlying rows), deleted ids removed.
 * Rows without an id pass through untouched. Inputs are not mutated.
 */
export function applyOverlay(
  rows: Record<string, any>[],
  overlay: PageOverlay,
): Record<string, any>[] {
  const deleted = new Set(overlay.deleted)
  const merge = (row: Record<string, any>): Record<string, any> | null => {
    const id = row.id != null ? String(row.id) : undefined
    if (id !== undefined && deleted.has(id)) return null
    const patch = id !== undefined ? overlay.edits[id] : undefined
    return patch ? { ...row, ...patch } : { ...row }
  }
  const out: Record<string, any>[] = []
  for (const row of overlay.created) {
    const merged = merge(row)
    if (merged) out.push(merged)
  }
  for (const row of rows) {
    const merged = merge(row)
    if (merged) out.push(merged)
  }
  return out
}
