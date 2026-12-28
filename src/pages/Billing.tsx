import { useCallback, useEffect, useState } from 'react'
import {
  BadgeCheck, CreditCard, ExternalLink, Receipt, ShieldCheck, TriangleAlert, Wallet,
} from 'lucide-react'
import { Dialogue } from '../components/widgets'
import {
  GRACE_DAYS, PRICING, PRICING_FEATURES, SETUP_INCLUDES, STRIPE_PRICE_ENV, TRIAL_DAYS,
  aud, blocksForWorkers, centsAud, hasBlockingSubscription, monthlyForWorkers, setupFeeAud, subscriptionAccess,
  type BillingStatusResponse, type RevenueSummary, type SetupTier,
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

export function PricingCalculator({
  connected, busy, onChoose, initialWorkers = 10, subscriptionStatus,
}: {
  connected: boolean
  busy: string
  onChoose?: (workers: number, setupTier: SetupTier) => void
  initialWorkers?: number
  subscriptionStatus?: string | null
}) {
  const blocked = subscriptionStatus === 'trialing' || subscriptionStatus === 'active'
    || subscriptionStatus === 'past_due' || subscriptionStatus === 'unpaid'
  const [workers, setWorkers] = useState(initialWorkers)
  const [setupTier, setSetupTier] = useState<SetupTier>('founding')
  const blocks = blocksForWorkers(workers)
  const monthly = monthlyForWorkers(workers)
  const setup = setupFeeAud(setupTier)
  return (
    <div className="grid lg:grid-cols-2 gap-4 items-stretch">
      <section className={card} aria-label="Setup fee">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-black">One-off setup</h2>
          <span className="badge" style={{ background: '#fef3c7', color: '#b45309' }}>Founding price</span>
        </div>
        <div className="mt-4">
          <span className="text-4xl font-black">{aud(setup)}</span>
          <span className="font-bold" style={muted}> AUD once</span>
        </div>
        <p className="text-[13px] font-semibold mt-1" style={muted}>
          Founding organisations {aud(PRICING.setupFoundingAud)} — standard setup is {aud(PRICING.setupStandardAud)}.
        </p>
        <div className="flex flex-wrap gap-2 mt-4" role="tablist" aria-label="Setup fee">
          {(['founding', 'standard'] as SetupTier[]).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={setupTier === t}
              className={`pill ${setupTier === t ? 'pill-active' : ''}`} onClick={() => setSetupTier(t)}>
              {t === 'founding' ? `Founding ${aud(PRICING.setupFoundingAud)}` : `Standard ${aud(PRICING.setupStandardAud)}`}
            </button>
          ))}
        </div>
        <h3 className="font-extrabold mt-5">Setup includes</h3>
        <ul className="space-y-2 text-sm mt-2">
          {SETUP_INCLUDES.map((f) => (
            <li key={f} className="flex gap-2">
              <BadgeCheck size={17} color="#16a34a" className="shrink-0 mt-0.5" /><span>{f}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className={`${card} flex flex-col`} style={{ borderColor: 'var(--primary)', borderWidth: 2 }}
        aria-label="Monthly per-worker pricing">
        <h2 className="text-xl font-black">Then per worker, monthly</h2>
        <div className="mt-4">
          <span className="text-4xl font-black">{aud(PRICING.perBlockMonthlyAud)}</span>
          <span className="font-bold" style={muted}> AUD / month per {PRICING.workersPerBlock} active workers</span>
        </div>
        <p className="text-[13px] font-semibold mt-1" style={muted}>
          That is {aud(PRICING.perWorkerMonthlyAud)} per worker. Every feature included — no tiers.
          {connected ? ` ${TRIAL_DAYS}-day trial.` : ''}
        </p>
        <label className="block text-sm font-bold mt-5">
          Active workers: {workers}
          <input type="range" min={0} max={200} step={1} value={workers}
            className="w-full mt-2" aria-label="Active workers"
            onChange={(e) => setWorkers(Number(e.target.value))} />
        </label>
        <label className="block text-sm font-bold mt-2">
          Or type the number
          <input type="number" min={0} max={10000} value={workers}
            className="w-full mt-1 rounded-xl border px-3 py-2" aria-label="Active worker count"
            onChange={(e) => setWorkers(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
        </label>
        <div className="rounded-2xl p-4 mt-4 text-sm space-y-1" style={{ background: 'var(--surface-2)' }}
          aria-live="polite">
          <div>{workers} active workers = <b>{blocks} block{blocks === 1 ? '' : 's'} of {PRICING.workersPerBlock}</b></div>
          <div>Due today: <b>{aud(setup)} AUD setup only</b></div>
          <div>Then after the {TRIAL_DAYS}-day trial: <b>{aud(monthly)} AUD/month</b>{workers === 0 ? ' — nothing until your first worker is active' : ''}</div>
        </div>
        <ul className="space-y-2 text-sm mt-4 flex-1">
          {PRICING_FEATURES.map((f) => (
            <li key={f} className="flex gap-2">
              <BadgeCheck size={17} color="#16a34a" className="shrink-0 mt-0.5" /><span>{f}</span>
            </li>
          ))}
        </ul>
        {onChoose && (
          <button type="button" className="btn-primary w-full mt-5"
            disabled={!connected || blocked || busy === 'checkout' || workers < 1}
            onClick={() => onChoose(workers, setupTier)}>
            <CreditCard size={17} />
            {!connected ? 'Billing not yet connected'
              : blocked ? `Subscription already ${subscriptionStatus === 'trialing' ? 'trialing' : subscriptionStatus?.replace('_', ' ')} — manage it in the Stripe portal`
                : busy === 'checkout' ? 'Opening Stripe Checkout…'
                  : workers < 1 ? 'Add at least 1 active worker'
                    : `Start ${TRIAL_DAYS}-day trial — ${aud(setup)} due today, then ${aud(monthly)}/month`}
          </button>
        )}
      </section>
    </div>
  )
}

export function PricingPage(ctx: BillingCtx & { publicView?: boolean }) {
  // Public view has no org/token, so billing-connected state comes from
  // the public /api/status feature booleans (features.billing). Until it
  // answers (or if it fails) we show the not-connected copy — never a
  // trial/checkout promise we cannot honour.
  const [connected, setConnected] = useState<boolean | null>(null)
  const [testMode, setTestMode] = useState(false)
  useEffect(() => {
    let live = true
    fetch('/api/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live) { setConnected(!!d?.features?.billing); setTestMode(!!d?.features?.billingTestMode) } })
      .catch(() => { if (live) setConnected(false) })
    return () => { live = false }
  }, [])
  const billingConnected = connected === true && !ctx.demo
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">ForgeSync pricing</h1>
          <p className="text-sm mt-1 max-w-2xl" style={muted}>
            Simple pricing, no tiers: a one-off setup fee, then {aud(PRICING.perBlockMonthlyAud)} AUD/month
            per {PRICING.workersPerBlock} active workers. Every organisation gets every feature.
            Support workers never see billing.
          </p>
          <p className="text-sm mt-1 font-semibold">
            Prices in AUD. No GST is added while ForgeSync is not registered for GST.
          </p>
        </div>
        <span className="badge" style={billingConnected
          ? { background: '#dcfce7', color: '#15803d' }
          : { background: '#fef3c7', color: '#b45309' }}>
          {connected === null ? 'CHECKING BILLING…'
            : billingConnected ? (testMode ? '● STRIPE TEST MODE CONNECTED' : '● BILLING CONNECTED') : 'BILLING NOT YET CONNECTED'}
        </span>
      </div>
      {!billingConnected && connected !== null && (
        <div className={card} role="note" style={{ borderColor: '#f59e0b' }}>
          <p className="text-sm font-semibold">
            Billing not yet connected — no payment or trial checkout is available yet.
            Pricing shown for planning, talk to us at forgesync.pro@outlook.com.
          </p>
        </div>
      )}
      <PricingCalculator connected={billingConnected} busy="" />
      <div className={card}>
        <h2 className="font-extrabold flex items-center gap-2"><ShieldCheck size={19} /> How billing works</h2>
        <ul className="text-sm space-y-2 mt-3" style={muted}>
          {billingConnected
            ? <li>• {testMode ? 'Stripe test mode is connected — checkout uses test cards and takes no real payment. Live billing follows legal review and payout approval. ' : ''}Setup fee is due today; the monthly amount starts after the {TRIAL_DAYS}-day trial. Card details go to Stripe, never ForgeSync.</li>
            : <li>• Checkout (including any trial) opens only once billing is connected — until then there is nothing to pay and no card is taken.</li>}
          <li>• Monthly price is counted in blocks of {PRICING.workersPerBlock} active workers — 1–10 workers is {aud(300)}/month, 11–20 is {aud(600)}/month, and so on.</li>
          <li>• If payment fails, the organisation gets a {GRACE_DAYS}-day grace period, then read-only mode.</li>
          <li>• Safety tools stay available in read-only mode: clock in/out, incident reporting, First Aid Hub and Medication Reference.</li>
          <li>• Organisation admins manage payment methods, worker blocks and cancellation in the Stripe customer portal.</li>
        </ul>
        <h3 className="font-extrabold mt-5">Pricing questions</h3>
        <ul className="text-sm space-y-2 mt-2" style={muted}>
          <li>• <b>Overage:</b> workers are counted in blocks of 10 active workers; growing into the next block adds $300/month, confirmed before it applies.</li>
          <li>• <b>Setup deliverables:</b> organisation setup, branding, worker/participant import and training are included in the setup fee.</li>
          <li>• <b>Migration scope:</b> standard import of workers/participants is included; large or messy historical migrations are scoped and quoted before work starts.</li>
          <li>• <b>Cancellation:</b> cancel the monthly plan and export your organisation data; setup fees cover work already done.</li>
          <li>• <b>Included, no add-ons:</b> claiming/remittance tools, indicative SCHADS, offline queue, eMAR depth, family controls, vacant-shift matching, AI note check, assets/providers/services/grants, OAuth-ready integrations (not connected yet), region packs and starter languages.</li>
        </ul>
        {ctx.publicView && ctx.onSignIn && (
          <button className="btn-primary mt-4" onClick={ctx.onSignIn}>
            {billingConnected ? 'Sign in to subscribe' : 'Sign in'}
          </button>
        )}
        {!ctx.publicView && (
          <button className="btn-primary mt-4" onClick={() => ctx.go('billing')}>Open billing setup</button>
        )}
      </div>
    </div>
  )
}

export function BillingPage(ctx: BillingCtx) {
  const [status, setStatus] = useState<BillingStatusResponse | null>(null)
  const [revenue, setRevenue] = useState<RevenueSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [confirm, setConfirm] = useState<{ workers: number; setupTier: SetupTier } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    if (ctx.demo || !ctx.orgId || !ctx.accessToken) {
      setStatus({
        connected: false,
        configured: {
          stripeSecret: false, webhookSecret: false, supabaseService: false,
prices: { setupFounding: false, setupStandard: false, per10WorkersMonthly: false },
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
prices: { setupFounding: false, setupStandard: false, per10WorkersMonthly: false },
        },
        subscription: null, invoices: [],
        setup: [e instanceof Error ? e.message : 'Billing API is not available yet.'],
      })
    } finally { setLoading(false) }
  }, [ctx.accessToken, ctx.demo, ctx.orgId])

  useEffect(() => { load() }, [load])

  const connected = !!status?.connected
  const sub = status?.subscription ?? null
  const access = subscriptionAccess(sub, new Date(), connected)

  async function checkout(workers: number, setupTier: SetupTier) {
    if (!connected || !ctx.orgId) return
    setBusy('checkout')
    try {
      const data = await billingApi<{ url: string }>('/api/billing/checkout', ctx.accessToken, {
        method: 'POST',
        body: JSON.stringify({ organisation_id: ctx.orgId, workers, setup_tier: setupTier }),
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
          {loading ? 'CHECKING STRIPE…' : connected ? (status?.testMode ? '● STRIPE TEST MODE CONNECTED' : '● STRIPE CONNECTED') : 'STRIPE NOT CONNECTED'}
        </span>
      </div>

      {!connected && !loading && (
        <section className={card} style={{ borderColor: '#f59e0b' }} aria-label="Stripe setup">
          <h2 className="font-extrabold text-lg flex items-center gap-2">
            <TriangleAlert size={20} color="#d97706" /> Stripe not connected — no charges can be made
          </h2>
          <p className="text-sm mt-2" style={muted}>
            No payment or trial checkout is available yet;
            pricing below is shown for planning. This is a setup screen, not a fake checkout.
            Michael must create/connect the Stripe
            account himself and add the keys through secure Cloudflare secrets — never in chat,
            never in the app code.
          </p>
          <ol className="text-sm space-y-2 mt-4 list-decimal pl-5">
            <li>Create a Stripe account and complete business verification.</li>
            <li>Create three Stripe products/prices (test mode first): one-off founding setup
              {' '}{aud(PRICING.setupFoundingAud)}, one-off standard setup {aud(PRICING.setupStandardAud)},
              and recurring {aud(PRICING.perBlockMonthlyAud)}/month per {PRICING.workersPerBlock} workers
              (quantity = blocks of {PRICING.workersPerBlock}).</li>
            <li>Add <code>STRIPE_SECRET_KEY</code> (test key first), <code>STRIPE_WEBHOOK_SECRET</code>,
              <code> SUPABASE_URL</code> and <code> SUPABASE_SERVICE_ROLE_KEY</code> as encrypted
              Cloudflare Pages secrets, plus the three Price IDs as
              <code> {STRIPE_PRICE_ENV.setupFounding}</code>, <code>{STRIPE_PRICE_ENV.setupStandard}</code> and
              <code> {STRIPE_PRICE_ENV.per10WorkersMonthly}</code>.</li>
            <li>Point a Stripe webhook to <code>/api/billing/webhook</code> for checkout, subscription and invoice events.</li>
            <li>Apply migrations <code>0011_stripe_billing.sql</code> and <code>0021_per_worker_pricing.sql</code> in Supabase, then reload this page.</li>
          </ol>
          <div className="rounded-2xl p-4 mt-4 text-sm" style={{ background: 'var(--surface-2)' }}>
            <b>Stripe Price ID environment variables:</b>
            <ul className="mt-1 space-y-1">
              <li>Founding setup {aud(PRICING.setupFoundingAud)} once: <code>{STRIPE_PRICE_ENV.setupFounding}</code></li>
              <li>Standard setup {aud(PRICING.setupStandardAud)} once: <code>{STRIPE_PRICE_ENV.setupStandard}</code></li>
              <li>{aud(PRICING.perBlockMonthlyAud)}/month per {PRICING.workersPerBlock} workers (quantity = blocks): <code>{STRIPE_PRICE_ENV.per10WorkersMonthly}</code></li>
            </ul>
            <p className="mt-2" style={muted}>Until all three are set, billing stays fail-closed: no checkout, no charges.</p>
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
                ? `${aud(PRICING.perBlockMonthlyAud)}/month per ${PRICING.workersPerBlock} workers${sub.worker_blocks ? ` · ${sub.worker_blocks} block${sub.worker_blocks === 1 ? '' : 's'} (${aud(sub.worker_blocks * PRICING.perBlockMonthlyAud)}/month)` : ''} · ${access.label}`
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

      <PricingCalculator connected={connected} busy={busy} subscriptionStatus={sub?.status}
        onChoose={(workers, setupTier) => { if (!hasBlockingSubscription(sub)) setConfirm({ workers, setupTier }) }} />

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
                  ['Worker blocks billed', String(revenue.workerBlocks)],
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

      <Dialogue open={!!confirm} title={`Start ${TRIAL_DAYS}-day trial`}
        onClose={() => setConfirm(null)} size="small"
        footer={<>
          <button className="btn-ghost" onClick={() => setConfirm(null)}>Cancel</button>
          <button className="btn-primary" disabled={!confirm || busy === 'checkout'}
            onClick={() => confirm && checkout(confirm.workers, confirm.setupTier)}>
            Continue to Stripe Checkout
          </button>
        </>}>
        {confirm && (
          <div className="space-y-3 text-sm">
            <p>
              <b>{ctx.orgName ?? 'This organisation'}</b>: <b>{aud(setupFeeAud(confirm.setupTier))} AUD {confirm.setupTier} setup due today</b>.
              The {TRIAL_DAYS}-day trial then runs before{' '}
              <b>{aud(monthlyForWorkers(confirm.workers))} AUD/month</b> starts for {confirm.workers} active
              workers ({blocksForWorkers(confirm.workers)} block{blocksForWorkers(confirm.workers) === 1 ? '' : 's'} of {PRICING.workersPerBlock})
              unless cancelled. No GST added.
            </p>
            <p style={muted}>
              Stripe hosts checkout and card entry. ForgeSync never sees or stores card numbers.
              You can update payment, worker blocks or cancel in the Stripe customer portal.
            </p>
          </div>
        )}
      </Dialogue>
    </div>
  )
}
