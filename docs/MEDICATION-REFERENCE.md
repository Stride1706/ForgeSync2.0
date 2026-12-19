# Medication Reference — in-app viewer

Michael asked for Drugs.com-style information **inside** ForgeSync instead of
being sent to an external site. Drugs.com content is not scraped, copied or
embedded (no licence/ToS-safe embed exists), so the viewer is built on
legitimate free public sources, with Drugs.com kept as an optional outbound
link only.

## Sources (client-side fetch, medicine name only — never participant data)

- **openFDA drug labels** (`api.fda.gov/drug/label.json`, US FDA, public,
  CORS-enabled): indications, boxed warning, warnings, contraindications,
  adverse reactions, drug-interactions label text, dosage, forms/strengths,
  pregnancy, geriatric use, overdose, description.
- **openFDA NDC directory** (`api.fda.gov/drug/ndc.json`): product/pill
  details — form, route, strength, labeler, NDC.
- **RxNorm / RxNav** (US National Library of Medicine): name normalisation,
  RxCUI, search suggestions. Note: RxNav's drug-interaction API was
  discontinued 2 Jan 2024, so there is no free severity-rated checker.
- **DailyMed** (NLM): label index (titles, set IDs, published dates).
- **Bundled offline library**: 36 original plain-English Australian summaries
  of medicines common in care settings (uses, warnings, side effects,
  interactions, AU forms), shown first when available and used as the
  fallback when offline/APIs fail. Australian names are mapped to US names
  for lookup (paracetamol→acetaminophen, salbutamol→albuterol, brands→generic).

## Behaviour

- Results cached on-device (localStorage, 7 days) for offline re-reading.
- Interaction tab = **label-text cross-mention only**, clearly labelled not a
  severity checker; absence of a mention never means "safe".
- Disclaimer, Poisons 13 11 26, 000, Medicines Line, NPS/TGA AU links.
- US label/product data may differ from Australian products — chart/CMI/
  pharmacist remain authoritative.

## Files

- `src/lib/medicationReference.ts` — data layer + offline dataset
- `src/pages/MedicationReference.tsx` — viewer UI (lazy-loaded chunk)
