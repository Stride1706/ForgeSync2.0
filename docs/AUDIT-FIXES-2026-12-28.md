# Audit fixes — 28 Dec 2026

P0 legal: /privacy and /terms static pages (v1.0, 28 Dec 2026), footer/auth
links, create-account acceptance checkbox required, versions recorded in
signup metadata. Draft pending independent legal review before taking payment.
P0 Stripe: pricing/billing copy is dynamic on /api/status billing flag; while
not connected no trial/checkout is advertised and no payment is taken.
P1 GST: one statement — prices in AUD, no GST added while not registered.
CPA verification remains Michael's action.
P1 SEO: robots.txt, sitemap.xml, canonical/OG/Twitter/JSON-LD, prerendered
marketing/legal content in index.html, static legal/trust pages.
P1 security: CSP connect-src pinned to qkiecitmzdwyxtjfkerh.supabase.co
(img-src https: retained for organisation-supplied logos/avatars, documented
in worker), report-uri /api/csp-report, /.well-known/security.txt, signup
honeypot + minimum time + /api/signup-gate rate limit (5/min/IP), Turnstile
ready via VITE_TURNSTILE_SITE_KEY + Supabase Auth captcha secret (keys still
needed). Anon probe 2026-12-28: GET participants with publishable key -> 401
permission denied; migrations 0015/0018-0020 revoke anon.
P1 disclaimers: Medication, First Aid (000), Forge AI human review.
P1 performance: hashed /assets immutable cache, HTML revalidate, API no-store;
logo display uses Supabase render transform 128px (10,341 B vs 442,862 B
original, tested); Supabase chunk no longer preloaded on landing.
P2 accessibility: larger small text, eyebrow contrast, aria-hidden decorative
icons, /accessibility statement (WCAG 2.2 AA aim, not a conformance claim).
P2 conversion/trust: /contact mailto-draft form, /faq, honest proof counts
(1,092 = 26x14x3; 179 pages), distinct demo vs pricing tour vs booked demo,
footer legal nav, /security trust page with ABN/region/backup/breach/status.
Contact email forgesync.pro@outlook.com is configurable in src/lib/legal.ts and
needs Michael's confirmation as the public address.
