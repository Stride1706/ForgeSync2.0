import { useCallback, useEffect, useState } from 'react'
import {
  BadgeCheck, CreditCard, ExternalLink, Receipt, ShieldCheck, TriangleAlert, Wallet,
} from 'lucide-react'
import { Dialogue } from '../components/widgets'
import {
  BILLING_PLANS, GRACE_DAYS, TRIAL_DAYS, aud, centsAud, planById, subscriptionAccess,
  type BillingInterval, type BillingPlan, type BillingPlanId, type BillingStatusResponse,
  type RevenueSummary,
} from '../lib/billing'

type Toast = (kind: 'success' | 'error', text: string) => void
export interface BillingCtx {
  demo: boolean
  toast: Toast
  orgId?: string
  orgName?: string
  role?: string
  accessToken?: string
  go: (id: string) => void
  onSignIn?: () => void
}

const card = 'card card-top p-5'
const muted = { color: 'var(--muted)' } as const
const fmtDate = (iso?: string | null) => iso
  ? new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
  : '—'

async function billingApi<T>(path: string, token: string | undefined, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  })
  const data = await res.json().catch(() => null) as (T & { error?: string }) | null
  if (!res.ok) throw new Error(data?.error ?? `Billing request failed (${res.status}).`)
  return data as T
}

function PlanCards({
  interval, currentPlan, connected, busy, onChoose,
}: {
  interval: BillingInterval
  currentPlan?: BillingPlanId | null
  connected: boolean
  busy: string
  onChoose?: (plan: BillingPlan) => void
}) {
  return (
    <div className="grid lg:grid-cols-3 gap-4 items-stretch">
      {BILLING_PLANS.map((plan) => {
        const price = interval === 'monthly' ? plan.monthlyAud : plan.annualAud
        const current = currentPlan === plan.id
        return (
          <section key={plan.id} className={`${card} flex flex-col`}
            style={plan.id === 'growth' ? { borderColor: 'var(--primary)', borderWidth: 2 } : undefined}
            aria-label={`${plan.name} plan`}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-black">{plan.name}</h2>
              {plan.id === 'growth' && <span className="badge" style={{ background: '#dbeafe', color: '#1d4ed8' }}>Most popular</span>}
              {current && <span className="badge" style={{ background: '#dcfce7', color: '#15803d' }}>Current plan</span>}
            </div>
            <p className="text-sm mt-1" style={muted}>{plan.blurb}</p>
            <div className="mt-4">
              <span className="text-4xl font-black">{aud(price)}</span>
              <span className="font-bold" style={muted}> AUD / {interval === 'monthly' ? 'month' : 'year'} + GST</span>
            </div>
            <p className="text-[13px] font-semibold mt-1" style={muted}>
              Per organisation · {TRIAL_DAYS}-day trial · {plan.limits}
            </p>
            <ul className="space-y-2 text-sm mt-4 flex-1">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <BadgeCheck size={17} color="#16a34a" className="shrink-0 mt-0.5" /><span>{f}</span>
                </li>
              ))}
            </ul>
            {onChoose && (
              <button type="button" className={current ? 'btn-ghost w-full mt-5' : 'btn-primary w-full mt-5'}
                disabled={!connected || busy === plan.id}
                onClick={() => onChoose(plan)}>
                <CreditCard size={17} />
                {!connected ? 'Stripe not connected'
                  : busy === plan.id ? 'Opening Stripe Checkout…'
                    : current ? 'Change in customer portal' : `Start ${plan.name} trial`}
              </button>
            )}
          </section>
        )
      })}
    </div>
  )
}

export function PricingPage(ctx: BillingCtx & { publicView?: boolean }) {
  const [interval, setInterval] = useState<BillingInterval>('monthly')
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">ForgeSync pricing</h1>
          <p className="text-sm mt-1 max-w-2xl" style={muted}>
            One subscription per organisation. Support workers never see billing or organisation finance.
            Prices are AUD plus GST. Annual plans are two months free.
          </p>
        </div>
        <span className="badge" style={{ background: '#fef3c7', color: '#b45309' }}>
          {ctx.demo ? 'DEMO · STRIPE NOT CONNECTED' : 'STRIPE SETUP REQUIRED'}
        </span>
      </div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Billing interval">
        {(['monthly', 'annual'] as BillingInterval[]).map((v) => (
          <button key={v} role="tab" aria-selected={interval === v}
            className={`pill ${interval === v ? 'pill-active' : ''}`} onClick={() => setInterval(v)}>
            {v === 'monthly' ? 'Monthly' : 'Annual — 2 months free'}
          </button>
        ))}
      </div>
      <PlanCards interval={interval} connected={false} busy="" />
      <div className={card}>
        <h2 className="font-extrabold flex items-center gap-2"><ShieldCheck size={19} /> How billing works</h2>
        <ul className="text-sm space-y-2 mt-3" style={muted}>
          <li>• {TRIAL_DAYS}-day trial through Stripe Checkout. Card details go to Stripe, never ForgeSync.</li>
          <li>• If payment fails, the organisation gets a {GRACE_DAYS}-day grace period, then read-only mode.</li>
          <li>• Safety tools stay available in read-only mode: clock in/out, incident reporting, First Aid Hub and Medication Reference.</li>
          <li>• Organisation admins manage payment methods, plan changes and cancellation in the Stripe customer portal.</li>
        </ul>
        {ctx.publicView && ctx.onSignIn && (
          <button className="btn-primary mt-4" onClick={ctx.onSignIn}>Sign in to subscribe</button>
        )}
        {!ctx.publicView && (
          <button className="btn-primary mt-4" onClick={() => ctx.go('billing')}>Open billing setup</button>
        )}
      </div>
    </div>
  )
}

