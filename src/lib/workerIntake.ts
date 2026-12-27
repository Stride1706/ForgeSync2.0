// ForgeSync — worker intake / onboarding model (pure helpers, no I/O).
//
// One WorkerIntakeData object is the whole onboarding record for a worker in
// ONE organisation. It maps onto public.worker_intakes (migration 0020):
//
//   row.organisation_id  <- data.organisationId   (tenant, immutable)
//   row.user_id          <- data.userId           (profiles.id, null until
//                                                  the invite is accepted)
//   row.email            <- data.contact.email    (invite-bound, lowercased)
//   row.status           <- data.status
//   row.data             <- everything EXCEPT data.sensitive
//   row.sensitive_data   <- data.sensitive only (bank / tax / super)
//
// Use splitForStorage() / mergeFromStorage() for that mapping — never put
// the sensitive block inside `data`, and never export it raw (see
// exportSafeSummary). Australian English throughout; dates are ISO
// date-only strings (YYYY-MM-DD) unless named *At.

export type OnboardingStatus = 'invited' | 'documents' | 'checks' | 'approved' | 'active'

export const ONBOARDING_STATUSES: { id: OnboardingStatus; label: string; hint: string }[] = [
  { id: 'invited', label: 'Invited', hint: 'Invite sent; waiting for the worker to start their details.' },
  { id: 'documents', label: 'Documents', hint: 'Worker is supplying identity, certificates and payroll details.' },
  { id: 'checks', label: 'Checks', hint: 'Coordinator/admin is sighting and verifying documents and clearances.' },
  { id: 'approved', label: 'Approved', hint: 'All required checks verified; ready to roster once activated.' },
  { id: 'active', label: 'Active', hint: 'Onboarded and available for rostering.' },
]

export const onboardingStatusLabel = (s: string): string =>
  ONBOARDING_STATUSES.find((x) => x.id === s)?.label ?? s

/** App roles a worker intake may be created for (mirrors public.app_role). */
export type WorkerAppRole = 'developer' | 'org_admin' | 'coordinator' | 'support_worker'
export const WORKER_APP_ROLES: { id: WorkerAppRole; label: string }[] = [
  { id: 'support_worker', label: 'Support Worker' },
  { id: 'coordinator', label: 'Coordinator' },
  { id: 'org_admin', label: 'Organisation Admin' },
  { id: 'developer', label: 'Developer' },
]

export type EmploymentType = 'casual' | 'part_time' | 'full_time' | 'fixed_term' | 'contractor' | 'volunteer'
export const EMPLOYMENT_TYPES: { id: EmploymentType; label: string }[] = [
  { id: 'casual', label: 'Casual' },
  { id: 'part_time', label: 'Part-time' },
  { id: 'full_time', label: 'Full-time' },
  { id: 'fixed_term', label: 'Fixed term' },
  { id: 'contractor', label: 'Contractor (ABN)' },
  { id: 'volunteer', label: 'Volunteer' },
]

export const AU_STATES = ['TAS', 'VIC', 'NSW', 'QLD', 'SA', 'WA', 'NT', 'ACT'] as const

export type WeekDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'
export const WEEK_DAYS: WeekDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export const SHIFT_TYPES = [
  'Morning', 'Afternoon', 'Evening', 'Active night', 'Sleepover',
  'Weekend', 'Public holiday', 'Short notice / cover', 'Community access', 'SIL / in-home',
] as const

export const SKILL_SUGGESTIONS = [
  'Personal care', 'Manual handling', 'Hoist transfers', 'Medication administration',
  'Behaviour support', 'De-escalation', 'Mental health support', 'Youth mentoring',
  'Community access', 'Transport / driving', 'Meal preparation', 'Domestic assistance',
  'PEG feeding', 'Epilepsy management', 'Diabetes support', 'Auslan',
  'Aged home care', 'Dementia support', 'Palliative support', 'Incident reporting',
] as const

// ------------------------------------------------------------- credentials

export type CredentialKind =
  | 'wwvp' | 'ndis_screening' | 'first_aid' | 'cpr'
  | 'driver_licence' | 'police_check' | 'other'

export const CREDENTIAL_KINDS: {
  id: CredentialKind; label: string; short: string; required: boolean
  /** Typical validity, for the "suggest expiry" hint only — never auto-applied. */
  typicalMonths: number | null; numberLabel: string
}[] = [
  { id: 'wwvp', label: 'Working with Vulnerable People (WWVP)', short: 'WWVP', required: true, typicalMonths: 36, numberLabel: 'WWVP card number' },
  { id: 'ndis_screening', label: 'NDIS Worker Screening Check', short: 'NDIS screening', required: true, typicalMonths: 60, numberLabel: 'NDIS screening ID' },
  { id: 'first_aid', label: 'First Aid (HLTAID011)', short: 'First Aid', required: true, typicalMonths: 36, numberLabel: 'Certificate number' },
  { id: 'cpr', label: 'CPR (HLTAID009)', short: 'CPR', required: true, typicalMonths: 12, numberLabel: 'Certificate number' },
  { id: 'driver_licence', label: 'Driver licence', short: 'Licence', required: false, typicalMonths: null, numberLabel: 'Licence number' },
  { id: 'police_check', label: 'National Police Check', short: 'Police check', required: true, typicalMonths: 36, numberLabel: 'Reference number' },
  { id: 'other', label: 'Other qualification / certificate', short: 'Other', required: false, typicalMonths: null, numberLabel: 'Certificate number' },
]

