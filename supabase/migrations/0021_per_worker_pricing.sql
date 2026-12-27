-- ForgeSync — 0021 per-worker pricing (Michael, 2026-12-27)
-- NOT tiered: $499 founding setup ($999 standard) one-off +
-- $300/month per 10 active workers (Stripe quantity = blocks of 10).
-- Apply after 0011. Idempotent. NOT applied by the code change.
-- Stripe Price IDs via Cloudflare env: STRIPE_PRICE_SETUP_FOUNDING,
-- STRIPE_PRICE_SETUP_STANDARD, STRIPE_PRICE_PER_10_WORKERS_MONTHLY.
-- Billing stays fail-closed until those + secret/webhook are set.

alter table public.organisation_subscriptions
  add column if not exists worker_blocks integer
    check (worker_blocks is null or worker_blocks >= 0),
  add column if not exists setup_tier text
    check (setup_tier is null or setup_tier in ('founding','standard'));

-- Allow the per-worker model alongside legacy tier names on old rows.
alter table public.organisation_subscriptions
  drop constraint if exists organisation_subscriptions_plan_check;
alter table public.organisation_subscriptions
  add constraint organisation_subscriptions_plan_check
  check (plan in ('per_worker','starter','growth','scale'));
alter table public.organisation_subscriptions
  alter column plan set default 'per_worker';
