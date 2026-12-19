// In-app Medication Reference data layer.
// Legitimate free public sources only, fetched client-side with the medicine
// name as the ONLY thing sent (never participant data):
//   • openFDA drug labels + NDC directory (US FDA, public, CORS-enabled)
//   • RxNorm / RxNav (US National Library of Medicine) name normalisation
//   • DailyMed (NLM) label index
// Drugs.com content is NOT scraped, copied or embedded — it stays an optional
// outbound source link. RxNav's interaction API was discontinued 2 Jan 2024,
// so interaction output here is label-text cross-mention only, clearly labelled
// as such, never a severity-rated checker. Everything degrades to the bundled
// offline dataset below when the network/APIs are unavailable.

export interface MedSection { title: string; body: string }
export interface MedProduct {
  name: string; generic?: string; labeler?: string; form?: string; route?: string
  strength?: string; productType?: string; ndc?: string
}
export interface MedResult {
  query: string
  displayName: string
  genericName?: string
  brandNames: string[]
  rxcuis: string[]
  sections: MedSection[]
  products: MedProduct[]
  dailyMedLabels: { title: string; setId: string; published?: string }[]
  sources: string[]
  fetchedAt: string
  fromCache: boolean
  offline: boolean
  interactionText: string
}

export interface OfflineMed {
  name: string; aliases: string[]; group: string
  uses: string; warnings: string; sideEffects: string; interactions: string; forms: string
}

// Australian name → name US sources recognise.
export const AU_TO_US: Record<string, string> = {
  paracetamol: 'acetaminophen', salbutamol: 'albuterol', adrenaline: 'epinephrine',
  frusemide: 'furosemide', lignocaine: 'lidocaine', amoxycillin: 'amoxicillin',
  oestrogen: 'estrogen', thyroxine: 'levothyroxine', ventolin: 'albuterol',
  panadol: 'acetaminophen', nurofen: 'ibuprofen', epipen: 'epinephrine',
  somac: 'pantoprazole', nexium: 'esomeprazole', zoloft: 'sertraline',
  lexapro: 'escitalopram', pristiq: 'desvenlafaxine', endep: 'amitriptyline',
  seroquel: 'quetiapine', zyprexa: 'olanzapine', risperdal: 'risperidone',
  tegretol: 'carbamazepine', epilim: 'valproic acid', keppra: 'levetiracetam',
  lasix: 'furosemide', coversyl: 'perindopril', tritace: 'ramipril',
  lipitor: 'atorvastatin', crestor: 'rosuvastatin', metformin: 'metformin',
  diamicron: 'gliclazide', januvia: 'sitagliptin', marevan: 'warfarin',
  xarelto: 'rivaroxaban', eliquis: 'apixaban', plavix: 'clopidogrel',
  stilnox: 'zolpidem', valium: 'diazepam', ativan: 'lorazepam',
  temaze: 'temazepam', imovane: 'zopiclone', endone: 'oxycodone',
  targin: 'oxycodone', panadeine: 'codeine', tramal: 'tramadol',
  voltaren: 'diclofenac', mobic: 'meloxicam',
  flixotide: 'fluticasone', pulmicort: 'budesonide', seretide: 'fluticasone',
  spiriva: 'tiotropium', zyrtec: 'cetirizine', claratyne: 'loratadine',
  telfast: 'fexofenadine', phenergan: 'promethazine', maxolon: 'metoclopramide',
  zofran: 'ondansetron', stemetil: 'prochlorperazine', movicol: 'polyethylene glycol',
  coloxyl: 'docusate', lactulose: 'lactulose', buscopan: 'hyoscine',
  ditropan: 'oxybutynin', vesicare: 'solifenacin', duodart: 'dutasteride',
  proscar: 'finasteride', viagra: 'sildenafil', cialis: 'tadalafil',
}

export function usName(term: string): string {
  const t = term.trim().toLowerCase()
  return AU_TO_US[t] ?? t
}

