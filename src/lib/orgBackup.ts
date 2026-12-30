// ForgeSync organisation backup / restore preview.
//
// Export: one JSON bundle for the SELECTED organisation only — its live
// Supabase rows (allowlisted tables, every query scoped by organisation_id,
// every returned row re-checked) plus this device's org-scoped ForgeSync
// entries. Admin only (developer / org_admin). Secrets, tokens and keys are
// never included: secret-bearing tables are excluded outright, secret-named
// fields are stripped recursively, and known key shapes in free text are
// redacted. A SHA-256 checksum covers the payload.
//
// Restore: preview first (counts per section, id conflicts against the live
// organisation, overwrite warnings), then an in-app confirmation. A backup
// belonging to a different organisation is REFUSED — never silently
// re-scoped or merged into the selected organisation. Only device entries
// are written back from the browser; live table rows are preview-only,
// because a blind browser import cannot respect foreign-key order,
// membership/role safety, or audit history (restoring audit rows would
// forge evidence). Live disaster recovery stays with Supabase backups and
// a deliberate, reviewed import — this file says so wherever it matters.
import { supabase } from './supabase'

export type BackupRow = Record<string, unknown>

export const ORG_BACKUP_APP = 'forgesync-org-backup'
export const ORG_BACKUP_VERSION = 2
/** Legacy device-only bundles (v1) are still accepted for preview/restore. */
export const DEVICE_BACKUP_APP = 'forgesync-backup'

export const isBackupAdmin = (role?: string) =>
  ['developer', 'org_admin'].includes((role ?? '').toLowerCase().replace(/[\s-]+/g, '_'))

/**
 * Organisation-scoped tables included in an export. `organisations` itself
 * is scoped by id; everything else by organisation_id. A table that errors
 * (migration not applied, column absent, RLS denial) is recorded in the
 * bundle manifest as skipped with the reason — never silently dropped.
 */
export const BACKUP_TABLES = [
  'organisations', 'organisation_settings', 'memberships',
  'participants', 'participant_goals', 'participant_access', 'care_plans',
  'service_agreements', 'consent_records', 'locations',
  'shifts', 'shift_clocks', 'shift_swap_requests', 'worker_availability',
  'progress_notes', 'handover_notes', 'incidents', 'incident_follow_ups',
  'behaviour_support_plans', 'restrictive_practices',
  'medication_charts', 'medication_administrations',
  'referrals', 'funding_plans', 'claims', 'invoices', 'payroll_approvals',
  'complaints', 'credentials', 'tasks', 'announcements',
  'documents', 'document_templates', 'custom_forms', 'form_submissions',
  'custom_fields', 'policies', 'policy_acknowledgements', 'emergency_plans',
  'first_aid_assets', 'leave_requests', 'expense_claims',
  'recruitment_candidates', 'training_courses', 'training_enrolments',
  'worker_messages', 'family_messages', 'family_updates', 'notifications',
  'organisation_onboarding', 'printable_reports',
  'assets', 'external_providers', 'services_catalogue', 'grants_contracts',
  'record_bundles', 'record_bundle_items',
] as const

/** Never exported, with the reason recorded in every bundle manifest. */
export const BACKUP_EXCLUDED: Record<string, string> = {
  invitations: 'Contains bearer invite tokens.',
  calendar_feed_tokens: 'Contains calendar feed tokens.',
  push_subscriptions: 'Contains push endpoints and device keys.',
  integration_connections: 'May contain third-party connection secrets.',
  integration_sync_log: 'Derived sync history; payload hashes only, restored state would forge sync evidence.',
  billing_customers: 'Stripe identifiers; billing state lives in Stripe.',
  billing_invoices: 'Stripe identifiers; billing state lives in Stripe.',
  organisation_subscriptions: 'Stripe identifiers; billing state lives in Stripe.',
  stripe_webhook_events: 'Raw webhook payloads; billing evidence lives in Stripe.',
  audit_log: 'Audit evidence stays in the database; restoring it would forge history.',
  activity_events: 'Derived activity feed; audit evidence stays in the database.',
  access_requests: 'Contains other people\u2019s access requests and emails.',
  profiles: 'User accounts are platform-wide, not organisation data.',
  user_preferences: 'Per-user device/account preferences, not organisation data.',
  notification_preferences: 'Per-user preferences, not organisation data.',
  mfa_enrolment_events: 'Authentication security events.',
  ai_org_quotas: 'Platform quota configuration, not organisation records.',
  ai_usage_events: 'Derived usage metering, not organisation records.',
}

