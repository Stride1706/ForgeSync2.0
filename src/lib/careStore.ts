// ForgeSync care store — Supabase wiring for Care Command modules.
// Tables come from migrations 0005/0006 (+0007 additions). Every call is
// organisation-scoped and RLS-enforced server-side; this layer only shapes
// requests and turns "table missing" into a clear migration hint instead of
// a crash. Nothing here sends messages, invites or claims anywhere external.
import { supabase } from './supabase'

export type Row = Record<string, any>

export const CARE_TABLES = [
  'referrals', 'funding_plans', 'claims', 'invoices',
  'behaviour_support_plans', 'restrictive_practices',
  'medication_charts', 'medication_administrations',
  'recruitment_candidates', 'complaints',
] as const
export type CareTable = (typeof CARE_TABLES)[number]

export interface CareData {
  tables: Partial<Record<CareTable, Row[]>>
  /** Tables that errored (usually: migration 0005 not applied / not exposed). */
  missing: CareTable[]
  loadedAt: string
}

const MIGRATION_HINT =
  'Care Command live tables need supabase/migrations/0005_ecosystem_expansion.sql ' +
  '(then 0006 + 0007) run in the Supabase SQL Editor, and the new tables exposed ' +
  'under Integrations → Data API settings. Showing labelled demo detail until then.'

export const migrationHint = () => MIGRATION_HINT

function isMissingTable(message: string) {
  return /does not exist|schema cache|Could not find the table|relation .* does not exist/i.test(message)
}

/** Fetch every Care Command table for one organisation. Never throws. */
export async function fetchCareData(orgId: string): Promise<CareData> {
  const tables: CareData['tables'] = {}
  const missing: CareTable[] = []
  if (!supabase || !orgId) return { tables, missing: [...CARE_TABLES], loadedAt: new Date().toISOString() }
  await Promise.all(CARE_TABLES.map(async (t) => {
    const { data, error } = await supabase!
      .from(t).select('*').eq('organisation_id', orgId)
      .order('created_at', { ascending: false }).limit(300)
    if (error) { missing.push(t); tables[t] = [] } else tables[t] = (data ?? []) as Row[]
  }))
  return { tables, missing, loadedAt: new Date().toISOString() }
}

async function mutate<T>(fn: () => PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  if (!supabase) throw new Error('Supabase is not configured in this build.')
  const { data, error } = await fn()
  if (error) {
    throw new Error(isMissingTable(error.message) ? MIGRATION_HINT : error.message)
  }
  return data
}

/** Advance a pipeline record (referral / candidate / complaint) one stage. */
export async function updateStage(table: 'referrals' | 'recruitment_candidates' | 'complaints',
  id: string, patch: Row, orgId?: string): Promise<void> {
  if (!orgId) throw new Error('No organisation selected — refusing unscoped update.')
  const clean: Row = {}
  for (const [k, v] of Object.entries(patch)) {
    if (k !== 'id' && k !== 'organisation_id') clean[k] = v
  }
  await mutate(() => supabase!.from(table).update(clean)
    .eq('id', id).eq('organisation_id', orgId).select('id'))
}

export async function insertRecord(table: CareTable | 'form_submissions', row: Row): Promise<Row> {
  if (!row.organisation_id) {
    throw new Error('Refusing insert without organisation_id — every record belongs to one organisation.')
  }
  const data = await mutate(() => supabase!.from(table).insert(row).select('*').single())
  return data as Row
}

/** Record a medication outcome. administered_by is pinned to the caller by RLS. */
export async function recordMedication(input: {
  organisation_id: string; chart_id: string; administered_by: string
  outcome: 'given' | 'missed' | 'refused' | 'withheld' | 'self_administered' | 'wasted'
  notes?: string; scheduled_for?: string
}): Promise<void> {
  const { scheduled_for, ...rest } = input
  try {
    await mutate(() => supabase!.from('medication_administrations')
      .insert({ ...rest, ...(scheduled_for ? { scheduled_for } : {}) }).select('id'))
  } catch (e) {
    // scheduled_for arrives with migration 0007 — retry without it so signing
    // a round never blocks on the newest migration.
    if (scheduled_for && e instanceof Error && /scheduled_for|column/i.test(e.message)) {
      await mutate(() => supabase!.from('medication_administrations').insert(rest).select('id'))
      return
    }
    throw e
  }
}

/** Save validated claim lines as drafts. Drafts only — never lodged. */
export async function saveClaimDrafts(orgId: string, lines: Row[]): Promise<number> {
  if (!lines.length) return 0
  const rows = lines.map((l) => ({
    organisation_id: orgId,
    participant_id: l.participant_id ?? null,
    shift_id: l.shift_id ?? null,
    support_item: l.support_item,
    service_date: l.service_date,
    hours: l.hours,
    unit_price: l.unit_price,
    total: l.total,
    status: 'validated',
  }))
  const data = await mutate(() => supabase!.from('claims').insert(rows).select('id'))
  return Array.isArray(data) ? data.length : rows.length
}

/** Persist a behaviour/reportable triage note as a form submission. */
export async function saveTriage(orgId: string, userId: string, payload: Row): Promise<void> {
  await insertRecord('form_submissions', {
    organisation_id: orgId, form_key: 'reportable_triage',
    payload, submitted_by: userId,
  })
}

/** Record a payroll approval decision (migration 0007 table). */
export async function savePayrollApproval(orgId: string, userId: string, payload: Row): Promise<void> {
  try {
    await mutate(() => supabase!.from('payroll_approvals').insert({
      organisation_id: orgId, approved_by: userId, payload,
      line_count: payload.line_count ?? 0, total_hours: payload.total_hours ?? 0,
    }).select('id'))
  } catch (e) {
    if (e instanceof Error && /payroll_approvals|does not exist|schema cache/i.test(e.message)) {
      throw new Error('Payroll approvals need migration 0007 applied. Export still works without it.')
    }
    throw e
  }
}