// Bundled offline summaries for medicines common in Australian care settings.
// Original plain-English summaries written for ForgeSync — general information
// only, always check the participant's chart, CMI and pharmacist/GP.
export const OFFLINE_MEDS: OfflineMed[] = [
  { name: 'Paracetamol', aliases: ['panadol', 'acetaminophen', 'tylenol'], group: 'Pain & fever',
    uses: 'Relieves mild to moderate pain and reduces fever. First-line pain relief in most care plans.',
    warnings: 'Liver damage in overdose — watch total daily dose across ALL products containing paracetamol (cold/flu, codeine combos). Lower maximum in liver disease, low body weight or regular alcohol use.',
    sideEffects: 'Usually well tolerated. Rarely rash or liver problems at high doses.',
    interactions: 'Warfarin effect can increase with regular use. Alcohol increases liver risk. Check combination products to avoid double-dosing.',
    forms: 'Tablets 500 mg, caplets, liquid, suppositories, modified-release 665 mg.' },
  { name: 'Ibuprofen', aliases: ['nurofen', 'advil'], group: 'Pain & inflammation (NSAID)',
    uses: 'Pain, inflammation and fever — arthritis, period pain, dental pain, sprains.',
    warnings: 'Take with food. Avoid or seek advice with stomach ulcers, kidney problems, heart failure, asthma sensitive to NSAIDs, pregnancy, or dehydration. Raises bleeding risk.',
    sideEffects: 'Indigestion, stomach pain, nausea; fluid retention, raised blood pressure; rarely stomach bleeding or kidney injury.',
    interactions: 'Blood thinners, aspirin, SSRIs, steroids, some blood-pressure medicines and diuretics. Alcohol increases stomach risk.',
    forms: 'Tablets 200/400 mg, liquid, gel.' },
  { name: 'Sertraline', aliases: ['zoloft'], group: 'Antidepressant (SSRI)',
    uses: 'Depression, anxiety disorders, OCD, PTSD, panic disorder.',
    warnings: 'Do not stop suddenly — taper. Watch for increased agitation or suicidal thoughts early in treatment, especially in young people. Serotonin syndrome risk with other serotonergic medicines.',
    sideEffects: 'Nausea, headache, sleep changes, sweating, sexual side effects, diarrhoea. Usually ease over 1–2 weeks.',
    interactions: 'MAOIs (dangerous), tramadol, triptans, St John’s wort, blood thinners/NSAIDs (bleeding), other antidepressants.',
    forms: 'Tablets 50/100 mg.' },
  { name: 'Escitalopram', aliases: ['lexapro'], group: 'Antidepressant (SSRI)',
    uses: 'Depression and anxiety disorders including generalised anxiety and panic.',
    warnings: 'Taper, don’t stop abruptly. Can prolong QT interval at higher doses — caution with heart conditions and other QT medicines.',
    sideEffects: 'Nausea, headache, insomnia or sleepiness, sweating, sexual side effects.',
    interactions: 'MAOIs, tramadol, triptans, St John’s wort, QT-prolonging medicines, blood thinners.',
    forms: 'Tablets 10/20 mg, oral drops.' },
  { name: 'Quetiapine', aliases: ['seroquel'], group: 'Antipsychotic',
    uses: 'Schizophrenia, bipolar disorder; sometimes used for severe anxiety/agitation under specialist care.',
    warnings: 'Sedation and dizziness on standing — falls risk, especially in older people. Monitor weight, blood sugar and lipids. Not for dementia-related psychosis (increased stroke/death risk).',
    sideEffects: 'Sleepiness, dry mouth, constipation, weight gain, dizziness, raised blood sugar/cholesterol.',
    interactions: 'Alcohol and other sedatives, blood-pressure medicines, QT-prolonging medicines, grapefruit.',
    forms: 'Tablets 25–300 mg, modified-release.' },
  { name: 'Risperidone', aliases: ['risperdal'], group: 'Antipsychotic',
    uses: 'Schizophrenia, bipolar mania, and severe behavioural disturbance in some conditions.',
    warnings: 'Movement side effects (stiffness, tremor, restlessness) — report early. Raised prolactin, weight gain, diabetes risk. Caution in dementia and Parkinson’s.',
    sideEffects: 'Sleepiness, dizziness, weight gain, movement effects, breast/menstrual changes, constipation.',
    interactions: 'Alcohol/sedatives, blood-pressure medicines, medicines that raise prolactin or prolong QT.',
    forms: 'Tablets 0.5–4 mg, liquid, long-acting injection.' },
  { name: 'Olanzapine', aliases: ['zyprexa'], group: 'Antipsychotic',
    uses: 'Schizophrenia and bipolar disorder.',
    warnings: 'Strong metabolic effects — weight, blood sugar, lipids need monitoring. Sedation and postural dizziness; falls risk.',
    sideEffects: 'Sleepiness, increased appetite/weight, dry mouth, constipation, dizziness.',
    interactions: 'Alcohol/sedatives; smoking lowers blood levels; fluvoxamine/ciprofloxacin raise them.',
    forms: 'Tablets/wafers 2.5–20 mg, long-acting injection.' },
  { name: 'Valproate', aliases: ['epilim', 'sodium valproate', 'valproic acid'], group: 'Antiepileptic / mood stabiliser',
    uses: 'Epilepsy and bipolar disorder; migraine prevention in some cases.',
    warnings: 'Serious birth defects — strict pregnancy-prevention requirements. Liver and pancreas problems rare but serious; blood monitoring. Do not stop suddenly.',
    sideEffects: 'Tremor, weight gain, hair thinning, nausea, sleepiness, menstrual changes.',
    interactions: 'Lamotrigine (levels rise), carbapenem antibiotics (levels crash — seizure risk), aspirin, other antiepileptics.',
    forms: 'Tablets 100/200/500 mg, liquid, sprinkle capsules.' },
  { name: 'Carbamazepine', aliases: ['tegretol'], group: 'Antiepileptic',
    uses: 'Epilepsy, trigeminal neuralgia, bipolar disorder.',
    warnings: 'Blood, liver and sodium monitoring. Serious skin reactions possible — report rash urgently. Many interactions via liver enzymes. Do not stop suddenly.',
    sideEffects: 'Dizziness, double vision, nausea, sleepiness, low sodium, rash.',
    interactions: 'Reduces levels of many medicines (contraceptives, warfarin, some antipsychotics/antidepressants). Grapefruit and some antibiotics raise its levels.',
    forms: 'Tablets 100/200 mg, controlled-release 200/400 mg, liquid.' },
  { name: 'Levetiracetam', aliases: ['keppra'], group: 'Antiepileptic',
    uses: 'Epilepsy — focal and generalised seizures.',
    warnings: 'Mood/behaviour changes including irritability and depression — monitor and report. Dose adjusted in kidney problems. Do not stop suddenly.',
    sideEffects: 'Sleepiness, dizziness, headache, irritability, mood changes.',
    interactions: 'Few compared with older antiepileptics; sedation adds with alcohol/other sedatives.',
    forms: 'Tablets 250–1000 mg, liquid.' },
  { name: 'Metformin', aliases: ['diabex', 'diaformin'], group: 'Diabetes',
    uses: 'Type 2 diabetes — lowers glucose production; does not cause weight gain or usually hypoglycaemia alone.',
    warnings: 'Take with food to reduce stomach upset. Pause during acute illness/dehydration and around contrast scans per medical advice (lactic acidosis risk, rare). Kidney function monitoring; vitamin B12 can fall.',
    sideEffects: 'Nausea, diarrhoea, stomach cramps, metallic taste.',
    interactions: 'Alcohol, contrast dye, some diuretics; other diabetes medicines add glucose-lowering.',
    forms: 'Tablets 500/850/1000 mg, extended-release.' },
  { name: 'Gliclazide', aliases: ['diamicron'], group: 'Diabetes (sulfonylurea)',
    uses: 'Type 2 diabetes — stimulates insulin release.',
    warnings: 'Hypoglycaemia risk, especially if meals are missed, with alcohol, kidney problems or in older people. Know hypo signs and treatment.',
    sideEffects: 'Low blood sugar, weight gain, nausea, headache.',
    interactions: 'Alcohol, warfarin, NSAIDs, some antibiotics/antifungals increase hypo risk; steroids raise glucose.',
    forms: 'Modified-release tablets 30/60 mg.' },
  { name: 'Warfarin', aliases: ['marevan', 'coumadin'], group: 'Blood thinner (anticoagulant)',
    uses: 'Prevents/treats blood clots — atrial fibrillation, DVT/PE, mechanical heart valves.',
    warnings: 'Regular INR blood tests essential. Bleeding risk — report bruising, blood in urine/stool, unusual bleeding; falls/head injury need urgent review. Consistent vitamin K (green veg) intake.',
    sideEffects: 'Bleeding, bruising; rarely skin necrosis or hair thinning.',
    interactions: 'Very many: antibiotics, NSAIDs, aspirin, SSRIs, alcohol, St John’s wort, cranberry, dose changes of paracetamol. Always check before new medicines.',
    forms: 'Tablets 1/2/3/5 mg.' },
  { name: 'Apixaban', aliases: ['eliquis'], group: 'Blood thinner (DOAC)',
    uses: 'Stroke prevention in atrial fibrillation; treatment/prevention of DVT and PE.',
    warnings: 'Bleeding risk; no routine INR but kidney function and blood counts monitored. Do not skip doses — clot risk returns quickly. Tell dentists/doctors before procedures.',
    sideEffects: 'Bleeding, bruising, nausea, anaemia.',
    interactions: 'Other blood thinners/NSAIDs/SSRIs raise bleeding; strong enzyme inducers (carbamazepine, St John’s wort) reduce effect.',
    forms: 'Tablets 2.5/5 mg.' },
  { name: 'Atorvastatin', aliases: ['lipitor'], group: 'Cholesterol (statin)',
    uses: 'Lowers cholesterol and cardiovascular risk after heart attack/stroke or in high-risk people.',
    warnings: 'Report unexplained muscle pain/tenderness with fever or dark urine urgently (rare muscle breakdown). Liver monitoring; avoid in pregnancy.',
    sideEffects: 'Headache, muscle aches, nausea, raised liver enzymes/blood sugar.',
    interactions: 'Grapefruit juice, some antibiotics/antifungals, ciclosporin, gemfibrozil raise levels and muscle risk.',
    forms: 'Tablets 10/20/40/80 mg.' },
  { name: 'Perindopril', aliases: ['coversyl'], group: 'Blood pressure (ACE inhibitor)',
    uses: 'High blood pressure, heart failure, after heart attack.',
    warnings: 'Dry cough common. Kidney function and potassium monitoring. Avoid in pregnancy. Swelling of lips/tongue (angioedema) is an emergency.',
    sideEffects: 'Cough, dizziness, headache, raised potassium/creatinine, taste changes.',
    interactions: 'Potassium supplements/salt substitutes, NSAIDs, lithium, other blood-pressure medicines, dehydration.',
    forms: 'Tablets 2/4/8 mg.' },
  { name: 'Furosemide', aliases: ['frusemide', 'lasix'], group: 'Diuretic (fluid tablet)',
    uses: 'Fluid overload in heart failure, kidney/liver disease; high blood pressure.',
    warnings: 'Dehydration and low potassium/magnesium — blood tests and weight monitoring. Dizziness/falls. Take morning dose to avoid night urination.',
    sideEffects: 'Frequent urination, thirst, cramps, dizziness, gout flare, hearing effects at high IV doses.',
    interactions: 'NSAIDs reduce effect and harm kidneys; digoxin toxicity risk if potassium low; lithium levels rise.',
    forms: 'Tablets 20/40 mg, liquid, injection.' },
  { name: 'Salbutamol', aliases: ['ventolin', 'albuterol'], group: 'Asthma reliever',
    uses: 'Quick relief of asthma/COPD wheeze and breathlessness; preventer before exercise.',
    warnings: 'Needing it more often or it working less well = worsening asthma, seek review urgently. Use spacer for better delivery. Follow the person’s asthma action plan.',
    sideEffects: 'Shakiness/tremor, fast heartbeat, headache, muscle cramps.',
    interactions: 'Beta-blockers can block its effect; other stimulants add tremor/palpitations.',
    forms: 'Puffer 100 mcg, nebuliser solution, tablets/syrup (less common).' },
  { name: 'Adrenaline (epinephrine)', aliases: ['epipen', 'epinephrine'], group: 'Emergency — anaphylaxis',
    uses: 'First-line emergency treatment of anaphylaxis (severe allergic reaction).',
    warnings: 'Give into outer thigh, call 000, note time; second dose after 5 minutes if no improvement. Always seek hospital review afterwards. Check expiry and train regularly.',
    sideEffects: 'Pounding heartbeat, tremor, anxiety, headache, paleness — expected and short-lived.',
    interactions: 'No interaction should delay use in anaphylaxis.',
    forms: 'Auto-injector 150/300/500 mcg, ampoules for injection.' },
  { name: 'Pantoprazole', aliases: ['somac'], group: 'Reflux (PPI)',
    uses: 'Reflux, stomach/duodenal ulcers, protecting stomach with NSAIDs/steroids.',
    warnings: 'Long-term use: low magnesium, B12, bone fracture and gut infection risk — review ongoing need. Take before food.',
    sideEffects: 'Headache, nausea, diarrhoea, stomach pain.',
    interactions: 'Reduces absorption of some medicines (iron, some antifungals); clopidogrel interaction debated — pharmacist check.',
    forms: 'Tablets 20/40 mg, granules, injection.' },
  { name: 'Oxycodone', aliases: ['endone', 'oxycontin', 'targin'], group: 'Opioid pain relief',
    uses: 'Moderate to severe pain when other options are insufficient.',
    warnings: 'Sedation, breathing suppression (especially with alcohol/benzodiazepines), constipation, dependence. Secure storage, never share, naloxone awareness. Taper — do not stop abruptly after regular use.',
    sideEffects: 'Sleepiness, nausea, constipation, itching, dizziness, dry mouth.',
    interactions: 'Alcohol, benzodiazepines, sleeping tablets, gabapentinoids, sedating antihistamines — dangerous sedation. MAOIs.',
    forms: 'Immediate-release 5/10/20 mg, controlled-release, liquid.' },
  { name: 'Tramadol', aliases: ['tramal'], group: 'Opioid-like pain relief',
    uses: 'Moderate pain.',
    warnings: 'Seizure and serotonin-syndrome risk, especially with antidepressants. Sedation/falls, dependence. Caution in epilepsy and older people.',
    sideEffects: 'Nausea, dizziness, sleepiness, constipation, sweating, headache.',
    interactions: 'SSRIs/SNRIs/MAOIs, triptans, carbamazepine, alcohol/sedatives, warfarin.',
    forms: 'Capsules 50 mg, sustained-release 100/150/200 mg.' },
  { name: 'Diazepam', aliases: ['valium'], group: 'Benzodiazepine',
    uses: 'Anxiety, muscle spasm, alcohol withdrawal, seizures (emergency), pre-procedure sedation.',
    warnings: 'Dependence and tolerance with regular use; sedation, falls and memory problems, especially older people. Never combine casually with opioids/alcohol. Taper slowly.',
    sideEffects: 'Sleepiness, dizziness, unsteady gait, confusion, slowed breathing in overdose/combination.',
    interactions: 'Opioids, alcohol, sleeping tablets, sedating antihistamines, some antifungals/antibiotics.',
    forms: 'Tablets 2/5 mg, liquid, injection, rectal gel.' },
  { name: 'Temazepam', aliases: ['temaze', 'normison'], group: 'Sleeping tablet (benzodiazepine)',
    uses: 'Short-term insomnia only.',
    warnings: 'Dependence, next-day sedation, falls and confusion — particular caution in older people and dementia. Short courses, taper to stop.',
    sideEffects: 'Morning hangover, dizziness, memory gaps, unsteady gait.',
    interactions: 'Alcohol, opioids, other sedatives.',
    forms: 'Tablets 10 mg.' },
  { name: 'Melatonin', aliases: ['circadin'], group: 'Sleep',
    uses: 'Insomnia in older adults and circadian rhythm sleep problems.',
    warnings: 'Take 1–2 hours before bed; can cause morning drowsiness — driving caution. Generally safer than benzodiazepines but still review ongoing need.',
    sideEffects: 'Headache, dizziness, nausea, vivid dreams, sleepiness.',
    interactions: 'Sedatives, fluvoxamine raises levels; warfarin — monitor.',
    forms: 'Modified-release tablets 2 mg, capsules/liquid (compounded).' },
  { name: 'Amoxicillin', aliases: ['amoxycillin', 'amoxil'], group: 'Antibiotic (penicillin)',
    uses: 'Bacterial infections — chest, ear, sinus, urinary, dental, skin.',
    warnings: 'Penicillin allergy can be life-threatening — check allergy history every time. Complete course as directed; report severe diarrhoea (C. difficile).',
    sideEffects: 'Nausea, diarrhoea, rash; thrush.',
    interactions: 'Allopurinol (rash), warfarin (INR rise), methotrexate.',
    forms: 'Capsules 250/500 mg, liquid, dispersible tablets.' },
  { name: 'Cephalexin', aliases: ['keflex', 'ibielex'], group: 'Antibiotic (cephalosporin)',
    uses: 'Skin, urinary, respiratory and other bacterial infections.',
    warnings: 'Caution with penicillin allergy history. Dose adjusted in kidney problems.',
    sideEffects: 'Diarrhoea, nausea, rash, thrush.',
    interactions: 'Metformin levels can rise; warfarin INR may rise.',
    forms: 'Capsules 250/500 mg, liquid.' },
  { name: 'Levothyroxine', aliases: ['thyroxine', 'eutroxsig', 'oroxine'], group: 'Thyroid hormone',
    uses: 'Underactive thyroid (hypothyroidism) replacement.',
    warnings: 'Take on empty stomach, same time daily, separated from iron/calcium/soy. Blood tests guide dose; too much causes palpitations, tremor, bone loss.',
    sideEffects: 'Usually none at correct dose; overdose: racing heart, anxiety, tremor, heat intolerance, weight loss.',
    interactions: 'Iron, calcium, antacids, PPIs reduce absorption; warfarin effect increases; many medicines alter requirements.',
    forms: 'Tablets 50/75/100/125/150/200 mcg.' },
  { name: 'Cetirizine', aliases: ['zyrtec'], group: 'Antihistamine',
    uses: 'Hay fever, hives and allergic symptoms.',
    warnings: 'Less sedating but can still cause sleepiness — driving caution until known. Dose reduced in kidney problems.',
    sideEffects: 'Sleepiness, dry mouth, headache, fatigue.',
    interactions: 'Alcohol and sedatives add drowsiness.',
    forms: 'Tablets 10 mg, liquid.' },
  { name: 'Ondansetron', aliases: ['zofran'], group: 'Anti-nausea',
    uses: 'Nausea/vomiting from chemotherapy, surgery, gastroenteritis (selected cases).',
    warnings: 'QT prolongation caution with heart conditions/other QT medicines. Constipation and headache common. Serotonin syndrome rare with antidepressants.',
    sideEffects: 'Headache, constipation, flushing, dizziness.',
    interactions: 'QT-prolonging medicines, tramadol (reduced effect), SSRIs (rare serotonin syndrome).',
    forms: 'Tablets/wafers 4/8 mg, liquid, injection.' },
  { name: 'Macrogol', aliases: ['movicol', 'polyethylene glycol', 'osmolex'], group: 'Laxative',
    uses: 'Constipation and faecal impaction.',
    warnings: 'Mix with correct water volume; maintain fluids. Seek review for bowel obstruction signs, severe pain or vomiting. Long-term plans should include fibre/fluids/activity where appropriate.',
    sideEffects: 'Bloating, wind, nausea, loose stools if dose too high.',
    interactions: 'Can reduce absorption of other medicines taken at same time — separate doses.',
    forms: 'Sachets of powder for oral solution.' },
  { name: 'Docusate + senna', aliases: ['coloxyl with senna', 'coloxyl'], group: 'Laxative',
    uses: 'Constipation, especially with opioids or immobility.',
    warnings: 'Senna stimulates bowel — cramps possible. Avoid long-term stimulant reliance without review; maintain fluids/fibre.',
    sideEffects: 'Stomach cramps, diarrhoea, nausea.',
    interactions: 'Other laxatives; digoxin/diuretic electrolyte effects with overuse.',
    forms: 'Tablets.' },
  { name: 'Donepezil', aliases: ['aricept'], group: 'Dementia',
    uses: 'Alzheimer’s dementia symptoms.',
    warnings: 'Slow heart rate/fainting caution, stomach ulcer risk, vivid dreams if taken at night. Benefit is modest and reviewed regularly.',
    sideEffects: 'Nausea, diarrhoea, loss of appetite, insomnia, muscle cramps, slow pulse.',
    interactions: 'Beta-blockers and other rate-slowing medicines, anticholinergics oppose effect, NSAIDs raise ulcer risk.',
    forms: 'Tablets 5/10 mg, wafers.' },
  { name: 'Memantine', aliases: ['ebixa'], group: 'Dementia',
    uses: 'Moderate to severe Alzheimer’s dementia.',
    warnings: 'Dose adjusted in kidney problems; dizziness/confusion possible — falls caution.',
    sideEffects: 'Dizziness, headache, constipation, sleepiness, confusion.',
    interactions: 'Other NMDA medicines (amantadine, ketamine), urine-alkalinising medicines.',
    forms: 'Tablets 10/20 mg, liquid.' },
  { name: 'Levodopa/carbidopa', aliases: ['sinemet', 'kinson'], group: 'Parkinson’s',
    uses: 'Parkinson’s disease motor symptoms.',
    warnings: 'Timing is critical — give on time, every time; sudden withdrawal can be dangerous. Protein meals can reduce absorption. Low blood pressure on standing, hallucinations, impulse-control problems possible.',
    sideEffects: 'Nausea, dizziness, involuntary movements, hallucinations, sleepiness, sudden sleep episodes.',
    interactions: 'Iron reduces absorption; antipsychotics (except selected) worsen Parkinson’s; MAOIs dangerous; blood-pressure medicines add dizziness.',
    forms: 'Tablets various strengths, controlled-release, intestinal gel.' },
  { name: 'Insulin glargine', aliases: ['lantus', 'optisulin', 'toujeo'], group: 'Insulin (long-acting)',
    uses: 'Diabetes — background (basal) insulin, usually once daily.',
    warnings: 'Hypoglycaemia is the main risk — know signs/treatment and driving rules. Rotate injection sites; never share pens/needles; check expiry and storage; sick-day plan essential.',
    sideEffects: 'Low blood sugar, injection-site reactions, weight gain.',
    interactions: 'Alcohol, beta-blockers (mask hypo warning), steroids raise glucose, other diabetes medicines add lowering.',
    forms: 'Injection pens 100 units/mL (300 units/mL for Toujeo).' },
]