/** Sections exported for the record but never written back by a restore. */
export const RESTORE_NEVER_WRITE = new Set(['organisations', 'memberships'])

const SECRET_FIELD =
  /(^|_)(secret|password|passwd|token|api_key|apikey|private_key|access_key|refresh_token|session|credential|credentials|endpoint|p256dh|auth_key|signing_key|webhook_secret)(_|$)/i
const SECRET_VALUE =
  /sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/g

export interface RedactionCount { fields: number; values: number }

/** Recursively strip secret-named fields and redact key-shaped strings. */
export function stripSecrets(value: unknown, count: RedactionCount): unknown {
  if (typeof value === 'string') {
    const cleaned = value.replace(SECRET_VALUE, '[redacted secret]')
    if (cleaned !== value) count.values++
    return cleaned
  }
  if (Array.isArray(value)) return value.map((v) => stripSecrets(v, count))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_FIELD.test(k)) { count.fields++; continue }
      out[k] = stripSecrets(v, count)
    }
    return out
  }
  return value
}

// ── Device entries (moved here from UltimateElite; same rules) ─────────────
export const backupAllowKey = (key: string) =>
  key.startsWith('fs-') && !/secret|password|token|api[-_]?key/i.test(key)
const GLOBAL_PREF_KEYS = new Set(['fs-theme', 'fs-text-scale', 'fs-reduced-motion',
  'fs-high-contrast', 'fs-pinned-pages', 'fs-recent-pages', 'fs-demo-role'])
/**
 * Tenant isolation: a backup labelled for one organisation must not carry
 * another organisation's device data. Org-scoped keys embed the org id;
 * only this org's keys plus global device prefs are exported/restored.
 */
export const backupKeyForOrg = (key: string, orgId?: string) => {
  if (!backupAllowKey(key)) return false
  if (GLOBAL_PREF_KEYS.has(key)) return true
  if (!orgId) return false
  return key.includes(`:${orgId}:`) || key.includes(`:${orgId}`) ||
    key.includes(`-${orgId}-`) || key.endsWith(`:${orgId}`)
}

