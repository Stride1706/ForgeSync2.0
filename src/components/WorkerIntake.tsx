// ForgeSync — worker intake / onboarding wizard.
//
// Presentational + local draft only: the parent owns persistence (onSave
// receives the full WorkerIntakeData; use splitForStorage() from
// lib/workerIntake to write public.worker_intakes). Render it as a page
// section or inside a modal — it brings its own header/footer.
//
// Access rules baked in (RLS in migration 0020 enforces the same live):
//   * Sensitive bank/tax/super section is ADMIN-ONLY editable
//     (viewerRole developer/org_admin, or canEdit with no viewerRole given
//     and not self). Coordinators never see it.
//   * The worker themselves (isSelf) sees only a masked summary and cannot
//     edit sensitive fields here — an admin updates those.
//   * Status approval (approved/active) and checklist "manager" items are
//     manager-only; the worker can tick their own checklist items.
//   * The localStorage draft is keyed by organisation and NEVER contains
//     sensitive fields (stripSensitive before writing).
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle, ArrowLeft, ArrowRight, BadgeCheck, Check, Eye, EyeOff,
  Lock, Plus, Save, ShieldCheck, Trash2, X,
} from 'lucide-react'
import { Badge, Field } from './ui'
import {
  AU_STATES, CREDENTIAL_KINDS, EMPLOYMENT_TYPES, EXPIRY_BADGES,
  ONBOARDING_STATUSES, SHIFT_TYPES, SKILL_SUGGESTIONS, WEEK_DAYS,
  WORKER_APP_ROLES, checklistProgress, completeness, credentialKindLabel,
  daysUntilDate, emptyWorkerIntake, expiryAlerts, expiryLevel,
  findDuplicates, fmtAuDate, maskedSensitiveSummary, newQualification,
  onboardingStatusLabel, stripSensitive, suggestedStatus,
  validateWorkerIntake, workerFullName,
  type EmploymentType, type ExistingWorkerRef, type IntakeErrors,
  type OnboardingStatus, type Qualification, type WeekDay,
  type WorkerAppRole, type WorkerIntakeData,
} from '../lib/workerIntake'

export interface WorkerIntakeProps {
  /** Tenant the intake belongs to; also keys the local draft. Required. */
  orgId: string
  /** Existing record to edit; omit for a new worker. */
  initial?: WorkerIntakeData
  /** Workers already in this organisation, for duplicate email/name checks. */
  existingWorkers?: ExistingWorkerRef[]
  /** Persist. May return a promise; the draft clears only on success. */
  onSave: (data: WorkerIntakeData) => void | Promise<void>
  onClose: () => void
  /**
   * Viewer may edit this record (manager editing someone, or read-only
   * otherwise). The worker editing themselves is covered by isSelf.
   */
  canEdit: boolean
  /** Viewer is the worker this record is about. */
  isSelf: boolean
  /**
   * Viewer's role in this organisation. Sensitive fields need
   * developer/org_admin. When omitted, canEdit && !isSelf is treated as
   * admin for backwards-compatible wiring — pass it explicitly.
   */
  viewerRole?: string
}

const STEPS = [
  { id: 'identity', label: 'Identity & contact' },
  { id: 'employment', label: 'Role & employment' },
  { id: 'qualifications', label: 'Qualifications & checks' },
  { id: 'availability', label: 'Availability & areas' },
  { id: 'skills', label: 'Skills & languages' },
  { id: 'emergency', label: 'Emergency & payroll' },
  { id: 'review', label: 'Checklist & review' },
] as const
type StepId = (typeof STEPS)[number]['id']

/** Error-key prefixes validated when leaving each step. */
const STEP_ERROR_PREFIXES: Record<StepId, string[]> = {
  identity: ['identity.', 'contact.', 'address.'],
  employment: ['employment.'],
  qualifications: ['qualifications.'],
  availability: ['availability.'],
  skills: [],
  emergency: ['emergencyContact.', 'sensitive.'],
  review: [],
}

const inputCls = 'input'
const muted = { color: 'var(--muted)' } as const

