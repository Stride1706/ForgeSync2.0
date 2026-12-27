// ForgeSync participant intake — pure data model, validation and shaping.
//
// Privacy model (the reason this file exists separately from participants):
// the live `participants` row is readable by an ASSIGNED support worker
// (migration 0010, can_access_participant), so it only ever carries the
// frontline-safe columns listed in LIVE_PARTICIPANT_COLUMNS below. Everything
// sensitive collected at intake — date of birth, NDIS number, phone, address,
// guardian/nominee details, funding, health detail, consent — lives in
// `participant_intakes.data` (jsonb, migration 0019), which is
// developer/org_admin/coordinator only. Support workers get NO access to
// intakes, in the UI (canEdit) or in RLS. Never copy jsonb intake fields
// onto the participants row to "make them visible" — widen the frontline
// summary fields (support_needs / communication / allergies /
// behaviour_strategies) instead, in words a worker legitimately needs.
//
// Nothing here talks to Supabase, sends anything, or leaves the browser.
// The parent wires onSave to: (1) upsert participant_intakes, and
// (2) on conversion to 'active', insert/update participants via
// intakeToParticipantRow() and stamp participant_intakes.participant_id.

export type IntakeStatus =
  | 'enquiry' | 'assessment' | 'approved' | 'active' | 'waitlist' | 'declined'

export const INTAKE_STATUSES: IntakeStatus[] = [
  'enquiry', 'assessment', 'approved', 'active', 'waitlist', 'declined',
]

export const INTAKE_STATUS_LABELS: Record<IntakeStatus, string> = {
  enquiry: 'Enquiry',
  assessment: 'Assessment',
  approved: 'Approved',
  active: 'Active participant',
  waitlist: 'Waitlist',
  declined: 'Declined',
}

export type IntakeStepId =
  | 'identity' | 'contacts' | 'address' | 'funding'
  | 'goals' | 'health' | 'communication' | 'consent'

export const INTAKE_STEPS: { id: IntakeStepId; label: string; description: string }[] = [
  { id: 'identity', label: 'Identity & referral', description: 'Who the person is, and how the enquiry reached you.' },
  { id: 'contacts', label: 'Contacts', description: 'How to reach the person, emergency contacts, guardian and nominee.' },
  { id: 'address', label: 'Address & living', description: 'Where support happens and who else is in the home.' },
  { id: 'funding', label: 'Funding & plan', description: 'Funding type, plan dates and budget categories.' },
  { id: 'goals', label: 'Goals & services', description: 'What the person wants, and the services requested.' },
  { id: 'health', label: 'Health, risks & support', description: 'Conditions, allergies, medication, risks and support needs.' },
  { id: 'communication', label: 'Communication & culture', description: 'How the person communicates, accessibility and personalisation.' },
  { id: 'consent', label: 'Consent & documents', description: 'Privacy, photo consent, document checklist and decision.' },
]

export type RiskLevel = 'low' | 'medium' | 'high'
export type PhotoConsent = '' | 'yes' | 'no' | 'ask_each_time'
export type YesNoUnknown = '' | 'yes' | 'no' | 'unknown'

export interface IntakeBudgetCategory {
  category: string
  amount: number | null
  notes: string
}

export interface IntakeGoal {
  title: string
  category: string
  description: string
  targetDate: string
  priority: '' | 'low' | 'medium' | 'high'
}

export interface IntakeDocument {
  key: string
  label: string
  received: boolean
  notes: string
}

export interface IntakeData {
  status: IntakeStatus
  /** Why waitlisted/declined, or the assessment decision note. */
  statusReason: string
  assessmentDate: string
  assessorName: string
  desiredStartDate: string
  /** General intake notes. Mapped to participants.notes on conversion —
   *  keep phone/address/NDIS numbers out of this field. */
  notes: string

  identity: {
    fullName: string
    preferredName: string
    pronouns: string
    dateOfBirth: string
    ndisNumber: string
    sector: string
    referralSource: string
    referrerName: string
    referrerOrganisation: string
    referrerContact: string
    referralDate: string
    referralReason: string
    urgency: '' | 'routine' | 'soon' | 'urgent'
  }

  contacts: {
    phone: string
    email: string
    preferredContactMethod: '' | 'phone' | 'sms' | 'email' | 'via_guardian' | 'via_nominee' | 'other'
    emergencyContactName: string
    emergencyContactRelationship: string
    emergencyContactPhone: string
    secondEmergencyContactName: string
    secondEmergencyContactRelationship: string
    secondEmergencyContactPhone: string
    guardianName: string
    guardianRelationship: string
    guardianPhone: string
    guardianEmail: string
    guardianshipOrderDetails: string
    guardianshipOrderExpiry: string
    nomineeName: string
    nomineeType: '' | 'plan_nominee' | 'correspondence_nominee' | 'child_representative' | 'other'
    nomineeRelationship: string
    nomineePhone: string
    nomineeEmail: string
    decisionMakingNotes: string
  }

  address: {
    addressLine1: string
    addressLine2: string
    suburb: string
    state: string
    postcode: string
    postalAddress: string
    livingSituation: string
    livesWith: string
    housingType: string
    accessInstructions: string
    petsInHome: string
    smokingInHome: YesNoUnknown
    transportNeeds: string
    serviceLocationNotes: string
  }

  funding: {
    fundingType: string
    planManagementType: '' | 'ndia_managed' | 'plan_managed' | 'self_managed' | 'combination' | 'not_applicable'
    planStartDate: string
    planEndDate: string
    planReviewDate: string
    planBudgetTotal: number | null
    budgetCategories: IntakeBudgetCategory[]
    supportCoordinatorName: string
    supportCoordinatorContact: string
    planManagerName: string
    planManagerContact: string
    lacOrPlannerName: string
    fundingNotes: string
  }

  goals: {
    goals: IntakeGoal[]
    servicesRequested: string[]
    servicesNotes: string
    preferredDays: string
    preferredTimes: string
    frequency: string
  }

