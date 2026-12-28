// Best-on-market readiness pack (28 Dec 2026): remittance reconciliation,
// PACE/PRODA readiness, trust/pilot gates, pilot onboarding, backup verify.
// Pure logic. Nothing here lodges, sends, connects or certifies anything.

export interface RemittanceLine { invoiceRef: string; paid: number; status: string; reason?: string }
export interface ReconciledLine extends RemittanceLine {
  claimed: number | null; variance: number | null
  outcome: 'paid_in_full' | 'part_paid' | 'rejected' | 'unmatched' | 'overpaid'
}

export function parseRemittanceCsv(text: string): RemittanceLine[] {
  const rows = text.trim().split(/\r?\n/).filter(Boolean)
  if (rows.length < 2) return []
  const head = rows[0].split(',').map((h) => h.trim().toLowerCase())
  const get = (c: string[], names: string[]) => {
    const i = head.findIndex((h) => names.includes(h)); return i >= 0 ? (c[i] ?? '').trim() : ''
  }
  return rows.slice(1).map((r) => {
    const c = r.split(',')
    return {
      invoiceRef: get(c, ['invoice reference', 'invoice', 'reference', 'claim reference']),
      paid: Number(get(c, ['amount paid', 'paid', 'payment amount', 'amount']).replace(/[$,]/g, '')) || 0,
      status: get(c, ['status', 'outcome', 'result']) || 'paid',
      reason: get(c, ['reason', 'rejection reason', 'message']) || undefined,
    }
  }).filter((l) => l.invoiceRef)
}

/** Match remittance lines to claimed totals by invoice reference. */
export function reconcileRemittance(lines: RemittanceLine[], claimed: Record<string, number>): ReconciledLine[] {
  return lines.map((l) => {
    const c = claimed[l.invoiceRef] ?? null
    const rejected = /reject|denied|error|failed/i.test(l.status) || l.paid <= 0
    if (c === null) return { ...l, claimed: null, variance: null, outcome: 'unmatched' as const }
    const variance = Math.round((l.paid - c) * 100) / 100
    const outcome = rejected ? 'rejected' as const
      : variance > 0.005 ? 'overpaid' as const
      : variance < -0.005 ? 'part_paid' as const : 'paid_in_full' as const
    return { ...l, claimed: c, variance, outcome }
  })
}

export const PACE_PRODA_CHECKLIST = [
  'Confirm NDIS provider registration covers the supports you claim (registration groups current).',
  'PRODA account for the organisation with myplace/PACE provider access; authorised users named.',
  'Bank account details verified in the portal (payments go to the registered account only).',
  'Service agreements signed before claiming; support items match the current NDIS Pricing Arrangements.',
  'Bulk-upload template version checked against the current NDIA file specification.',
  'Remittance advice process: import, reconcile variances, fix and re-export rejected lines only.',
  'Direct API claiming (if pursued): NDIA digital partnership/API approval, conformance testing, credential vaulting server-side.',
  'Record retention: claim files, remittances and agreements kept per NDIS record-keeping requirements.',
]