export const credentialKindLabel = (kind: string): string =>
  CREDENTIAL_KINDS.find((c) => c.id === kind)?.label ?? kind

export interface Qualification {
  id: string
  kind: CredentialKind
  /** Display name; for kind='other' this is the qualification title. */
  label: string
  /** Card/certificate number. Treated as private: masked in summaries. */
  number: string
  issuedDate: string // YYYY-MM-DD or ''
  expiryDate: string // YYYY-MM-DD or '' (no expiry recorded)
  verified: boolean
  verifiedBy: string
  notes: string
}

let qualSeq = 0
export const newQualification = (kind: CredentialKind): Qualification => ({
  id: `qual-${Date.now().toString(36)}-${(qualSeq += 1)}`,
  kind,
  label: kind === 'other' ? '' : credentialKindLabel(kind),
  number: '', issuedDate: '', expiryDate: '',
  verified: false, verifiedBy: '', notes: '',
})

// ---------------------------------------------------------------- checklist

export type ChecklistCategory = 'invite' | 'documents' | 'checks' | 'payroll' | 'induction'
export interface ChecklistItem {
  id: string
  label: string
  category: ChecklistCategory
  /** Who may tick it: the worker themselves, or a manager verifying. */
  owner: 'worker' | 'manager'
  required: boolean
  done: boolean
  doneAt: string // ISO timestamp or ''
  doneBy: string
  notes: string
}

export const defaultChecklist = (): ChecklistItem[] => {
  const item = (
    id: string, label: string, category: ChecklistCategory,
    owner: 'worker' | 'manager', required = true,
  ): ChecklistItem => ({ id, label, category, owner, required, done: false, doneAt: '', doneBy: '', notes: '' })
  return [
    item('invite-sent', 'Invitation sent to worker email', 'invite', 'manager'),
    item('account-created', 'Worker account created and invite accepted', 'invite', 'worker'),
    item('identity-supplied', 'Photo ID supplied', 'documents', 'worker'),
    item('identity-verified', 'Photo ID sighted and verified', 'checks', 'manager'),
    item('wwvp-sighted', 'WWVP card sighted and in date', 'checks', 'manager'),
    item('ndis-sighted', 'NDIS Worker Screening clearance sighted', 'checks', 'manager'),
    item('police-sighted', 'Police check sighted', 'checks', 'manager'),
    item('first-aid-sighted', 'First Aid and CPR certificates sighted and in date', 'checks', 'manager'),
    item('licence-sighted', 'Driver licence sighted (if driving participants)', 'checks', 'manager', false),
    item('qualifications-sighted', 'Qualifications / certificates sighted', 'documents', 'manager', false),
    item('bank-supplied', 'Bank details supplied', 'payroll', 'worker'),
    item('tax-supplied', 'Tax file number declaration supplied', 'payroll', 'worker'),
    item('super-supplied', 'Superannuation choice supplied', 'payroll', 'worker'),
    item('emergency-contact', 'Emergency contact recorded', 'documents', 'worker'),
    item('availability-confirmed', 'Availability and areas confirmed', 'documents', 'worker'),
    item('induction-booked', 'Induction booked', 'induction', 'manager'),
    item('policies-acknowledged', 'Policies and code of conduct acknowledged', 'induction', 'worker'),
    item('roster-ready', 'Approved and ready to roster', 'induction', 'manager'),
  ]
}

// ------------------------------------------------------------------- model

export interface SensitiveData {
  bank: { accountName: string; bsb: string; accountNumber: string }
  tax: {
    tfn: string
    /** '' = not yet declared. */
    taxFreeThreshold: '' | 'yes' | 'no'
    studyLoan: '' | 'yes' | 'no'
    residency: '' | 'resident' | 'non_resident' | 'working_holiday'
    /** Contractors only. */
    abn: string
  }
  superannuation: { fundName: string; memberNumber: string; usi: string; choiceFormReceived: boolean }
  /** Visa / work-rights detail. The status summary lives in employment. */
  workRightsDetail: string
}

export const emptySensitive = (): SensitiveData => ({
  bank: { accountName: '', bsb: '', accountNumber: '' },
  tax: { tfn: '', taxFreeThreshold: '', studyLoan: '', residency: '', abn: '' },
  superannuation: { fundName: '', memberNumber: '', usi: '', choiceFormReceived: false },
  workRightsDetail: '',
})

