// ForgeSync global-ready layer (28 Dec 2026). Framework + starter
// dictionaries + country packs. Honest limits: translations are starter
// shell/key-page coverage (not full-app localisation), currency conversions
// are indicative display only (billing is AUD), data residency today is
// Sydney (Supabase) — other regions are roadmap, and no country compliance
// is claimed beyond Australia work already done.

export type LocaleId = 'en-AU' | 'en-GB' | 'en-US' | 'en-NZ' | 'es' | 'fr' | 'de' | 'ar'
export const LOCALES: { id: LocaleId; label: string; dir: 'ltr' | 'rtl' }[] = [
  { id: 'en-AU', label: 'English (Australia)', dir: 'ltr' },
  { id: 'en-GB', label: 'English (UK)', dir: 'ltr' },
  { id: 'en-US', label: 'English (US)', dir: 'ltr' },
  { id: 'en-NZ', label: 'English (NZ)', dir: 'ltr' },
  { id: 'es', label: 'Español (starter)', dir: 'ltr' },
  { id: 'fr', label: 'Français (starter)', dir: 'ltr' },
  { id: 'de', label: 'Deutsch (starter)', dir: 'ltr' },
  { id: 'ar', label: 'العربية (starter, RTL)', dir: 'rtl' },
]
export const localeDir = (l: LocaleId) => LOCALES.find((x) => x.id === l)?.dir ?? 'ltr'

const en = {
  home: 'Home', today: 'Today', participants: 'Participants', workers: 'Workers',
  roster: 'Roster', shifts: 'Shifts', notes: 'Progress notes', incidents: 'Incidents',
  medication: 'Medication', billing: 'Billing', settings: 'Settings', search: 'Search',
  save: 'Save', cancel: 'Cancel', emergency: 'Emergency', firstAid: 'First Aid',
  organisation: 'Organisation', signIn: 'Sign in', signOut: 'Sign out',
  tagline: 'Run your whole care service from one place — forged properly.',
  poweredBy: 'Powered by ForgeSync',
}
export type MessageKey = keyof typeof en
const dicts: Partial<Record<LocaleId, Partial<Record<MessageKey, string>>>> = {
  'en-AU': en, 'en-NZ': en,
  'en-GB': { ...en, organisation: 'Organisation' },
  'en-US': { ...en, organisation: 'Organization', roster: 'Schedule' },
  es: { home: 'Inicio', today: 'Hoy', participants: 'Participantes', workers: 'Trabajadores', roster: 'Turnos', shifts: 'Turnos', notes: 'Notas de progreso', incidents: 'Incidentes', medication: 'Medicación', billing: 'Facturación', settings: 'Ajustes', search: 'Buscar', save: 'Guardar', cancel: 'Cancelar', emergency: 'Emergencia', firstAid: 'Primeros auxilios', organisation: 'Organización', signIn: 'Iniciar sesión', signOut: 'Cerrar sesión', poweredBy: 'Con tecnología de ForgeSync' },
  fr: { home: 'Accueil', today: "Aujourd'hui", participants: 'Participants', workers: 'Intervenants', roster: 'Planning', shifts: 'Interventions', notes: 'Notes de suivi', incidents: 'Incidents', medication: 'Médication', billing: 'Facturation', settings: 'Paramètres', search: 'Rechercher', save: 'Enregistrer', cancel: 'Annuler', emergency: 'Urgence', firstAid: 'Premiers secours', organisation: 'Organisation', signIn: 'Se connecter', signOut: 'Se déconnecter', poweredBy: 'Propulsé par ForgeSync' },
  de: { home: 'Start', today: 'Heute', participants: 'Teilnehmer', workers: 'Mitarbeiter', roster: 'Dienstplan', shifts: 'Schichten', notes: 'Verlaufsnotizen', incidents: 'Vorfälle', medication: 'Medikation', billing: 'Abrechnung', settings: 'Einstellungen', search: 'Suchen', save: 'Speichern', cancel: 'Abbrechen', emergency: 'Notfall', firstAid: 'Erste Hilfe', organisation: 'Organisation', signIn: 'Anmelden', signOut: 'Abmelden', poweredBy: 'Bereitgestellt von ForgeSync' },
  ar: { home: 'الرئيسية', today: 'اليوم', participants: 'المشاركون', workers: 'العاملون', roster: 'الجدول', shifts: 'المناوبات', notes: 'ملاحظات التقدم', incidents: 'الحوادث', medication: 'الأدوية', billing: 'الفوترة', settings: 'الإعدادات', search: 'بحث', save: 'حفظ', cancel: 'إلغاء', emergency: 'طوارئ', firstAid: 'الإسعافات الأولية', organisation: 'المنظمة', signIn: 'تسجيل الدخول', signOut: 'تسجيل الخروج', poweredBy: 'مدعوم من ForgeSync' },
}
export const t = (locale: LocaleId, key: MessageKey): string => dicts[locale]?.[key] ?? en[key]

