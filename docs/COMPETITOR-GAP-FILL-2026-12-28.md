# ForgeSync competitor gap-fill — 28 Dec 2026

Michael: "go through all the platforms then fill in the gaps to add to forgesync".
Public pages only; "NS" = not stated publicly (not proof of absence). ForgeSync pricing unchanged: $499 founding / $999 standard setup + $300/month per 10 workers, AUD, no GST added while not registered, **not tiered** — every gap tool below is included for every organisation. Contact forgesync.pro@outlook.com. Organisation branding front/centre, Powered by ForgeSync sidebar only. Isolation test passed 28 Dec; BroCare untouched in this run; no real records/invites/sends.

## Gap matrix (public features/pricing)

### Pricing and claiming

| Platform | Public pricing | Claiming |
|---|---|---|
| ShiftCare | $8–$20/user/mo ex-GST, min 5 | Bulk Professional+, direct Premium |
| MYP | Quote | PRODA/PACE via HICAPS |
| Brevity 2.0 | Per-participant quote | Bulk; API Enterprise |
| SupportAbility | Quote, 30-staff min | Bulk CSV myplace/PACE |
| Lumary | Quote, enterprise | Automated claim generation |
| CareMaster | $16–$36/user ex-GST + hosting | PRODA bulk |
| Visualcare | Quote, month-to-month | Bulk; Services Australia API |
| Astalty | $64 office + $30 worker incl GST | Bulk upload + remittance |
| FlowLogic | $225/wk ≤20 users ex-GST indicative | PRODA + direct PACE API |
| AlayaCare | Quote | Bulk files, manual upload |
| Vertex360/Supportly | Participant bands, workers free | Invoicing/codes |
| **ForgeSync** | **$499/$999 setup + $300/10 workers/mo, no tiers** | **Bulk file + validation + PRODA checklist** |

### Rostering, offline and medication

| Platform | SCHADS | Offline | eMAR |
|---|---|---|---|
| ShiftCare | Premium | Yes | Premium |
| MYP | Via Employment Hero | NS | NS |
| Brevity 2.0 | Professional+ | NS | Beta SIL add-on |
| SupportAbility | Payroll interprets | NS | NS |
| Lumary | Built in | NS | NS |
| CareMaster | $155/mo add-on | App yes | NS |
| Visualcare | Via Pay Cat | App yes | NS |
| Astalty | Alerts/interpreter | GPS app | NS |
| FlowLogic | Built in deep | NS | Forms/dose log |
| AlayaCare | Payroll calculates | Yes | BESTMED integration |
| Vertex360/Supportly | Built in + AI analyser | NS | NS |
| **ForgeSync** | **Indicative interpreter + warnings** | **PWA queue** | **Rounds + stock/PRN/missed** |

### Family, vacant shifts, AI and integrations

| Platform | Family | Vacant shifts | AI notes | Integrations |
|---|---|---|---|---|
| ShiftCare | Premium | Job Board Professional+ | Completeness/risk | Xero/MYOB/EH |
| MYP | Portal reported | SMS offers reported | Voice-to-text reported | Xero/MYOB/EH |
| Brevity 2.0 | myPortal | AI waves Premium+ | Credit-limited | Xero/MYOB; EH Professional+ |
| SupportAbility | NS | To-be-filled filter | NS | Xero/MYOB/EH exports |
| Lumary | NS | NS | NS | Payroll stated |
| CareMaster | NS | NS | NS | NS |
| Visualcare | NS | NS | NS | Pay Cat Connect |
| Astalty | NS | NS | NS | 2-way Xero |
| FlowLogic | FlowPoint | Ranking + offers | NS | Xero/MYOB API; EH CSV |
| AlayaCare | Yes | Bidding/agent tiers | Layla/agents | Xero/MYOB |
| Vertex360/Supportly | Family App Elevate+ | Open/emergency | AI Case Notes | Xero/MYOB |
| **ForgeSync** | **Portal + visibility controls** | **Explainable matching** | **Local check + Forge AI** | **CSV exports + settings** |