export interface WorkerIntakeData {
  id?: string
  organisationId: string
  /** profiles.id once the worker has an account; null while only invited. */
  userId: string | null
  status: OnboardingStatus
  identity: {
    firstName: string; lastName: string; preferredName: string
    dateOfBirth: string; pronouns: string
  }
  contact: { email: string; phone: string; alternatePhone: string }
  address: { line1: string; line2: string; suburb: string; state: string; postcode: string }
  employment: {
    role: WorkerAppRole
    jobTitle: string
    employmentType: EmploymentType
    startDate: string
    hoursPerFortnight: number | null
    coordinator: string
    workRights: '' | 'citizen' | 'permanent_resident' | 'visa_with_work_rights' | 'other'
    visaExpiryDate: string
  }
  qualifications: Qualification[]
  availability: {
    days: WeekDay[]
    shiftTypes: string[]
    earliestStart: string // HH:MM or ''
    latestFinish: string
    maxHoursPerWeek: number | null
    sleepovers: boolean
    notes: string
  }
  preferences: {
    areas: string[]
    maxTravelKm: number | null
    hasVehicle: boolean
    transportNotes: string
    participantPreferences: string
    communication: string
  }
  skills: {
    skills: string[]
    languages: { language: string; proficiency: '' | 'basic' | 'conversational' | 'fluent' | 'native' }[]
    experienceYears: number | null
    experienceSummary: string
  }
  emergencyContact: { name: string; relationship: string; phone: string; alternatePhone: string }
  sensitive: SensitiveData
  checklist: ChecklistItem[]
  notes: string
  createdAt?: string
  updatedAt?: string
}

export function emptyWorkerIntake(partial?: Partial<WorkerIntakeData>): WorkerIntakeData {
  const base: WorkerIntakeData = {
    organisationId: '',
    userId: null,
    status: 'invited',
    identity: { firstName: '', lastName: '', preferredName: '', dateOfBirth: '', pronouns: '' },
    contact: { email: '', phone: '', alternatePhone: '' },
    address: { line1: '', line2: '', suburb: '', state: 'TAS', postcode: '' },
    employment: {
      role: 'support_worker', jobTitle: 'Support Worker', employmentType: 'casual',
      startDate: '', hoursPerFortnight: null, coordinator: '', workRights: '', visaExpiryDate: '',
    },
    qualifications: CREDENTIAL_KINDS.filter((c) => c.id !== 'other').map((c) => newQualification(c.id)),
    availability: { days: [], shiftTypes: [], earliestStart: '', latestFinish: '', maxHoursPerWeek: null, sleepovers: false, notes: '' },
    preferences: { areas: [], maxTravelKm: null, hasVehicle: false, transportNotes: '', participantPreferences: '', communication: '' },
    skills: { skills: [], languages: [], experienceYears: null, experienceSummary: '' },
    emergencyContact: { name: '', relationship: '', phone: '', alternatePhone: '' },
    sensitive: emptySensitive(),
    checklist: defaultChecklist(),
    notes: '',
  }
  if (!partial) return base
  // Shallow-merge each section so a stored/partial record can never leave a
  // section undefined for the form.
  return {
    ...base, ...partial,
    identity: { ...base.identity, ...partial.identity },
    contact: { ...base.contact, ...partial.contact },
    address: { ...base.address, ...partial.address },
    employment: { ...base.employment, ...partial.employment },
    availability: { ...base.availability, ...partial.availability },
    preferences: { ...base.preferences, ...partial.preferences },
    skills: { ...base.skills, ...partial.skills },
    emergencyContact: { ...base.emergencyContact, ...partial.emergencyContact },
    sensitive: {
      ...base.sensitive, ...partial.sensitive,
      bank: { ...base.sensitive.bank, ...partial.sensitive?.bank },
      tax: { ...base.sensitive.tax, ...partial.sensitive?.tax },
      superannuation: { ...base.sensitive.superannuation, ...partial.sensitive?.superannuation },
    },
    qualifications: partial.qualifications?.length ? partial.qualifications : base.qualifications,
    checklist: partial.checklist?.length ? partial.checklist : base.checklist,
  }
}

export const workerFullName = (d: Pick<WorkerIntakeData, 'identity'>): string =>
  `${d.identity.preferredName || d.identity.firstName} ${d.identity.lastName}`.trim()

export const normaliseEmail = (email: string): string => email.trim().toLowerCase()
export const normaliseName = (name: string): string =>
  name.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const digitsOnly = (v: string): string => v.replace(/\D/g, '')

// ------------------------------------------------------- storage mapping

