// ForgeSync live page data — generic, organisation-scoped Supabase access
// for registry pages whose dataset maps to a real table (see pageExpansion.ts
// `liveTable`). Row-level security is the real gate server-side; this layer
// only scopes every query to one organisation and turns failures (demo mode,
// missing table/migration, RLS denial) into clear error strings.
// Nothing here throws, and nothing sends messages, invites or claims.
import { supabase } from './supabase'

type Row = Record<string, any>

const NOT_CONFIGURED =
  'Supabase is not configured in this build (demo mode) — showing local/demo data only.'

function isMissingTable(message: string): boolean {
  return /does not exist|schema cache|Could not find the table|relation .* does not exist/i.test(message)
}

function describeError(table: string, message: string): string {
  if (isMissingTable(message)) {
    return `Live table "${table}" is not available yet — run the latest supabase/migrations/*.sql ` +
      'in the Supabase SQL Editor and expose the table under Integrations → Data API settings. ' +
      'Showing local/demo data until then.'
  }
  return message
}

function validTable(table: string): boolean {
  return /^[a-z_][a-z0-9_]*$/.test(table)
}

/**
 * Fetch up to 300 rows for one organisation, newest first.
 * Scoped by `organisation_id`, except the `organisations` table itself which
 * is scoped by `id`. A few tables (shifts, memberships, training_enrolments)
 * have no `created_at` column — ordering falls back to unordered rather than
 * erroring. Never throws.
 */
export async function fetchLiveRows(
  table: string,
  orgId: string,
): Promise<{ rows: Row[]; error?: string }> {
  if (!supabase) return { rows: [], error: NOT_CONFIGURED }
  if (!validTable(table)) return { rows: [], error: `Invalid table name "${table}".` }
  if (!orgId) return { rows: [], error: 'No organisation selected.' }
  const scopeColumn = table === 'organisations' ? 'id' : 'organisation_id'
  try {
    const ordered = await supabase
      .from(table).select('*').eq(scopeColumn, orgId)
      .order('created_at', { ascending: false }).limit(300)
    if (!ordered.error) return { rows: (ordered.data ?? []) as Row[] }
    // No created_at column on this table — retry without ordering.
    if (/created_at/.test(ordered.error.message) && /column|order/i.test(ordered.error.message)) {
      const plain = await supabase.from(table).select('*').eq(scopeColumn, orgId).limit(300)
      if (!plain.error) return { rows: (plain.data ?? []) as Row[] }
      return { rows: [], error: describeError(table, plain.error.message) }
    }
    return { rows: [], error: describeError(table, ordered.error.message) }
  } catch (e) {
    return { rows: [], error: describeError(table, e instanceof Error ? e.message : String(e)) }
  }
}

/**
 * Insert one row (caller includes `organisation_id`, except for the
 * `organisations` table). Only pass columns listed in the page expansion's
 * `liveInsertFields` — tables without that list are read-only live because a
 * generic insert would fail on NOT NULL foreign keys. Never throws.
 */
export async function insertLiveRow(
  table: string,
  row: Row,
  orgId?: string,
): Promise<{ row?: Row; error?: string }> {
  if (!supabase) return { error: NOT_CONFIGURED }
  if (!validTable(table)) return { error: `Invalid table name "${table}".` }
  // Tenant isolation: generic inserts can never create organisations (only
  // Organisation Management can) and can never write into another org.
  if (table === 'organisations') {
    return { error: 'Organisations are created only in Organisation Management.' }
  }
  if (!orgId) return { error: 'No organisation selected — refusing unscoped insert.' }
  if (row.organisation_id && row.organisation_id !== orgId) {
    return { error: 'Refusing insert: row belongs to a different organisation.' }
  }
  const clean: Row = {}
  for (const [k, v] of Object.entries(row)) if (v !== undefined && v !== '') clean[k] = v
  clean.organisation_id = orgId
  try {
    const { data, error } = await supabase.from(table).insert(clean).select('*').single()
    if (error) return { error: describeError(table, error.message) }
    return { row: data as Row }
  } catch (e) {
    return { error: describeError(table, e instanceof Error ? e.message : String(e)) }
  }
}

/** Patch one row by id. Reports RLS/no-match instead of silently succeeding. */
export async function updateLiveRow(
  table: string,
  id: string,
  patch: Row,
  orgId?: string,
): Promise<{ error?: string }> {
  if (!supabase) return { error: NOT_CONFIGURED }
  if (!validTable(table)) return { error: `Invalid table name "${table}".` }
  if (!id) return { error: 'No row id supplied.' }
  if (!orgId) return { error: 'No organisation selected — refusing unscoped update.' }
  const clean: Row = {}
  // id and organisation_id are immutable: a patch can never move a row
  // between organisations.
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined && k !== 'id' && k !== 'organisation_id') clean[k] = v
  }
  if (!Object.keys(clean).length) return { error: 'Nothing to update.' }
  try {
    const scoped = table === 'organisations'
      ? supabase.from(table).update(clean).eq('id', orgId)
      : supabase.from(table).update(clean).eq('id', id).eq('organisation_id', orgId)
    const { data, error } = await scoped.select('id')
    if (error) return { error: describeError(table, error.message) }
    if (!data || data.length === 0) {
      return { error: 'No row updated — it may not exist, or row-level security blocked the change for your role.' }
    }
    return {}
  } catch (e) {
    return { error: describeError(table, e instanceof Error ? e.message : String(e)) }
  }
}

/** Delete one row, org-scoped, row-count checked. Never throws. */
export async function deleteLiveRow(
  table: string, id: string, orgId?: string,
): Promise<{ error?: string }> {
  if (!supabase) return { error: NOT_CONFIGURED }
  if (!validTable(table)) return { error: `Invalid table name "${table}".` }
  if (!id || !orgId) return { error: 'No row/organisation — refusing unscoped delete.' }
  if (table === 'organisations') return { error: 'Organisations are never deleted from a generic page.' }
  try {
    const { data, error } = await supabase.from(table).delete()
      .eq('id', id).eq('organisation_id', orgId).select('id')
    if (error) return { error: describeError(table, error.message) }
    if (!data?.length) return { error: 'No row deleted — it may not exist, or row-level security blocked it for your role.' }
    return {}
  } catch (e) {
    return { error: describeError(table, e instanceof Error ? e.message : String(e)) }
  }
}