Sources: shiftcare.com/pricing, /solutions/ndis-provider-software, /platform/schads-rostering-software; mypcorp.com.au, /sidekick/, /myp-integrations/, /partner/employment-hero/; brevity.com.au/brevity-features/, /brevity-2-0-launch-webinar-faqs/; supportability.com.au/features/integrations/, /features/mobile/, /faqs/; flowlogic.com.au/pricing/, kb.flowlogic.com.au/flowlogic-guide/xero-api-and-myob-api; alayacare.com/en-au/ndis-management-software/, /pricing/, /en-au/clinicians/, /en-au/integration/bestmed/; supportly.au/pricing; rostery.com.au/blog/ndis-software-pricing, /blog/best-ndis-rostering-software-2026 (vendor-site checks Oct–Dec 2026, Lumary/CareMaster/Visualcare/Astalty pricing & SCHADS/claiming); titus-crm.com/best-ndis-software.

## Implemented (done)
New `src/lib/competitorGaps.ts` (pure logic) + `src/pages/CompetitorGaps.tsx` Gap-fill centre, 8 tabs, wired under existing Claims/Payroll/eMAR/Offline/Integrations/Family/Roster Optimiser/Forge AI pages and as bespoke routes for PACE Integration, Payroll, Offline Sync Queue, Family Portal Admin, Cover Needed Board, Predictive Insights. Page count stays 179.
1. **Claiming**: paste/import CSV, validation (NDIS number, dates, future dates, support-item format, hours, cap, ABN, duplicates), exception export, NDIA bulk-file download, PRODA/myplace/PACE upload checklist. Honest: ForgeSync does not lodge or hold PRODA credentials.
2. **SCHADS**: casual loading, Sat/Sun/public-holiday/evening indicative multipliers, >10h, >38h week, <10h rest, broken-shift, sleepover, minimum-engagement warnings, export. Payroll verification required.
3. **Offline/PWA**: queue notes/clocks/incident/medication drafts on-device (org/person scoped via existing queue), discard, queue backup export, conflict rules, install guidance; service-worker cache bumped v6.
4. **eMAR depth**: stock days, low-stock, missed/refused and PRN frequency signals, reorder draft, signal export, five-rights + 000/13 11 26 disclaimers.
5. **Family portal**: visibility controls (shifts, approved updates, goals, funding, documents, messages), approval workflow copy, settings export, no invites sent.
6. **Vacant shifts**: credential/clash/availability hard blocks, familiarity/distance/fatigue scoring, draft-offer (human approves, nothing sent), ranking export.
7. **AI note check**: local completeness score (support, choice, goal, safety, times, follow-up), incident/medication/safeguarding risk flags, export without note text; human-review disclaimer.
8. **Integrations**: distinct Xero/MYOB/Employment Hero/KeyPay CSV shapes, account/pay-code mapping settings (device-saved), connection status labelled CSV-only/OAuth-requested, no credentials collected/stored.

## Partial / blocked (honest)
- Direct NDIA PRODA/PACE API submission: blocked — needs NDIA provider API approval/credentials; bulk-file route done.
- Live Xero/MYOB/Employment Hero API sync: blocked — needs scoped OAuth per organisation; exports/settings done, labelled not connected.
- SCHADS is indicative interpretation, not a payroll engine/STP; classification/EA verification remains payroll's job.
- Offline queue syncs through signed-in app flows; background sync while app closed is browser-limited (PWA), not native-app guaranteed.
- Family visibility preview settings are device-saved; org-wide enforcement stays in Family Portal Admin/RLS roles.
- Competitor NS items may exist behind demos; matrix is public-page evidence only.

## Verification
Build green (CompetitorGaps chunk 28.01 kB / 9.32 kB gzip, code-split). Smoke: smoke-isolation, smoke-modernisation, test-worker-pure, new test-competitor-gaps — all pass. Commit/push/live curl recorded in final report. Parent browser verification still needed: open Claims Centre, Payroll, eMAR, Offline, Family Portal, Cover Needed, Predictive Insights, Integrations in Test Organisation/demo and click each gap tab + one export; BroCare untouched, change/save nothing there.