/** Row shape of public.worker_intakes (migration 0020). */
export interface WorkerIntakeRow {
  id?: string
  organisation_id: string
  user_id: string | null
  email: string
  status: OnboardingStatus
  data: Record<string, unknown>
  sensitive_data: Record<string, unknown>
  created_at?: string
  updated_at?: string
}

/**
 * Split for storage: `data` NEVER contains the sensitive block, so a plain
 * select of the non-sensitive columns (or an org backup/export) cannot leak
 * bank/tax/super details by accident.
 */
export function splitForStorage(d: WorkerIntakeData): WorkerIntakeRow {
  const { sensitive, organisationId, userId, status, id, createdAt, updatedAt, ...rest } = d
  return {
    ...(id ? { id } : {}),
    organisation_id: organisationId,
    user_id: userId,
    email: normaliseEmail(d.contact.email),
    status,
    data: rest as unknown as Record<string, unknown>,
    sensitive_data: sensitive as unknown as Record<string, unknown>,
    ...(createdAt ? { created_at: createdAt } : {}),
    ...(updatedAt ? { updated_at: updatedAt } : {}),
  }
}

export function mergeFromStorage(row: Partial<WorkerIntakeRow> & Record<string, unknown>): WorkerIntakeData {
  const data = (row.data ?? {}) as Partial<WorkerIntakeData>
  const merged = emptyWorkerIntake({
    ...data,
    id: (row.id as string) ?? data.id,
    organisationId: (row.organisation_id as string) ?? data.organisationId ?? '',
    userId: (row.user_id as string | null) ?? data.userId ?? null,
    status: (row.status as OnboardingStatus) ?? data.status ?? 'invited',
    sensitive: (row.sensitive_data ?? {}) as unknown as SensitiveData,
    createdAt: row.created_at as string | undefined,
    updatedAt: row.updated_at as string | undefined,
  })
  if (row.email && !merged.contact.email) merged.contact.email = row.email as string
  return merged
}

/** Draft-safe copy: sensitive fields blanked, so localStorage never holds them. */
export function stripSensitive(d: WorkerIntakeData): WorkerIntakeData {
  return { ...d, sensitive: emptySensitive() }
}

export const hasSensitiveData = (s: SensitiveData): boolean =>
  Boolean(
    s.bank.accountNumber || s.bank.bsb || s.tax.tfn || s.tax.abn ||
    s.superannuation.memberNumber || s.superannuation.fundName || s.workRightsDetail,
  )

// ------------------------------------------------------------ masked views

const maskTail = (value: string, keep: number): string => {
  const v = value.trim()
  if (!v) return '—'
  if (v.length <= keep) return '•••'
  return `•••${v.slice(-keep)}`
}
export const maskBsb = (bsb: string): string => {
  const d = digitsOnly(bsb)
  return d ? `•••-${d.slice(-3)}` : '—'
}
export const maskAccountNumber = (n: string): string => maskTail(digitsOnly(n), 3)
export const maskTfn = (tfn: string): string => maskTail(digitsOnly(tfn), 3)
export const maskMemberNumber = (n: string): string => maskTail(n, 3)
export const maskCredentialNumber = (n: string): string => maskTail(n, 4)

export interface MaskedSensitiveSummary {
  bank: string
  tax: string
  superannuation: string
  supplied: { bank: boolean; tax: boolean; superannuation: boolean }
}

export function maskedSensitiveSummary(s: SensitiveData): MaskedSensitiveSummary {
  return {
    bank: s.bank.accountNumber
      ? `${s.bank.accountName || 'Account'} · BSB ${maskBsb(s.bank.bsb)} · acct ${maskAccountNumber(s.bank.accountNumber)}`
      : 'Not supplied',
    tax: s.tax.tfn
      ? `TFN ${maskTfn(s.tax.tfn)}${s.tax.taxFreeThreshold ? ` · tax-free threshold: ${s.tax.taxFreeThreshold}` : ''}`
      : s.tax.abn ? `ABN ${maskTail(digitsOnly(s.tax.abn), 3)}` : 'Not supplied',
    superannuation: s.superannuation.fundName || s.superannuation.memberNumber
      ? `${s.superannuation.fundName || 'Fund'} · member ${maskMemberNumber(s.superannuation.memberNumber)}`
      : 'Not supplied',
    supplied: {
      bank: Boolean(s.bank.bsb && s.bank.accountNumber),
      tax: Boolean(s.tax.tfn || s.tax.abn),
      superannuation: Boolean(s.superannuation.fundName || s.superannuation.memberNumber),
    },
  }
}

// -------------------------------------------------------------- expiry

export type ExpiryLevel = 'expired' | 'within30' | 'within60' | 'within90' | 'ok' | 'missing' | 'no_expiry'

export interface ExpiryAlert {
  qualificationId: string
  kind: CredentialKind
  label: string
  expiryDate: string
  /** Whole days until expiry; negative when already expired. Null if none. */
  daysUntil: number | null
  level: ExpiryLevel
  message: string
}

