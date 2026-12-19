// ForgeSync care engine — pure, testable business logic.
// Award/NDIS figures are indicative flags for human review, never payroll or
// claiming decisions. No participant identifiers leave the browser here.

export const moneyAUD = (n: number) =>
  n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 2 })

export interface ShiftLike { id: string; worker?: string; participant?: string; starts_at: string; ends_at: string; status: string; location?: string | null }
export interface WorkerLike { id: string; name: string; role?: string; credentials?: string; hours?: number }

export const hoursBetween = (a: string, b: string) =>
  Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000)

/** Indicative SCHADS-style penalty multiplier (flag only — verify award/EA). */
export function penaltyMultiplier(startsAt: string): { multiplier: number; label: string } {
  const d = new Date(startsAt)
  const day = d.getDay(); const hour = d.getHours()
  if (day === 0) return { multiplier: 2.0, label: 'Sunday penalty (indicative)' }
  if (day === 6) return { multiplier: 1.5, label: 'Saturday penalty (indicative)' }
  if (hour >= 20 || hour < 6) return { multiplier: 1.15, label: 'Night span loading (indicative)' }
  if (hour >= 18) return { multiplier: 1.125, label: 'Evening span loading (indicative)' }
  return { multiplier: 1.0, label: 'Ordinary time' }
}

export interface RosterFlag { shiftId: string; level: 'block' | 'warn' | 'info'; message: string }

/** Overlap, short turnaround, long stretch and minimum-engagement flags. */
export function rosterFlags(shifts: ShiftLike[]): RosterFlag[] {
  const flags: RosterFlag[] = []
  const byWorker = new Map<string, ShiftLike[]>()
  for (const s of shifts) {
    if (!s.worker || /cancel/i.test(s.status)) continue
    byWorker.set(s.worker, [...(byWorker.get(s.worker) ?? []), s])
    const h = hoursBetween(s.starts_at, s.ends_at)
    if (h > 0 && h < 2) flags.push({ shiftId: s.id, level: 'warn', message: `Short engagement ${h.toFixed(1)}h — check minimum engagement rules.` })
    if (h > 12) flags.push({ shiftId: s.id, level: 'warn', message: `Long stretch ${h.toFixed(1)}h — fatigue review required.` })
  }
  for (const [worker, list] of byWorker) {
    const sorted = [...list].sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    for (let i = 1; i < sorted.length; i++) {
      const prevEnd = new Date(sorted[i - 1].ends_at).getTime()
      const start = new Date(sorted[i].starts_at).getTime()
      if (start < prevEnd) flags.push({ shiftId: sorted[i].id, level: 'block', message: `${worker} is double-booked — shifts overlap.` })
      else if (start - prevEnd < 8 * 3_600_000) flags.push({ shiftId: sorted[i].id, level: 'warn', message: `${worker} has under 8h turnaround — fatigue/award check.` })
    }
    const weekHours = sorted.reduce((t, s) => t + hoursBetween(s.starts_at, s.ends_at), 0)
    if (weekHours > 38) flags.push({ shiftId: sorted[0].id, level: 'info', message: `${worker} rostered ${weekHours.toFixed(1)}h in view — overtime threshold check.` })
  }
  return flags
}

/** Score workers for an open shift: credentials text, load, familiarity. */
export function matchWorkers(shift: ShiftLike, workers: WorkerLike[], allShifts: ShiftLike[]) {
  return workers.map((w) => {
    let score = 50; const reasons: string[] = []
    const cred = (w.credentials ?? '').toLowerCase()
    if (/expired|lapsed/.test(cred)) { score -= 60; reasons.push('credential expired — blocked') }
    else if (/screening|wwvp|wwcc/.test(cred)) { score += 15; reasons.push('screening current') }
    if (/first aid|hltaid/.test(cred)) { score += 8; reasons.push('first aid current') }
    if (/medication/.test(cred)) { score += 8; reasons.push('medication competent') }
    const load = w.hours ?? 0
    if (load < 20) { score += 12; reasons.push('capacity available') }
    if (load > 38) { score -= 18; reasons.push('already over 38h') }
    const familiar = allShifts.some((s) => s.worker === w.name && s.participant && s.participant === shift.participant)
    if (familiar) { score += 20; reasons.push('knows this participant') }
    const clash = allShifts.some((s) => s.worker === w.name && s.id !== shift.id &&
      new Date(s.starts_at) < new Date(shift.ends_at) && new Date(shift.starts_at) < new Date(s.ends_at))
    if (clash) { score -= 100; reasons.push('clashes with another shift') }
    return { worker: w, score: Math.max(0, Math.min(100, score)), reasons }
  }).sort((a, b) => b.score - a.score)
}

export interface ClaimLine { participant: string; date: string; supportItem: string; hours: number; unitPrice: number; total: number; issues: string[] }

