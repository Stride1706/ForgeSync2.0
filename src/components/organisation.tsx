// ForgeSync organisation profile — shared components for Organisation
// Management, Organisation Selector, Organisation Profile and Organisation
// Settings. One form, one completeness model, no divergent duplicates.
//
// Storage contract (tenant isolation):
//  - organisations row: name / sector / status (slug + created_at read-only)
//  - organisation_settings.settings.profile: every profile field below
//  - organisation_settings.settings top-level customisation keys (branding
//    etc. from Customisation Studio) are preserved by merge-on-save in
//    App.tsx — this component never writes settings directly.
// No secrets belong in the profile: no keys, passwords or bank details.
import { useEffect, useState } from 'react'
import { ArrowRight, Building2, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react'
import { Badge, Field, statusTone } from './ui'
import { ProgressBar } from './widgets'
import { OrgLogo } from './appearance'
import { PoweredByForgeSync } from './ForgeSyncLogo'
import type { OrgAppearance } from '../lib/appearance'
import { REGION_PACKS, regionPack } from '../lib/regionPacks'

export type OrgRecord = {
  id: string; name: string; slug: string; sector: string; status: string
  created_at?: string; users?: number; participants?: number
}

export interface OrgProfile {
  legalName: string; tradingName: string; abn: string
  contactEmail: string; contactPhone: string; website: string
  street: string; suburb: string; state: string; postcode: string
  brandColour: string; logoText: string; terminology: string
  region: string; timezone: string; currency: string
  rosterDefault: string; payrollDefault: string; claimingDefault: string
  ndisProviderNumber: string; registrationGroups: string
  insuranceProvider: string; insurancePolicy: string; insuranceExpiry: string
  policyReviewDate: string
  services: string[]
  sitesSummary: string
  modules: Record<string, boolean>
}

export const ORG_SERVICES = [
  'Supported independent living', 'Community access', 'In-home support',
  'Respite / short-term accommodation', 'Support coordination',
  'Psychosocial recovery coaching', 'Youth support', 'Aged home care',
  'Mental health support', 'Security / patrol', 'Transport', 'Gardening & maintenance',
] as const

export const ORG_MODULES = [
  ['rostering', 'Rostering'], ['incidents', 'Incidents'], ['medication', 'Medication'],
  ['forms', 'Form Library'], ['billing', 'Billing & claiming'],
  ['familyPortal', 'Family portal'], ['forgeAi', 'Forge AI'],
  ['firstAid', 'First Aid Hub'], ['maintenance', 'Maintenance'],
  ['training', 'Training'],
] as const

export const emptyOrgProfile = (): OrgProfile => ({
  legalName: '', tradingName: '', abn: '',
  contactEmail: '', contactPhone: '', website: '',
  street: '', suburb: '', state: 'TAS', postcode: '',
  brandColour: '#2563eb', logoText: '', terminology: 'Participant',
  region: 'AU', timezone: 'Australia/Hobart', currency: 'AUD',
  rosterDefault: 'Fortnightly roster', payrollDefault: 'Fortnightly pay',
  claimingDefault: 'NDIS bulk upload (CSV)',
  ndisProviderNumber: '', registrationGroups: '',
  insuranceProvider: '', insurancePolicy: '', insuranceExpiry: '',
  policyReviewDate: '', services: [], sitesSummary: '',
  modules: Object.fromEntries(ORG_MODULES.map(([k]) => [k, true])),
})

/** Extract the profile from an organisation_settings.settings object. */
export function profileFromSettings(settings: unknown): OrgProfile {
  const base = emptyOrgProfile()
  if (!settings || typeof settings !== 'object') return base
  const raw = (settings as Record<string, unknown>).profile
  if (!raw || typeof raw !== 'object') return base
  const p = raw as Record<string, unknown>
  const str = (k: keyof OrgProfile) => typeof p[k] === 'string' ? p[k] as string : base[k] as string
  return {
    ...base,
    legalName: str('legalName'), tradingName: str('tradingName'), abn: str('abn'),
    contactEmail: str('contactEmail'), contactPhone: str('contactPhone'), website: str('website'),
    street: str('street'), suburb: str('suburb'), state: str('state'), postcode: str('postcode'),
    brandColour: str('brandColour'), logoText: str('logoText'), terminology: str('terminology'),
    region: str('region'), timezone: str('timezone'), currency: str('currency'),
    rosterDefault: str('rosterDefault'), payrollDefault: str('payrollDefault'),
    claimingDefault: str('claimingDefault'),
    ndisProviderNumber: str('ndisProviderNumber'), registrationGroups: str('registrationGroups'),
    insuranceProvider: str('insuranceProvider'), insurancePolicy: str('insurancePolicy'),
    insuranceExpiry: str('insuranceExpiry'), policyReviewDate: str('policyReviewDate'),
    sitesSummary: str('sitesSummary'),
    services: Array.isArray(p.services) ? p.services.filter((x): x is string => typeof x === 'string') : [],
    modules: { ...base.modules, ...((p.modules && typeof p.modules === 'object') ? p.modules as Record<string, boolean> : {}) },
  }
}

/** ABN checksum (ATO weighting). Empty is allowed; malformed is not. */
export function validAbn(abn: string): boolean {
  const digits = abn.replace(/\s/g, '')
  if (!digits) return true
  if (!/^\d{11}$/.test(digits)) return false
  const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19]
  const sum = digits.split('').reduce(
    (acc, d, i) => acc + (Number(d) - (i === 0 ? 1 : 0)) * weights[i], 0)
  return sum % 89 === 0
}
export const formatAbn = (abn: string) => {
  const d = abn.replace(/\s/g, '')
  return d.length === 11 ? `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : abn
}

export interface OrgCounts {
  members?: number; participants?: number; shifts?: number
  incidents?: number; forms?: number; invites?: number
}

export function orgCompleteness(
  org: OrgRecord, profile: OrgProfile, counts: OrgCounts = {},
  appearance?: OrgAppearance,
): { pct: number; missing: string[] } {
  const checks: [boolean, string][] = [
    [!!org.name.trim(), 'Organisation name'],
    [!!profile.legalName.trim(), 'Legal name'],
    [!!profile.abn.trim() && validAbn(profile.abn), 'Valid ABN'],
    [!!profile.contactEmail.trim(), 'Contact email'],
    [!!profile.contactPhone.trim(), 'Contact phone'],
    [!!profile.suburb.trim() && !!profile.postcode.trim(), 'Address (suburb + postcode)'],
    [profile.services.length > 0, 'Services offered'],
    [!!profile.ndisProviderNumber.trim() || org.sector !== 'disability', 'NDIS provider number'],
    [!!profile.insuranceProvider.trim(), 'Insurance provider'],
    [!!profile.policyReviewDate, 'Policy review date'],
    [(counts.members ?? 0) > 1, 'Team members invited'],
    [(counts.participants ?? 0) > 0, 'First participant'],
    [!!appearance?.logoUrl || !!profile.logoText.trim(), 'Organisation logo'],
    [!!appearance && appearance.preset !== 'forge-blue', 'Brand colours chosen'],
  ]
  const done = checks.filter(([ok]) => ok).length
  return {
    pct: Math.round((done / checks.length) * 100),
    missing: checks.filter(([ok]) => !ok).map(([, label]) => label),
  }
}

const muted = { color: 'var(--muted)' } as const
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'FS'
const cap = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

export function OrgSummaryCard({ org, role, profile, counts, selected, sectorLabel, onSwitch, onManage, appearance }: {
  org: OrgRecord; role: string; profile: OrgProfile; counts: OrgCounts
  selected: boolean; sectorLabel: string
  onSwitch?: () => void; onManage?: () => void; appearance?: OrgAppearance
}) {
  const { pct, missing } = orgCompleteness(org, profile, counts, appearance)
  return (
    <div className="card card-top p-5">
      <div className="flex items-start gap-3.5">
        <OrgLogo orgName={org.name} appearance={appearance} size={48} logoText={profile.logoText} />
        <div className="min-w-0">
          <div className="font-extrabold truncate">{org.name}</div>
          <div className="text-[13px]" style={muted}>{sectorLabel} · {org.slug}</div>
          <PoweredByForgeSync compact className="mt-1" />
          {(profile.suburb || profile.state) && (
            <div className="text-[13px] flex items-center gap-1" style={muted}>
              <MapPin size={13} /> {[profile.suburb, profile.state, profile.postcode].filter(Boolean).join(' ')}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-4">
        <Badge text={cap(org.status)} tone={statusTone(org.status)} />
        <Badge text={`Your role: ${role}`} tone="purple" />
        {selected && <Badge text="Selected" tone="blue" />}
        {profile.abn && <Badge text={`ABN ${formatAbn(profile.abn)}`} tone="slate" />}
      </div>
      <p className="text-sm mt-3" style={muted}>
        {counts.members != null ? `${counts.members} members · ` : ''}
        {counts.participants != null ? `${counts.participants} participants` : ''}
        {profile.services.length ? ` · ${profile.services.length} services` : ''}
      </p>
      <div className="mt-3">
        <div className="flex justify-between text-[12px] font-bold">
          <span>Setup completeness</span><span>{pct}%</span>
        </div>
        <ProgressBar value={pct} />
        {missing.length > 0 && (
          <p className="text-[12px] mt-1.5" style={muted}>Missing: {missing.slice(0, 3).join(', ')}{missing.length > 3 ? ` +${missing.length - 3} more` : ''}</p>
        )}
      </div>
      <div className="flex gap-2 mt-4">
        {!selected && onSwitch && (
          <button className="btn-ghost flex-1" onClick={onSwitch}>Switch to {org.name}</button>
        )}
        {onManage && (
          <button className="btn-ghost flex-1" onClick={onManage}>
            Manage <ArrowRight size={15} />
          </button>
        )}
      </div>
    </div>
  )
}

function DetailRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
      <span className="text-[13px] font-bold" style={muted}>{label}</span>
      <span className="text-sm font-semibold text-right">{value?.trim() ? value : '—'}</span>
    </div>
  )
}

export function OrgDetailSections({ org, profile, counts, sectorLabel, planLabel, audit, appearance }: {
  org: OrgRecord; profile: OrgProfile; counts: OrgCounts; sectorLabel: string
  planLabel?: string; appearance?: OrgAppearance
  audit?: { id: string; action: string; actor?: string; created_at: string }[]
}) {
  const { pct, missing } = orgCompleteness(org, profile, counts, appearance)
  return (
    <div className="space-y-5">
      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-extrabold text-lg flex items-center gap-2">
            <Building2 size={19} /> {org.name} — organisation snapshot
          </h2>
          <span className="ml-auto text-sm font-bold">{pct}% set up</span>
        </div>
        <div className="mt-2"><ProgressBar value={pct} /></div>
        {missing.length > 0
          ? <p className="text-sm mt-2" style={muted}>Still missing: {missing.join(', ')}.</p>
          : <p className="text-sm mt-2 flex items-center gap-1.5"><CheckCircle2 size={15} color="#16a34a" /> Profile complete.</p>}
        <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4 text-center">
          {([
            ['Members', counts.members], ['Participants', counts.participants],
            ['Shifts', counts.shifts], ['Incidents', counts.incidents],
            ['Forms', counts.forms], ['Pending invites', counts.invites],
          ] as [string, number | undefined][]).map(([label, v]) => (
            <div key={label} className="rounded-2xl p-3" style={{ background: 'var(--surface-2)' }}>
              <div className="text-xl font-black">{v ?? '—'}</div>
              <div className="text-[12px] font-bold" style={muted}>{label}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <div className="card p-5">
          <h3 className="font-extrabold">Profile &amp; contact</h3>
          <DetailRow label="Legal name" value={profile.legalName} />
          <DetailRow label="Trading name" value={profile.tradingName} />
          <DetailRow label="ABN" value={profile.abn ? formatAbn(profile.abn) : ''} />
          <DetailRow label="Sector" value={sectorLabel} />
          <DetailRow label="Status" value={cap(org.status)} />
          <DetailRow label="Slug (organisation code)" value={org.slug} />
          <DetailRow label="Created" value={org.created_at ? new Date(org.created_at).toLocaleDateString('en-AU') : ''} />
          <DetailRow label="Contact email" value={profile.contactEmail} />
          <DetailRow label="Contact phone" value={profile.contactPhone} />
          <DetailRow label="Website" value={profile.website} />
          <DetailRow label="Address" value={[profile.street, profile.suburb, profile.state, profile.postcode].filter(Boolean).join(', ')} />
          <DetailRow label="Billing plan" value={planLabel} />
        </div>
        <div className="card p-5">
          <h3 className="font-extrabold flex items-center gap-2"><ShieldCheck size={17} /> Compliance &amp; operations</h3>
          <DetailRow label="NDIS provider number" value={profile.ndisProviderNumber} />
          <DetailRow label="Registration groups" value={profile.registrationGroups} />
          <DetailRow label="Insurance" value={[profile.insuranceProvider, profile.insurancePolicy].filter(Boolean).join(' · ')} />
          <DetailRow label="Insurance expiry" value={profile.insuranceExpiry} />
          <DetailRow label="Policy review date" value={profile.policyReviewDate} />
          <DetailRow label="Timezone" value={profile.timezone} />
          <DetailRow label="Currency" value={profile.currency} />
          <DetailRow label="Roster default" value={profile.rosterDefault} />
          <DetailRow label="Payroll default" value={profile.payrollDefault} />
          <DetailRow label="Claiming default" value={profile.claimingDefault} />
          <DetailRow label="Terminology" value={profile.terminology} />
        </div>
      </div>
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <div className="card p-5">
          <h3 className="font-extrabold">Services offered</h3>
          {profile.services.length
            ? <div className="flex flex-wrap gap-1.5 mt-3">{profile.services.map((s) => <Badge key={s} text={s} tone="blue" />)}</div>
            : <p className="text-sm mt-2" style={muted}>No services recorded yet — add them in the profile form below.</p>}
          <h3 className="font-extrabold mt-5">Sites &amp; locations</h3>
          <p className="text-sm mt-2 whitespace-pre-wrap" style={muted}>
            {profile.sitesSummary.trim() || 'No sites summary yet. Add houses, offices and service areas in the profile form.'}
          </p>
          <h3 className="font-extrabold mt-5">Modules enabled</h3>
          <div className="flex flex-wrap gap-1.5 mt-3">
            {ORG_MODULES.map(([k, label]) => (
              <Badge key={k} text={label} tone={profile.modules[k] ? 'green' : 'slate'} />
            ))}
          </div>
        </div>
        <div className="card p-5">
          <h3 className="font-extrabold">Recent activity in {org.name}</h3>
          {audit?.length ? audit.slice(0, 8).map((a) => (
            <div key={a.id} className="py-2 border-b last:border-0 text-sm" style={{ borderColor: 'var(--border)' }}>
              <span className="font-bold">{a.action}</span>
              <span style={muted}> · {a.actor ?? 'System'} · {new Date(a.created_at).toLocaleString('en-AU')}</span>
            </div>
          )) : <p className="text-sm mt-2" style={muted}>No audit activity recorded for this organisation yet.</p>}
        </div>
      </div>
    </div>
  )
}

export function OrgProfileForm({ org, profile, sectors, readOnly, demo, onSave }: {
  org: OrgRecord; profile: OrgProfile
  sectors: readonly (readonly [string, string])[]
  readOnly: boolean; demo: boolean
  onSave: (orgPatch: { name: string; sector: string; status: string }, profile: OrgProfile) => Promise<void>
}) {
  const [name, setName] = useState(org.name)
  const [sector, setSector] = useState(org.sector)
  const [status, setStatus] = useState(org.status)
  const [form, setForm] = useState<OrgProfile>(profile)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // Reset whenever the organisation (or its loaded profile) changes so one
  // org's details can never be saved into another.
  useEffect(() => {
    setName(org.name); setSector(org.sector); setStatus(org.status); setForm(profile); setError('')
  }, [org.id, org.name, org.sector, org.status, profile])
  const patch = (p: Partial<OrgProfile>) => setForm((f) => ({ ...f, ...p }))
  const toggleService = (s: string) => patch({
    services: form.services.includes(s) ? form.services.filter((x) => x !== s) : [...form.services, s],
  })
  async function save() {
    if (name.trim().length < 2) { setError('Organisation name needs at least 2 characters.'); return }
    if (!validAbn(form.abn)) { setError('That ABN does not pass the ATO checksum — check the 11 digits.'); return }
    if (form.contactEmail && !/^\S+@\S+\.\S+$/.test(form.contactEmail)) { setError('Contact email looks invalid.'); return }
    if (form.postcode && !/^\d{4}$/.test(form.postcode.trim())) { setError('Postcode must be 4 digits.'); return }
    setError(''); setSaving(true)
    try { await onSave({ name: name.trim(), sector, status }, form) }
    catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setSaving(false) }
  }
  const input = (label: string, key: keyof OrgProfile, opts: { type?: string; placeholder?: string } = {}) => (
    <Field label={label}>
      <input className="input" type={opts.type ?? 'text'} placeholder={opts.placeholder}
        disabled={readOnly} value={String(form[key] ?? '')}
        onChange={(e) => patch({ [key]: e.target.value } as Partial<OrgProfile>)} />
    </Field>
  )
  return (
    <div className="card p-5 space-y-6">
      <div>
        <h2 className="font-extrabold text-lg">Organisation details — {org.name}</h2>
        <p className="text-sm mt-1" style={muted}>
          These details belong to {org.name} only. Saving here never changes another organisation.
          {demo ? ' Demo mode: saved on this device, labelled demo.' : ''}
          {readOnly ? ' Read-only for your role — Org Admins can edit.' : ''}
        </p>
      </div>
      <section>
        <h3 className="font-extrabold mb-3">Profile</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Organisation name">
            <input className="input" disabled={readOnly} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Sector">
            <select className="input" disabled={readOnly} value={sector} onChange={(e) => setSector(e.target.value)}>
              {sectors.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select className="input" disabled={readOnly} value={status} onChange={(e) => setStatus(e.target.value)}>
              {['active', 'trial', 'suspended', 'archived'].map((s) => <option key={s} value={s}>{cap(s)}</option>)}
            </select>
          </Field>
          {input('Legal name', 'legalName')}
          {input('Trading name', 'tradingName')}
          <Field label="ABN" error={form.abn && !validAbn(form.abn) ? 'ABN checksum failed — check the digits.' : undefined}>
            <input className="input" disabled={readOnly} inputMode="numeric" placeholder="51 824 753 556"
              value={form.abn} onChange={(e) => patch({ abn: e.target.value })} />
          </Field>
        </div>
      </section>
      <section>
        <h3 className="font-extrabold mb-3">Contact &amp; address</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          {input('Contact email', 'contactEmail', { type: 'email' })}
          {input('Contact phone', 'contactPhone', { type: 'tel' })}
          {input('Website', 'website', { placeholder: 'https://…' })}
          {input('Street address', 'street')}
          {input('Suburb', 'suburb')}
          <div className="grid grid-cols-2 gap-4">
            <Field label="State">
              <select className="input" disabled={readOnly} value={form.state} onChange={(e) => patch({ state: e.target.value })}>
                {['TAS', 'VIC', 'NSW', 'QLD', 'SA', 'WA', 'NT', 'ACT'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            {input('Postcode', 'postcode')}
          </div>
        </div>
      </section>
      <section>
        <h3 className="font-extrabold mb-3">Branding &amp; operations</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Brand colour">
            <span className="flex gap-2">
              <input type="color" className="w-12 h-11 rounded-lg border" style={{ borderColor: 'var(--border)' }}
                disabled={readOnly} value={form.brandColour} aria-label="Brand colour"
                onChange={(e) => patch({ brandColour: e.target.value })} />
              <input className="input" disabled={readOnly} value={form.brandColour}
                onChange={(e) => patch({ brandColour: e.target.value })} />
            </span>
          </Field>
          {input('Logo initials / text', 'logoText')}
          {input('Terminology (e.g. Participant, Client, Resident)', 'terminology')}
          <Field label="Region (loads compliance pack)">
            <select className="input" disabled={readOnly} value={form.region}
              onChange={(e) => { const pack = regionPack(e.target.value)
                patch({ region: pack.id, timezone: pack.timezone, currency: pack.currency,
                  terminology: pack.terminology, claimingDefault: pack.claimingDefault }) }}>
              {REGION_PACKS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <span className="text-xs" style={{ color: 'var(--muted)' }}>
              Auto-applies timezone, currency, terminology and claiming defaults, and loads the
              region policy/procedure pack (Global tab). Draft guidance, not legal advice —
              local review required. Emergency {regionPack(form.region).emergency}.
            </span>
          </Field>
          <Field label="Timezone">
            <select className="input" disabled={readOnly} value={form.timezone} onChange={(e) => patch({ timezone: e.target.value })}>
              {['Australia/Hobart', 'Australia/Melbourne', 'Australia/Sydney', 'Australia/Brisbane',
                'Australia/Adelaide', 'Australia/Perth', 'Australia/Darwin', 'Australia/Canberra',
                'Pacific/Auckland', 'Europe/London', 'America/New_York', 'America/Toronto', 'Europe/Dublin']
                .map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          {input('Currency', 'currency')}
          {input('Roster default', 'rosterDefault')}
          {input('Payroll default', 'payrollDefault')}
          {input('Claiming default', 'claimingDefault')}
        </div>
      </section>
      <section>
        <h3 className="font-extrabold mb-3">Compliance</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          {input('NDIS provider number', 'ndisProviderNumber')}
          {input('Registration groups', 'registrationGroups', { placeholder: 'e.g. 0107, 0115, 0125' })}
          {input('Insurance provider', 'insuranceProvider')}
          {input('Insurance policy number', 'insurancePolicy')}
          {input('Insurance expiry', 'insuranceExpiry', { type: 'date' })}
          {input('Policy review date', 'policyReviewDate', { type: 'date' })}
        </div>
      </section>
      <section>
        <h3 className="font-extrabold mb-3">Services offered</h3>
        <div className="flex flex-wrap gap-2">
          {ORG_SERVICES.map((s) => (
            <button key={s} type="button" disabled={readOnly} aria-pressed={form.services.includes(s)}
              className={`pill ${form.services.includes(s) ? 'pill-active' : ''}`}
              onClick={() => toggleService(s)}>{s}</button>
          ))}
        </div>
        <div className="mt-4">
          <Field label="Sites & locations summary">
            <textarea className="input" rows={3} disabled={readOnly} value={form.sitesSummary}
              placeholder="Houses, offices and service areas — one per line."
              onChange={(e) => patch({ sitesSummary: e.target.value })} />
          </Field>
        </div>
      </section>
      <section>
        <h3 className="font-extrabold mb-3">Modules for this organisation</h3>
        <div className="flex flex-wrap gap-2">
          {ORG_MODULES.map(([k, label]) => (
            <button key={k} type="button" disabled={readOnly} aria-pressed={!!form.modules[k]}
              className={`pill ${form.modules[k] ? 'pill-active' : ''}`}
              onClick={() => patch({ modules: { ...form.modules, [k]: !form.modules[k] } })}>{label}</button>
          ))}
        </div>
      </section>
      {error && <p className="text-sm font-semibold text-red-600" role="alert">{error}</p>}
      {!readOnly && (
        <button className="btn-primary" disabled={saving} onClick={save}>
          {saving ? 'Saving…' : `Save details for ${org.name}`}
        </button>
      )}
    </div>
  )
}