export default function WorkerIntake({
  orgId, initial, existingWorkers = [], onSave, onClose, canEdit, isSelf, viewerRole,
}: WorkerIntakeProps) {
  const isAdmin = viewerRole
    ? viewerRole === 'developer' || viewerRole === 'org_admin'
    : canEdit && !isSelf
  const isManager = canEdit && !isSelf
  const editable = canEdit || isSelf
  const canSeeSensitive = isAdmin || isSelf
  const canEditSensitive = isAdmin && editable

  const draftKey = `fs-worker-intake-draft:${orgId}:${initial?.id ?? initial?.contact.email ?? 'new'}`
  const [draftRestored, setDraftRestored] = useState(false)
  const [data, setData] = useState<WorkerIntakeData>(() => {
    const base = initial
      ? emptyWorkerIntake({ ...initial, organisationId: orgId })
      : emptyWorkerIntake({ organisationId: orgId })
    try {
      const raw = localStorage.getItem(draftKey)
      if (raw) {
        const draft = JSON.parse(raw) as Partial<WorkerIntakeData>
        // Sensitive fields are never in the draft; keep any from `initial`
        // in memory only, for the admin masked/edit view.
        return emptyWorkerIntake({
          ...draft, organisationId: orgId,
          sensitive: base.sensitive, id: base.id, userId: base.userId,
        })
      }
    } catch { /* corrupt draft: fall through to initial */ }
    return base
  })
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState<IntakeErrors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [showSensitive, setShowSensitive] = useState(false)
  const [newSkill, setNewSkill] = useState('')
  const [newArea, setNewArea] = useState('')
  const firstRender = useRef(true)

  useEffect(() => {
    try { if (localStorage.getItem(draftKey)) setDraftRestored(true) } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Autosave a sensitive-free draft, keyed to this organisation + record.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    try { localStorage.setItem(draftKey, JSON.stringify(stripSensitive(data))) } catch { /* storage full/blocked */ }
  }, [data, draftKey])

  const discardDraft = () => {
    try { localStorage.removeItem(draftKey) } catch { /* ignore */ }
    setDraftRestored(false)
    setData(initial
      ? emptyWorkerIntake({ ...initial, organisationId: orgId })
      : emptyWorkerIntake({ organisationId: orgId }))
  }

  const patch = <K extends keyof WorkerIntakeData>(key: K, value: WorkerIntakeData[K]) =>
    setData((d) => ({ ...d, [key]: value }))
  const patchSection = <K extends 'identity' | 'contact' | 'address' | 'employment' | 'availability' | 'preferences' | 'skills' | 'emergencyContact'>(
    key: K, part: Partial<WorkerIntakeData[K]>,
  ) => setData((d) => ({ ...d, [key]: { ...d[key], ...part } }))

  const alerts = useMemo(() => expiryAlerts(data), [data])
  const blocking = alerts.filter((a) => a.level === 'expired' || a.level === 'missing')
  const score = useMemo(
    () => completeness(data, { includeSensitive: canSeeSensitive }),
    [data, canSeeSensitive],
  )
  const duplicates = useMemo(
    () => findDuplicates(data, existingWorkers),
    [data, existingWorkers],
  )
  const checklist = checklistProgress(data.checklist)
  const suggested = suggestedStatus(data)
  const masked = maskedSensitiveSummary(data.sensitive)

  const validateStep = (stepId: StepId): boolean => {
    const all = validateWorkerIntake(data, { includeSensitive: canEditSensitive })
    const prefixes = STEP_ERROR_PREFIXES[stepId]
    const stepErrors = Object.fromEntries(
      Object.entries(all).filter(([k]) => prefixes.some((p) => k.startsWith(p))),
    )
    setErrors((prev) => ({ ...prev, ...stepErrors }))
    return Object.keys(stepErrors).length === 0
  }

  const goNext = () => {
    if (!validateStep(STEPS[step].id)) return
    setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }
  const goTo = (index: number) => {
    if (index <= step || validateStep(STEPS[step].id)) setStep(index)
  }

  const save = async () => {
    const all = validateWorkerIntake(data, { includeSensitive: canEditSensitive })
    setErrors(all)
    const firstBadStep = STEPS.findIndex((s) =>
      Object.keys(all).some((k) => STEP_ERROR_PREFIXES[s.id].some((p) => k.startsWith(p))))
    if (firstBadStep >= 0) { setStep(firstBadStep); return }
    setSaving(true); setSaveError('')
    try {
      await onSave({ ...data, organisationId: orgId })
      try { localStorage.removeItem(draftKey) } catch { /* ignore */ }
      onClose()
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Saving failed — your draft is kept on this device.')
    } finally {
      setSaving(false)
    }
  }

  const err = (key: string) => errors[key]
  const text = (
    label: string, value: string, onChange: (v: string) => void,
    opts?: { type?: string; errorKey?: string; placeholder?: string; autoComplete?: string; inputMode?: 'tel' | 'email' | 'numeric' | 'text' },
  ) => (
    <Field label={label} error={opts?.errorKey ? err(opts.errorKey) : undefined}>
      <input
        className={inputCls} type={opts?.type ?? 'text'} value={value}
        disabled={!editable} placeholder={opts?.placeholder}
        autoComplete={opts?.autoComplete} inputMode={opts?.inputMode}
        aria-invalid={opts?.errorKey && err(opts.errorKey) ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  )

  const toggleInList = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value]

  const chipRow = (options: readonly string[], selected: string[], onToggle: (v: string) => void) => (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o} type="button" disabled={!editable}
          className={`pill ${selected.includes(o) ? 'pill-active' : ''}`}
          aria-pressed={selected.includes(o)}
          onClick={() => onToggle(o)}
        >{o}</button>
      ))}
    </div>
  )

  const patchQual = (id: string, part: Partial<Qualification>) =>
    patch('qualifications', data.qualifications.map((q) => (q.id === id ? { ...q, ...part } : q)))

  const sensitiveField = (
    label: string, value: string, onChange: (v: string) => void,
    opts?: { errorKey?: string; placeholder?: string; inputMode?: 'numeric' | 'text' },
  ) => (
    <Field label={label} error={opts?.errorKey ? err(opts.errorKey) : undefined}>
      <input
        className={inputCls} value={value} disabled={!canEditSensitive}
        type={showSensitive ? 'text' : 'password'} autoComplete="off"
        placeholder={opts?.placeholder} inputMode={opts?.inputMode}
        aria-invalid={opts?.errorKey && err(opts.errorKey) ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  )

  return (
    <section className="card p-4 sm:p-6" aria-label="Worker intake and onboarding">
      {/* Header */}
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-extrabold leading-tight">
            {initial ? `Worker onboarding — ${workerFullName(data) || data.contact.email || 'worker'}` : 'New worker intake'}
          </h2>
          <p className="text-sm mt-1" style={muted}>
            {isSelf
              ? 'Your onboarding details. Payroll details are shown masked; ask your admin to update them.'
              : 'Invite, documents, checks and approval in one record. Sensitive payroll details are admin-only and never exported.'}
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            <Badge text={onboardingStatusLabel(data.status)} tone={data.status === 'active' || data.status === 'approved' ? 'green' : 'amber'} />
            <Badge text={`${score.percent}% complete`} tone={score.percent >= 90 ? 'green' : score.percent >= 60 ? 'blue' : 'amber'} />
            <Badge text={`Checklist ${checklist.done}/${checklist.total}`} tone="slate" />
            {blocking.length > 0 && <Badge text={`${blocking.length} blocking check${blocking.length === 1 ? '' : 's'}`} tone="red" />}
            {!editable && <Badge text="Read-only" tone="slate" />}
          </div>
        </div>
        <button type="button" className="btn-ghost !px-3" onClick={onClose} aria-label="Close worker intake">
          <X size={17} />
        </button>
      </div>

      {/* Completeness + step progress */}
      <div className="mt-4" aria-label={`Onboarding ${score.percent}% complete`}>
        <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--surface-2)' }}>
          <div className="h-full rounded-full transition-all" style={{ width: `${score.percent}%`, background: 'linear-gradient(90deg,#2563eb,#0891b2)' }} />
        </div>
        <div className="flex gap-1.5 mt-3 overflow-x-auto pb-1 -mx-1 px-1">
          {STEPS.map((s, i) => (
            <button
              key={s.id} type="button" onClick={() => goTo(i)}
              className={`pill shrink-0 ${i === step ? 'pill-active' : ''}`}
              aria-current={i === step ? 'step' : undefined}
            >
              {i + 1}. {s.label}
            </button>
          ))}
        </div>
        <p className="text-xs mt-1" style={muted}>Step {step + 1} of {STEPS.length} · draft saves on this device as you type (payroll details are never stored in the draft).</p>
      </div>

      {draftRestored && (
        <div className="mt-4 rounded-2xl p-3.5 text-sm flex flex-wrap items-center gap-3" style={{ background: '#fef3c7', color: '#92400e' }}>
          <span className="flex-1 min-w-[200px]">A saved draft on this device was restored.</span>
          <button type="button" className="btn-ghost !py-1.5" onClick={discardDraft}>Discard draft</button>
        </div>
      )}
      {duplicates.length > 0 && (
        <div className="mt-4 rounded-2xl p-3.5 text-sm" style={{ background: '#fee2e2', color: '#991b1b' }} role="alert">
          <div className="font-bold flex items-center gap-2"><AlertTriangle size={16} /> Possible duplicate</div>
          {duplicates.map((d, i) => <p key={i} className="mt-1">{d.message}</p>)}
        </div>
      )}
      {alerts.length > 0 && step !== 2 && (
        <div className="mt-4 rounded-2xl p-3.5 text-sm" style={{ background: blocking.length ? '#fee2e2' : '#fef3c7', color: blocking.length ? '#991b1b' : '#92400e' }}>
          <div className="font-bold">Credential expiry alerts</div>
          {alerts.slice(0, 4).map((a) => <p key={a.qualificationId} className="mt-1">{a.message}</p>)}
        </div>
      )}
      {saveError && (
        <div className="mt-4 rounded-2xl p-3.5 text-sm font-semibold" style={{ background: '#fee2e2', color: '#991b1b' }} role="alert">{saveError}</div>
      )}

      <div className="mt-5">
        {STEPS[step].id === 'identity' && (
          <div className="grid sm:grid-cols-2 gap-4">
            {text('First name', data.identity.firstName, (v) => patchSection('identity', { firstName: v }), { errorKey: 'identity.firstName', autoComplete: 'given-name' })}
            {text('Last name', data.identity.lastName, (v) => patchSection('identity', { lastName: v }), { errorKey: 'identity.lastName', autoComplete: 'family-name' })}
            {text('Preferred name', data.identity.preferredName, (v) => patchSection('identity', { preferredName: v }))}
            {text('Pronouns (optional)', data.identity.pronouns, (v) => patchSection('identity', { pronouns: v }))}
            {text('Date of birth', data.identity.dateOfBirth, (v) => patchSection('identity', { dateOfBirth: v }), { type: 'date', errorKey: 'identity.dateOfBirth' })}
            {text('Email (invite is bound to this)', data.contact.email, (v) => patchSection('contact', { email: v }), { type: 'email', errorKey: 'contact.email', autoComplete: 'email', inputMode: 'email', placeholder: 'worker@example.com' })}
            {text('Mobile phone', data.contact.phone, (v) => patchSection('contact', { phone: v }), { type: 'tel', errorKey: 'contact.phone', autoComplete: 'tel', inputMode: 'tel', placeholder: '04xx xxx xxx' })}
            {text('Alternate phone', data.contact.alternatePhone, (v) => patchSection('contact', { alternatePhone: v }), { type: 'tel', inputMode: 'tel' })}
            <div className="sm:col-span-2 grid sm:grid-cols-2 gap-4">
              {text('Street address', data.address.line1, (v) => patchSection('address', { line1: v }), { autoComplete: 'street-address' })}
              {text('Address line 2', data.address.line2, (v) => patchSection('address', { line2: v }))}
              {text('Suburb', data.address.suburb, (v) => patchSection('address', { suburb: v }))}
              <div className="grid grid-cols-2 gap-3">
                <Field label="State">
                  <select className={inputCls} value={data.address.state} disabled={!editable}
                    onChange={(e) => patchSection('address', { state: e.target.value })}>
                    {AU_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Field>
                {text('Postcode', data.address.postcode, (v) => patchSection('address', { postcode: v }), { errorKey: 'address.postcode', inputMode: 'numeric', placeholder: '7310' })}
              </div>
            </div>
          </div>
        )}

        {STEPS[step].id === 'employment' && (
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="App role (access level)">
              <select className={inputCls} value={data.employment.role} disabled={!isManager}
                onChange={(e) => patchSection('employment', { role: e.target.value as WorkerAppRole })}>
                {WORKER_APP_ROLES
                  .filter((r) => r.id !== 'developer' || viewerRole === 'developer' || data.employment.role === 'developer')
                  .map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </Field>
            {text('Job title', data.employment.jobTitle, (v) => patchSection('employment', { jobTitle: v }), { placeholder: 'Support Worker' })}
            <Field label="Employment type">
              <select className={inputCls} value={data.employment.employmentType} disabled={!editable}
                onChange={(e) => patchSection('employment', { employmentType: e.target.value as EmploymentType })}>
                {EMPLOYMENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </Field>
            {text('Start date', data.employment.startDate, (v) => patchSection('employment', { startDate: v }), { type: 'date' })}
            <Field label="Contracted hours per fortnight" error={err('employment.hoursPerFortnight')}>
              <input className={inputCls} type="number" min={0} max={160} disabled={!editable}
                value={data.employment.hoursPerFortnight ?? ''}
                onChange={(e) => patchSection('employment', { hoursPerFortnight: e.target.value === '' ? null : Number(e.target.value) })} />
            </Field>
            {text('Coordinator / manager', data.employment.coordinator, (v) => patchSection('employment', { coordinator: v }))}
            <Field label="Work rights">
              <select className={inputCls} value={data.employment.workRights} disabled={!editable}
                onChange={(e) => patchSection('employment', { workRights: e.target.value as WorkerIntakeData['employment']['workRights'] })}>
                <option value="">Not yet declared</option>
                <option value="citizen">Australian citizen</option>
                <option value="permanent_resident">Permanent resident</option>
                <option value="visa_with_work_rights">Visa with work rights</option>
                <option value="other">Other — discuss with admin</option>
              </select>
            </Field>
            {data.employment.workRights === 'visa_with_work_rights' &&
              text('Visa / work-rights expiry', data.employment.visaExpiryDate,
                (v) => patchSection('employment', { visaExpiryDate: v }),
                { type: 'date', errorKey: 'employment.visaExpiryDate' })}
            {!isManager && (
              <p className="sm:col-span-2 text-sm" style={muted}>
                Access role is assigned by your organisation admin/coordinator — nobody gets access by signing up.
              </p>
            )}
          </div>
        )}

        {STEPS[step].id === 'qualifications' && (
          <div className="space-y-4">
            <p className="text-sm" style={muted}>
              Record each clearance with its expiry so ForgeSync can alert at 90, 60 and 30 days.
              Expired or missing required checks block approval. Certificate numbers are private and masked in summaries.
            </p>
            {data.qualifications.map((q) => {
              const kind = CREDENTIAL_KINDS.find((c) => c.id === q.kind)
              const days = daysUntilDate(q.expiryDate)
              const recorded = Boolean(q.number || q.issuedDate || q.expiryDate)
              const level = recorded ? expiryLevel(days) : 'missing'
              const badge = EXPIRY_BADGES[level]
              return (
                <div key={q.id} className="rounded-2xl p-4" style={{ border: '1px solid var(--border)' }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="font-extrabold flex-1 min-w-[180px]">
                      {q.kind === 'other' ? (q.label || 'Other qualification') : credentialKindLabel(q.kind)}
                      {kind?.required && <span className="text-xs font-bold ml-2" style={{ color: '#b91c1c' }}>REQUIRED</span>}
                    </div>
                    <Badge text={recorded && days !== null && days >= 0 ? `${badge.text} · ${fmtAuDate(q.expiryDate)}` : badge.text} tone={badge.tone} />
                    {q.verified && <Badge text="Verified" tone="green" />}
                    {q.kind === 'other' && editable && (
                      <button type="button" className="btn-ghost !px-2.5 !py-1.5" aria-label="Remove qualification"
                        onClick={() => patch('qualifications', data.qualifications.filter((x) => x.id !== q.id))}>
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                    {q.kind === 'other' &&
                      text('Qualification name', q.label, (v) => patchQual(q.id, { label: v }), { placeholder: 'e.g. Cert III Individual Support' })}
                    {text(kind?.numberLabel ?? 'Number', q.number, (v) => patchQual(q.id, { number: v }))}
                    {text('Issued', q.issuedDate, (v) => patchQual(q.id, { issuedDate: v }), { type: 'date' })}
                    {text('Expiry', q.expiryDate, (v) => patchQual(q.id, { expiryDate: v }),
                      { type: 'date', errorKey: `qualifications.${q.id}.expiryDate` })}
                  </div>
                  {err(`qualifications.${q.id}`) && (
                    <p className="text-[13px] font-medium text-red-600 mt-2">{err(`qualifications.${q.id}`)}</p>
                  )}
                  <label className="flex items-center gap-2.5 mt-3 text-sm font-semibold min-h-[44px]">
                    <input
                      type="checkbox" className="w-5 h-5" checked={q.verified} disabled={!isManager}
                      onChange={(e) => patchQual(q.id, { verified: e.target.checked })}
                    />
                    Sighted and verified by coordinator/admin
                    {!isManager && <span style={muted}>(manager only)</span>}
                  </label>
                </div>
              )
            })}
            {editable && (
              <button type="button" className="btn-ghost" onClick={() => patch('qualifications', [...data.qualifications, newQualification('other')])}>
                <Plus size={16} /> Add another qualification
              </button>
            )}
          </div>
        )}

        {STEPS[step].id === 'availability' && (
          <div className="space-y-5">
            <Field label="Available days">
              {chipRow(WEEK_DAYS, data.availability.days, (v) =>
                patchSection('availability', { days: toggleInList(data.availability.days, v) as WeekDay[] }))}
            </Field>
            <Field label="Shift types">
              {chipRow(SHIFT_TYPES, data.availability.shiftTypes, (v) =>
                patchSection('availability', { shiftTypes: toggleInList(data.availability.shiftTypes, v) }))}
            </Field>
            <div className="grid sm:grid-cols-3 gap-4">
              {text('Earliest start', data.availability.earliestStart, (v) => patchSection('availability', { earliestStart: v }), { type: 'time' })}
              {text('Latest finish', data.availability.latestFinish, (v) => patchSection('availability', { latestFinish: v }), { type: 'time' })}
              <Field label="Max hours per week" error={err('availability.maxHoursPerWeek')}>
                <input className={inputCls} type="number" min={0} max={80} disabled={!editable}
                  value={data.availability.maxHoursPerWeek ?? ''}
                  onChange={(e) => patchSection('availability', { maxHoursPerWeek: e.target.value === '' ? null : Number(e.target.value) })} />
              </Field>
            </div>
            <label className="flex items-center gap-2.5 text-sm font-semibold min-h-[44px]">
              <input type="checkbox" className="w-5 h-5" checked={data.availability.sleepovers} disabled={!editable}
                onChange={(e) => patchSection('availability', { sleepovers: e.target.checked })} />
              Available for sleepover shifts
            </label>
            <div>
              <Field label="Work areas / suburbs">
                <div className="flex flex-wrap gap-2 mb-2">
                  {data.preferences.areas.map((a) => (
                    <button key={a} type="button" disabled={!editable} className="pill pill-active"
                      onClick={() => patchSection('preferences', { areas: data.preferences.areas.filter((x) => x !== a) })}>
                      {a} ×
                    </button>
                  ))}
                  {data.preferences.areas.length === 0 && <span className="text-sm" style={muted}>No areas yet — add suburbs below.</span>}
                </div>
                <div className="flex gap-2">
                  <input className={inputCls} value={newArea} disabled={!editable} placeholder="e.g. Devonport"
                    onChange={(e) => setNewArea(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newArea.trim()) {
                        e.preventDefault()
                        patchSection('preferences', { areas: [...data.preferences.areas, newArea.trim()] })
                        setNewArea('')
                      }
                    }} />
                  <button type="button" className="btn-ghost shrink-0" disabled={!editable || !newArea.trim()}
                    onClick={() => { patchSection('preferences', { areas: [...data.preferences.areas, newArea.trim()] }); setNewArea('') }}>
                    <Plus size={16} /> Add
                  </button>
                </div>
              </Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Maximum travel (km)">
                <input className={inputCls} type="number" min={0} disabled={!editable}
                  value={data.preferences.maxTravelKm ?? ''}
                  onChange={(e) => patchSection('preferences', { maxTravelKm: e.target.value === '' ? null : Number(e.target.value) })} />
              </Field>
              <label className="flex items-center gap-2.5 text-sm font-semibold min-h-[44px] self-end">
                <input type="checkbox" className="w-5 h-5" checked={data.preferences.hasVehicle} disabled={!editable}
                  onChange={(e) => patchSection('preferences', { hasVehicle: e.target.checked })} />
                Has own vehicle for participant transport
              </label>
              {text('Transport notes', data.preferences.transportNotes, (v) => patchSection('preferences', { transportNotes: v }))}
              {text('Communication preference', data.preferences.communication, (v) => patchSection('preferences', { communication: v }), { placeholder: 'Text first, then call' })}
            </div>
            <Field label="Participant / shift preferences">
              <textarea className={inputCls} rows={3} disabled={!editable} value={data.preferences.participantPreferences}
                placeholder="Strengths, preferred support types, anything rostering should know"
                onChange={(e) => patchSection('preferences', { participantPreferences: e.target.value })} />
            </Field>
            <Field label="Availability notes">
              <textarea className={inputCls} rows={2} disabled={!editable} value={data.availability.notes}
                placeholder="e.g. No Sundays; school holidays limited"
                onChange={(e) => patchSection('availability', { notes: e.target.value })} />
            </Field>
          </div>
        )}

        {STEPS[step].id === 'skills' && (
          <div className="space-y-5">
            <Field label="Skills">
              {chipRow(SKILL_SUGGESTIONS, data.skills.skills, (v) =>
                patchSection('skills', { skills: toggleInList(data.skills.skills, v) }))}
              <div className="flex flex-wrap gap-2 mt-3">
                {data.skills.skills.filter((s) => !(SKILL_SUGGESTIONS as readonly string[]).includes(s)).map((s) => (
                  <button key={s} type="button" disabled={!editable} className="pill pill-active"
                    onClick={() => patchSection('skills', { skills: data.skills.skills.filter((x) => x !== s) })}>
                    {s} ×
                  </button>
                ))}
              </div>
              <div className="flex gap-2 mt-3">
                <input className={inputCls} value={newSkill} disabled={!editable} placeholder="Add another skill"
                  onChange={(e) => setNewSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newSkill.trim()) {
                      e.preventDefault()
                      patchSection('skills', { skills: [...data.skills.skills, newSkill.trim()] })
                      setNewSkill('')
                    }
                  }} />
                <button type="button" className="btn-ghost shrink-0" disabled={!editable || !newSkill.trim()}
                  onClick={() => { patchSection('skills', { skills: [...data.skills.skills, newSkill.trim()] }); setNewSkill('') }}>
                  <Plus size={16} /> Add
                </button>
              </div>
            </Field>
            <div>
              <div className="text-[13px] font-semibold mb-2" style={muted}>Languages</div>
              <div className="space-y-2">
                {data.skills.languages.map((l, i) => (
                  <div key={i} className="flex gap-2">
                    <input className={inputCls} value={l.language} disabled={!editable} placeholder="Language"
                      aria-label={`Language ${i + 1}`}
                      onChange={(e) => patchSection('skills', {
                        languages: data.skills.languages.map((x, j) => (j === i ? { ...x, language: e.target.value } : x)),
                      })} />
                    <select className={`${inputCls} !w-auto`} value={l.proficiency} disabled={!editable}
                      aria-label={`Proficiency for ${l.language || `language ${i + 1}`}`}
                      onChange={(e) => patchSection('skills', {
                        languages: data.skills.languages.map((x, j) =>
                          j === i ? { ...x, proficiency: e.target.value as typeof l.proficiency } : x),
                      })}>
                      <option value="">Proficiency</option>
                      <option value="basic">Basic</option>
                      <option value="conversational">Conversational</option>
                      <option value="fluent">Fluent</option>
                      <option value="native">Native</option>
                    </select>
                    {editable && (
                      <button type="button" className="btn-ghost !px-2.5 shrink-0" aria-label="Remove language"
                        onClick={() => patchSection('skills', { languages: data.skills.languages.filter((_, j) => j !== i) })}>
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {editable && (
                <button type="button" className="btn-ghost mt-2"
                  onClick={() => patchSection('skills', { languages: [...data.skills.languages, { language: '', proficiency: '' }] })}>
                  <Plus size={16} /> Add language
                </button>
              )}
            </div>
            <div className="grid sm:grid-cols-[180px_1fr] gap-4">
              <Field label="Years of experience">
                <input className={inputCls} type="number" min={0} max={60} disabled={!editable}
                  value={data.skills.experienceYears ?? ''}
                  onChange={(e) => patchSection('skills', { experienceYears: e.target.value === '' ? null : Number(e.target.value) })} />
              </Field>
              <Field label="Experience summary">
                <textarea className={inputCls} rows={3} disabled={!editable} value={data.skills.experienceSummary}
                  placeholder="Previous roles, sectors, participant groups supported"
                  onChange={(e) => patchSection('skills', { experienceSummary: e.target.value })} />
              </Field>
            </div>
          </div>
        )}

        {STEPS[step].id === 'emergency' && (
          <div className="space-y-6">
            <div>
              <h3 className="font-extrabold mb-3">Emergency contact</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {text('Name', data.emergencyContact.name, (v) => patchSection('emergencyContact', { name: v }), { errorKey: 'emergencyContact.name' })}
                {text('Relationship', data.emergencyContact.relationship, (v) => patchSection('emergencyContact', { relationship: v }), { placeholder: 'Partner, parent, friend…' })}
                {text('Phone', data.emergencyContact.phone, (v) => patchSection('emergencyContact', { phone: v }), { type: 'tel', errorKey: 'emergencyContact.phone', inputMode: 'tel' })}
                {text('Alternate phone', data.emergencyContact.alternatePhone, (v) => patchSection('emergencyContact', { alternatePhone: v }), { type: 'tel', inputMode: 'tel' })}
              </div>
            </div>

            {canSeeSensitive ? (
              <div className="rounded-2xl p-4" style={{ border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <Lock size={17} />
                  <h3 className="font-extrabold flex-1">Bank, tax &amp; superannuation</h3>
                  <Badge text={isAdmin ? 'Admin only' : 'Your details — masked'} tone="purple" />
                  {canEditSensitive && (
                    <button type="button" className="btn-ghost !py-1.5" onClick={() => setShowSensitive((s) => !s)}>
                      {showSensitive ? <EyeOff size={15} /> : <Eye size={15} />}
                      {showSensitive ? 'Hide' : 'Show'}
                    </button>
                  )}
                </div>
                <p className="text-sm mt-2" style={muted}>
                  Stored separately from the rest of the record, never included in exports or backups by default,
                  and never kept in this device&apos;s draft.
                  {isSelf && !isAdmin && ' To change these, contact your organisation admin.'}
                </p>
                <div className="grid sm:grid-cols-3 gap-3 mt-3 text-sm">
                  <div><div className="font-bold">Bank</div><div style={muted}>{masked.bank}</div></div>
                  <div><div className="font-bold">Tax</div><div style={muted}>{masked.tax}</div></div>
                  <div><div className="font-bold">Super</div><div style={muted}>{masked.superannuation}</div></div>
                </div>
                {canEditSensitive && (
                  <div className="grid sm:grid-cols-2 gap-4 mt-4">
                    {sensitiveField('Bank account name', data.sensitive.bank.accountName,
                      (v) => patch('sensitive', { ...data.sensitive, bank: { ...data.sensitive.bank, accountName: v } }))}
                    {sensitiveField('BSB', data.sensitive.bank.bsb,
                      (v) => patch('sensitive', { ...data.sensitive, bank: { ...data.sensitive.bank, bsb: v } }),
                      { errorKey: 'sensitive.bank.bsb', placeholder: 'XXX-XXX', inputMode: 'numeric' })}
                    {sensitiveField('Account number', data.sensitive.bank.accountNumber,
                      (v) => patch('sensitive', { ...data.sensitive, bank: { ...data.sensitive.bank, accountNumber: v } }),
                      { errorKey: 'sensitive.bank.accountNumber', inputMode: 'numeric' })}
                    {sensitiveField('Tax file number', data.sensitive.tax.tfn,
                      (v) => patch('sensitive', { ...data.sensitive, tax: { ...data.sensitive.tax, tfn: v } }),
                      { errorKey: 'sensitive.tax.tfn', inputMode: 'numeric' })}
                    <Field label="Claim tax-free threshold">
                      <select className={inputCls} value={data.sensitive.tax.taxFreeThreshold}
                        onChange={(e) => patch('sensitive', { ...data.sensitive, tax: { ...data.sensitive.tax, taxFreeThreshold: e.target.value as '' | 'yes' | 'no' } })}>
                        <option value="">Not declared</option><option value="yes">Yes</option><option value="no">No</option>
                      </select>
                    </Field>
                    <Field label="Study / training loan (HECS-HELP etc.)">
                      <select className={inputCls} value={data.sensitive.tax.studyLoan}
                        onChange={(e) => patch('sensitive', { ...data.sensitive, tax: { ...data.sensitive.tax, studyLoan: e.target.value as '' | 'yes' | 'no' } })}>
                        <option value="">Not declared</option><option value="yes">Yes</option><option value="no">No</option>
                      </select>
                    </Field>
                    {data.employment.employmentType === 'contractor' &&
                      sensitiveField('ABN (contractor)', data.sensitive.tax.abn,
                        (v) => patch('sensitive', { ...data.sensitive, tax: { ...data.sensitive.tax, abn: v } }),
                        { errorKey: 'sensitive.tax.abn', inputMode: 'numeric' })}
                    {sensitiveField('Super fund name', data.sensitive.superannuation.fundName,
                      (v) => patch('sensitive', { ...data.sensitive, superannuation: { ...data.sensitive.superannuation, fundName: v } }))}
                    {sensitiveField('Super member number', data.sensitive.superannuation.memberNumber,
                      (v) => patch('sensitive', { ...data.sensitive, superannuation: { ...data.sensitive.superannuation, memberNumber: v } }))}
                    {sensitiveField('Super USI', data.sensitive.superannuation.usi,
                      (v) => patch('sensitive', { ...data.sensitive, superannuation: { ...data.sensitive.superannuation, usi: v } }))}
                    <label className="flex items-center gap-2.5 text-sm font-semibold min-h-[44px]">
                      <input type="checkbox" className="w-5 h-5" checked={data.sensitive.superannuation.choiceFormReceived}
                        onChange={(e) => patch('sensitive', { ...data.sensitive, superannuation: { ...data.sensitive.superannuation, choiceFormReceived: e.target.checked } })} />
                      Super choice form received
                    </label>
                  </div>
                )}
                {err('sensitive.bank') && <p className="text-[13px] font-medium text-red-600 mt-2">{err('sensitive.bank')}</p>}
              </div>
            ) : (
              <div className="rounded-2xl p-4 text-sm flex gap-2.5" style={{ border: '1px solid var(--border)' }}>
                <ShieldCheck size={18} className="shrink-0" />
                <span>Bank, tax and superannuation details are <b>admin-only</b> and are not shown to coordinators.
                Completeness above excludes payroll for your role.</span>
              </div>
            )}
          </div>
        )}

        {STEPS[step].id === 'review' && (
          <div className="space-y-6">
            <div>
              <h3 className="font-extrabold mb-1">Onboarding status</h3>
              <p className="text-sm mb-3" style={muted}>
                Suggested from checklist and checks: <b>{onboardingStatusLabel(suggested)}</b>.
                {blocking.length > 0 && ' Approval is blocked while required checks are expired or missing.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {ONBOARDING_STATUSES.map((s) => {
                  const managerOnly = s.id === 'approved' || s.id === 'active'
                  const disabled = !editable || (managerOnly && !isManager) ||
                    (managerOnly && blocking.length > 0)
                  return (
                    <button key={s.id} type="button" disabled={disabled}
                      className={`pill ${data.status === s.id ? 'pill-active' : ''}`}
                      aria-pressed={data.status === s.id} title={s.hint}
                      onClick={() => patch('status', s.id as OnboardingStatus)}>
                      {s.label}
                    </button>
                  )
                })}
              </div>
              <p className="text-xs mt-2" style={muted}>
                {ONBOARDING_STATUSES.find((s) => s.id === data.status)?.hint}
              </p>
            </div>

            <div>
              <h3 className="font-extrabold mb-1">Checklist — {checklist.done}/{checklist.total} done ({checklist.percent}%)</h3>
              {checklist.requiredOutstanding.length > 0 && (
                <p className="text-sm mb-3" style={muted}>
                  Still required: {checklist.requiredOutstanding.map((i) => i.label).join('; ')}.
                </p>
              )}
              <div className="space-y-1.5">
                {data.checklist.map((item) => {
                  const canTick = editable && (item.owner === 'manager' ? isManager : isSelf || isManager)
                  return (
                    <label key={item.id}
                      className="flex items-center gap-3 rounded-xl px-3 py-2 min-h-[44px]"
                      style={{ border: '1px solid var(--border)', opacity: item.done ? 0.75 : 1 }}>
                      <input
                        type="checkbox" className="w-5 h-5 shrink-0" checked={item.done} disabled={!canTick}
                        onChange={(e) => patch('checklist', data.checklist.map((x) =>
                          x.id === item.id
                            ? { ...x, done: e.target.checked, doneAt: e.target.checked ? new Date().toISOString() : '' }
                            : x))}
                      />
                      <span className="flex-1 text-sm font-semibold" style={{ textDecoration: item.done ? 'line-through' : undefined }}>
                        {item.label}
                        {item.required && <span className="text-xs font-bold ml-2" style={{ color: '#b91c1c' }}>REQUIRED</span>}
                      </span>
                      <Badge text={item.owner === 'manager' ? 'Manager' : 'Worker'} tone={item.owner === 'manager' ? 'purple' : 'blue'} />
                      {item.done && <Check size={16} color="#15803d" />}
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-2xl p-4" style={{ border: '1px solid var(--border)' }}>
                <h3 className="font-extrabold mb-2">Completeness by section</h3>
                {score.sections.map((s) => (
                  <div key={s.id} className="flex justify-between gap-3 text-sm py-1">
                    <span>{s.label}</span>
                    <b>{s.percent}%</b>
                  </div>
                ))}
                {score.missing.length > 0 && (
                  <p className="text-sm mt-2" style={muted}>Missing: {score.missing.join(', ')}.</p>
                )}
              </div>
              <div className="rounded-2xl p-4" style={{ border: '1px solid var(--border)' }}>
                <h3 className="font-extrabold mb-2 flex items-center gap-2"><BadgeCheck size={17} /> Summary</h3>
                <div className="text-sm space-y-1">
                  <p><b>{workerFullName(data) || 'Unnamed worker'}</b> · {data.contact.email || 'no email'}</p>
                  <p style={muted}>{data.employment.jobTitle} · {EMPLOYMENT_TYPES.find((t) => t.id === data.employment.employmentType)?.label}
                    {data.employment.startDate ? ` · starts ${fmtAuDate(data.employment.startDate)}` : ''}</p>
                  <p style={muted}>Days: {data.availability.days.join(', ') || 'not set'} · Areas: {data.preferences.areas.join(', ') || 'not set'}</p>
                  <p style={muted}>Skills: {data.skills.skills.join(', ') || 'not set'}</p>
                  {alerts.map((a) => (
                    <p key={a.qualificationId} className="font-semibold" style={{ color: a.level === 'expired' || a.level === 'missing' ? '#b91c1c' : '#b45309' }}>
                      {a.message}
                    </p>
                  ))}
                </div>
              </div>
            </div>

            <Field label="Onboarding notes (never include bank/TFN details here)">
              <textarea className={inputCls} rows={3} disabled={!editable} value={data.notes}
                onChange={(e) => patch('notes', e.target.value)} />
            </Field>
          </div>
        )}
      </div>

      {/* Footer nav — sticky so it stays thumb-reachable on a phone */}
      <div
        className="flex flex-wrap gap-2 mt-6 pt-4 sticky bottom-0"
        style={{ borderTop: '1px solid var(--border)', background: 'var(--surface)' }}
      >
        <button type="button" className="btn-ghost" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
          <ArrowLeft size={16} /> Back
        </button>
        <span className="flex-1" />
        <button type="button" className="btn-ghost" onClick={onClose}>Close</button>
        {editable && step < STEPS.length - 1 && (
          <button type="button" className="btn-ghost" disabled={saving} onClick={save}>
            <Save size={16} /> Save &amp; close
          </button>
        )}
        {step < STEPS.length - 1 ? (
          <button type="button" className="btn-primary" onClick={goNext}>
            Next <ArrowRight size={16} />
          </button>
        ) : editable ? (
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            <Save size={16} /> {saving ? 'Saving…' : 'Save worker'}
          </button>
        ) : null}
      </div>
    </section>
  )
}
