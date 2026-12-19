-- ForgeSync Rebuild — 0011 Stripe billing (subscriptions per organisation)
-- Apply in Supabase SQL Editor after 0001–0010.
--
-- Stripe is connected ONLY through encrypted Cloudflare Pages secrets:
--   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
--   STRIPE_PRICE_STARTER_MONTHLY / _ANNUAL,
--   STRIPE_PRICE_GROWTH_MONTHLY / _ANNUAL,
--   STRIPE_PRICE_SCALE_MONTHLY / _ANNUAL,
--   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
-- Never store Stripe keys in this database, frontend code or chat.
-- Writes happen server-side only (Cloudflare worker + service role).
-- Org admins read their own organisation; support workers/coordinators/
-- family/participants read nothing. Platform-owner revenue is served by
-- the worker API after a developer-membership check, never by broad RLS.

create extension if not exists pgcrypto;

create table if not exists public.billing_customers (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null unique
    references public.organisations(id) on delete cascade,
  stripe_customer_id text not null unique,
  billing_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organisation_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null unique
    references public.organisations(id) on delete cascade,
  plan text not null default 'starter'
    check (plan in ('starter','growth','scale')),
  billing_interval text not null default 'monthly'
    check (billing_interval in ('monthly','annual')),
  status text not null default 'incomplete'
    check (status in ('incomplete','incomplete_expired','trialing','active',
                      'past_due','canceled','unpaid','paused')),
  stripe_customer_id text,
  stripe_subscription_id text unique,
  stripe_price_id text,
  trial_ends_at timestamptz,
  current_period_starts_at timestamptz,
  current_period_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  grace_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_org_subscriptions_status
  on public.organisation_subscriptions(status);
create index if not exists idx_org_subscriptions_customer
  on public.organisation_subscriptions(stripe_customer_id);

create table if not exists public.billing_invoices (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null
    references public.organisations(id) on delete cascade,
  stripe_invoice_id text not null unique,
  stripe_customer_id text,
  stripe_subscription_id text,
  number text,
  status text not null default 'draft',
  amount_due_cents bigint not null default 0,
  amount_paid_cents bigint not null default 0,
  currency text not null default 'AUD',
  hosted_invoice_url text,
  invoice_pdf_url text,
  issued_at timestamptz,
  due_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_billing_invoices_org_issued
  on public.billing_invoices(organisation_id, issued_at desc);

create table if not exists public.stripe_webhook_events (
  id text primary key,               -- Stripe event ID = idempotency key
  type text not null,
  livemode boolean not null default false,
  payload jsonb not null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_stripe_events_type_created
  on public.stripe_webhook_events(type, created_at desc);

alter table public.billing_customers enable row level security;
alter table public.organisation_subscriptions enable row level security;
alter table public.billing_invoices enable row level security;
alter table public.stripe_webhook_events enable row level security;

-- Read: developer/org_admin of that organisation only. No client writes:
-- the worker uses the service role after verifying admin membership and
-- Stripe webhook signatures.
drop policy if exists billing_customers_read on public.billing_customers;
create policy billing_customers_read on public.billing_customers for select
  to authenticated using (
    public.has_role(organisation_id,
      array['developer','org_admin']::public.app_role[])
  );
drop policy if exists org_subscriptions_read on public.organisation_subscriptions;
create policy org_subscriptions_read on public.organisation_subscriptions
  for select to authenticated using (
    public.has_role(organisation_id,
      array['developer','org_admin']::public.app_role[])
  );
drop policy if exists billing_invoices_read on public.billing_invoices;
create policy billing_invoices_read on public.billing_invoices for select
  to authenticated using (
    public.has_role(organisation_id,
      array['developer','org_admin']::public.app_role[])
  );
-- Webhook events: no client read at all (payloads stay server-side).
drop policy if exists stripe_events_read on public.stripe_webhook_events;

grant select on public.billing_customers to authenticated;
grant select on public.organisation_subscriptions to authenticated;
grant select on public.billing_invoices to authenticated;
revoke all on public.billing_customers, public.organisation_subscriptions,
  public.billing_invoices, public.stripe_webhook_events from anon;
revoke insert, update, delete on public.billing_customers from authenticated;
revoke insert, update, delete on public.organisation_subscriptions from authenticated;
revoke insert, update, delete on public.billing_invoices from authenticated;
revoke all on public.stripe_webhook_events from authenticated;

comment on table public.organisation_subscriptions is
  'Stripe subscription state per organisation. Written only by the Cloudflare billing worker (service role) from verified Stripe webhooks.';
comment on table public.stripe_webhook_events is
  'Idempotency ledger for Stripe webhooks. Primary key is the Stripe event ID.';
