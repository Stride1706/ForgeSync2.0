// ForgeSync pricing — locked by Michael 2026-12-27. NOT tiered:
// one-off setup fee + $300/month per 10 active workers (blocks of 10).
// Every organisation gets every feature; price scales only with workers.
// AUD, no GST added (not GST-registered). Stripe Price IDs live in
// Cloudflare env vars (see STRIPE_PRICE_ENV); secret/webhook keys only
// in encrypted Cloudflare secrets — never here. Nothing in this file
// can charge anyone; checkout is created server-side in _worker.js and
// fails closed until Stripe prices are configured.

export const PRICING = {
  setupFoundingAud: 499,
  setupStandardAud: 999,
  perBlockMonthlyAud: 300,
  workersPerBlock: 10,
  perWorkerMonthlyAud: 30,
} as const

export type SetupTier = 'founding' | 'standard'
export const setupFeeAud = (tier: SetupTier) =>
  tier === 'founding' ? PRICING.setupFoundingAud : PRICING.setupStandardAud

/** Blocks of 10 active workers. 0 workers = 0 blocks ($0/month until
 *  the first worker is active); 1-10 = 1 block, 11-20 = 2, etc. */
export function blocksForWorkers(activeWorkers: number): number {
  const n = Math.floor(Number(activeWorkers) || 0)
  if (n <= 0) return 0
  return Math.ceil(n / PRICING.workersPerBlock)
}
export const monthlyForWorkers = (activeWorkers: number) =>
  blocksForWorkers(activeWorkers) * PRICING.perBlockMonthlyAud

export const SETUP_INCLUDES = [
  'Organisation setup and owner/admin accounts',
  'Branding: logo, colours and organisation profile',
  'Import of workers and participants',
  'Training for admins, coordinators and support workers',
]

export const PRICING_FEATURES = [
  'Every module included — no feature tiers',
  'Participants, workers and owner-approved access',
  'Roster, clock in/out with GPS and timesheets',
  'Support-worker portal (assigned shifts only)',
  'Progress notes, incidents, tasks, handover and eMAR',
  'NDIS claims, payroll exports, family portal and AI',
  'First Aid Hub, Medication Reference and offline mode',
]

/** Cloudflare env var names for the Stripe Price IDs (not secrets). */
export const STRIPE_PRICE_ENV = {
  setupFounding: 'STRIPE_PRICE_SETUP_FOUNDING',
  setupStandard: 'STRIPE_PRICE_SETUP_STANDARD',
  per10WorkersMonthly: 'STRIPE_PRICE_PER_10_WORKERS_MONTHLY',
} as const

export const TRIAL_DAYS = 14
export const GRACE_DAYS = 7

export type SubscriptionStatus =
  | 'none' | 'trialing' | 'active' | 'past_due' | 'unpaid'
  | 'canceled' | 'incomplete' | 'incomplete_expired' | 'paused'

export interface OrganisationSubscription {
  organisation_id: string
  /** 'per_worker' for the current model; legacy tier names may exist on old rows. */
  plan: string
  billing_interval: string
  worker_blocks?: number | null
  setup_tier?: SetupTier | string | null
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
    prices: { setupFounding: boolean; setupStandard: boolean; per10WorkersMonthly: boolean }
  }
  subscription: OrganisationSubscription | null
  invoices: BillingInvoice[]
  isPlatformOwner?: boolean
  testMode?: boolean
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
  workerBlocks: number
  recentInvoices: BillingInvoice[]
  recentEvents: { id: string; type: string; created_at: string }[]
}


export const hasBlockingSubscription = (
  sub: OrganisationSubscription | null | undefined,
) => !!sub && ['trialing', 'active', 'past_due', 'unpaid'].includes(sub.status)

export function subscriptionAccess(
  sub: OrganisationSubscription | null | undefined,
  now = new Date(),
  connected = false,
): { state: 'setup' | 'trial' | 'active' | 'grace' | 'read_only'; label: string; detail: string } {
  if (!sub || sub.status === 'none') {
    return connected ? {
      state: 'setup',
      label: 'No subscription yet',
      detail: `Stripe billing is connected. Start below: setup fee due today, then the monthly amount starts after the ${TRIAL_DAYS}-day trial.`,
    } : {
      state: 'setup',
      label: 'Billing not set up yet',
      detail: 'Billing setup is required before any subscription can start. No charge or checkout is available until billing is connected. Pricing for planning: one-off setup fee, then $300/month per 10 active workers.',
    }
  }
  if (sub.status === 'trialing') {
    const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-AU')
    const parts = [
      sub.trial_ends_at ? `Trial ends ${fmt(sub.trial_ends_at)}` : 'Your trial is active',
      sub.current_period_ends_at ? `current period ends ${fmt(sub.current_period_ends_at)}` : '',
    ].filter(Boolean)
    return { state: 'trial', label: 'Trialing', detail: `${parts.join(' · ')}.` }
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

/** No feature tiers: every organisation gets every page. Kept as a
 *  single gate so callers stay honest if that ever changes. */
export function planAllowsPage(_plan: string, _pageId: string): boolean {
  return true
}

export const aud = (n: number) => n.toLocaleString('en-AU', {
  style: 'currency', currency: 'AUD', maximumFractionDigits: n % 1 ? 2 : 0,
})
export const centsAud = (cents: number, currency = 'AUD') => (cents / 100).toLocaleString('en-AU', {
  style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: 2,
})