const CACHE_PREFIX = 'forgesync-medref-v1:'
const CACHE_MS = 7 * 24 * 60 * 60 * 1000

function cacheGet(key: string): MedResult | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { at: number; data: MedResult }
    if (Date.now() - parsed.at > CACHE_MS) return null
    return { ...parsed.data, fromCache: true }
  } catch { return null }
}
function cacheSet(key: string, data: MedResult) {
  try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), data })) } catch { /* full/blocked */ }
}

async function fetchJson(url: string, ms = 9000): Promise<any | null> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), ms)
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json' } })
    if (!r.ok) return null
    return await r.json()
  } catch { return null } finally { clearTimeout(t) }
}

const esc = (s: string) => s.replace(/["\\]/g, ' ').trim()
const firstText = (v: unknown): string => Array.isArray(v) ? v.filter(Boolean).join('\n\n') : typeof v === 'string' ? v : ''

export function offlineLookup(term: string): OfflineMed | null {
  const t = term.trim().toLowerCase()
  if (!t) return null
  return OFFLINE_MEDS.find((m) => m.name.toLowerCase() === t || m.aliases.includes(t))
    ?? OFFLINE_MEDS.find((m) => m.name.toLowerCase().includes(t) || m.aliases.some((a) => a.includes(t) || t.includes(a)))
    ?? null
}

export function offlineSuggestions(term: string): OfflineMed[] {
  const t = term.trim().toLowerCase()
  if (t.length < 2) return []
  return OFFLINE_MEDS.filter((m) => m.name.toLowerCase().includes(t) || m.aliases.some((a) => a.includes(t))).slice(0, 8)
}

function offlineResult(term: string, med: OfflineMed): MedResult {
  return {
    query: term, displayName: med.name, genericName: med.name, brandNames: med.aliases,
    rxcuis: [], products: [], dailyMedLabels: [],
    sections: [
      { title: 'Uses', body: med.uses }, { title: 'Warnings & cautions', body: med.warnings },
      { title: 'Side effects', body: med.sideEffects }, { title: 'Interactions (summary)', body: med.interactions },
      { title: 'Forms & strengths (AU)', body: med.forms },
    ],
    sources: ['ForgeSync offline summary (general information)'],
    fetchedAt: new Date().toISOString(), fromCache: false, offline: true,
    interactionText: med.interactions.toLowerCase(),
  }
}

export async function lookupMedicine(term: string): Promise<MedResult> {
  const query = term.trim()
  const key = query.toLowerCase()
  const cached = cacheGet(key)
  if (cached) return cached
  const us = usName(query)
  const sources: string[] = []

  // RxNorm name normalisation (medicine name only).
  let rxcuis: string[] = []
  const rx = await fetchJson(`https://rxnav.nlm.nih.gov/REST/rxcui.json?name=${encodeURIComponent(us)}&search=2`)
  rxcuis = rx?.idGroup?.rxnormId ?? []
  if (rxcuis.length) sources.push('RxNorm (US National Library of Medicine)')

  // openFDA label — try generic, then brand.
  const labelSearch = async (field: string) =>
    fetchJson(`https://api.fda.gov/drug/label.json?search=${field}:"${encodeURIComponent(esc(us))}"&limit=3`)
  let label = await labelSearch('openfda.generic_name')
  if (!label?.results?.length) label = await labelSearch('openfda.brand_name')
  if (!label?.results?.length && us !== key) {
    label = await fetchJson(`https://api.fda.gov/drug/label.json?search=openfda.generic_name:"${encodeURIComponent(esc(key))}"&limit=3`)
  }
  const results: any[] = label?.results ?? []
  // Prefer a label with rich sections.
  const rich = results.sort((a, b) =>
    (Object.keys(b).length) - (Object.keys(a).length))[0]

  // DailyMed label index (titles/set IDs only).
  const dm = await fetchJson(`https://dailymed.nlm.nih.gov/dailymed/services/v2/spls.json?drug_name=${encodeURIComponent(us)}&pagesize=5`)
  const dailyMedLabels = (dm?.data ?? []).slice(0, 5).map((d: any) => ({
    title: String(d.title ?? 'DailyMed label'), setId: String(d.setid ?? ''), published: d.published_date,
  })).filter((d: any) => d.setId)
  if (dailyMedLabels.length) sources.push('DailyMed (US National Library of Medicine)')

  // openFDA NDC directory for pill/product info.
  const ndc = await fetchJson(`https://api.fda.gov/drug/ndc.json?search=generic_name:"${encodeURIComponent(esc(us))}"&limit=8`)
  const products: MedProduct[] = (ndc?.results ?? []).slice(0, 8).map((p: any) => ({
    name: p.brand_name || p.generic_name || 'Product', generic: p.generic_name,
    labeler: p.labeler_name, form: p.dosage_form, route: Array.isArray(p.route) ? p.route.join(', ') : p.route,
    strength: (p.active_ingredients ?? []).map((i: any) => `${i.name} ${i.strength}`).join('; '),
    productType: p.product_type, ndc: p.product_ndc,
  }))

  if (!rich && !dailyMedLabels.length && !products.length) {
    const off = offlineLookup(query)
    if (off) return offlineResult(query, off)
    return {
      query, displayName: query, brandNames: [], rxcuis, sections: [], products: [],
      dailyMedLabels: [], sources, fetchedAt: new Date().toISOString(),
      fromCache: false, offline: true, interactionText: '',
    }
  }

  if (rich) sources.unshift('openFDA drug label (US Food & Drug Administration)')
  const of = rich?.openfda ?? {}
  const sectionDefs: [string, string[]][] = [
    ['Uses / indications', ['indications_and_usage', 'purpose']],
    ['Boxed warning', ['boxed_warning']],
    ['Warnings & cautions', ['warnings_and_cautions', 'warnings', 'precautions']],
    ['Contraindications', ['contraindications']],
    ['Side effects (adverse reactions)', ['adverse_reactions']],
    ['Drug interactions (label text)', ['drug_interactions']],
    ['Dosage & administration (label)', ['dosage_and_administration']],
    ['Forms & strengths', ['dosage_forms_and_strengths', 'how_supplied']],
    ['Pregnancy', ['pregnancy', 'pregnancy_or_breast_feeding']],
    ['Older people (geriatric use)', ['geriatric_use']],
    ['Overdose', ['overdosage']],
    ['Description', ['description']],
  ]
  const sections: MedSection[] = []
  for (const [title, fields] of sectionDefs) {
    const body = fields.map((f) => firstText(rich?.[f])).filter(Boolean).join('\n\n')
    if (body) sections.push({ title, body })
  }
  // Blend in the AU offline summary first when we have one — local names/forms.
  const off = offlineLookup(query)
  if (off) {
    sections.unshift(
      { title: `Australian summary — ${off.name} (${off.group})`, body: `Uses: ${off.uses}\n\nWarnings: ${off.warnings}\n\nSide effects: ${off.sideEffects}\n\nForms (AU): ${off.forms}` },
    )
    sources.push('ForgeSync offline summary (general information)')
  }

  const result: MedResult = {
    query,
    displayName: (of.brand_name?.[0] as string) || off?.name || query,
    genericName: (of.generic_name?.[0] as string) || off?.name,
    brandNames: [...new Set([...(of.brand_name ?? []), ...(off?.aliases ?? [])])].slice(0, 10),
    rxcuis: [...new Set([...rxcuis, ...(of.rxcui ?? [])])].slice(0, 6),
    sections, products, dailyMedLabels, sources,
    fetchedAt: new Date().toISOString(), fromCache: false, offline: false,
    interactionText: firstText(rich?.drug_interactions).toLowerCase() + ' ' + (off?.interactions.toLowerCase() ?? ''),
  }
  cacheSet(key, result)
  return result
}

export async function rxNormSuggestions(term: string): Promise<string[]> {
  const t = term.trim()
  if (t.length < 3) return []
  const data = await fetchJson(
    `https://rxnav.nlm.nih.gov/REST/approximateTerm.json?term=${encodeURIComponent(usName(t))}&maxEntries=8`, 6000)
  const cands = data?.approximateGroup?.candidate ?? []
  const names: string[] = cands.map((c: any) => String(c.name ?? '')).filter(Boolean)
  return [...new Set<string>(names)].slice(0, 8)
}

export interface InteractionCheck {
  a: string; b: string; mentioned: boolean; excerpt?: string
}

// Label-text cross-mention only. NOT a severity-rated interaction checker:
// absence of a mention does NOT mean a combination is safe.
export function crossCheck(results: MedResult[]): InteractionCheck[] {
  const out: InteractionCheck[] = []
  for (let i = 0; i < results.length; i++) {
    for (let j = 0; j < results.length; j++) {
      if (i === j) continue
      const a = results[i], b = results[j]
      const names = [b.genericName, b.displayName, ...b.brandNames, usName(b.query)]
        .filter(Boolean).map((n) => String(n).toLowerCase()).filter((n) => n.length > 3)
      let excerpt: string | undefined
      for (const n of names) {
        const idx = a.interactionText.indexOf(n)
        if (idx >= 0) {
          excerpt = a.interactionText.slice(Math.max(0, idx - 140), idx + n.length + 180).trim()
          break
        }
      }
      out.push({ a: a.displayName, b: b.displayName, mentioned: !!excerpt, excerpt })
    }
  }
  return out
}