/** Validate NDIS-style claim lines before export (price-guide check is indicative). */
export function validateClaims(lines: Omit<ClaimLine, 'total' | 'issues'>[], priceCaps: Record<string, number> = {}): ClaimLine[] {
  const seen = new Set<string>()
  return lines.map((l) => {
    const issues: string[] = []
    const total = Math.round(l.hours * l.unitPrice * 100) / 100
    if (l.hours <= 0) issues.push('zero/negative hours')
    if (l.hours > 24) issues.push('over 24h in one line')
    if (!/^\d{2}_\d{3}_\d{4}_\d_\d$/.test(l.supportItem)) issues.push('support item format looks wrong')
    const cap = priceCaps[l.supportItem]
    if (cap && l.unitPrice > cap) issues.push(`unit price above cap ${moneyAUD(cap)}`)
    const key = `${l.participant}|${l.date}|${l.supportItem}|${l.hours}`
    if (seen.has(key)) issues.push('possible duplicate line'); seen.add(key)
    if (new Date(l.date) > new Date()) issues.push('future-dated service')
    return { ...l, total, issues }
  })
}

export function fundingForecast(budget: number, spent: number, planStart: string, planEnd: string) {
  const now = Date.now(); const start = new Date(planStart).getTime(); const end = new Date(planEnd).getTime()
  const elapsed = Math.min(1, Math.max(0, (now - start) / Math.max(1, end - start)))
  const usedPct = budget > 0 ? spent / budget : 0
  const projected = elapsed > 0.05 ? spent / elapsed : spent
  const daysLeft = Math.max(0, Math.round((end - now) / 86_400_000))
  const dailyBurn = elapsed > 0 ? spent / Math.max(1, (now - start) / 86_400_000) : 0
  const runOutDays = dailyBurn > 0 ? Math.floor((budget - spent) / dailyBurn) : Infinity
  return {
    remaining: budget - spent, usedPct, elapsedPct: elapsed, projected,
    daysLeft, runOutDays,
    status: usedPct > elapsed + 0.15 ? 'overspending pace' : usedPct < elapsed - 0.2 ? 'underspending pace' : 'on pace',
  }
}

export type ReportableKind = 'death' | 'serious injury' | 'abuse or neglect' | 'unlawful contact' | 'restrictive practice' | 'other'
export function reportableTriage(text: string): { kind: ReportableKind; reportable: boolean; action: string } {
  const t = text.toLowerCase()
  const rules: [RegExp, ReportableKind][] = [
    [/death|deceased|passed away/, 'death'],
    [/fracture|hospital|serious injury|head injury|unconscious/, 'serious injury'],
    [/abuse|neglect|assault|hit|struck/, 'abuse or neglect'],
    [/sexual|unlawful contact|indecent/, 'unlawful contact'],
    [/restraint|seclusion|restrictive|sedation|locked/, 'restrictive practice'],
  ]
  for (const [re, kind] of rules) if (re.test(t)) return {
    kind, reportable: true,
    action: 'Escalate to manager immediately. NDIS reportable incidents require notification to the NDIS Quality and Safeguards Commission within required timeframes — follow organisational policy now.',
  }
  return { kind: 'other', reportable: false, action: 'Log, notify coordinator, complete follow-ups. Re-triage if new facts emerge.' }
}

export function credentialStatus(expiresAt: string) {
  const days = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 86_400_000)
  return { days, status: days < 0 ? 'expired' : days <= 30 ? 'expiring soon' : days <= 90 ? 'renewal window' : 'current' }
}

export function toCSV(rows: Record<string, string | number>[]): string {
  if (!rows.length) return ''
  const headers = Object.keys(rows[0])
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h] ?? '')).join(','))].join('\n')
}

export function downloadCSV(filename: string, rows: Record<string, string | number>[]) {
  const blob = new Blob([toCSV(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/** Offline queue: actions captured without coverage, synced later by hand. */
export interface QueuedAction { id: string; kind: string; label: string; at: string; payload: Record<string, string> }
const QUEUE_KEY = 'fs-offline-queue'
const queueKey = (scope?: string) => scope ? `${QUEUE_KEY}:${scope}` : QUEUE_KEY
export const loadQueue = (scope?: string): QueuedAction[] => {
  try { return JSON.parse(localStorage.getItem(queueKey(scope)) ?? '[]') } catch { return [] }
}
export const saveQueue = (q: QueuedAction[], scope?: string) =>
  localStorage.setItem(queueKey(scope), JSON.stringify(q))
export function enqueue(kind: string, label: string, payload: Record<string, string> = {}, scope?: string) {
  const q = loadQueue(scope)
  q.push({ id: crypto.randomUUID(), kind, label, at: new Date().toISOString(), payload })
  saveQueue(q, scope)
  return q
}