const DAY_MS = 86_400_000
/** Date-only arithmetic in UTC so timezones never shift an expiry by a day. */
export function daysUntilDate(dateOnly: string, today: Date = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return null
  const [y, m, d] = dateOnly.split('-').map(Number)
  const target = Date.UTC(y, m - 1, d)
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((target - base) / DAY_MS)
}

export function expiryLevel(daysUntil: number | null): ExpiryLevel {
  if (daysUntil === null) return 'no_expiry'
  if (daysUntil < 0) return 'expired'
  if (daysUntil <= 30) return 'within30'
  if (daysUntil <= 60) return 'within60'
  if (daysUntil <= 90) return 'within90'
  return 'ok'
}

export const EXPIRY_BADGES: Record<ExpiryLevel, { text: string; tone: 'red' | 'amber' | 'blue' | 'green' | 'slate' }> = {
  expired: { text: 'Expired', tone: 'red' },
  within30: { text: 'Expires ≤30 days', tone: 'red' },
  within60: { text: 'Expires ≤60 days', tone: 'amber' },
  within90: { text: 'Expires ≤90 days', tone: 'amber' },
  ok: { text: 'In date', tone: 'green' },
  missing: { text: 'Not recorded', tone: 'slate' },
  no_expiry: { text: 'No expiry recorded', tone: 'slate' },
}

const fmtAuDate = (dateOnly: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) return dateOnly || '—'
  const [y, m, d] = dateOnly.split('-')
  return `${d}/${m}/${y}`
}
export { fmtAuDate }

/**
 * Expiry alerts for every qualification, most urgent first. Required kinds
 * with nothing recorded come back as level 'missing' so rostering blocks
 * are visible before approval. Pass includeOk=false for an alerts-only list.
 */
export function expiryAlerts(
  input: WorkerIntakeData | Qualification[],
  opts?: { today?: Date; includeOk?: boolean },
): ExpiryAlert[] {
  const quals = Array.isArray(input) ? input : input.qualifications
  const today = opts?.today ?? new Date()
  const alerts: ExpiryAlert[] = []
  for (const q of quals) {
    const label = q.label || credentialKindLabel(q.kind)
    const recorded = Boolean(q.number || q.issuedDate || q.expiryDate || q.verified)
    if (!recorded) {
      if (CREDENTIAL_KINDS.find((c) => c.id === q.kind)?.required) {
        alerts.push({
          qualificationId: q.id, kind: q.kind, label, expiryDate: '',
          daysUntil: null, level: 'missing',
          message: `${label} not recorded — required before approval.`,
        })
      }
      continue
    }
    const days = daysUntilDate(q.expiryDate, today)
    const level = expiryLevel(days)
    if (level === 'ok' && !opts?.includeOk) continue
    const message =
      level === 'expired' ? `${label} expired ${fmtAuDate(q.expiryDate)} (${Math.abs(days ?? 0)} days ago) — do not roster until renewed.`
      : level === 'no_expiry' ? `${label} recorded with no expiry date — add one so renewal alerts work.`
      : level === 'ok' ? `${label} in date until ${fmtAuDate(q.expiryDate)}.`
      : `${label} expires ${fmtAuDate(q.expiryDate)} (in ${days} days) — book renewal now.`
    alerts.push({ qualificationId: q.id, kind: q.kind, label, expiryDate: q.expiryDate, daysUntil: days, level, message })
  }
  const rank: Record<ExpiryLevel, number> = { expired: 0, missing: 1, within30: 2, within60: 3, within90: 4, no_expiry: 5, ok: 6 }
  return alerts.sort((a, b) =>
    rank[a.level] - rank[b.level] || (a.daysUntil ?? 9999) - (b.daysUntil ?? 9999))
}

/** True when a required clearance is expired/missing — block approval. */
export const hasBlockingExpiry = (d: WorkerIntakeData, today?: Date): boolean =>
  expiryAlerts(d, { today }).some((a) => a.level === 'expired' || a.level === 'missing')

// ----------------------------------------------------------- completeness

export interface CompletenessSection { id: string; label: string; percent: number; missing: string[] }
export interface Completeness { percent: number; sections: CompletenessSection[]; missing: string[] }

const pct = (done: number, total: number): number =>
  total === 0 ? 100 : Math.round((done / total) * 100)

/**
 * Weighted completeness. Sensitive payroll fields count by default; pass
 * includeSensitive=false when the viewer may not see that section (e.g. a
 * coordinator) so the percentage is not silently understated.
 */
