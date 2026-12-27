# ForgeSync competitor gap-fill — 28 Dec 2026

Michael: "go through all the platforms then fill in the gaps to add to forgesync".
Public pages only; "NS" = not stated publicly (not proof of absence). ForgeSync pricing unchanged: $499 founding / $999 standard setup + $300/month per 10 workers, AUD, no GST added while not registered, **not tiered** — every gap tool below is included for every organisation. Contact forgesync.pro@outlook.com. Organisation branding front/centre, Powered by ForgeSync sidebar only. Isolation test passed 28 Dec; BroCare untouched in this run; no real records/invites/sends.

## Gap matrix (public features/pricing)

| Platform | Target / pricing public | Claiming/PRODA | SCHADS | Offline | eMAR | Family | Vacant | AI notes | Xero/MYOB/EH |
|---|---|---|---|---|---|---|---|---|---|
| ShiftCare | Small–mid NDIS/aged; $8/$13/$20 annual, $9/$15/$25 monthly ex-GST/user, min 5 | Bulk Professional+, direct Premium | Premium | Yes | Premium | Premium | Job Board Professional+ | Yes, completeness/risk | All three |
| MYP | Mid–large multi-service; quote | PRODA/PACE via HICAPS | Via Employment Hero mainly | NS | NS | Portal reported | SMS offers reported | Voice-to-text reported | All three |
| Brevity 2.0 | NDIS/aged/SIL; per-participant quote | Bulk; API Enterprise | Professional+ | NS | Beta SIL add-on | myPortal | AI waves Premium+ | Yes, credit-limited | Xero/MYOB; EH Professional+ |
| SupportAbility | Mid–large NDIS, 30-staff min; annual quote | Bulk CSV myplace/PACE | Payroll interprets | NS | NS | NS | To-be-filled filter | NS | Xero/MYOB/EH exports |
| Lumary | Salesforce, SIL/SDA/enterprise; quote | Automated claim generation | Built in | NS | NS | NS | NS | NS | Payroll integration stated |
| CareMaster | NDIS/aged; $16/$26/$36 ex-GST/user + hosting | PRODA bulk | $155/mo add-on | App yes | NS | NS | NS | NS | NS in sources checked |
| Visualcare | NDIS/aged/Support at Home; quote, month-to-month | Bulk files; Services Australia API | Built in via Pay Cat | App yes | NS | NS | NS | NS | Pay Cat Connect |
| Astalty | NDIS-only; $64 office + $30 worker incl GST | Bulk upload + remittance | Alerts/interpreter | GPS app | NS | NS | NS | NS | 2-way Xero |
| FlowLogic | Medium–large/SIL; $225/wk ≤20 users ex-GST indicative | PRODA + direct PACE API | Built in deep | NS | Forms/dose log | FlowPoint | Ranking + offers | NS | Xero/MYOB API; EH CSV |
| AlayaCare | Mid–enterprise home/aged/NDIS; quote | Bulk files manual upload | Payroll calculates | Yes explicit | BESTMED integration | Yes | Bidding/agent tiers | Layla/agents/summaries | Xero/MYOB; EH NS |
| Vertex360/Supportly | Small NDIS; participant bands ex-GST, workers free | Invoicing/codes; direct NS | Built in + AI analyser | NS | NS | Family App Elevate+ | Open/emergency | AI Case Notes | Xero/MYOB; EH NS |
| **ForgeSync after this run** | **$499/$999 setup + $300/10 workers/mo, no tiers** | **Bulk file + validation + PRODA checklist (no lodgement)** | **Indicative interpreter + warnings** | **PWA queue** | **Rounds + stock/PRN/missed signals** | **Portal + visibility controls** | **Explainable matching/job board** | **Local completeness/risk check + Forge AI** | **Distinct CSV exports + settings, no credentials** |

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