export interface TrustGate { id: string; label: string; owner: string; evidence: string; blocks: string }
export const TRUST_GATES: TrustGate[] = [
  { id: 'isolation', label: 'Support-worker isolation live test', owner: 'ForgeSync', evidence: 'Passed 28 Dec 2026 (assigned-only, form + clock)', blocks: 'Real care data' },
  { id: 'migration0022', label: 'Migration 0022 applied + Data API exposed (authenticated only)', owner: 'Michael (Supabase)', evidence: 'SQL verification queries in migration file', blocks: 'Live assets/providers/services/grants/integrations' },
  { id: 'backup', label: 'Backup export + restore-to-test-org drill', owner: 'Michael + ForgeSync', evidence: 'Checksum-verified export, preview counts match', blocks: 'First real organisation' },
  { id: 'legal', label: 'Privacy/Terms lawyer review (Australian)', owner: 'Michael', evidence: 'Written advice on v1.0 drafts', blocks: 'Taking payment' },
  { id: 'cpa', label: 'CPA/tax-agent GST + pricing check', owner: 'Michael', evidence: 'Written confirmation, ABN 60 133 462 897 not GST-registered', blocks: 'Invoicing customers' },
  { id: 'stripe', label: 'Stripe live: payout review, $499/$999/$300 prices, webhook test', owner: 'Michael (keys in Cloudflare)', evidence: 'Test checkout + webhook event in Dashboard', blocks: 'Paid subscriptions' },
  { id: 'keys', label: 'Cloudflare secrets: AI, VAPID push, calendar, Supabase service role', owner: 'Michael', evidence: '/api/status flags true', blocks: 'Push/calendar/AI quotas' },
  { id: 'oauth', label: 'Integration OAuth apps (Xero/MYOB/EH) approved per organisation', owner: 'Each customer org', evidence: 'Server callback + vault token_ref, sync log success', blocks: 'Live sync claims' },
  { id: 'proda', label: 'NDIA PRODA/PACE direct-claiming approval', owner: 'Each provider org', evidence: 'NDIA approval letter', blocks: 'Direct lodgement claims' },
  { id: 'pilot', label: 'Founding pilot with fake data, then supervised real-data go-live', owner: 'Michael + pilot org', evidence: 'Pilot sign-off, support channel agreed', blocks: 'Public launch claims' },
]

export const PILOT_ONBOARDING_STEPS = [
  { step: 'Organisation created by platform owner', detail: 'Only Organisation Management creates organisations; branding, colours and logo set front/centre.' },
  { step: 'Admin + coordinators invited', detail: 'Owner-approved invites only; roles assigned by Michael/org admin. No public signup access.' },
  { step: 'Services catalogue + pricing loaded', detail: 'NDIS codes, caps checked, intake status honest (open/waitlist/closed).' },
  { step: 'Workers imported + credentials checked', detail: 'Screening, WWCC, first aid expiries recorded; support workers see assigned participants only.' },
  { step: 'Participants via deep intake', detail: '8-step intake; sensitive detail manager-only; frontline summary to assigned workers.' },
  { step: 'Roster + clock-in rehearsal (fake data)', detail: 'GPS clock, progress notes, incident flow, offline queue tested on phones.' },
  { step: 'Claiming rehearsal', detail: 'Bulk file validated, uploaded by authorised person via PRODA, remittance reconciled here.' },
  { step: 'Backup drill', detail: 'Export, checksum verify, restore preview into test organisation.' },
  { step: 'Go-live decision', detail: 'Trust gates green or explicitly waived in writing; support contact forgesync.pro@outlook.com.' },
]

/** Summarise a backup bundle JSON without trusting it. */
export function backupSummary(text: string): { ok: boolean; tables: number; rows: number; checksum: string; org: string; problems: string[] } {
  const problems: string[] = []
  try {
    const p = JSON.parse(text)
    const tables = p?.tables && typeof p.tables === 'object' ? p.tables : null
    if (!tables) problems.push('No tables object — not a ForgeSync backup bundle.')
    const names = tables ? Object.keys(tables) : []
    const rows = names.reduce((n, t) => n + (Array.isArray(tables[t]) ? tables[t].length : 0), 0)
    if (!p?.checksumSha256) problems.push('No SHA-256 checksum — integrity cannot be verified.')
    if (names.some((t) => /integration_connections|invitations|push_subscriptions/.test(t)))
      problems.push('Bundle contains secret-bearing tables — do not restore; re-export.')
    return { ok: problems.length === 0, tables: names.length, rows,
      checksum: String(p?.checksumSha256 ?? 'absent').slice(0, 16),
      org: String(p?.organisation?.name ?? p?.organisationName ?? 'unknown'), problems }
  } catch {
    return { ok: false, tables: 0, rows: 0, checksum: 'absent', org: 'unknown', problems: ['File is not valid JSON.'] }
  }
}
