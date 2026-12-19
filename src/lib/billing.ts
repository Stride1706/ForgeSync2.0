// ForgeSync paid plans. Prices shown here are the product catalogue;
// Stripe Price IDs and keys live only in Cloudflare environment secrets.
// Nothing in this file can charge anyone.

export type BillingPlanId = 'starter' | 'growth' | 'scale'
export type BillingInterval = 'monthly' | 'annual'

export interface BillingPlan {
  id: BillingPlanId
  name: string
  monthlyAud: number
  annualAud: number
  blurb: string
  features: string[]
  limits: string
}

export const BILLING_PLANS: BillingPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    monthlyAud: 49,
    annualAud: 490,
    blurb: 'For a small provider getting off spreadsheets.',
    features: [
      'Participants, workers and owner-approved access',
      'Roster, clock in/out with GPS and timesheets',
      'Support-worker portal (assigned shifts only)',
      'Progress notes, incidents, tasks and handover',
      'First Aid Hub and Medication Reference',
      'Offline worker mode and notifications',
    ],
    limits: 'Up to 15 active workers and 30 participants',
  },
  {
    id: 'growth',
    name: 'Growth',
    monthlyAud: 149,
    annualAud: 1490,
    blurb: 'For growing teams that need the full care ecosystem.',
    features: [
      'Everything in Starter',
      'Roster Optimiser, behaviour support and medication eMAR',
      'NDIS claims and payroll export centres',
      'Family portal, voice notes and document vault',
      'Customisation Studio and printable plans/reports',
      'Alerts, availability, swaps and mileage claims',
    ],
    limits: 'Up to 60 active workers and 150 participants',
  },
  {
    id: 'scale',
    name: 'Scale',
    monthlyAud: 349,
    annualAud: 3490,
    blurb: 'For multi-site providers and platform operators.',
    features: [
      'Everything in Growth',
      'CRM/referrals, recruitment and quality boards',
      'Audit trail, access matrix and read-only previews',
      'Integrations Centre and API/webhook readiness',
      'Multiple organisations under one owner',
      'Priority setup help',
    ],
    limits: 'Unlimited workers and participants',
  },
]

export const TRIAL_DAYS = 14
export const GRACE_DAYS = 7

export type SubscriptionStatus =
  | 'none' | 'trialing' | 'active' | 'past_due' | 'unpaid'
  | 'canceled' | 'incomplete' | 'incomplete_expired' | 'paused'

export interface OrganisationSubscription {
  organisation_id: string
  plan: BillingPlanId
  billing_interval: BillingInterval
  status: SubscriptionStatus
  trial_ends_at: string | null
  current_period_ends_at: string | null
  cancel_at_period_end: boolean
  grace_ends_at: string | null
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
  updated_at: string | null
}

export interface BillingInvoice {
  id: string
  organisation_id: string
  number: string | null
  status: string
  amount_due_cents: number
  amount_paid_cents: number
  currency: string
  hosted_invoice_url: string | null
  invoice_pdf_url: string | null
  issued_at: string | null
  due_at: string | null
  paid_at: string | null
}

export interface BillingStatusResponse {
  connected: boolean
  configured: {
    stripeSecret: boolean
    webhookSecret: boolean
    supabaseService: boolean
    prices: Record<BillingPlanId, Record<BillingInterval, boolean>>
  }
  subscription: OrganisationSubscription | null
  invoices: BillingInvoice[]
  isPlatformOwner?: boolean
  setup: string[]
}

export interface RevenueSummary {
  connected: boolean
  mrrAud: number
  active: number
  trialing: number
  pastDue: number
  cancelled: number
  paidRevenueAud: number
  paidLast30DaysAud: number
  planMix: Record<BillingPlanId, number>
  recentInvoices: BillingInvoice[]
  recentEvents: { id: string; type: string; created_at: string }[]
}

export function planById(id: string | null | undefined): BillingPlan {
  return BILLING_PLANS.find((p) => p.id === id) ?? BILLING_PLANS[0]
}

export function subscriptionAccess(
  sub: OrganisationSubscription | null | undefined,
  now = new Date(),
): { state: 'setup' | 'trial' | 'active' | 'grace' | 'read_only'; label: string; detail: string } {
  if (!sub || sub.status === 'none') {
    return {
      state: 'setup',
      label: 'No subscription yet',
      detail: `Choose a plan to start a ${TRIAL_DAYS}-day trial. No charge is made until Stripe Checkout is completed.`,
    }
  }
  if (sub.status === 'trialing') {
    return {
      state: 'trial',
      label: 'Trial active',
      detail: sub.trial_ends_at
        ? `Trial ends ${new Date(sub.trial_ends_at).toLocaleDateString('en-AU')}.`
        : 'Your trial is active.',
    }
  }
  if (sub.status === 'active') {
    return {
      state: 'active',
      label: sub.cancel_at_period_end ? 'Active until period end' : 'Active',
      detail: sub.current_period_ends_at
        ? `Current period ends ${new Date(sub.current_period_ends_at).toLocaleDateString('en-AU')}.`
        : 'Subscription is active.',
    }
  }
  if (sub.status === 'past_due') {
    const graceEnd = sub.grace_ends_at ? new Date(sub.grace_ends_at) : null
    if (graceEnd && graceEnd > now) {
      return {
        state: 'grace',
        label: 'Payment past due — grace period',
        detail: `Update payment in the Stripe customer portal before ${graceEnd.toLocaleDateString('en-AU')} to avoid read-only mode.`,
      }
    }
  }
  return {
    state: 'read_only',
    label: 'Read-only — subscription needs attention',
    detail: 'Safety tools stay available (clock in/out, incidents, First Aid Hub, Medication Reference). Other edits pause until billing is fixed.',
  }
}

/** Feature gates by plan. Only enforced for a live connected subscription. */
export function planAllowsPage(plan: BillingPlanId, pageId: string): boolean {
  const growthPages = new Set([
    'roster-optimiser', 'RosterOptimiser', 'behaviour-centre', 'BehaviourSupportCentre',
    'emar', 'MedicationEMAR', 'claims-centre', 'NDISClaimsCentre', 'payroll-centre',
    'PayrollExportCentre', 'family-portal', 'FamilyPortal', 'voice-notes', 'VoiceNotes',
    'uploads', 'DocumentManagement', 'customisation-studio', 'CustomisationStudio',
    'printable-reports', 'PrintableReports', 'alerts-centre', 'AlertsCentre',
    'availability-swaps', 'AvailabilitySwaps', 'mileage-expenses', 'MileageExpenses',
  ])
  const scalePages = new Set([
    'crm', 'CRMReferrals', 'recruitment', 'RecruitmentPipeline', 'quality',
    'QualitySafeguarding', 'audit', 'AuditLogs', 'access-matrix', 'AccessMatrix',
    'integrations', 'IntegrationsCentre', 'IntegrationsHub',
  ])
  if (scalePages.has(pageId)) return plan === 'scale'
  if (growthPages.has(pageId)) return plan === 'growth' || plan === 'scale'
  return true
}

export const aud = (n: number) => n.toLocaleString('en-AU', {
  style: 'currency', currency: 'AUD', maximumFractionDigits: n % 1 ? 2 : 0,
})
export const centsAud = (cents: number, currency = 'AUD') => (cents / 100).toLocaleString('en-AU', {
  style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: 2,
})