export interface CountryPack {
  id: string; label: string; locale: LocaleId; currency: string
  personTerm: string; workerTerm: string; fundingLabel: string
  claimingLabel: string; taxLabel: string; emergencyNumber: string
  timezone: string; complianceNote: string
}
export const COUNTRY_PACKS: CountryPack[] = [
  { id: 'AU', label: 'Australia', locale: 'en-AU', currency: 'AUD', personTerm: 'Participant', workerTerm: 'Support worker', fundingLabel: 'NDIS / aged care funding', claimingLabel: 'NDIA bulk file via PRODA/PACE', taxLabel: 'GST', emergencyNumber: '000', timezone: 'Australia/Hobart', complianceNote: 'Home market: NDIS Practice Standards alignment work in progress; no endorsement claimed.' },
  { id: 'NZ', label: 'New Zealand', locale: 'en-NZ', currency: 'NZD', personTerm: 'Client', workerTerm: 'Support worker', fundingLabel: 'Whaikaha / ACC / Health NZ funding', claimingLabel: 'Funder claiming (local rules apply)', taxLabel: 'GST', emergencyNumber: '111', timezone: 'Pacific/Auckland', complianceNote: 'Terminology pack only — NZ compliance not yet assessed.' },
  { id: 'UK', label: 'United Kingdom', locale: 'en-GB', currency: 'GBP', personTerm: 'Service user', workerTerm: 'Care worker', fundingLabel: 'Local authority / NHS funding', claimingLabel: 'Council invoicing (local rules apply)', taxLabel: 'VAT', emergencyNumber: '999', timezone: 'Europe/London', complianceNote: 'Terminology pack only — CQC/UK GDPR assessment required before UK launch.' },
  { id: 'US', label: 'United States', locale: 'en-US', currency: 'USD', personTerm: 'Client', workerTerm: 'Caregiver', fundingLabel: 'Medicaid / private pay', claimingLabel: 'Payer billing (local rules apply)', taxLabel: 'Sales tax', emergencyNumber: '911', timezone: 'America/New_York', complianceNote: 'Terminology pack only — HIPAA assessment required before US launch.' },
  { id: 'CA', label: 'Canada', locale: 'en-CA' as LocaleId, currency: 'CAD', personTerm: 'Client', workerTerm: 'Support worker', fundingLabel: 'Provincial funding', claimingLabel: 'Provincial billing (local rules apply)', taxLabel: 'GST/HST', emergencyNumber: '911', timezone: 'America/Toronto', complianceNote: 'Terminology pack only — PIPEDA/provincial assessment required.' },
  { id: 'IE', label: 'Ireland', locale: 'en-GB', currency: 'EUR', personTerm: 'Service user', workerTerm: 'Care worker', fundingLabel: 'HSE funding', claimingLabel: 'HSE invoicing (local rules apply)', taxLabel: 'VAT', emergencyNumber: '112', timezone: 'Europe/Dublin', complianceNote: 'Terminology pack only — HIQA/GDPR assessment required.' },
]

// Indicative display rates only (rounded, Dec 2026 planning figures).
// Billing is AUD; never quote these as contracted prices.
export const INDICATIVE_RATES: Record<string, number> = { AUD: 1, NZD: 1.08, GBP: 0.52, USD: 0.66, CAD: 0.91, EUR: 0.61 }
export function indicativeConvert(aud: number, currency: string): number | null {
  const r = INDICATIVE_RATES[currency]
  return r ? Math.round(aud * r) : null
}
export function formatMoney(amount: number, currency: string, locale: string): string {
  try { return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount) }
  catch { return `${currency} ${amount}` }
}
export function formatDateLocale(iso: string, locale: string, timeZone?: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone }).format(d) }
  catch { return d.toISOString().slice(0, 10) }
}

export const DATA_RESIDENCY = [
  { region: 'Sydney, Australia (ap-southeast-2)', status: 'Live now', detail: 'Supabase database region for ForgeSync today; Cloudflare edge serves the app globally.' },
  { region: 'Other regions (EU, US, NZ)', status: 'Roadmap', detail: 'Per-region database projects when a pilot in that region signs; no data moves until then. Not available today.' },
]