export function BillingPage(ctx: BillingCtx) {
  const [interval, setInterval] = useState<BillingInterval>('monthly')
  const [status, setStatus] = useState<BillingStatusResponse | null>(null)
  const [revenue, setRevenue] = useState<RevenueSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [confirmPlan, setConfirmPlan] = useState<BillingPlan | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    if (ctx.demo || !ctx.orgId || !ctx.accessToken) {
      setStatus({
        connected: false,
        configured: {
          stripeSecret: false, webhookSecret: false, supabaseService: false,
          prices: {
            starter: { monthly: false, annual: false },
            growth: { monthly: false, annual: false },
            scale: { monthly: false, annual: false },
          },
        },
        subscription: null, invoices: [],
        setup: ['Sign in live as the organisation owner/admin.', 'Connect Stripe using secure environment secrets.'],
      })
      setLoading(false)
      return
    }
    try {
      const data = await billingApi<BillingStatusResponse>(
        `/api/billing/status?organisation_id=${encodeURIComponent(ctx.orgId)}`, ctx.accessToken)
      setStatus(data)
      if (data.isPlatformOwner) {
        const rev = await billingApi<RevenueSummary>('/api/billing/revenue', ctx.accessToken)
          .catch(() => null)
        setRevenue(rev)
      }
    } catch (e) {
      setStatus({
        connected: false,
        configured: {
          stripeSecret: false, webhookSecret: false, supabaseService: false,
          prices: {
            starter: { monthly: false, annual: false },
            growth: { monthly: false, annual: false },
            scale: { monthly: false, annual: false },
          },
        },
        subscription: null, invoices: [],
        setup: [e instanceof Error ? e.message : 'Billing API is not available yet.'],
      })
    } finally { setLoading(false) }
  }, [ctx.accessToken, ctx.demo, ctx.orgId])

  useEffect(() => { load() }, [load])

  const connected = !!status?.connected
  const sub = status?.subscription ?? null
  const access = subscriptionAccess(sub)

  async function checkout(plan: BillingPlan) {
    if (!connected || !ctx.orgId) return
    setBusy(plan.id)
    try {
      const data = await billingApi<{ url: string }>('/api/billing/checkout', ctx.accessToken, {
        method: 'POST',
        body: JSON.stringify({ organisation_id: ctx.orgId, plan: plan.id, interval }),
      })
      window.location.assign(data.url)
    } catch (e) {
      ctx.toast('error', e instanceof Error ? e.message : 'Could not open Stripe Checkout.')
      setBusy('')
    }
  }

  async function portal() {
    if (!connected || !ctx.orgId) return
    setBusy('portal')
    try {
      const data = await billingApi<{ url: string }>('/api/billing/portal', ctx.accessToken, {
        method: 'POST', body: JSON.stringify({ organisation_id: ctx.orgId }),
      })
      window.location.assign(data.url)
    } catch (e) {
      ctx.toast('error', e instanceof Error ? e.message : 'Could not open the Stripe customer portal.')
      setBusy('')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">Billing</h1>
          <p className="text-sm mt-1 max-w-2xl" style={muted}>
            Subscription for {ctx.orgName ?? 'this organisation'} only. Organisation admins and the
            platform owner can see this screen; support workers cannot.
          </p>
        </div>
        <span className="badge" style={connected
          ? { background: '#dcfce7', color: '#15803d' }
          : { background: '#fef3c7', color: '#b45309' }}>
          {loading ? 'CHECKING STRIPE…' : connected ? '● STRIPE CONNECTED' : 'STRIPE NOT CONNECTED'}
        </span>
      </div>

      {!connected && !loading && (
        <section className={card} style={{ borderColor: '#f59e0b' }} aria-label="Stripe setup">
          <h2 className="font-extrabold text-lg flex items-center gap-2">
            <TriangleAlert size={20} color="#d97706" /> Stripe not connected — no charges can be made
          </h2>
          <p className="text-sm mt-2" style={muted}>
            This is a setup screen, not a fake checkout. Michael must create/connect the Stripe
            account himself and add the keys through secure Cloudflare secrets — never in chat,
            never in the app code.
          </p>
          <ol className="text-sm space-y-2 mt-4 list-decimal pl-5">
            <li>Create a Stripe account and complete business verification.</li>
            <li>Starter, Growth and Scale test products/prices already exist — the test
              Price IDs below are built in as defaults (Price IDs are not secrets) and are
              used automatically with a test-mode secret key.</li>
            <li>Add <code>STRIPE_SECRET_KEY</code> (test key first), <code>STRIPE_WEBHOOK_SECRET</code>,
              <code> SUPABASE_URL</code> and <code> SUPABASE_SERVICE_ROLE_KEY</code> as encrypted
              Cloudflare Pages secrets. For live mode also add the six live
              <code> STRIPE_PRICE_…</code> IDs — they override the test defaults.</li>
            <li>Point a Stripe webhook to <code>/api/billing/webhook</code> for checkout, subscription and invoice events.</li>
            <li>Apply migration <code>0011_stripe_billing.sql</code> in Supabase, then reload this page.</li>
          </ol>
          <div className="rounded-2xl p-4 mt-4 text-sm" style={{ background: 'var(--surface-2)' }}>
            <b>Test-mode defaults already wired:</b>
            <ul className="mt-1 space-y-1">
              {BILLING_PLANS.map((plan) => (
                <li key={plan.id}>
                  {plan.name}: monthly <code>{plan.testStripePriceIds.monthly}</code> ·
                  annual <code>{plan.testStripePriceIds.annual}</code>
                  {plan.testPaymentLink
                    ? <> · <a className="font-bold text-blue-600" href={plan.testPaymentLink} target="_blank" rel="noreferrer">test payment link</a></>
                    : ' · test payment link not created yet'}
                </li>
              ))}
            </ul>
          </div>
          {!!status?.setup.length && (
            <div className="rounded-2xl p-4 mt-4 text-sm" style={{ background: 'var(--surface-2)' }}>
              <b>Still needed:</b>
              <ul className="mt-1 space-y-1">{status.setup.map((s) => <li key={s}>• {s}</li>)}</ul>
            </div>
          )}
        </section>
      )}

      <section className={card} aria-label="Current subscription">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-lg">Current subscription</h2>
            <p className="text-sm mt-1" style={muted}>
              {sub
                ? `${planById(sub.plan).name} · ${sub.billing_interval} · ${access.label}`
                : access.label}
            </p>
            <p className="text-sm mt-1" style={muted}>{access.detail}</p>
            {sub && (
              <p className="text-[13px] mt-2" style={muted}>
                Trial ends {fmtDate(sub.trial_ends_at)} · Period ends {fmtDate(sub.current_period_ends_at)}
                {sub.cancel_at_period_end ? ' · Cancels at period end' : ''}
                {sub.grace_ends_at ? ` · Grace ends ${fmtDate(sub.grace_ends_at)}` : ''}
              </p>
            )}
          </div>
          <button className="btn-ghost" disabled={!connected || !sub?.stripe_customer_id || busy === 'portal'}
            onClick={portal}>
            <ExternalLink size={16} /> {busy === 'portal' ? 'Opening…' : 'Stripe customer portal'}
          </button>
        </div>
      </section>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Billing interval">
        {(['monthly', 'annual'] as BillingInterval[]).map((v) => (
          <button key={v} role="tab" aria-selected={interval === v}
            className={`pill ${interval === v ? 'pill-active' : ''}`} onClick={() => setInterval(v)}>
            {v === 'monthly' ? 'Monthly' : 'Annual — 2 months free'}
          </button>
        ))}
      </div>
      <PlanCards interval={interval} currentPlan={sub?.plan ?? null} connected={connected} busy={busy}
        onChoose={(plan) => {
          if (sub?.plan === plan.id) portal()
          else setConfirmPlan(plan)
        }} />

      <section className={card} aria-label="Invoices">
        <h2 className="font-extrabold text-lg flex items-center gap-2"><Receipt size={19} /> Invoices</h2>
        {status?.invoices.length ? (
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-left text-sm min-w-[640px]">
              <thead><tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                <th className="py-2.5 pr-3">Invoice</th><th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 pr-3">Amount</th><th className="py-2.5 pr-3">Issued</th>
                <th className="py-2.5 pr-3">Due / paid</th><th className="py-2.5">Stripe</th>
              </tr></thead>
              <tbody>
                {status.invoices.map((inv) => (
                  <tr key={inv.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <td className="py-2.5 pr-3 font-semibold">{inv.number ?? inv.id}</td>
                    <td className="py-2.5 pr-3 capitalize">{inv.status.replace(/_/g, ' ')}</td>
                    <td className="py-2.5 pr-3">{centsAud(inv.amount_paid_cents || inv.amount_due_cents, inv.currency)}</td>
                    <td className="py-2.5 pr-3">{fmtDate(inv.issued_at)}</td>
                    <td className="py-2.5 pr-3">{inv.paid_at ? `Paid ${fmtDate(inv.paid_at)}` : fmtDate(inv.due_at)}</td>
                    <td className="py-2.5">
                      {inv.hosted_invoice_url
                        ? <a className="font-bold text-blue-600" href={inv.hosted_invoice_url} target="_blank" rel="noreferrer">View</a>
                        : '—'}
                      {inv.invoice_pdf_url && <> · <a className="font-bold text-blue-600" href={inv.invoice_pdf_url} target="_blank" rel="noreferrer">PDF</a></>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm mt-2" style={muted}>
            {connected ? 'No invoices yet. Stripe invoices appear here after checkout and each renewal.'
              : 'Invoices appear here once Stripe is connected and a subscription exists. Nothing is invented in setup mode.'}
          </p>
        )}
      </section>

      {status?.isPlatformOwner && (
        <section className={card} aria-label="Owner revenue dashboard">
          <h2 className="font-extrabold text-lg flex items-center gap-2"><Wallet size={19} /> Owner revenue dashboard</h2>
          {revenue?.connected ? (
            <>
              <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mt-4">
                {[
                  ['Monthly recurring revenue', aud(revenue.mrrAud)],
                  ['Active subscriptions', String(revenue.active)],
                  ['Trialing', String(revenue.trialing)],
                  ['Past due', String(revenue.pastDue)],
                  ['Paid revenue (all time)', aud(revenue.paidRevenueAud)],
                  ['Paid last 30 days', aud(revenue.paidLast30DaysAud)],
                  ['Cancelled', String(revenue.cancelled)],
                  ['Plan mix', `Starter ${revenue.planMix.starter} · Growth ${revenue.planMix.growth} · Scale ${revenue.planMix.scale}`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-2xl p-4" style={{ background: 'var(--surface-2)' }}>
                    <div className="text-[12px] font-bold uppercase tracking-wide" style={muted}>{label}</div>
                    <div className="text-xl font-black mt-1">{value}</div>
                  </div>
                ))}
              </div>
              {!!revenue.recentEvents.length && (
                <div className="mt-4">
                  <h3 className="font-extrabold">Recent billing events</h3>
                  <ul className="text-sm mt-2 space-y-1.5" style={muted}>
                    {revenue.recentEvents.map((e) => (
                      <li key={e.id}>{e.type} · {new Date(e.created_at).toLocaleString('en-AU')}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm mt-2" style={muted}>
              Revenue appears here from real Stripe subscriptions and invoices once connected.
              No demo revenue is shown.
            </p>
          )}
        </section>
      )}

      <Dialogue open={!!confirmPlan} title={confirmPlan ? `Start ${confirmPlan.name} trial` : 'Start trial'}
        onClose={() => setConfirmPlan(null)} size="small"
        footer={<>
          <button className="btn-ghost" onClick={() => setConfirmPlan(null)}>Cancel</button>
          <button className="btn-primary" disabled={!confirmPlan || busy === confirmPlan?.id}
            onClick={() => confirmPlan && checkout(confirmPlan)}>
            Continue to Stripe Checkout
          </button>
        </>}>
        {confirmPlan && (
          <div className="space-y-3 text-sm">
            <p>
              <b>{ctx.orgName ?? 'This organisation'}</b> will start a {TRIAL_DAYS}-day trial of
              {' '}<b>{confirmPlan.name}</b> ({interval}), then{' '}
              <b>{aud(interval === 'monthly' ? confirmPlan.monthlyAud : confirmPlan.annualAud)} AUD + GST</b>
              {' '}per {interval === 'monthly' ? 'month' : 'year'} unless cancelled.
            </p>
            <p style={muted}>
              Stripe hosts checkout and card entry. ForgeSync never sees or stores card numbers.
              You can change plan, update payment or cancel in the Stripe customer portal.
            </p>
          </div>
        )}
      </Dialogue>
    </div>
  )
}