  health: {
    primaryDisability: string
    healthConditions: string
    allergies: string
    medicationSummary: string
    medicationSupport: '' | 'none' | 'prompt' | 'administer' | 'unknown'
    gpName: string
    gpClinic: string
    gpPhone: string
    alliedHealth: string
    riskLevel: RiskLevel
    riskSummary: string
    behavioursOfConcern: string
    behaviourStrategies: string
    restrictivePractices: string
    mobilityAndManualHandling: string
    fallsRisk: YesNoUnknown
    seizures: YesNoUnknown
    continenceSupport: string
    nutritionAndSwallowing: string
    supportNeeds: string
  }

  communication: {
    communication: string
    communicationAids: string
    language: string
    interpreterRequired: YesNoUnknown
    culturalConsiderations: string
    accessibilityNeeds: string
    sensoryNeeds: string
    interests: string
    likesAndDislikes: string
    routines: string
    goodDayLooksLike: string
    thingsToAvoid: string
    workerPreferences: string
  }

  consent: {
    privacyConsent: YesNoUnknown
    serviceConsent: YesNoUnknown
    informationSharingConsent: YesNoUnknown
    photoConsent: PhotoConsent
    mediaConsent: YesNoUnknown
    consentGivenBy: string
    consentDate: string
    consentNotes: string
    advanceCareDirective: YesNoUnknown
    nextSteps: string
  }

  documents: IntakeDocument[]
}

export const INTAKE_SECTORS: { value: string; label: string }[] = [
  { value: 'disability', label: 'Disability / NDIS' },
  { value: 'aged_home_care', label: 'Aged & home care' },
  { value: 'mental_health', label: 'Mental health' },
  { value: 'youth', label: 'Youth' },
  { value: 'family', label: 'Family' },
  { value: 'security', label: 'Security' },
  { value: 'other', label: 'Other' },
]

export const AU_STATES = ['TAS', 'VIC', 'NSW', 'QLD', 'SA', 'WA', 'NT', 'ACT']

export const FUNDING_TYPES = [
  'NDIS', 'Aged care (Home Care Package)', 'CHSP', 'Private / fee for service',
  'State funded', 'Insurance', 'Other', 'Not yet known',
]

/** NDIS budget categories, in plain language with the support category. */
export const NDIS_BUDGET_CATEGORIES = [
  'Core — Assistance with Daily Life',
  'Core — Transport',
  'Core — Consumables',
  'Core — Assistance with Social & Community Participation',
  'Capacity Building — Support Coordination',
  'Capacity Building — Improved Living Arrangements',
  'Capacity Building — Increased Social & Community Participation',
  'Capacity Building — Finding & Keeping a Job',
  'Capacity Building — Improved Relationships',
  'Capacity Building — Improved Health & Wellbeing',
  'Capacity Building — Improved Learning',
  'Capacity Building — Improved Life Choices',
  'Capacity Building — Improved Daily Living',
  'Capital — Assistive Technology',
  'Capital — Home Modifications',
  'Other',
]

export const SERVICE_OPTIONS = [
  'Daily living support', 'Community access', 'Domestic assistance',
  'Personal care', 'Supported independent living (SIL)',
  'Individualised living options (ILO)', 'Short-term accommodation / respite',
  'Support coordination', 'Psychosocial recovery coaching',
  'Behaviour support', 'Transport', 'Meal preparation',
  'Medication support', 'Overnight / sleepover support',
  'High-intensity support', 'Gardening & home maintenance', 'Other',
]

export const LIVING_SITUATIONS = [
  'Lives alone', 'Lives with family', 'Lives with partner',
  'Shared supported accommodation', 'Group home', 'With housemates',
  'Boarding / rooming', 'No fixed address', 'Other',
]

export const DEFAULT_INTAKE_DOCUMENTS: { key: string; label: string }[] = [
  { key: 'ndis_plan', label: 'NDIS plan (current)' },
  { key: 'service_agreement', label: 'Service agreement signed' },
  { key: 'consent_form', label: 'Consent / privacy form signed' },
  { key: 'photo_consent', label: 'Photo consent recorded' },
  { key: 'support_plan', label: 'Support / care plan' },
  { key: 'behaviour_support_plan', label: 'Behaviour support plan (if applicable)' },
  { key: 'medication_chart', label: 'Medication chart / authority' },
  { key: 'health_action_plan', label: 'Health / emergency action plan' },
  { key: 'risk_assessment', label: 'Risk assessment' },
  { key: 'guardianship_order', label: 'Guardianship / administration order (if applicable)' },
  { key: 'identity', label: 'Identity sighted' },
  { key: 'referral_letter', label: 'Referral letter / reports' },
]