export function completeness(d: WorkerIntakeData, opts?: { includeSensitive?: boolean }): Completeness {
  const sections: CompletenessSection[] = []
  const section = (id: string, label: string, checks: [boolean, string][], weight: number) => {
    const missing = checks.filter(([ok]) => !ok).map(([, name]) => name)
    sections.push({ id, label, percent: pct(checks.length - missing.length, checks.length), missing })
    return weight
  }
  const weights: number[] = []
  weights.push(section('identity', 'Identity & contact', [
    [Boolean(d.identity.firstName.trim()), 'First name'],
    [Boolean(d.identity.lastName.trim()), 'Last name'],
    [Boolean(d.identity.dateOfBirth), 'Date of birth'],
    [Boolean(d.contact.email.trim()), 'Email'],
    [Boolean(d.contact.phone.trim()), 'Phone'],
    [Boolean(d.address.suburb.trim()), 'Suburb'],
    [Boolean(d.address.postcode.trim()), 'Postcode'],
  ], 20))
  weights.push(section('employment', 'Role & employment', [
    [Boolean(d.employment.jobTitle.trim()), 'Job title'],
    [Boolean(d.employment.employmentType), 'Employment type'],
    [Boolean(d.employment.startDate), 'Start date'],
    [Boolean(d.employment.workRights), 'Work rights'],
  ], 10))
  const requiredKinds = CREDENTIAL_KINDS.filter((c) => c.required)
  weights.push(section('qualifications', 'Qualifications & checks',
    requiredKinds.map((c): [boolean, string] => {
      const q = d.qualifications.find((x) => x.kind === c.id)
      const days = q ? daysUntilDate(q.expiryDate) : null
      return [Boolean(q && (q.number || q.expiryDate) && (days === null || days >= 0)), `${c.short} in date`]
    }), 25))
  weights.push(section('availability', 'Availability & areas', [
    [d.availability.days.length > 0, 'Available days'],
    [d.availability.shiftTypes.length > 0, 'Shift types'],
    [d.preferences.areas.length > 0, 'Work areas'],
  ], 15))
  weights.push(section('skills', 'Skills & languages', [
    [d.skills.skills.length > 0, 'Skills'],
    [Boolean(d.skills.experienceSummary.trim()) || d.skills.experienceYears !== null, 'Experience'],
  ], 10))
  weights.push(section('emergency', 'Emergency contact', [
    [Boolean(d.emergencyContact.name.trim()), 'Emergency contact name'],
    [Boolean(d.emergencyContact.phone.trim()), 'Emergency contact phone'],
  ], 10))
  if (opts?.includeSensitive !== false) {
    const supplied = maskedSensitiveSummary(d.sensitive).supplied
    weights.push(section('payroll', 'Bank, tax & super', [
      [supplied.bank, 'Bank details'],
      [supplied.tax, 'TFN / ABN'],
      [supplied.superannuation, 'Superannuation'],
    ], 10))
  }
  const totalWeight = weights.reduce((a, b) => a + b, 0)
  const percent = Math.round(
    sections.reduce((sum, s, i) => sum + s.percent * weights[i], 0) / totalWeight,
  )
  return { percent, sections, missing: sections.flatMap((s) => s.missing) }
}

export const checklistProgress = (items: ChecklistItem[]): { done: number; total: number; percent: number; requiredOutstanding: ChecklistItem[] } => {
  const done = items.filter((i) => i.done).length
  return {
    done, total: items.length, percent: pct(done, items.length),
    requiredOutstanding: items.filter((i) => i.required && !i.done),
  }
}

/** Suggested next status from checklist + completeness. Advisory only. */
export function suggestedStatus(d: WorkerIntakeData): OnboardingStatus {
  const { requiredOutstanding } = checklistProgress(d.checklist)
  if (d.status === 'active') return 'active'
  if (requiredOutstanding.length === 0 && !hasBlockingExpiry(d)) {
    return d.status === 'approved' ? 'approved' : 'approved'
  }
  const checksOutstanding = requiredOutstanding.some((i) => i.category === 'checks')
  const docsOutstanding = requiredOutstanding.some((i) => i.category === 'documents' || i.category === 'payroll')
  if (!docsOutstanding && checksOutstanding) return 'checks'
  if (d.checklist.some((i) => i.done)) return 'documents'
  return 'invited'
}

// -------------------------------------------------------------- duplicates

/** Loose shape so App members / invitations / intakes can all be passed in. */
export interface ExistingWorkerRef {
  id?: string
  user_id?: string | null
  userId?: string | null
  name?: string
  full_name?: string
  email?: string
}

export interface DuplicateMatch {
  worker: ExistingWorkerRef
  reason: 'email' | 'name' | 'email_and_name'
  message: string
}

