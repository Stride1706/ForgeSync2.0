// Region compliance packs (28 Dec 2026). Every entry carries an official
// source name + URL checked 28 Dec 2026. Summaries only — draft guidance,
// NOT legal advice. Local legal/regulatory review is required before an
// organisation relies on a pack in that region (gate in Trust tab).
export const PACK_CHECKED = '28 Dec 2026'
export interface PackEntry { area: string; summary: string; source: string; url: string; verifyLocally?: boolean }
export interface RegionPack {
  id: string; label: string; timezone: string; currency: string
  terminology: string; claimingDefault: string
  emergency: string; poisons: string
  entries: PackEntry[]; policies: string[]; procedures: string[]
}
const e = (area: string, summary: string, source: string, url: string, verifyLocally = false): PackEntry =>
  ({ area, summary, source, url, verifyLocally })

export const REGION_PACKS: RegionPack[] = [
  { id: 'AU', label: 'Australia', timezone: 'Australia/Hobart', currency: 'AUD',
    terminology: 'Participant', claimingDefault: 'NDIS bulk upload (CSV)',
    emergency: '000', poisons: '13 11 26 (Poisons Information Centre)',
    entries: [
      e('Care regulator & standards', 'NDIS Quality and Safeguards Commission regulates registered NDIS providers against the NDIS Practice Standards; registration and audit requirements scale with supports delivered.', 'NDIS Commission — Practice Standards verification documentation (May 2025)', 'https://www.ndiscommission.gov.au/sites/default/files/2025-05/ndis-verification-module-required-documentation.pdf'),
      e('Reportable incidents', 'Registered providers must notify the Commission: death, serious injury, abuse/neglect, unlawful sexual/physical contact or assault, sexual misconduct — within 24 hours of becoming aware; unauthorised restrictive practice within 5 business days (24 hours if harm resulted). 24-hour report then 5-day report via the Commission Portal.', 'NDIS Commission — Reportable incidents', 'https://www.ndiscommission.gov.au/reportable-incidents'),
      e('Worker screening', 'NDIS Worker Screening Check is the national minimum for risk-assessed roles; state/territory units assess clearance or exclusion; clearances expire every 5 years with ongoing monitoring. Tasmania: Registration to Work with Vulnerable People (RWVP) with NDIS endorsement — verify current Tasmanian process/fees locally.', 'NDIS Commission — Worker Screening Check fact sheet', 'https://www.ndiscommission.gov.au/sites/default/files/2022-02/fact-sheet-ndis-worker-screening-check-general-stakeholders.pdf', true),
      e('Privacy law', 'Privacy Act 1988 and the 13 Australian Privacy Principles (APPs) govern collection, use, disclosure, security, access and correction of personal information; APP 1 requires a clearly expressed, up-to-date privacy policy; sensitive (health) information has higher protection.', 'OAIC — Australian Privacy Principles quick reference', 'https://www.oaic.gov.au/privacy/australian-privacy-principles/australian-privacy-principles-quick-reference'),
      e('Employment / award', 'SCHADS Award (MA000100) sets minimum pay/conditions for social/community/home-care/disability workers: 38 ordinary hours/week full-time patterns, minimum payments (2h disability services work, 3h other SACS), broken-shift, sleepover, shift allowances (afternoon 12.5%, night 15%). Payroll must verify classification/stream and current pay guide.', 'Fair Work Ombudsman — Hours of work in the SCHADS Award', 'https://www.fairwork.gov.au/find-help-for/disability-support-and-aged-care-services/understanding-schads/hours-of-work-in-the-schads-award'),
      e('Medication', 'Follow the organisation medication policy and the participant medication chart; ForgeSync eMAR is a record tool, not medical advice. Verify state/territory medication administration rules and scope for unregistered workers locally.', 'Verify locally — state/territory health department + NDIS Practice Standards', 'https://www.ndiscommission.gov.au/reportable-incidents', true),
      e('Tax', 'GST applies only if registered; ForgeSync pricing adds no GST while not registered. Verify registration threshold/obligations with a tax agent.', 'Verify locally — ATO / tax agent', 'https://www.oaic.gov.au/privacy/australian-privacy-principles/read-the-australian-privacy-principles', true),
      e('Record retention', 'Keep incident, participant and financial records per NDIS rules, funding agreements and tax law; reportable-incident records are long-retention — verify exact periods locally before destroying anything.', 'NDIS Commission — Reportable incidents', 'https://www.ndiscommission.gov.au/reportable-incidents', true),
    ],
    policies: ['Privacy & confidentiality (APPs)', 'Incident management & reportable incidents', 'Worker screening & recruitment', 'Medication management', 'Restrictive practices & behaviour support', 'Complaints & feedback', 'Work health & safety', 'Record retention & disposal'],
    procedures: ['24-hour / 5-day reportable incident workflow', 'Worker screening register + expiry alerts', 'Medication round five-rights check', 'SCHADS roster checks (rest, broken shift, sleepover)', 'NDIA bulk claim + remittance reconciliation'] },
  { id: 'NZ', label: 'New Zealand', timezone: 'Pacific/Auckland', currency: 'NZD',
    terminology: 'Client', claimingDefault: 'Funder claiming (verify locally)',
    emergency: '111', poisons: '0800 764 766 (National Poisons Centre) — verify locally',
    entries: [
      e('Privacy / health information', 'Privacy Act 2020 plus the Health Information Privacy Code 2020 (made under s32 Privacy Act) set health-information rules: purpose/source of collection, storage/security, access/correction, retention, limits on use/disclosure and overseas disclosure. Disability support services are within the Code.', 'Office of the Privacy Commissioner NZ — Health Information Privacy Code 2020', 'https://www.privacy.org.nz/assets/Codes-of-Practice-2020/Health-Information-Privacy-Code-2020_1-May-2026.pdf'),
      e('Funder / regulator', 'Disability Support Services (MSD) outcome agreements require personal information be managed under the Privacy Act 2020 and Health Information Privacy Code, safeguarded against loss/misuse/unauthorised access. Verify current DSS/Health NZ contracting and audit requirements locally.', 'NZ Disability Support Services — Outcome Agreement', 'https://www.disabilitysupport.govt.nz/assets/DSS-Outcome-Agreement.pdf', true),
      e('Worker screening / employment / tax / medication / retention', 'Verify locally: NZ Police vetting / safety checking for children and vulnerable people, Employment Relations Act and Holidays Act, GST registration, medicines administration scope, and health-record retention periods.', 'Verify locally — NZ Police, Employment NZ, IRD, Health NZ', 'https://www.disabilitysupport.govt.nz/assets/DSS-Outcome-Agreement.pdf', true),
    ],
    policies: ['Privacy (Privacy Act 2020 + HIPC)', 'Safeguarding & incident reporting', 'Safety checking & recruitment', 'Medication management', 'Complaints (HDC Code of Rights)', 'Record retention'],
    procedures: ['Incident escalation to funder (verify timeframes)', 'Safety-check register + renewals', 'Medication administration record'] },
  { id: 'UK', label: 'United Kingdom (England)', timezone: 'Europe/London', currency: 'GBP',
    terminology: 'Service user', claimingDefault: 'Council invoicing (verify locally)',
    emergency: '999', poisons: 'NHS 111 — verify locally',
    entries: [
      e('Care regulator & standards', 'CQC fundamental standards are the standards below which care must never fall: person-centred care, dignity/respect, consent, safety, safeguarding, food/drink, premises/equipment, complaints, good governance, staffing, duty of candour, display of ratings (England; Scotland/Wales/NI have separate regulators — verify).', 'Care Quality Commission — Fundamental standards', 'https://www.cqc.org.uk/what-we-do/how-we-do-our-job/fundamental-standards'),
      e('Worker screening', 'Care/support workers doing personal care for adults are in regulated activity and eligible for an Enhanced DBS check with Adults Barred List check (England/Wales/Channel Islands/Isle of Man; Scotland Disclosure Scotland, NI Access NI).', 'GOV.UK — DBS checks for adult social care roles', 'https://Www.Gov.Uk/government/publications/dbs-guidance-leaflets/dbs-checks-for-adult-social-care-roles'),
      e('Privacy law', 'UK GDPR + Data Protection Act 2018; ICO guidance covers lawful/fair worker monitoring and employment data. Health data is special-category — verify lawful basis/condition and DPIA needs locally.', 'ICO — Data protection and monitoring workers', 'https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/employment/monitoring-workers/data-protection-and-monitoring-workers', true),
      e('Employment / tax / medication / retention', 'Verify locally: National Living Wage, working-time rules, VAT, medicines management (NICE/CQC), and care-record retention periods.', 'Verify locally — GOV.UK, HMRC, CQC', 'https://www.cqc.org.uk/what-we-do/how-we-do-our-job/fundamental-standards', true),
    ],
    policies: ['Safeguarding adults', 'Duty of candour', 'Data protection (UK GDPR)', 'DBS & recruitment', 'Medicines management', 'Complaints'],
    procedures: ['CQC notification workflow (verify)', 'Enhanced DBS register', 'MAR chart checks'] },
  { id: 'US', label: 'United States', timezone: 'America/New_York', currency: 'USD',
    terminology: 'Client', claimingDefault: 'Payer billing (verify locally)',
    emergency: '911', poisons: '1-800-222-1222 (Poison Control) — verify locally',
    entries: [
      e('Privacy law', 'HIPAA Privacy Rule gives individuals rights over protected health information (PHI) and limits who can look at/receive it; Security Rule requires safeguards for electronic PHI; covered entities include health plans and most providers who bill electronically; business associates must follow contract + Privacy/Security requirements. Minimum-necessary applies to uses/disclosures.', 'HHS — Your Rights Under HIPAA', 'https://www.hhs.gov/hipaa/for-individuals/guidance-materials-for-consumers/index.html'),
      e('Regulator / standards', 'State licensure plus, for Medicare/Medicaid home health, CMS Conditions of Participation. Verify state home-care licensing, background-check, incident-reporting and medication-scope rules locally — they vary by state.', 'HHS — HIPAA guidance for professionals', 'https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/standards-privacy-individually-identifiable-health-information/index.html', true),
      e('Employment / tax / retention', 'Verify locally: FLSA/state wage-and-hour, sales tax, and state medical-record retention periods.', 'Verify locally — DOL, state agencies', 'https://www.hhs.gov/hipaa/for-professionals/covered-entities/fast-facts/index.html', true),
    ],
    policies: ['HIPAA privacy & security', 'Breach notification', 'Background checks (state)', 'Medication assistance scope (state)', 'Incident reporting (state)'],
    procedures: ['PHI minimum-necessary access reviews', 'Breach risk assessment', 'State incident reporting (verify)'] },
  { id: 'CA', label: 'Canada (Ontario example)', timezone: 'America/Toronto', currency: 'CAD',
    terminology: 'Client', claimingDefault: 'Provincial billing (verify locally)',
    emergency: '911', poisons: 'Provincial poison centre — verify locally',
    entries: [
      e('Privacy / health information', 'Ontario PHIPA establishes rules for personal health information held by health information custodians (practitioners, hospitals, long-term care, pharmacies, ambulance services etc.); custodians remain accountable for agents handling PHI on their behalf. Other provinces have their own health-privacy laws; PIPEDA may apply to commercial activity — verify province.', 'Information and Privacy Commissioner of Ontario — Your health privacy rights in Ontario', 'https://www.ipc.on.ca/en/health-individuals/file-a-health-privacy-complaint/your-health-privacy-rights-in-ontario'),
      e('Regulator / screening / employment / tax / retention', 'Verify locally by province: home/community-care regulation, vulnerable-sector checks, employment standards, GST/HST, medication scope and record retention.', 'Verify locally — provincial regulators', 'https://www.ipc.on.ca/en/health-individuals/file-a-health-privacy-complaint/your-health-privacy-rights-in-ontario', true),
    ],
    policies: ['PHIPA/provincial privacy', 'Consent & circle of care', 'Vulnerable-sector screening', 'Incident reporting (provincial)'],
    procedures: ['PHI access/correction requests', 'Breach notification (IPC/provincial)', 'Screening register'] },
  { id: 'IE', label: 'Ireland', timezone: 'Europe/Dublin', currency: 'EUR',
    terminology: 'Service user', claimingDefault: 'HSE invoicing (verify locally)',
    emergency: '112 / 999', poisons: '01 809 2166 (National Poisons Information Centre) — verify locally',
    entries: [
      e('Care regulator & standards', 'HIQA National Standards for Residential Services for Children and Adults with Disabilities: eight themes incl. individualised supports, effective/safe services, health & development, leadership/governance, responsive workforce, use of information. Residential services must be registered with HIQA. Updated standards were in draft consultation June 2026 — verify current version.', 'HIQA — National Standards for Residential Services for Children and Adults with Disabilities', 'https://www.hiqa.ie/ga/node/15085', true),
      e('Privacy law', 'GDPR applies directly in Ireland with the Data Protection Act 2018; health data is special-category with additional protection — processing prohibited unless an Article 9 condition applies; data minimisation and transparency duties apply.', 'Data Protection Commission Ireland — Processing of health data', 'https://dataprotection.ie/en/dpc-guidance/case-studies/transparency/processing-health-data'),
      e('Screening / employment / tax / retention', 'Verify locally: Garda vetting, employment law, VAT, medicines management and record-retention periods.', 'Verify locally — HIQA, DPC, Revenue', 'https://www.hiqa.ie/sites/default/files/2017-01/Standards-Disabilities-Children-Adults-Plain-English.pdf', true),
    ],
    policies: ['Safeguarding (HIQA themes)', 'GDPR & health data', 'Garda vetting & recruitment', 'Medication management', 'Complaints'],
    procedures: ['HIQA notification workflow (verify)', 'Vetting register', 'Data-subject rights requests'] },
]
export const regionPack = (id: string) => REGION_PACKS.find((p) => p.id === id) ?? REGION_PACKS[0]
export const policyReviewDate = (from = new Date()) =>
  new Date(from.getTime() + 365 * 864e5).toISOString().slice(0, 10)