export function emptyIntake(status: IntakeStatus = 'enquiry'): IntakeData {
  return {
    status,
    statusReason: '',
    assessmentDate: '',
    assessorName: '',
    desiredStartDate: '',
    notes: '',
    identity: {
      fullName: '', preferredName: '', pronouns: '', dateOfBirth: '',
      ndisNumber: '', sector: 'disability', referralSource: '',
      referrerName: '', referrerOrganisation: '', referrerContact: '',
      referralDate: '', referralReason: '', urgency: '',
    },
    contacts: {
      phone: '', email: '', preferredContactMethod: '',
      emergencyContactName: '', emergencyContactRelationship: '',
      emergencyContactPhone: '', secondEmergencyContactName: '',
      secondEmergencyContactRelationship: '', secondEmergencyContactPhone: '',
      guardianName: '', guardianRelationship: '', guardianPhone: '',
      guardianEmail: '', guardianshipOrderDetails: '',
      guardianshipOrderExpiry: '', nomineeName: '', nomineeType: '',
      nomineeRelationship: '', nomineePhone: '', nomineeEmail: '',
      decisionMakingNotes: '',
    },
    address: {
      addressLine1: '', addressLine2: '', suburb: '', state: 'TAS',
      postcode: '', postalAddress: '', livingSituation: '', livesWith: '',
      housingType: '', accessInstructions: '', petsInHome: '',
      smokingInHome: '', transportNeeds: '', serviceLocationNotes: '',
    },
    funding: {
      fundingType: '', planManagementType: '', planStartDate: '',
      planEndDate: '', planReviewDate: '', planBudgetTotal: null,
      budgetCategories: [], supportCoordinatorName: '',
      supportCoordinatorContact: '', planManagerName: '',
      planManagerContact: '', lacOrPlannerName: '', fundingNotes: '',
    },
    goals: {
      goals: [], servicesRequested: [], servicesNotes: '',
      preferredDays: '', preferredTimes: '', frequency: '',
    },
    health: {
      primaryDisability: '', healthConditions: '', allergies: '',
      medicationSummary: '', medicationSupport: '', gpName: '',
      gpClinic: '', gpPhone: '', alliedHealth: '', riskLevel: 'low',
      riskSummary: '', behavioursOfConcern: '', behaviourStrategies: '',
      restrictivePractices: '', mobilityAndManualHandling: '',
      fallsRisk: '', seizures: '', continenceSupport: '',
      nutritionAndSwallowing: '', supportNeeds: '',
    },
    communication: {
      communication: '', communicationAids: '', language: 'English',
      interpreterRequired: '', culturalConsiderations: '',
      accessibilityNeeds: '', sensoryNeeds: '', interests: '',
      likesAndDislikes: '', routines: '', goodDayLooksLike: '',
      thingsToAvoid: '', workerPreferences: '',
    },
    consent: {
      privacyConsent: '', serviceConsent: '',
      informationSharingConsent: '', photoConsent: '', mediaConsent: '',
      consentGivenBy: '', consentDate: '', consentNotes: '',
      advanceCareDirective: '', nextSteps: '',
    },
    documents: DEFAULT_INTAKE_DOCUMENTS.map((d) => ({ ...d, received: false, notes: '' })),
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Deep-merge unknown/partial input (saved draft, jsonb row, initial prop)
 *  onto a fresh empty intake, so older drafts never crash a newer form and
 *  unknown keys are dropped rather than round-tripped. */
export function normaliseIntake(input: unknown): IntakeData {
  const base = emptyIntake()
  if (!isRecord(input)) return base
  const merge = (target: Record<string, unknown>, source: Record<string, unknown>) => {
    for (const key of Object.keys(target)) {
      const value = source[key]
      if (value === undefined || value === null) {
        if (key === 'planBudgetTotal') target[key] = null
        continue
      }
      if (isRecord(target[key]) && isRecord(value)) {
        merge(target[key] as Record<string, unknown>, value)
      } else if (Array.isArray(target[key]) && Array.isArray(value)) {
        target[key] = value
      } else if (typeof target[key] === typeof value || target[key] === null) {
        target[key] = value
      }
    }
  }
  merge(base as unknown as Record<string, unknown>, input)
  if (!INTAKE_STATUSES.includes(base.status)) base.status = 'enquiry'
  if (!['low', 'medium', 'high'].includes(base.health.riskLevel)) base.health.riskLevel = 'low'
  // Keep the standard checklist present even if a draft predates an item,
  // preserving received/notes for items already recorded.
  const byKey = new Map(base.documents.map((d) => [d.key, d]))
  const standard = DEFAULT_INTAKE_DOCUMENTS.map(
    (d) => byKey.get(d.key) ?? { ...d, received: false, notes: '' },
  )
  const custom = base.documents.filter(
    (d) => !DEFAULT_INTAKE_DOCUMENTS.some((s) => s.key === d.key),
  )
  base.documents = [...standard, ...custom]
  base.goals.goals = base.goals.goals.filter(isRecord).map((g) => ({
    title: String(g.title ?? ''), category: String(g.category ?? ''),
    description: String(g.description ?? ''), targetDate: String(g.targetDate ?? ''),
    priority: (['low', 'medium', 'high'].includes(String(g.priority)) ? g.priority : '') as IntakeGoal['priority'],
  }))
  base.funding.budgetCategories = base.funding.budgetCategories.filter(isRecord).map((b) => ({
    category: String(b.category ?? ''),
    amount: typeof b.amount === 'number' && Number.isFinite(b.amount) ? b.amount : null,
    notes: String(b.notes ?? ''),
  }))
  base.goals.servicesRequested = base.goals.servicesRequested.filter(
    (s): s is string => typeof s === 'string',
  )
  return base
}

// ── Completeness ────────────────────────────────────────────────────────────

export interface IntakeCompleteness {
  percent: number
  completed: number
  total: number
  missing: string[]
}

const filled = (v: string | number | null | undefined) =>
  v !== null && v !== undefined && String(v).trim() !== ''

export function intakeCompleteness(data: IntakeData): IntakeCompleteness {
  const checks: [string, boolean][] = [
    ['Full name', filled(data.identity.fullName)],
    ['Preferred name', filled(data.identity.preferredName)],
    ['Date of birth', filled(data.identity.dateOfBirth)],
    ['NDIS number', filled(data.identity.ndisNumber)],
    ['Referral source', filled(data.identity.referralSource)],
    ['Referral reason', filled(data.identity.referralReason)],
    ['Phone or email', filled(data.contacts.phone) || filled(data.contacts.email)],
    ['Emergency contact', filled(data.contacts.emergencyContactName) && filled(data.contacts.emergencyContactPhone)],
    ['Guardian / nominee considered', filled(data.contacts.guardianName) || filled(data.contacts.nomineeName) || filled(data.contacts.decisionMakingNotes)],
    ['Address', filled(data.address.addressLine1) && filled(data.address.suburb)],
    ['Living situation', filled(data.address.livingSituation)],
    ['Funding type', filled(data.funding.fundingType)],
    ['Plan dates', filled(data.funding.planStartDate) && filled(data.funding.planEndDate)],
    ['Budget categories', data.funding.budgetCategories.some((b) => filled(b.category))],
    ['At least one goal', data.goals.goals.some((g) => filled(g.title))],
    ['Services requested', data.goals.servicesRequested.length > 0],
    ['Preferred days/times', filled(data.goals.preferredDays) || filled(data.goals.preferredTimes)],
    ['Primary disability / conditions', filled(data.health.primaryDisability) || filled(data.health.healthConditions)],
    ['Allergies recorded', filled(data.health.allergies)],
    ['Medication recorded', filled(data.health.medicationSummary) || data.health.medicationSupport === 'none'],
    ['GP recorded', filled(data.health.gpName) || filled(data.health.gpClinic)],
    ['Risk summary', filled(data.health.riskSummary)],
    ['Behaviour strategies', filled(data.health.behaviourStrategies)],
    ['Support needs', filled(data.health.supportNeeds)],
    ['Communication needs', filled(data.communication.communication)],
    ['Language / interpreter', filled(data.communication.language) && filled(data.communication.interpreterRequired)],
    ['Cultural considerations', filled(data.communication.culturalConsiderations)],
    ['Accessibility needs', filled(data.communication.accessibilityNeeds)],
    ['Interests / personalisation', filled(data.communication.interests) || filled(data.communication.goodDayLooksLike)],
    ['Privacy consent', data.consent.privacyConsent === 'yes'],
    ['Service consent', data.consent.serviceConsent === 'yes'],
    ['Photo consent decision', filled(data.consent.photoConsent)],
    ['Documents started', data.documents.some((d) => d.received)],
    ['Desired start date', filled(data.desiredStartDate)],
  ]
  const completed = checks.filter(([, ok]) => ok).length
  return {
    percent: checks.length ? Math.round((completed / checks.length) * 100) : 0,
    completed,
    total: checks.length,
    missing: checks.filter(([, ok]) => !ok).map(([label]) => label),
  }
}

export const intakeCompletenessPercent = (data: IntakeData): number =>
  intakeCompleteness(data).percent

// ── Validation ──────────────────────────────────────────────────────────────

export interface IntakeValidationIssue {
  step: IntakeStepId
  field: string
  message: string
  severity: 'error' | 'warning'
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const digits = (v: string) => v.replace(/\D/g, '')

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

export function ageFromDateOfBirth(dateOfBirth: string, on = new Date()): number | null {
  if (!validDate(dateOfBirth)) return null
  const dob = new Date(`${dateOfBirth}T00:00:00`)
  let age = on.getFullYear() - dob.getFullYear()
  const m = on.getMonth() - dob.getMonth()
  if (m < 0 || (m === 0 && on.getDate() < dob.getDate())) age -= 1
  return age
}

/** Validate one wizard step. Format problems are always errors; required
 *  fields tighten with the target status — an enquiry needs little, an
 *  active participant needs identity, emergency contact, allergies and
 *  consent recorded before services start. */
export function validateIntakeStep(
  data: IntakeData,
  step: IntakeStepId,
  targetStatus: IntakeStatus = data.status,
): IntakeValidationIssue[] {
  const issues: IntakeValidationIssue[] = []
  const err = (field: string, message: string) =>
    issues.push({ step, field, message, severity: 'error' })
  const warn = (field: string, message: string) =>
    issues.push({ step, field, message, severity: 'warning' })
  const beyondEnquiry = targetStatus !== 'enquiry'
  const becomingActive = targetStatus === 'active' || targetStatus === 'approved'

  if (step === 'identity') {
    if (data.identity.fullName.trim().length < 2) err('fullName', 'Enter the person’s full name.')
    if (data.identity.dateOfBirth) {
      if (!validDate(data.identity.dateOfBirth)) err('dateOfBirth', 'Date of birth must be a real date.')
      else {
        const age = ageFromDateOfBirth(data.identity.dateOfBirth)
        if (age !== null && age < 0) err('dateOfBirth', 'Date of birth cannot be in the future.')
        if (age !== null && age > 120) err('dateOfBirth', 'Check the date of birth — age over 120.')
      }
    } else if (becomingActive) err('dateOfBirth', 'Date of birth is required before approval/activation (duplicate check and claiming need it).')
    else if (beyondEnquiry) warn('dateOfBirth', 'No date of birth recorded yet.')
    if (data.identity.ndisNumber && digits(data.identity.ndisNumber).length !== 9) {
      err('ndisNumber', 'NDIS numbers are 9 digits — check this number.')
    } else if (!data.identity.ndisNumber && data.funding.fundingType === 'NDIS' && becomingActive) {
      warn('ndisNumber', 'NDIS-funded but no NDIS number recorded.')
    }
    if (data.identity.referralDate && !validDate(data.identity.referralDate)) {
      err('referralDate', 'Referral date must be a real date.')
    }
    if (!data.identity.referralSource.trim() && beyondEnquiry) {
      warn('referralSource', 'Referral source not recorded.')
    }
  }

  if (step === 'contacts') {
    if (data.contacts.email && !EMAIL_RE.test(data.contacts.email.trim())) {
      err('email', 'Email address does not look valid.')
    }
    for (const [field, value, label] of [
      ['phone', data.contacts.phone, 'Phone'],
      ['emergencyContactPhone', data.contacts.emergencyContactPhone, 'Emergency contact phone'],
      ['guardianPhone', data.contacts.guardianPhone, 'Guardian phone'],
      ['nomineePhone', data.contacts.nomineePhone, 'Nominee phone'],
    ] as const) {
      if (value && digits(value).length < 8) err(field, `${label} looks too short — check the number.`)
    }
    if (data.contacts.guardianEmail && !EMAIL_RE.test(data.contacts.guardianEmail.trim())) {
      err('guardianEmail', 'Guardian email does not look valid.')
    }
    if (data.contacts.nomineeEmail && !EMAIL_RE.test(data.contacts.nomineeEmail.trim())) {
      err('nomineeEmail', 'Nominee email does not look valid.')
    }
    const hasContact = filled(data.contacts.phone) || filled(data.contacts.email)
      || filled(data.contacts.guardianPhone) || filled(data.contacts.nomineePhone)
      || filled(data.identity.referrerContact)
    if (!hasContact) err('phone', 'Record at least one way to make contact (phone, email, guardian/nominee, or referrer).')
    if (becomingActive) {
      if (!filled(data.contacts.emergencyContactName) || !filled(data.contacts.emergencyContactPhone)) {
        err('emergencyContactName', 'An emergency contact name and phone are required before approval/activation.')
      }
    } else if (beyondEnquiry && !filled(data.contacts.emergencyContactName)) {
      warn('emergencyContactName', 'No emergency contact recorded yet.')
    }
    if (data.contacts.guardianshipOrderExpiry && !validDate(data.contacts.guardianshipOrderExpiry)) {
      err('guardianshipOrderExpiry', 'Guardianship order expiry must be a real date.')
    }
  }

  if (step === 'address') {
    if (data.address.postcode && !/^\d{4}$/.test(data.address.postcode.trim())) {
      err('postcode', 'Postcode must be 4 digits.')
    }
    if (becomingActive && !filled(data.address.suburb)) {
      warn('suburb', 'No suburb recorded — rostering and travel need at least a suburb.')
    }
  }

  if (step === 'funding') {
    const { planStartDate, planEndDate, planReviewDate } = data.funding
    for (const [field, value, label] of [
      ['planStartDate', planStartDate, 'Plan start'],
      ['planEndDate', planEndDate, 'Plan end'],
      ['planReviewDate', planReviewDate, 'Plan review'],
    ] as const) {
      if (value && !validDate(value)) err(field, `${label} date must be a real date.`)
    }
    if (validDate(planStartDate) && validDate(planEndDate) && planEndDate <= planStartDate) {
      err('planEndDate', 'Plan end date must be after the plan start date.')
    }
    if (validDate(planEndDate) && planEndDate < new Date().toISOString().slice(0, 10)
      && becomingActive) {
      warn('planEndDate', 'This plan has already ended — check for a newer plan before activating.')
    }
    if (data.funding.planBudgetTotal !== null && data.funding.planBudgetTotal < 0) {
      err('planBudgetTotal', 'Plan budget cannot be negative.')
    }
    data.funding.budgetCategories.forEach((b, i) => {
      if (b.amount !== null && b.amount < 0) {
        err(`budgetCategories.${i}`, `Budget category ${i + 1} amount cannot be negative.`)
      }
      if (filled(b.category) && b.amount === null) {
        warn(`budgetCategories.${i}`, `No amount recorded for “${b.category}”.`)
      }
    })
    if (becomingActive && !filled(data.funding.fundingType)) {
      warn('fundingType', 'Funding type not recorded.')
    }
  }

  if (step === 'goals') {
    data.goals.goals.forEach((g, i) => {
      if (!filled(g.title) && (filled(g.description) || filled(g.category))) {
        err(`goals.${i}`, `Goal ${i + 1} needs a title.`)
      }
      if (g.targetDate && !validDate(g.targetDate)) {
        err(`goals.${i}`, `Goal ${i + 1} target date must be a real date.`)
      }
    })
    if (becomingActive && !data.goals.goals.some((g) => filled(g.title))) {
      warn('goals', 'No goals recorded — NDIS supports should link to participant goals.')
    }
    if (becomingActive && data.goals.servicesRequested.length === 0) {
      warn('servicesRequested', 'No services requested recorded.')
    }
  }

  if (step === 'health') {
    if (becomingActive && !filled(data.health.allergies)) {
      err('allergies', 'Record allergies before approval/activation — write “None known” if there are none.')
    }
    if (becomingActive && !filled(data.health.supportNeeds)) {
      warn('supportNeeds', 'Support needs summary is empty — workers rely on this.')
    }
    if ((data.health.riskLevel === 'high') && !filled(data.health.riskSummary)) {
      err('riskSummary', 'High risk level needs a risk summary explaining why.')
    }
    if (filled(data.health.behavioursOfConcern) && !filled(data.health.behaviourStrategies)) {
      warn('behaviourStrategies', 'Behaviours of concern recorded without strategies — workers need both.')
    }
    if (data.health.medicationSupport === 'administer' && !filled(data.health.medicationSummary)) {
      err('medicationSummary', 'Medication administration selected but no medication summary recorded.')
    }
  }

  if (step === 'communication') {
    if (data.communication.interpreterRequired === 'yes' && !filled(data.communication.language)) {
      err('language', 'Interpreter required — record the language.')
    }
    if (becomingActive && !filled(data.communication.communication)) {
      warn('communication', 'Communication needs not recorded.')
    }
  }

  if (step === 'consent') {
    if (becomingActive) {
      if (data.consent.privacyConsent !== 'yes') {
        err('privacyConsent', 'Privacy consent must be recorded as given before approval/activation.')
      }
      if (data.consent.serviceConsent !== 'yes') {
        err('serviceConsent', 'Service consent must be recorded as given before approval/activation.')
      }
      if (!filled(data.consent.photoConsent)) {
        warn('photoConsent', 'Photo consent decision not recorded — do not use photos until it is.')
      }
      if (!data.documents.find((d) => d.key === 'service_agreement')?.received) {
        warn('documents', 'Service agreement not yet marked received.')
      }
    }
    if ((targetStatus === 'declined' || targetStatus === 'waitlist')
      && !filled(data.statusReason)) {
      warn('statusReason', `Record why this intake is ${INTAKE_STATUS_LABELS[targetStatus].toLowerCase()} — the person/referrer may ask.`)
    }
    if (data.consent.consentDate && !validDate(data.consent.consentDate)) {
      err('consentDate', 'Consent date must be a real date.')
    }
  }

  return issues
}

export function validateIntake(
  data: IntakeData,
  targetStatus: IntakeStatus = data.status,
): IntakeValidationIssue[] {
  return INTAKE_STEPS.flatMap((s) => validateIntakeStep(data, s.id, targetStatus))
}

export const intakeErrors = (
  data: IntakeData,
  targetStatus: IntakeStatus = data.status,
): IntakeValidationIssue[] =>
  validateIntake(data, targetStatus).filter((i) => i.severity === 'error')

// ── Duplicate check ─────────────────────────────────────────────────────────

/** Loose shape so the parent can pass live participant rows (display_name),
 *  intake rows, or demo records without reshaping. Live participants have
 *  no DOB/NDIS columns, so name+DOB matching only bites when the parent
 *  enriches the list from participant_intakes.data — see report notes. */
export interface ExistingParticipantLike {
  id: string
  display_name?: string | null
  fullName?: string | null
  name?: string | null
  preferred_name?: string | null
  date_of_birth?: string | null
  dateOfBirth?: string | null
  dob?: string | null
  ndis_number?: string | null
  ndisNumber?: string | null
  status?: string | null
}

export interface DuplicateMatch {
  participant: ExistingParticipantLike
  strength: 'exact' | 'possible'
  reasons: ('name_and_dob' | 'ndis_number' | 'name_only')[]
}

const normaliseName = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ')

export function findDuplicateParticipants(
  candidate: Pick<IntakeData['identity'], 'fullName' | 'preferredName' | 'dateOfBirth' | 'ndisNumber'>,
  existing: ExistingParticipantLike[],
): DuplicateMatch[] {
  const names = [candidate.fullName, candidate.preferredName]
    .map((n) => normaliseName(n ?? '')).filter(Boolean)
  const dob = candidate.dateOfBirth?.trim() ?? ''
  const ndis = digits(candidate.ndisNumber ?? '')
  if (!names.length && !ndis) return []

  const matches: DuplicateMatch[] = []
  for (const participant of existing) {
    const theirNames = [participant.display_name, participant.fullName, participant.name, participant.preferred_name]
      .map((n) => normaliseName(n ?? '')).filter(Boolean)
    const nameMatch = names.some((n) => theirNames.includes(n))
    const theirDob = (participant.date_of_birth ?? participant.dateOfBirth ?? participant.dob ?? '').trim()
    const theirNdis = digits(participant.ndis_number ?? participant.ndisNumber ?? '')
    const reasons: DuplicateMatch['reasons'] = []
    if (ndis && theirNdis && ndis === theirNdis) reasons.push('ndis_number')
    if (nameMatch && dob && theirDob && dob === theirDob) reasons.push('name_and_dob')
    if (!reasons.length && nameMatch) reasons.push('name_only')
    if (reasons.length) {
      matches.push({
        participant,
        reasons,
        strength: reasons.includes('name_only') && reasons.length === 1 ? 'possible' : 'exact',
      })
    }
  }
  return matches.sort((a, b) => (a.strength === b.strength ? 0 : a.strength === 'exact' ? -1 : 1))
}

// ── NDIS display ────────────────────────────────────────────────────────────

export function formatNdisNumber(value: string): string {
  const d = digits(value)
  if (d.length !== 9) return value.trim()
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`
}

/** Masked for cards, summaries and print: only the last 3 digits show. */
export function maskNdisNumber(value: string): string {
  const d = digits(value ?? '')
  if (!d) return 'Not recorded'
  if (d.length <= 3) return '•••'
  return `••• ••• ${d.slice(-3)}`
}

// ── Draft serialisation (device-local, org-keyed) ───────────────────────────

export const INTAKE_DRAFT_VERSION = 1

export interface IntakeDraft {
  version: number
  savedAt: string
  step: IntakeStepId
  data: IntakeData
}

/** Drafts contain sensitive intake detail: keyed by organisation (and
 *  intake id when editing) so tenants never mix on a shared device, and
 *  cleared by the component after a successful save. */
export function intakeDraftKey(organisationId: string, intakeId?: string): string {
  return `forgesync:participant-intake-draft:${organisationId}:${intakeId ?? 'new'}`
}

export function serialiseIntakeDraft(data: IntakeData, step: IntakeStepId): string {
  const draft: IntakeDraft = {
    version: INTAKE_DRAFT_VERSION,
    savedAt: new Date().toISOString(),
    step,
    data,
  }
  return JSON.stringify(draft)
}

export function parseIntakeDraft(raw: string | null): IntakeDraft | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !isRecord(parsed.data)) return null
    const step = INTAKE_STEPS.some((s) => s.id === parsed.step)
      ? (parsed.step as IntakeStepId) : 'identity'
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 0,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
      step,
      data: normaliseIntake(parsed.data),
    }
  } catch {
    return null
  }
}

// ── Live-column mapping ─────────────────────────────────────────────────────

/** Columns that exist on public.participants after migrations 0001, 0010,
 *  0016, 0017 and 0019 (preferred_name/pronouns). This is the ONLY intake
 *  detail that may land on the participant row, because assigned support
 *  workers can read that row. Everything else stays in
 *  participant_intakes.data (jsonb). */
export const LIVE_PARTICIPANT_COLUMNS = [
  'organisation_id', 'display_name', 'preferred_name', 'pronouns', 'sector',
  'risk_level', 'notes', 'support_needs', 'communication', 'allergies',
  'emergency_contact_role', 'behaviour_strategies', 'photo_url', 'status',
] as const

export interface ParticipantRowFromIntake {
  organisation_id: string
  display_name: string
  preferred_name: string | null
  pronouns: string | null
  sector: string
  risk_level: RiskLevel
  notes: string | null
  support_needs: string | null
  communication: string | null
  allergies: string | null
  /** Relationship only (e.g. "Mother") — never the contact's name/phone,
   *  matching the app's privacy-safe card pattern. */
  emergency_contact_role: string | null
  behaviour_strategies: string | null
  /** participants.status is active|review|archived (0017) — a different
   *  lifecycle from intake status. Only create the row on approved/active;
   *  approved maps to 'review' until services actually start. */
  status: 'active' | 'review'
}

/** Shape the frontline-safe participant row for conversion. photo_url is
 *  deliberately not set here: intake records photo CONSENT, not a photo —
 *  the photo itself is added from the participant profile (0016). */
export function intakeToParticipantRow(
  data: IntakeData,
  organisationId: string,
  targetStatus: IntakeStatus = data.status,
): ParticipantRowFromIntake {
  const orNull = (v: string) => (v.trim() ? v.trim() : null)
  return {
    organisation_id: organisationId,
    display_name: (data.identity.preferredName.trim() || data.identity.fullName.trim()),
    preferred_name: orNull(data.identity.preferredName),
    pronouns: orNull(data.identity.pronouns),
    sector: data.identity.sector || 'disability',
    risk_level: data.health.riskLevel,
    notes: orNull(data.notes),
    support_needs: orNull(data.health.supportNeeds),
    communication: orNull(data.communication.communication),
    allergies: orNull(data.health.allergies),
    emergency_contact_role: orNull(data.contacts.emergencyContactRelationship),
    behaviour_strategies: orNull(data.health.behaviourStrategies),
    status: targetStatus === 'active' ? 'active' : 'review',
  }
}

/** Shape the participant_intakes insert/update payload (migration 0019).
 *  created_by is left to the database default (auth.uid()) / RLS check. */
export function intakeToRecord(
  data: IntakeData,
  organisationId: string,
  participantId: string | null = null,
): {
  organisation_id: string
  participant_id: string | null
  status: IntakeStatus
  data: IntakeData
} {
  return {
    organisation_id: organisationId,
    participant_id: participantId,
    status: data.status,
    data,
  }
}

// ── Printable summary ───────────────────────────────────────────────────────

export function formatAustralianDate(value: string): string {
  if (!validDate(value)) return value || '—'
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-AU', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
}

const moneyAUD = (n: number) =>
  n.toLocaleString('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 })

export interface IntakeSummaryOptions {
  organisationName?: string
  /** Default false: NDIS number is masked in print. Only set true for a
   *  copy that stays inside the secure record. */
  includeSensitive?: boolean
}

export function intakeSummaryText(data: IntakeData, options: IntakeSummaryOptions = {}): string {
  const line = (label: string, value: string | number | null | undefined) =>
    `${label}: ${filled(value as string) ? String(value).trim() : '—'}`
  const yesNo = (v: YesNoUnknown) => (v === 'yes' ? 'Yes' : v === 'no' ? 'No' : v === 'unknown' ? 'Unknown' : '—')
  const completeness = intakeCompleteness(data)
  const age = ageFromDateOfBirth(data.identity.dateOfBirth)
  const budgetTotal = data.funding.budgetCategories.reduce(
    (sum, b) => sum + (b.amount ?? 0), 0,
  )

  const sections: string[] = [
    [
      `PARTICIPANT INTAKE SUMMARY${options.organisationName ? ` — ${options.organisationName}` : ''}`,
      line('Status', INTAKE_STATUS_LABELS[data.status]),
      line('Completeness', `${completeness.percent}% (${completeness.completed}/${completeness.total} key fields)`),
      line('Printed', new Date().toLocaleString('en-AU')),
      'Contains personal and health information. Store securely; do not email unencrypted.',
    ].join('\n'),

    [
      'IDENTITY & REFERRAL',
      line('Full name', data.identity.fullName),
      line('Preferred name', data.identity.preferredName),
      line('Pronouns', data.identity.pronouns),
      line('Date of birth', data.identity.dateOfBirth
        ? `${formatAustralianDate(data.identity.dateOfBirth)}${age !== null ? ` (age ${age})` : ''}` : ''),
      line('NDIS number', options.includeSensitive
        ? formatNdisNumber(data.identity.ndisNumber)
        : maskNdisNumber(data.identity.ndisNumber)),
      line('Sector', INTAKE_SECTORS.find((s) => s.value === data.identity.sector)?.label ?? data.identity.sector),
      line('Referral source', data.identity.referralSource),
      line('Referrer', [data.identity.referrerName, data.identity.referrerOrganisation, data.identity.referrerContact].filter(Boolean).join(' · ')),
      line('Referral date', data.identity.referralDate ? formatAustralianDate(data.identity.referralDate) : ''),
      line('Urgency', data.identity.urgency),
      line('Referral reason', data.identity.referralReason),
    ].join('\n'),

    [
      'CONTACTS',
      line('Phone', data.contacts.phone),
      line('Email', data.contacts.email),
      line('Preferred contact', data.contacts.preferredContactMethod.replace(/_/g, ' ')),
      line('Emergency contact', [data.contacts.emergencyContactName, data.contacts.emergencyContactRelationship, data.contacts.emergencyContactPhone].filter(Boolean).join(' · ')),
      line('Second emergency contact', [data.contacts.secondEmergencyContactName, data.contacts.secondEmergencyContactRelationship, data.contacts.secondEmergencyContactPhone].filter(Boolean).join(' · ')),
      line('Guardian', [data.contacts.guardianName, data.contacts.guardianRelationship, data.contacts.guardianPhone, data.contacts.guardianEmail].filter(Boolean).join(' · ')),
      line('Guardianship order', [data.contacts.guardianshipOrderDetails,
        data.contacts.guardianshipOrderExpiry ? `expires ${formatAustralianDate(data.contacts.guardianshipOrderExpiry)}` : ''].filter(Boolean).join(' · ')),
      line('Nominee', [data.contacts.nomineeName, data.contacts.nomineeType.replace(/_/g, ' '),
        data.contacts.nomineeRelationship, data.contacts.nomineePhone, data.contacts.nomineeEmail].filter(Boolean).join(' · ')),
      line('Decision-making notes', data.contacts.decisionMakingNotes),
    ].join('\n'),

    [
      'ADDRESS & LIVING',
      line('Address', [data.address.addressLine1, data.address.addressLine2,
        data.address.suburb, data.address.state, data.address.postcode].filter(Boolean).join(', ')),
      line('Postal address', data.address.postalAddress),
      line('Living situation', data.address.livingSituation),
      line('Lives with', data.address.livesWith),
      line('Housing type', data.address.housingType),
      line('Access instructions', data.address.accessInstructions),
      line('Pets in home', data.address.petsInHome),
      line('Smoking in home', yesNo(data.address.smokingInHome)),
      line('Transport needs', data.address.transportNeeds),
      line('Service location notes', data.address.serviceLocationNotes),
    ].join('\n'),

    [
      'FUNDING & PLAN',
      line('Funding type', data.funding.fundingType),
      line('Plan management', data.funding.planManagementType.replace(/_/g, ' ')),
      line('Plan period', data.funding.planStartDate || data.funding.planEndDate
        ? `${formatAustralianDate(data.funding.planStartDate)} → ${formatAustralianDate(data.funding.planEndDate)}` : ''),
      line('Plan review date', data.funding.planReviewDate ? formatAustralianDate(data.funding.planReviewDate) : ''),
      line('Plan budget total', data.funding.planBudgetTotal !== null ? moneyAUD(data.funding.planBudgetTotal) : ''),
      ...(data.funding.budgetCategories.filter((b) => filled(b.category)).map((b) =>
        `  - ${b.category}: ${b.amount !== null ? moneyAUD(b.amount) : 'amount not recorded'}${b.notes ? ` (${b.notes})` : ''}`)),
      ...(budgetTotal > 0 ? [line('Budget categories total', moneyAUD(budgetTotal))] : []),
      line('Support coordinator', [data.funding.supportCoordinatorName, data.funding.supportCoordinatorContact].filter(Boolean).join(' · ')),
      line('Plan manager', [data.funding.planManagerName, data.funding.planManagerContact].filter(Boolean).join(' · ')),
      line('LAC / planner', data.funding.lacOrPlannerName),
      line('Funding notes', data.funding.fundingNotes),
    ].join('\n'),

    [
      'GOALS & SERVICES',
      ...(data.goals.goals.filter((g) => filled(g.title)).map((g, i) =>
        `  ${i + 1}. ${g.title}${g.category ? ` (${g.category})` : ''}${g.priority ? ` — ${g.priority} priority` : ''}${g.targetDate ? ` — target ${formatAustralianDate(g.targetDate)}` : ''}${g.description ? `\n     ${g.description}` : ''}`)),
      line('Services requested', data.goals.servicesRequested.join(', ')),
      line('Services notes', data.goals.servicesNotes),
      line('Preferred days', data.goals.preferredDays),
      line('Preferred times', data.goals.preferredTimes),
      line('Frequency', data.goals.frequency),
      line('Desired start date', data.desiredStartDate ? formatAustralianDate(data.desiredStartDate) : ''),
    ].join('\n'),

    [
      'HEALTH, RISKS & SUPPORT',
      line('Primary disability', data.health.primaryDisability),
      line('Health conditions', data.health.healthConditions),
      line('Allergies', data.health.allergies),
      line('Medication', data.health.medicationSummary),
      line('Medication support', data.health.medicationSupport),
      line('GP', [data.health.gpName, data.health.gpClinic, data.health.gpPhone].filter(Boolean).join(' · ')),
      line('Allied health', data.health.alliedHealth),
      line('Risk level', data.health.riskLevel),
      line('Risk summary', data.health.riskSummary),
      line('Behaviours of concern', data.health.behavioursOfConcern),
      line('Behaviour strategies', data.health.behaviourStrategies),
      line('Restrictive practices', data.health.restrictivePractices),
      line('Mobility / manual handling', data.health.mobilityAndManualHandling),
      line('Falls risk', yesNo(data.health.fallsRisk)),
      line('Seizures', yesNo(data.health.seizures)),
      line('Continence support', data.health.continenceSupport),
      line('Nutrition / swallowing', data.health.nutritionAndSwallowing),
      line('Support needs', data.health.supportNeeds),
    ].join('\n'),

    [
      'COMMUNICATION, CULTURE & PERSONALISATION',
      line('Communication', data.communication.communication),
      line('Communication aids', data.communication.communicationAids),
      line('Language', data.communication.language),
      line('Interpreter required', yesNo(data.communication.interpreterRequired)),
      line('Cultural considerations', data.communication.culturalConsiderations),
      line('Accessibility needs', data.communication.accessibilityNeeds),
      line('Sensory needs', data.communication.sensoryNeeds),
      line('Interests', data.communication.interests),
      line('Likes & dislikes', data.communication.likesAndDislikes),
      line('Routines', data.communication.routines),
      line('A good day looks like', data.communication.goodDayLooksLike),
      line('Things to avoid', data.communication.thingsToAvoid),
      line('Worker preferences', data.communication.workerPreferences),
    ].join('\n'),

    [
      'CONSENT & DOCUMENTS',
      line('Privacy consent', yesNo(data.consent.privacyConsent)),
      line('Service consent', yesNo(data.consent.serviceConsent)),
      line('Information-sharing consent', yesNo(data.consent.informationSharingConsent)),
      line('Photo consent', data.consent.photoConsent.replace(/_/g, ' ')),
      line('Media consent', yesNo(data.consent.mediaConsent)),
      line('Consent given by', data.consent.consentGivenBy),
      line('Consent date', data.consent.consentDate ? formatAustralianDate(data.consent.consentDate) : ''),
      line('Consent notes', data.consent.consentNotes),
      line('Advance care directive', yesNo(data.consent.advanceCareDirective)),
      'Documents checklist:',
      ...data.documents.map((d) =>
        `  [${d.received ? 'x' : ' '}] ${d.label}${d.notes ? ` — ${d.notes}` : ''}`),
    ].join('\n'),

    [
      'ASSESSMENT & DECISION',
      line('Assessment date', data.assessmentDate ? formatAustralianDate(data.assessmentDate) : ''),
      line('Assessor', data.assessorName),
      line('Status reason', data.statusReason),
      line('Next steps', data.consent.nextSteps),
      line('Notes', data.notes),
      ...(completeness.missing.length
        ? [`Still to collect: ${completeness.missing.join('; ')}`]
        : ['All key intake fields recorded.']),
    ].join('\n'),
  ]

  return sections.join('\n\n')
}