export function findDuplicates(
  candidate: Pick<WorkerIntakeData, 'id' | 'userId' | 'identity' | 'contact'>,
  existing: ExistingWorkerRef[],
): DuplicateMatch[] {
  const email = normaliseEmail(candidate.contact.email)
  const name = normaliseName(`${candidate.identity.firstName} ${candidate.identity.lastName}`)
  const matches: DuplicateMatch[] = []
  for (const w of existing) {
    if (candidate.id && w.id === candidate.id) continue
    if (candidate.userId && (w.user_id === candidate.userId || w.userId === candidate.userId)) continue
    const sameEmail = Boolean(email) && normaliseEmail(w.email ?? '') === email
    const sameName = Boolean(name) && normaliseName(w.name ?? w.full_name ?? '') === name
    if (!sameEmail && !sameName) continue
    const who = w.name ?? w.full_name ?? w.email ?? 'an existing worker'
    matches.push({
      worker: w,
      reason: sameEmail && sameName ? 'email_and_name' : sameEmail ? 'email' : 'name',
      message: sameEmail
        ? `Email already belongs to ${who} in this organisation.`
        : `A worker named ${who} already exists — check this is not the same person.`,
    })
  }
  return matches
}

// -------------------------------------------------------------- validation

export type IntakeErrors = Record<string, string>

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const isValidEmail = (v: string): boolean => EMAIL_RE.test(v.trim())
/** Australian mobile/landline, loose: 8–15 digits allowing +61 and spaces. */
export const isValidAuPhone = (v: string): boolean => {
  const d = digitsOnly(v)
  return d.length >= 8 && d.length <= 15
}
/** TFN checksum (weights 1,4,3,7,5,8,6,9,10; total divisible by 11). */
export function isValidTfn(v: string): boolean {
  const d = digitsOnly(v)
  if (d.length !== 8 && d.length !== 9) return false
  const weights = [1, 4, 3, 7, 5, 8, 6, 9, 10]
  const padded = d.padStart(9, '0')
  const total = padded.split('').reduce((sum, ch, i) => sum + Number(ch) * weights[i], 0)
  return total % 11 === 0
}
export const isValidBsb = (v: string): boolean => digitsOnly(v).length === 6
export const isValidAccountNumber = (v: string): boolean => {
  const d = digitsOnly(v)
  return d.length >= 6 && d.length <= 10
}
export const isValidAbn = (v: string): boolean => digitsOnly(v).length === 11

/**
 * Field errors keyed by dotted path (e.g. 'contact.email'). Only fields
 * that are present-but-wrong or required for the current status are
 * flagged, so an 'invited' record with just a name/email still saves.
 */
export function validateWorkerIntake(
  d: WorkerIntakeData,
  opts?: { requireComplete?: boolean; includeSensitive?: boolean },
): IntakeErrors {
  const errors: IntakeErrors = {}
  const requireComplete = opts?.requireComplete ?? (d.status === 'approved' || d.status === 'active')
  if (!d.identity.firstName.trim()) errors['identity.firstName'] = 'First name is required.'
  if (!d.identity.lastName.trim()) errors['identity.lastName'] = 'Last name is required.'
  if (!isValidEmail(d.contact.email)) errors['contact.email'] = 'Enter a valid email — the invite is bound to this address.'
  if (d.contact.phone && !isValidAuPhone(d.contact.phone)) errors['contact.phone'] = 'Enter a valid Australian phone number.'
  if (requireComplete && !d.contact.phone.trim()) errors['contact.phone'] = 'Phone is required before approval.'
  if (d.identity.dateOfBirth) {
    const days = daysUntilDate(d.identity.dateOfBirth)
    if (days === null) errors['identity.dateOfBirth'] = 'Enter date of birth as a valid date.'
    else if (days > 0) errors['identity.dateOfBirth'] = 'Date of birth cannot be in the future.'
  } else if (requireComplete) errors['identity.dateOfBirth'] = 'Date of birth is required before approval.'
  if (d.address.postcode && !/^\d{4}$/.test(d.address.postcode.trim())) {
    errors['address.postcode'] = 'Postcode must be 4 digits.'
  }
  if (d.employment.hoursPerFortnight !== null &&
      (d.employment.hoursPerFortnight < 0 || d.employment.hoursPerFortnight > 160)) {
    errors['employment.hoursPerFortnight'] = 'Hours per fortnight looks wrong (0–160).'
  }
  if (d.availability.maxHoursPerWeek !== null &&
      (d.availability.maxHoursPerWeek < 0 || d.availability.maxHoursPerWeek > 80)) {
    errors['availability.maxHoursPerWeek'] = 'Maximum hours per week looks wrong (0–80).'
  }
  if (d.employment.visaExpiryDate && (daysUntilDate(d.employment.visaExpiryDate) ?? 0) < 0) {
    errors['employment.visaExpiryDate'] = 'Visa/work-rights expiry has passed — check work rights before rostering.'
  }
  for (const q of d.qualifications) {
    if (q.issuedDate && q.expiryDate && q.expiryDate < q.issuedDate) {
      errors[`qualifications.${q.id}.expiryDate`] = `${q.label || credentialKindLabel(q.kind)} expiry is before its issue date.`
    }
    if (requireComplete && CREDENTIAL_KINDS.find((c) => c.id === q.kind)?.required) {
      const days = daysUntilDate(q.expiryDate)
      if (!q.number && !q.expiryDate) {
        errors[`qualifications.${q.id}`] = `${credentialKindLabel(q.kind)} is required before approval.`
      } else if (days !== null && days < 0) {
        errors[`qualifications.${q.id}.expiryDate`] = `${credentialKindLabel(q.kind)} has expired — renew before approval.`
      }
    }
  }
  if (d.emergencyContact.phone && !isValidAuPhone(d.emergencyContact.phone)) {
    errors['emergencyContact.phone'] = 'Enter a valid emergency contact phone.'
  }
  if (requireComplete && !d.emergencyContact.name.trim()) {
    errors['emergencyContact.name'] = 'Emergency contact is required before approval.'
  }
  if (opts?.includeSensitive !== false) {
    const s = d.sensitive
    if (s.bank.bsb && !isValidBsb(s.bank.bsb)) errors['sensitive.bank.bsb'] = 'BSB must be 6 digits.'
    if (s.bank.accountNumber && !isValidAccountNumber(s.bank.accountNumber)) {
      errors['sensitive.bank.accountNumber'] = 'Account number must be 6–10 digits.'
    }
    if (Boolean(s.bank.bsb) !== Boolean(s.bank.accountNumber)) {
      errors['sensitive.bank'] = 'Enter both BSB and account number, or leave both blank.'
    }
    if (s.tax.tfn && !isValidTfn(s.tax.tfn)) errors['sensitive.tax.tfn'] = 'That TFN does not pass the checksum — check the digits.'
    if (s.tax.abn && !isValidAbn(s.tax.abn)) errors['sensitive.tax.abn'] = 'ABN must be 11 digits.'
    if (d.employment.employmentType === 'contractor' && requireComplete && !s.tax.abn) {
      errors['sensitive.tax.abn'] = 'Contractors need an ABN recorded before approval.'
    }
  }
  return errors
}