export async function sha256Hex(text: string): Promise<string> {
  if (crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Non-crypto fallback for insecure contexts — labelled wherever displayed.
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return `fnv1a-${(h >>> 0).toString(16).padStart(8, '0')}`
}

export const orgSlug = (name?: string | null, orgId?: string) =>
  (name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') ||
  (orgId ?? 'organisation')

export interface DeviceEntry { key: string; value: string }

export interface OrgBackupBundle {
  app: typeof ORG_BACKUP_APP
  version: typeof ORG_BACKUP_VERSION
  exportedAt: string
  organisationId: string | null
  organisationName: string | null
  demo: boolean
  scope: string
  tables: Record<string, BackupRow[]>
  entries: DeviceEntry[]
  manifest: {
    tableCounts: Record<string, number>
    totalRows: number
    deviceEntryCount: number
    skippedTables: { table: string; reason: string }[]
    truncatedTables: string[]
    foreignRowsDropped: number
    redactions: RedactionCount
    excludedTables: Record<string, string>
  }
  checksumSha256: string
}

const PAGE = 1000
const MAX_ROWS_PER_TABLE = 20000

async function fetchTableRows(
  table: string, orgId: string,
): Promise<{ rows: BackupRow[]; truncated: boolean; error?: string }> {
  if (!supabase) return { rows: [], truncated: false, error: 'Supabase is not configured in this build.' }
  const scopeColumn = table === 'organisations' ? 'id' : 'organisation_id'
  const rows: BackupRow[] = []
  for (let from = 0; from < MAX_ROWS_PER_TABLE; from += PAGE) {
    const { data, error } = await supabase
      .from(table).select('*').eq(scopeColumn, orgId)
      .range(from, from + PAGE - 1)
    if (error) return { rows: [], truncated: false, error: error.message }
    const page = (data ?? []) as BackupRow[]
    rows.push(...page)
    if (page.length < PAGE) return { rows, truncated: false }
  }
  return { rows, truncated: true }
}

/**
 * Build the export bundle for the selected organisation. Throws unless the
 * caller is a developer/org_admin of that organisation — the UI gate is a
 * courtesy, this is the enforcement in the client, and RLS is the gate
 * server-side.
 */
export async function buildOrgBackup(input: {
  orgId?: string
  orgName?: string
  role?: string
  demo?: boolean
  deviceEntries: DeviceEntry[]
}): Promise<OrgBackupBundle> {
  if (!isBackupAdmin(input.role)) {
    throw new Error('Organisation backup is admin only — a Developer or Org Admin of this organisation must run it.')
  }
  if (!input.orgId) throw new Error('No organisation selected — refusing an unscoped backup.')
  const orgId = input.orgId
  const redactions: RedactionCount = { fields: 0, values: 0 }
  const tables: Record<string, BackupRow[]> = {}
  const tableCounts: Record<string, number> = {}
  const skippedTables: { table: string; reason: string }[] = []
  const truncatedTables: string[] = []
  let foreignRowsDropped = 0

  if (input.demo || !supabase) {
    skippedTables.push({
      table: '(all live tables)',
      reason: input.demo
        ? 'Demo mode — no live organisation records exist to export; this bundle holds device/demo entries only.'
        : 'Supabase is not configured in this build — device entries only.',
    })
  } else {
    for (const table of BACKUP_TABLES) {
      const { rows, truncated, error } = await fetchTableRows(table, orgId)
      if (error) { skippedTables.push({ table, reason: error }); continue }
      if (truncated) truncatedTables.push(table)
      // Defence in depth beyond the scoped query + RLS: a row that does not
      // belong to the selected organisation never enters the bundle.
      const own = rows.filter((r) => {
        const owner = table === 'organisations' ? r.id : r.organisation_id
        if (owner === orgId) return true
        foreignRowsDropped++
        return false
      })
      tables[table] = stripSecrets(own, redactions) as BackupRow[]
      tableCounts[table] = own.length
    }
  }

  // Device entries: re-check org scope and strip secrets from JSON values.
  const entries: DeviceEntry[] = []
  for (const e of input.deviceEntries) {
    if (!backupKeyForOrg(e.key, orgId)) continue
    let value = e.value
    try {
      const parsed = JSON.parse(value) as unknown
      const cleaned = stripSecrets(parsed, redactions)
      value = JSON.stringify(cleaned)
    } catch {
      value = stripSecrets(value, redactions) as string
    }
    entries.push({ key: e.key, value })
  }

  const payload = JSON.stringify({ tables, entries })
  return {
    app: ORG_BACKUP_APP,
    version: ORG_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    organisationId: orgId,
    organisationName: input.orgName ?? null,
    demo: !!input.demo,
    scope:
      'Selected organisation only: live rows from allowlisted tables (scoped by organisation_id, ' +
      'row-level security enforced) plus this device\u2019s org-scoped entries. No secrets, tokens or keys — ' +
      'secret-bearing tables are excluded and secret-named fields stripped (see manifest). ' +
      'Restore from the browser writes device entries only; live rows are preview-only (see restore preview).',
    tables,
    entries,
    manifest: {
      tableCounts,
      totalRows: Object.values(tableCounts).reduce((s, n) => s + n, 0),
      deviceEntryCount: entries.length,
      skippedTables,
      truncatedTables,
      foreignRowsDropped,
      redactions,
      excludedTables: BACKUP_EXCLUDED,
    },
    checksumSha256: await sha256Hex(payload),
  }
}

export const backupFilename = (orgName?: string | null, orgId?: string) =>
  `forgesync-backup-${orgSlug(orgName, orgId)}-${new Date().toISOString().slice(0, 10)}.json`

/**
 * Audit-log a backup action via the existing log_audit RPC (0004/0006:
 * p_metadata + p_risk). Best-effort but honest: returns whether the entry
 * was recorded so the UI never claims an audit trail that is not there.
 * Demo mode has no database audit log and returns false.
 */
export async function logBackupAudit(
  orgId: string | undefined, action: string, metadata: Record<string, unknown>, demo?: boolean,
): Promise<boolean> {
  if (!supabase || !orgId || demo) return false
  try {
    const { error } = await supabase.rpc('log_audit', {
      p_organisation_id: orgId,
      p_action: action,
      p_entity: 'organisation_backup',
      p_entity_id: orgId,
      p_metadata: metadata,
      p_risk: 'high',
    })
    return !error
  } catch { return false }
}

// ── Restore preview ─────────────────────────────────────────────────────────
export interface RestorePreview {
  /** True only when the bundle may proceed to the confirmation dialogue. */
  ok: boolean
  /** Blocking problems (wrong organisation, bad checksum, wrong app…). */
  fatal: string[]
  warnings: string[]
  organisationId: string | null
  organisationName: string | null
  exportedAt: string | null
  demo: boolean
  /** Counts per section/table in the bundle. */
  sections: { name: string; count: number; note?: string }[]
  totalRows: number
  /** Device entries that would be written, and how many overwrite differing values. */
  deviceEntries: DeviceEntry[]
  deviceOverwrites: number
  rejectedEntries: number
  /** Live id conflicts: rows whose id already exists in the selected org. */
  conflicts: { table: string; existing: number; incoming: number }[]
  conflictsChecked: boolean
  checksum: 'verified' | 'mismatch' | 'absent'
}

export async function previewRestore(
  text: string,
  input: { orgId?: string; orgName?: string; role?: string; demo?: boolean },
): Promise<RestorePreview> {
  const base: RestorePreview = {
    ok: false, fatal: [], warnings: [], organisationId: null, organisationName: null,
    exportedAt: null, demo: false, sections: [], totalRows: 0,
    deviceEntries: [], deviceOverwrites: 0, rejectedEntries: 0,
    conflicts: [], conflictsChecked: false, checksum: 'absent',
  }
  let parsed: Record<string, unknown>
  try { parsed = JSON.parse(text) as Record<string, unknown> }
  catch { return { ...base, fatal: ['Not valid JSON — nothing was changed.'] } }

  const isOrgBundle = parsed.app === ORG_BACKUP_APP && parsed.version === ORG_BACKUP_VERSION
  const isDeviceBundle = parsed.app === DEVICE_BACKUP_APP && parsed.version === 1
  if (!isOrgBundle && !isDeviceBundle) {
    base.fatal.push(
      `App marker/version is "${String(parsed.app ?? 'missing')}" v${String(parsed.version ?? 'missing')}", ` +
      `expected "${ORG_BACKUP_APP}" v${ORG_BACKUP_VERSION} (or legacy "${DEVICE_BACKUP_APP}" v1).`)
    return base
  }
  if (!isBackupAdmin(input.role)) {
    base.fatal.push('Restore is admin only — a Developer or Org Admin of this organisation must run it.')
  }
  base.organisationId = typeof parsed.organisationId === 'string' ? parsed.organisationId : null
  base.organisationName = typeof parsed.organisationName === 'string' ? parsed.organisationName : null
  base.exportedAt = typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null
  base.demo = parsed.demo === true

  // Organisation binding: refuse, never re-scope or merge.
  if (!input.orgId) {
    base.fatal.push('No organisation selected — select the organisation this backup belongs to first.')
  } else if (!base.organisationId) {
    base.fatal.push('This backup does not name an organisation, so it cannot be proven to belong to the selected organisation. Refusing to restore it.')
  } else if (base.organisationId !== input.orgId) {
    base.fatal.push(
      `This backup belongs to a different organisation (${base.organisationName ?? base.organisationId}) ` +
      `than the one selected (${input.orgName ?? input.orgId}). Restore refused — a backup is never ` +
      'imported into another organisation or silently re-scoped. Switch to that organisation first if that is what you meant.')
  }
  if (base.demo && !input.demo) {
    base.warnings.push('This is a DEMO bundle being previewed in a live organisation — only device entries would be written, no live records.')
  }

  const tables = (isOrgBundle && parsed.tables && typeof parsed.tables === 'object')
    ? parsed.tables as Record<string, unknown> : {}
  for (const [name, rows] of Object.entries(tables)) {
    if (!Array.isArray(rows)) { base.warnings.push(`Section "${name}" is not a row list and will be ignored.`); continue }
    if (!(BACKUP_TABLES as readonly string[]).includes(name)) {
      base.warnings.push(`Section "${name}" is not an allowlisted backup table and will be ignored.`)
      continue
    }
    // Rows claiming another organisation inside the bundle are a red flag.
    const foreign = rows.filter((r) => {
      const row = r as BackupRow
      const owner = name === 'organisations' ? row.id : row.organisation_id
      return owner !== undefined && owner !== base.organisationId
    }).length
    if (foreign) {
      base.fatal.push(`Section "${name}" contains ${foreign} row(s) belonging to a different organisation. Refusing the whole restore.`)
    }
    base.sections.push({
      name, count: rows.length,
      note: RESTORE_NEVER_WRITE.has(name)
        ? 'Exported for the record — never written back by restore.'
        : 'Live rows: preview only, not written by browser restore.',
    })
    base.totalRows += rows.length
  }
  if (isDeviceBundle) {
    base.warnings.push('Legacy device-only backup (v1): no live organisation rows inside.')
  }

  const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : []
  if (!Array.isArray(parsed.entries)) base.warnings.push('No device entries array in this bundle.')
  for (const e of rawEntries) {
    const rec = e as { key?: unknown; value?: unknown }
    if (typeof rec.key === 'string' && typeof rec.value === 'string' &&
        backupKeyForOrg(rec.key, input.orgId)) {
      base.deviceEntries.push({ key: rec.key, value: rec.value })
      try {
        const current = localStorage.getItem(rec.key)
        if (current !== null && current !== rec.value) base.deviceOverwrites++
      } catch { /* storage blocked */ }
    } else base.rejectedEntries++
  }
  if (base.rejectedEntries) {
    base.warnings.push(
      `${base.rejectedEntries} device entr${base.rejectedEntries === 1 ? 'y was' : 'ies were'} rejected ` +
      '(not an allowed ForgeSync device key for this organisation, or looks like a secret).')
  }
  base.sections.push({ name: 'device entries', count: base.deviceEntries.length, note: 'Written back on restore (this device).' })

  // Checksum over the same payload shape the exporter hashed. Legacy v1
  // hashed its entries array alone.
  if (typeof parsed.checksumSha256 === 'string') {
    const payload = isOrgBundle
      ? JSON.stringify({ tables: parsed.tables ?? {}, entries: rawEntries })
      : JSON.stringify(rawEntries)
    const actual = await sha256Hex(payload)
    base.checksum = actual === parsed.checksumSha256 ? 'verified' : 'mismatch'
    if (base.checksum === 'mismatch') {
      base.fatal.push('Checksum mismatch — this file was edited or corrupted since export. Restore refused.')
    }
  } else {
    base.warnings.push('No checksum in this file — integrity cannot be verified.')
  }

  // Conflict check against the live organisation: how many incoming row ids
  // already exist here (a live import would overwrite/clash on those).
  if (supabase && !input.demo && input.orgId && base.totalRows > 0 && !base.fatal.length) {
    base.conflictsChecked = true
    for (const [name, rows] of Object.entries(tables)) {
      if (!Array.isArray(rows) || !rows.length) continue
      if (!(BACKUP_TABLES as readonly string[]).includes(name)) continue
      const scopeColumn = name === 'organisations' ? 'id' : 'organisation_id'
      const { data, error } = await supabase
        .from(name).select('id').eq(scopeColumn, input.orgId).limit(MAX_ROWS_PER_TABLE)
      if (error) {
        base.warnings.push(`Could not check existing rows in "${name}" (${error.message}).`)
        continue
      }
      const existingIds = new Set((data ?? []).map((r: { id?: unknown }) => String(r.id)))
      const existing = rows.filter((r) => existingIds.has(String((r as BackupRow).id))).length
      if (existing) base.conflicts.push({ table: name, existing, incoming: rows.length })
    }
  }

  base.ok = base.fatal.length === 0 &&
    (base.deviceEntries.length > 0 || base.totalRows > 0)
  if (!base.ok && !base.fatal.length) {
    base.fatal.push('Nothing restorable found in this bundle for the selected organisation.')
  }
  return base
}

/**
 * Write back device entries only. Live table rows are deliberately NOT
 * imported from the browser (foreign-key order, memberships, audit
 * history); the preview and confirmation dialogue say so plainly.
 */
export function restoreDeviceEntries(entries: DeviceEntry[], orgId?: string): number {
  let written = 0
  for (const e of entries) {
    if (!backupKeyForOrg(e.key, orgId)) continue
    try { localStorage.setItem(e.key, e.value); written++ } catch { /* quota */ }
  }
  return written
}