export const isIntakeValid = (d: WorkerIntakeData, opts?: Parameters<typeof validateWorkerIntake>[1]): boolean =>
  Object.keys(validateWorkerIntake(d, opts)).length === 0

// ------------------------------------------------------------------ export

export interface ExportSafeSummary {
  name: string
  email: string
  phone: string
  suburb: string
  role: string
  jobTitle: string
  employmentType: string
  status: OnboardingStatus
  startDate: string
  completenessPercent: number
  availableDays: WeekDay[]
  shiftTypes: string[]
  areas: string[]
  skills: string[]
  languages: string[]
  qualifications: { label: string; expiryDate: string; verified: boolean; level: ExpiryLevel }[]
  expiryAlerts: string[]
  checklist: { done: number; total: number; percent: number }
  /** Present only when explicitly requested, and always masked — never raw. */
  sensitiveMasked?: MaskedSensitiveSummary
}

/**
 * Export/backup-safe summary. Sensitive bank/tax/super values, date of
 * birth, street address, emergency contact details and certificate numbers
 * are excluded by default. Even with includeSensitiveMasked the values stay
 * masked; there is deliberately no raw-export path in this module.
 */
export function exportSafeSummary(
  d: WorkerIntakeData,
  opts?: { includeSensitiveMasked?: boolean },
): ExportSafeSummary {
  const alerts = expiryAlerts(d, { includeOk: true })
  const levelById = new Map(alerts.map((a) => [a.qualificationId, a.level]))
  return {
    name: workerFullName(d),
    email: normaliseEmail(d.contact.email),
    phone: d.contact.phone,
    suburb: d.address.suburb,
    role: d.employment.role,
    jobTitle: d.employment.jobTitle,
    employmentType: d.employment.employmentType,
    status: d.status,
    startDate: d.employment.startDate,
    completenessPercent: completeness(d).percent,
    availableDays: d.availability.days,
    shiftTypes: d.availability.shiftTypes,
    areas: d.preferences.areas,
    skills: d.skills.skills,
    languages: d.skills.languages.filter((l) => l.language.trim()).map((l) => l.language.trim()),
    qualifications: d.qualifications
      .filter((q) => q.number || q.expiryDate || q.label)
      .map((q) => ({
        label: q.label || credentialKindLabel(q.kind),
        expiryDate: q.expiryDate,
        verified: q.verified,
        level: levelById.get(q.id) ?? 'no_expiry',
      })),
    expiryAlerts: expiryAlerts(d).map((a) => a.message),
    checklist: (() => {
      const p = checklistProgress(d.checklist)
      return { done: p.done, total: p.total, percent: p.percent }
    })(),
    ...(opts?.includeSensitiveMasked ? { sensitiveMasked: maskedSensitiveSummary(d.sensitive) } : {}),
  }
}
