// ForgeSync participant intake wizard — admin/coordinator only.
//
// The parent owns persistence and tenancy: it passes canEdit from the
// signed-in role (developer/org_admin/coordinator), existingParticipants
// for THIS organisation only, and an onSave that upserts
// participant_intakes (and, on status 'active', creates/updates the
// frontline-safe participants row via intakeToParticipantRow). This
// component never talks to Supabase itself. RLS on participant_intakes
// (migration 0019) is the real gate — canEdit here is defence in depth,
// and support workers must never be given canEdit=true for intake.
//
// Drafts autosave to localStorage keyed by orgId (+ intakeId) so an
// interrupted intake resumes on this device; the draft is cleared after a
// successful save. Parent should key this component by orgId+intakeId so
// switching organisation remounts it with the right draft.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  CheckCircle2, ChevronLeft, ChevronRight, Plus, Printer, ShieldAlert,
  Trash2, TriangleAlert, X,
} from 'lucide-react'
import {
  AU_STATES, FUNDING_TYPES, INTAKE_STEPS, INTAKE_STATUSES,
  INTAKE_STATUS_LABELS, INTAKE_SECTORS, LIVING_SITUATIONS,
  NDIS_BUDGET_CATEGORIES, SERVICE_OPTIONS, ageFromDateOfBirth, emptyIntake,
  findDuplicateParticipants, intakeCompleteness, intakeDraftKey,
  intakeErrors, intakeSummaryText, maskNdisNumber, normaliseIntake,
  parseIntakeDraft, serialiseIntakeDraft, validateIntake,
  validateIntakeStep,
  type ExistingParticipantLike, type IntakeData, type IntakeStatus,
  type IntakeStepId, type IntakeValidationIssue,
} from '../lib/participantIntake'

export interface ParticipantIntakeProps {
  /** Organisation the intake belongs to. Keys the device-local draft. */
  orgId: string
  /** Existing intake id when editing; omit for a new intake. */
  intakeId?: string
  initial?: Partial<IntakeData> | IntakeData
  /** This organisation's participants only — used for the duplicate check.
   *  Enrich with dateOfBirth/ndisNumber from participant_intakes.data if
   *  available; live participant rows alone only allow name matching. */
  existingParticipants: ExistingParticipantLike[]
  onSave: (data: IntakeData, status: IntakeStatus) => void | Promise<void>
  onClose: () => void
  /** True only for developer/org_admin/coordinator. False renders a
   *  read-only notice + summary, with no form and no save path. */
  canEdit: boolean
  organisationName?: string
}

type SectionKey = 'identity' | 'contacts' | 'address' | 'funding' | 'goals' | 'health' | 'communication' | 'consent'

const PRINT_CSS = `
.intake-print-area{display:none}
@media print{
  body.printing-participant-intake *:not(:has(.intake-print-area)):not(.intake-print-area):not(.intake-print-area *){display:none!important}
  body.printing-participant-intake .intake-root{position:static!important;overflow:visible!important;height:auto!important;background:#fff!important}
  body.printing-participant-intake .intake-screen{display:none!important}
  body.printing-participant-intake .intake-print-area{display:block!important;color:#000;background:#fff;padding:24px;font-family:system-ui,sans-serif}
  body.printing-participant-intake .intake-print-area pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.55 ui-monospace,monospace}
}
`

function Field({ label, hint, children, wide }: {
  label: string; hint?: string; children: ReactNode; wide?: boolean
}) {
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="block text-sm font-bold mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-xs mt-1" style={{ color: 'var(--muted)' }}>{hint}</span>}
    </label>
  )
}

export default function ParticipantIntake({
  orgId, intakeId, initial, existingParticipants, onSave, onClose,
  canEdit, organisationName,
}: ParticipantIntakeProps) {
  const draftKey = intakeDraftKey(orgId, intakeId)

  const [boot] = useState(() => {
    if (initial) {
      return { data: normaliseIntake(initial), step: 'identity' as IntakeStepId, resumed: false, savedAt: '' }
    }
    try {
      const draft = parseIntakeDraft(window.localStorage.getItem(draftKey))
      if (draft) return { data: draft.data, step: draft.step, resumed: true, savedAt: draft.savedAt }
    } catch { /* localStorage unavailable — start fresh */ }
    return { data: emptyIntake(), step: 'identity' as IntakeStepId, resumed: false, savedAt: '' }
  })

  const [data, setData] = useState<IntakeData>(boot.data)
  const [step, setStep] = useState<IntakeStepId>(boot.step)
  const [resumed, setResumed] = useState(boot.resumed)
  const [issues, setIssues] = useState<IntakeValidationIssue[]>([])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [savedMessage, setSavedMessage] = useState('')
  const [draftSavedAt, setDraftSavedAt] = useState('')
  const [duplicateAck, setDuplicateAck] = useState(false)
  const dirtyRef = useRef(false)

  const stepIndex = INTAKE_STEPS.findIndex((s) => s.id === step)
  const completeness = useMemo(() => intakeCompleteness(data), [data])
  const duplicates = useMemo(
    () => findDuplicateParticipants(data.identity, existingParticipants),
    [data.identity, existingParticipants],
  )
  const exactDuplicates = duplicates.filter((d) => d.strength === 'exact')
  const summary = useMemo(
    () => intakeSummaryText(data, { organisationName }),
    [data, organisationName],
  )
  const stepIssues = issues.filter((i) => i.step === step)

  // Autosave the device-local draft (only after a real edit, so merely
  // opening an existing intake never copies it onto the device).
  useEffect(() => {
    if (!canEdit || !dirtyRef.current) return
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(draftKey, serialiseIntakeDraft(data, step))
        setDraftSavedAt(new Date().toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }))
      } catch { /* storage full/blocked — the form still works */ }
    }, 600)
    return () => window.clearTimeout(timer)
  }, [data, step, draftKey, canEdit])

  // A changed identity invalidates any earlier duplicate acknowledgement.
  useEffect(() => { setDuplicateAck(false) }, [
    data.identity.fullName, data.identity.dateOfBirth, data.identity.ndisNumber,
  ])

  function update(next: IntakeData) {
    dirtyRef.current = true
    setSavedMessage('')
    setData(next)
  }
  function setField(section: SectionKey, field: string, value: unknown) {
    update({ ...data, [section]: { ...data[section], [field]: value } } as IntakeData)
  }
  function setTop(field: 'status' | 'statusReason' | 'assessmentDate' | 'assessorName' | 'desiredStartDate' | 'notes', value: string) {
    update({ ...data, [field]: value } as IntakeData)
  }

  function discardDraft() {
    try { window.localStorage.removeItem(draftKey) } catch { /* ignore */ }
    dirtyRef.current = false
    setResumed(false)
    setDraftSavedAt('')
    setIssues([])
    setStep('identity')
    setData(initial ? normaliseIntake(initial) : emptyIntake())
  }

  function goNext() {
    const found = validateIntakeStep(data, step, data.status)
    setIssues(found)
    if (found.some((i) => i.severity === 'error')) return
    const next = INTAKE_STEPS[stepIndex + 1]
    if (next) setStep(next.id)
  }
  function goBack() {
    const prev = INTAKE_STEPS[stepIndex - 1]
    if (prev) setStep(prev.id)
  }

  async function save(targetStatus: IntakeStatus) {
    if (!canEdit || saving) return
    const all = validateIntake(data, targetStatus)
    const errors = intakeErrors(data, targetStatus)
    setIssues(all)
    if (errors.length) {
      setStep(errors[0].step)
      setSaveError(`Fix ${errors.length} problem${errors.length === 1 ? '' : 's'} before saving as ${INTAKE_STATUS_LABELS[targetStatus]} — first: ${errors[0].message}`)
      return
    }
    if (exactDuplicates.length && !duplicateAck) {
      setSaveError('This looks like an existing participant (see the duplicate warning). Tick the acknowledgement to save anyway.')
      return
    }
    setSaveError('')
    setSaving(true)
    try {
      const payload: IntakeData = { ...data, status: targetStatus }
      await onSave(payload, targetStatus)
      dirtyRef.current = false
      try { window.localStorage.removeItem(draftKey) } catch { /* ignore */ }
      setDraftSavedAt('')
      setResumed(false)
      setData(payload)
      setSavedMessage(targetStatus === 'active'
        ? 'Saved as an active participant. The device draft has been cleared.'
        : `Intake saved as ${INTAKE_STATUS_LABELS[targetStatus]}. The device draft has been cleared.`)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Save failed. Your draft is still on this device.')
    } finally {
      setSaving(false)
    }
  }

  function printSummary() {
    document.body.classList.add('printing-participant-intake')
    const cleanup = () => {
      document.body.classList.remove('printing-participant-intake')
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    window.setTimeout(() => window.print(), 50)
  }

  const text = (
    section: SectionKey, field: string, label: string,
    opts: { type?: string; placeholder?: string; hint?: string; wide?: boolean; autoComplete?: string } = {},
  ) => (
    <Field label={label} hint={opts.hint} wide={opts.wide}>
      <input
        className="input min-h-11"
        type={opts.type ?? 'text'}
        placeholder={opts.placeholder}
        autoComplete={opts.autoComplete}
        value={String((data[section] as Record<string, unknown>)[field] ?? '')}
        onChange={(e) => setField(section, field, e.target.value)}
      />
    </Field>
  )

  const area = (section: SectionKey, field: string, label: string, hint?: string, rows = 3) => (
    <Field label={label} hint={hint} wide>
      <textarea
        className="input" rows={rows}
        value={String((data[section] as Record<string, unknown>)[field] ?? '')}
        onChange={(e) => setField(section, field, e.target.value)}
      />
    </Field>
  )

  const select = (
    section: SectionKey, field: string, label: string,
    options: { value: string; label: string }[], hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      <select
        className="input min-h-11"
        value={String((data[section] as Record<string, unknown>)[field] ?? '')}
        onChange={(e) => setField(section, field, e.target.value)}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  )

  const yesNoUnknown = (section: SectionKey, field: string, label: string) =>
    select(section, field, label, [
      { value: '', label: 'Not recorded' },
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
      { value: 'unknown', label: 'Unknown' },
    ])

  const grid = (children: ReactNode) => (
    <div className="grid sm:grid-cols-2 gap-4">{children}</div>
  )

  function renderStep() {
    if (step === 'identity') {
      const age = ageFromDateOfBirth(data.identity.dateOfBirth)
      return grid(<>
        {text('identity', 'fullName', 'Full name *', { placeholder: 'e.g. Jamie Carter', autoComplete: 'name' })}
        {text('identity', 'preferredName', 'Preferred name', { hint: 'Shown on participant cards instead of the full name.' })}
        {text('identity', 'pronouns', 'Pronouns', { placeholder: 'e.g. she/her, he/him, they/them' })}
        <Field label="Date of birth" hint={age !== null ? `Age ${age}. Stored in the intake record only — never on the participant card.` : 'Stored in the intake record only — never on the participant card.'}>
          <input className="input min-h-11" type="date" value={data.identity.dateOfBirth}
            onChange={(e) => setField('identity', 'dateOfBirth', e.target.value)} />
        </Field>
        <Field label="NDIS number" hint={data.identity.ndisNumber ? `Shown elsewhere as ${maskNdisNumber(data.identity.ndisNumber)}.` : '9 digits. Masked everywhere outside this form.'}>
          <input className="input min-h-11" inputMode="numeric" autoComplete="off"
            placeholder="430 000 000" value={data.identity.ndisNumber}
            onChange={(e) => setField('identity', 'ndisNumber', e.target.value)} />
        </Field>
        {select('identity', 'sector', 'Sector', INTAKE_SECTORS)}
        {text('identity', 'referralSource', 'Referral source', { placeholder: 'e.g. Support coordinator, family, self-referral' })}
        {select('identity', 'urgency', 'Urgency', [
          { value: '', label: 'Not recorded' }, { value: 'routine', label: 'Routine' },
          { value: 'soon', label: 'Soon' }, { value: 'urgent', label: 'Urgent' },
        ])}
        {text('identity', 'referrerName', 'Referrer name')}
        {text('identity', 'referrerOrganisation', 'Referrer organisation')}
        {text('identity', 'referrerContact', 'Referrer contact (phone/email)')}
        {text('identity', 'referralDate', 'Referral date', { type: 'date' })}
        {area('identity', 'referralReason', 'Referral reason', 'What support is being sought, and why now?')}
      </>)
    }

    if (step === 'contacts') {
      return grid(<>
        {text('contacts', 'phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}
        {text('contacts', 'email', 'Email', { type: 'email', autoComplete: 'email' })}
        {select('contacts', 'preferredContactMethod', 'Preferred contact method', [
          { value: '', label: 'Not recorded' }, { value: 'phone', label: 'Phone call' },
          { value: 'sms', label: 'SMS / text' }, { value: 'email', label: 'Email' },
          { value: 'via_guardian', label: 'Via guardian' }, { value: 'via_nominee', label: 'Via nominee' },
          { value: 'other', label: 'Other' },
        ])}
        <div className="sm:col-span-2 font-extrabold pt-2">Emergency contact</div>
        {text('contacts', 'emergencyContactName', 'Emergency contact name')}
        {text('contacts', 'emergencyContactRelationship', 'Relationship', { hint: 'Only the relationship (e.g. “Mother”) goes on the worker-visible record.' })}
        {text('contacts', 'emergencyContactPhone', 'Emergency contact phone', { type: 'tel' })}
        {text('contacts', 'secondEmergencyContactName', 'Second emergency contact name')}
        {text('contacts', 'secondEmergencyContactRelationship', 'Second contact relationship')}
        {text('contacts', 'secondEmergencyContactPhone', 'Second contact phone', { type: 'tel' })}
        <div className="sm:col-span-2 font-extrabold pt-2">Guardian (if applicable)</div>
        {text('contacts', 'guardianName', 'Guardian name')}
        {text('contacts', 'guardianRelationship', 'Guardian relationship')}
        {text('contacts', 'guardianPhone', 'Guardian phone', { type: 'tel' })}
        {text('contacts', 'guardianEmail', 'Guardian email', { type: 'email' })}
        {text('contacts', 'guardianshipOrderDetails', 'Guardianship order details', { wide: true, placeholder: 'e.g. VCAT order — accommodation & services decisions' })}
        {text('contacts', 'guardianshipOrderExpiry', 'Order expiry date', { type: 'date' })}
        <div className="sm:col-span-2 font-extrabold pt-2">Nominee / representative (if applicable)</div>
        {text('contacts', 'nomineeName', 'Nominee name')}
        {select('contacts', 'nomineeType', 'Nominee type', [
          { value: '', label: 'Not recorded' }, { value: 'plan_nominee', label: 'Plan nominee' },
          { value: 'correspondence_nominee', label: 'Correspondence nominee' },
          { value: 'child_representative', label: 'Child representative' },
          { value: 'other', label: 'Other representative' },
        ])}
        {text('contacts', 'nomineeRelationship', 'Nominee relationship')}
        {text('contacts', 'nomineePhone', 'Nominee phone', { type: 'tel' })}
        {text('contacts', 'nomineeEmail', 'Nominee email', { type: 'email' })}
        {area('contacts', 'decisionMakingNotes', 'Decision-making notes', 'Supported decision-making, who must be consulted, and anything workers must not decide alone.')}
      </>)
    }

    if (step === 'address') {
      return grid(<>
        {text('address', 'addressLine1', 'Street address', { wide: true, autoComplete: 'street-address' })}
        {text('address', 'addressLine2', 'Address line 2', { wide: true })}
        {text('address', 'suburb', 'Suburb')}
        <div className="grid grid-cols-2 gap-4">
          {select('address', 'state', 'State', AU_STATES.map((s) => ({ value: s, label: s })))}
          {text('address', 'postcode', 'Postcode')}
        </div>
        {text('address', 'postalAddress', 'Postal address (if different)', { wide: true })}
        {select('address', 'livingSituation', 'Living situation',
          [{ value: '', label: 'Not recorded' }, ...LIVING_SITUATIONS.map((s) => ({ value: s, label: s }))])}
        {text('address', 'livesWith', 'Lives with')}
        {text('address', 'housingType', 'Housing type', { placeholder: 'e.g. Private rental, SDA, family home' })}
        {yesNoUnknown('address', 'smokingInHome', 'Smoking in the home')}
        {area('address', 'accessInstructions', 'Access instructions', 'Keys, codes, parking, how to announce arrival. Codes stay in the intake record — share with rostered workers through the shift, not the card.')}
        {text('address', 'petsInHome', 'Pets in home', { wide: true })}
        {area('address', 'transportNeeds', 'Transport needs')}
        {area('address', 'serviceLocationNotes', 'Service location notes', 'Where support usually happens if not at home.')}
      </>)
    }

    if (step === 'funding') {
      const categoriesTotal = data.funding.budgetCategories.reduce((sum, b) => sum + (b.amount ?? 0), 0)
      return (
        <div className="space-y-5">
          {grid(<>
            {select('funding', 'fundingType', 'Funding type',
              [{ value: '', label: 'Not recorded' }, ...FUNDING_TYPES.map((s) => ({ value: s, label: s }))])}
            {select('funding', 'planManagementType', 'Plan management', [
              { value: '', label: 'Not recorded' }, { value: 'ndia_managed', label: 'NDIA managed' },
              { value: 'plan_managed', label: 'Plan managed' }, { value: 'self_managed', label: 'Self managed' },
              { value: 'combination', label: 'Combination' }, { value: 'not_applicable', label: 'Not applicable' },
            ])}
            {text('funding', 'planStartDate', 'Plan start date', { type: 'date' })}
            {text('funding', 'planEndDate', 'Plan end date', { type: 'date' })}
            {text('funding', 'planReviewDate', 'Plan review date', { type: 'date' })}
            <Field label="Plan budget total (AUD)">
              <input className="input min-h-11" type="number" min="0" step="1" inputMode="decimal"
                value={data.funding.planBudgetTotal ?? ''}
                onChange={(e) => setField('funding', 'planBudgetTotal',
                  e.target.value === '' ? null : Number(e.target.value))} />
            </Field>
            {text('funding', 'supportCoordinatorName', 'Support coordinator name')}
            {text('funding', 'supportCoordinatorContact', 'Support coordinator contact')}
            {text('funding', 'planManagerName', 'Plan manager name')}
            {text('funding', 'planManagerContact', 'Plan manager contact')}
            {text('funding', 'lacOrPlannerName', 'LAC / planner name')}
          </>)}
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <h3 className="font-extrabold">Budget categories</h3>
              {categoriesTotal > 0 && (
                <span className="text-sm" style={{ color: 'var(--muted)' }}>
                  Categories total {categoriesTotal.toLocaleString('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 })}
                </span>
              )}
              <span className="flex-1" />
              <button type="button" className="btn-ghost !py-2 min-h-11" onClick={() =>
                setField('funding', 'budgetCategories',
                  [...data.funding.budgetCategories, { category: '', amount: null, notes: '' }])}>
                <Plus size={16} /> Add category
              </button>
            </div>
            <datalist id="intake-budget-categories">
              {NDIS_BUDGET_CATEGORIES.map((c) => <option key={c} value={c} />)}
            </datalist>
            <div className="space-y-3">
              {data.funding.budgetCategories.map((b, i) => (
                <div key={i} className="card p-4 grid sm:grid-cols-[1fr_160px_auto] gap-3 items-end">
                  <Field label={`Category ${i + 1}`}>
                    <input className="input min-h-11" list="intake-budget-categories" value={b.category}
                      placeholder="Start typing an NDIS category…"
                      onChange={(e) => setField('funding', 'budgetCategories',
                        data.funding.budgetCategories.map((x, j) => j === i ? { ...x, category: e.target.value } : x))} />
                  </Field>
                  <Field label="Amount (AUD)">
                    <input className="input min-h-11" type="number" min="0" step="1" inputMode="decimal"
                      value={b.amount ?? ''}
                      onChange={(e) => setField('funding', 'budgetCategories',
                        data.funding.budgetCategories.map((x, j) => j === i
                          ? { ...x, amount: e.target.value === '' ? null : Number(e.target.value) } : x))} />
                  </Field>
                  <button type="button" className="btn-ghost !py-2 min-h-11" aria-label={`Remove budget category ${i + 1}`}
                    onClick={() => setField('funding', 'budgetCategories',
                      data.funding.budgetCategories.filter((_, j) => j !== i))}>
                    <Trash2 size={16} />
                  </button>
                  <div className="sm:col-span-3">
                    <input className="input min-h-11" placeholder="Notes (e.g. stated support, line items, restrictions)"
                      value={b.notes}
                      onChange={(e) => setField('funding', 'budgetCategories',
                        data.funding.budgetCategories.map((x, j) => j === i ? { ...x, notes: e.target.value } : x))} />
                  </div>
                </div>
              ))}
              {!data.funding.budgetCategories.length && (
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  No budget categories recorded yet. Add the plan’s categories so claiming and rostering can be checked against funding.
                </p>
              )}
            </div>
          </div>
          {grid(area('funding', 'fundingNotes', 'Funding notes'))}
        </div>
      )
    }

    if (step === 'goals') {
      return (
        <div className="space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <h3 className="font-extrabold">Participant goals</h3>
              <span className="flex-1" />
              <button type="button" className="btn-ghost !py-2 min-h-11" onClick={() =>
                setField('goals', 'goals', [...data.goals.goals,
                  { title: '', category: '', description: '', targetDate: '', priority: '' }])}>
                <Plus size={16} /> Add goal
              </button>
            </div>
            <div className="space-y-3">
              {data.goals.goals.map((g, i) => (
                <div key={i} className="card p-4 space-y-3">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <Field label={`Goal ${i + 1} title`}>
                      <input className="input min-h-11" value={g.title}
                        placeholder="In the person’s own words where possible"
                        onChange={(e) => setField('goals', 'goals',
                          data.goals.goals.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} />
                    </Field>
                    <Field label="Category">
                      <input className="input min-h-11" value={g.category}
                        placeholder="e.g. Daily living, Community, Health"
                        onChange={(e) => setField('goals', 'goals',
                          data.goals.goals.map((x, j) => j === i ? { ...x, category: e.target.value } : x))} />
                    </Field>
                    <Field label="Target date">
                      <input className="input min-h-11" type="date" value={g.targetDate}
                        onChange={(e) => setField('goals', 'goals',
                          data.goals.goals.map((x, j) => j === i ? { ...x, targetDate: e.target.value } : x))} />
                    </Field>
                    <Field label="Priority">
                      <select className="input min-h-11" value={g.priority}
                        onChange={(e) => setField('goals', 'goals',
                          data.goals.goals.map((x, j) => j === i
                            ? { ...x, priority: e.target.value as typeof g.priority } : x))}>
                        <option value="">Not recorded</option>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </Field>
                  </div>
                  <textarea className="input" rows={2} value={g.description}
                    placeholder="What success looks like, and how support helps"
                    onChange={(e) => setField('goals', 'goals',
                      data.goals.goals.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} />
                  <button type="button" className="btn-ghost !py-2 min-h-11"
                    onClick={() => setField('goals', 'goals', data.goals.goals.filter((_, j) => j !== i))}>
                    <Trash2 size={16} /> Remove goal
                  </button>
                </div>
              ))}
              {!data.goals.goals.length && (
                <p className="text-sm" style={{ color: 'var(--muted)' }}>No goals recorded yet.</p>
              )}
            </div>
          </div>
          <fieldset>
            <legend className="font-extrabold mb-2">Services requested</legend>
            <div className="grid sm:grid-cols-2 gap-2">
              {SERVICE_OPTIONS.map((service) => {
                const checked = data.goals.servicesRequested.includes(service)
                return (
                  <label key={service} className="flex items-center gap-3 rounded-xl border px-3 py-2.5 min-h-11 cursor-pointer"
                    style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
                    <input type="checkbox" className="w-5 h-5 shrink-0" checked={checked}
                      onChange={(e) => setField('goals', 'servicesRequested', e.target.checked
                        ? [...data.goals.servicesRequested, service]
                        : data.goals.servicesRequested.filter((s) => s !== service))} />
                    <span className="text-sm font-semibold">{service}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>
          {grid(<>
            {area('goals', 'servicesNotes', 'Services notes')}
            {text('goals', 'preferredDays', 'Preferred days', { placeholder: 'e.g. Mon, Wed, Fri' })}
            {text('goals', 'preferredTimes', 'Preferred times', { placeholder: 'e.g. Mornings, after school' })}
            {text('goals', 'frequency', 'Frequency / hours', { placeholder: 'e.g. 3 × 4-hour shifts weekly' })}
            <Field label="Desired start date">
              <input className="input min-h-11" type="date" value={data.desiredStartDate}
                onChange={(e) => setTop('desiredStartDate', e.target.value)} />
            </Field>
          </>)}
        </div>
      )
    }

    if (step === 'health') {
      return grid(<>
        {area('health', 'primaryDisability', 'Primary disability')}
        {area('health', 'healthConditions', 'Health conditions')}
        {area('health', 'allergies', 'Allergies *', 'Write “None known” if there are none. This summary is visible to assigned support workers.')}
        {area('health', 'medicationSummary', 'Medication summary', 'Names/doses/timing as charted. The medication chart itself is the authority — this is intake context.')}
        {select('health', 'medicationSupport', 'Medication support needed', [
          { value: '', label: 'Not recorded' }, { value: 'none', label: 'None — self-administers' },
          { value: 'prompt', label: 'Prompt / remind' }, { value: 'administer', label: 'Administer (authorised workers)' },
          { value: 'unknown', label: 'Unknown yet' },
        ])}
        {text('health', 'gpName', 'GP name')}
        {text('health', 'gpClinic', 'GP clinic')}
        {text('health', 'gpPhone', 'GP phone', { type: 'tel' })}
        {area('health', 'alliedHealth', 'Allied health / specialists')}
        {select('health', 'riskLevel', 'Overall risk level', [
          { value: 'low', label: 'Low risk' }, { value: 'medium', label: 'Medium risk' },
          { value: 'high', label: 'High risk' },
        ], 'Shown on the participant card.')}
        {yesNoUnknown('health', 'fallsRisk', 'Falls risk')}
        {yesNoUnknown('health', 'seizures', 'Seizures / epilepsy')}
        {area('health', 'riskSummary', 'Risk summary', 'Key risks and controls. Required in detail when risk is high.')}
        {area('health', 'behavioursOfConcern', 'Behaviours of concern')}
        {area('health', 'behaviourStrategies', 'Behaviour strategies', 'What works, early signs, de-escalation. Visible to assigned support workers — write it for them.')}
        {area('health', 'restrictivePractices', 'Restrictive practices', 'Authorised practices, behaviour support plan status, reporting duties.')}
        {area('health', 'mobilityAndManualHandling', 'Mobility & manual handling')}
        {area('health', 'continenceSupport', 'Continence support')}
        {area('health', 'nutritionAndSwallowing', 'Nutrition & swallowing', 'IDDSI level, mealtime plan, choking risks.')}
        {area('health', 'supportNeeds', 'Support needs summary *', 'The frontline summary assigned workers see: personal care, supervision level, routines that matter.')}
      </>)
    }

    if (step === 'communication') {
      return grid(<>
        {area('communication', 'communication', 'Communication needs', 'How the person communicates and understands. Visible to assigned support workers.')}
        {area('communication', 'communicationAids', 'Communication aids', 'AAC device, Auslan, visual schedules, hearing aids…')}
        {text('communication', 'language', 'Preferred language')}
        {yesNoUnknown('communication', 'interpreterRequired', 'Interpreter required')}
        {area('communication', 'culturalConsiderations', 'Cultural considerations', 'Culture, faith, Sorry Business, gender-of-worker cultural requirements, food practices.')}
        {area('communication', 'accessibilityNeeds', 'Accessibility needs', 'Mobility access, vision/hearing, cognitive accessibility, Easy Read.')}
        {area('communication', 'sensoryNeeds', 'Sensory needs')}
        {area('communication', 'interests', 'Interests')}
        {area('communication', 'likesAndDislikes', 'Likes & dislikes')}
        {area('communication', 'routines', 'Routines that matter')}
        {area('communication', 'goodDayLooksLike', 'A good day looks like…')}
        {area('communication', 'thingsToAvoid', 'Things to avoid / triggers')}
        {area('communication', 'workerPreferences', 'Worker preferences', 'Skills, experience, language, or other preferences the person has asked for.')}
      </>)
    }

    // consent
    return (
      <div className="space-y-5">
        {grid(<>
          {yesNoUnknown('consent', 'privacyConsent', 'Privacy consent *')}
          {yesNoUnknown('consent', 'serviceConsent', 'Consent to services *')}
          {yesNoUnknown('consent', 'informationSharingConsent', 'Information-sharing consent')}
          {select('consent', 'photoConsent', 'Photo consent', [
            { value: '', label: 'Not recorded — do not use photos' },
            { value: 'yes', label: 'Yes — photos may be taken/used as agreed' },
            { value: 'ask_each_time', label: 'Ask each time' },
            { value: 'no', label: 'No — no photos' },
          ], 'A profile photo is added from the participant record after conversion, only if consent allows.')}
          {yesNoUnknown('consent', 'mediaConsent', 'Media / social media consent')}
          {yesNoUnknown('consent', 'advanceCareDirective', 'Advance care directive in place')}
          {text('consent', 'consentGivenBy', 'Consent given by', { placeholder: 'Person, guardian or nominee name' })}
          {text('consent', 'consentDate', 'Consent date', { type: 'date' })}
          {area('consent', 'consentNotes', 'Consent notes', 'Limits, conditions, withdrawal process explained, Easy Read provided…')}
        </>)}
        <div>
          <h3 className="font-extrabold mb-1">Documents checklist</h3>
          <p className="text-sm mb-3" style={{ color: 'var(--muted)' }}>
            Tick what has actually been received and filed — not what has been promised.
          </p>
          <div className="space-y-2">
            {data.documents.map((doc, i) => (
              <div key={doc.key} className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl border px-3 py-2.5"
                style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
                <label className="flex items-center gap-3 min-h-11 flex-1 cursor-pointer">
                  <input type="checkbox" className="w-5 h-5 shrink-0" checked={doc.received}
                    onChange={(e) => update({
                      ...data,
                      documents: data.documents.map((d, j) => j === i ? { ...d, received: e.target.checked } : d),
                    })} />
                  <span className="text-sm font-semibold">{doc.label}</span>
                </label>
                <input className="input min-h-11 sm:max-w-[260px]" placeholder="Notes / expiry"
                  value={doc.notes} aria-label={`Notes for ${doc.label}`}
                  onChange={(e) => update({
                    ...data,
                    documents: data.documents.map((d, j) => j === i ? { ...d, notes: e.target.value } : d),
                  })} />
              </div>
            ))}
          </div>
          <button type="button" className="btn-ghost !py-2 min-h-11 mt-3" onClick={() => {
            const label = window.prompt('Document name to add to the checklist:')
            if (label?.trim()) {
              update({
                ...data,
                documents: [...data.documents,
                  { key: `custom-${Date.now()}`, label: label.trim(), received: false, notes: '' }],
              })
            }
          }}>
            <Plus size={16} /> Add document
          </button>
        </div>
        {grid(<>
          <Field label="Assessment date">
            <input className="input min-h-11" type="date" value={data.assessmentDate}
              onChange={(e) => setTop('assessmentDate', e.target.value)} />
          </Field>
          <Field label="Assessor name">
            <input className="input min-h-11" value={data.assessorName}
              onChange={(e) => setTop('assessorName', e.target.value)} />
          </Field>
          <Field label="Status reason" hint="Why waitlisted/declined, or the assessment decision note." wide>
            <textarea className="input" rows={2} value={data.statusReason}
              onChange={(e) => setTop('statusReason', e.target.value)} />
          </Field>
          {area('consent', 'nextSteps', 'Next steps')}
          <Field label="General notes" hint="Goes on the participant record on conversion — keep phone, address and NDIS numbers out." wide>
            <textarea className="input" rows={3} value={data.notes}
              onChange={(e) => setTop('notes', e.target.value)} />
          </Field>
        </>)}
        {data.status !== 'active' && (
          <div className="rounded-2xl border p-4" style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
            <div className="font-extrabold">Convert enquiry to participant</div>
            <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
              Conversion saves this intake as <b>Active participant</b> and creates the
              frontline-safe participant record (preferred name, risk, support needs,
              communication, allergies, behaviour strategies). Date of birth, NDIS
              number, contacts, funding and health detail stay in this manager-only
              intake record.
            </p>
            <button type="button" className="btn-primary min-h-11 mt-3" disabled={saving}
              onClick={() => void save('active')}>
              <CheckCircle2 size={17} /> {saving ? 'Saving…' : 'Convert to active participant'}
            </button>
          </div>
        )}
      </div>
    )
  }

  const printArea = (
    <section className="intake-print-area" aria-hidden="true">
      <pre>{summary}</pre>
    </section>
  )

  if (!canEdit) {
    return (
      <div className="intake-root fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true"
        aria-label="Participant intake (read only)" style={{ background: 'var(--bg)' }}>
        <style>{PRINT_CSS}</style>
        <div className="intake-screen max-w-3xl mx-auto px-4 py-6 pb-16">
          <div className="card card-top p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <ShieldAlert size={26} className="shrink-0 mt-0.5" color="#b45309" />
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-black">Participant intake is admin/coordinator only</h2>
                <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>
                  Intake records hold date of birth, NDIS number, contacts, funding and
                  health detail, so only Org Admins and coordinators can create or edit
                  them. Support workers see the frontline summary on their assigned
                  participants instead. Ask your coordinator if this intake needs changes.
                </p>
              </div>
              <button type="button" className="btn-ghost !p-2.5 min-h-11" onClick={onClose} aria-label="Close intake">
                <X size={18} />
              </button>
            </div>
            <div className="flex flex-wrap gap-2 mt-5">
              <button type="button" className="btn-ghost min-h-11" onClick={printSummary}>
                <Printer size={16} /> Print summary
              </button>
              <button type="button" className="btn-primary min-h-11" onClick={onClose}>Close</button>
            </div>
            <pre className="mt-5 whitespace-pre-wrap break-words text-[13px] leading-relaxed rounded-2xl border p-4 overflow-x-auto"
              style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>{summary}</pre>
          </div>
        </div>
        {printArea}
      </div>
    )
  }

  return (
    <div className="intake-root fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true"
      aria-label="Participant intake" style={{ background: 'var(--bg)' }}>
      <style>{PRINT_CSS}</style>
      <div className="intake-screen max-w-4xl mx-auto px-3 sm:px-4 pb-40">
        <header className="sticky top-0 z-10 -mx-3 sm:-mx-4 px-3 sm:px-4 pt-4 pb-3"
          style={{ background: 'var(--bg)' }}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px]">
              <div className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: 'var(--muted)' }}>
                Participant intake{organisationName ? ` · ${organisationName}` : ''}
              </div>
              <h2 className="text-xl sm:text-2xl font-black leading-tight">
                {data.identity.preferredName.trim() || data.identity.fullName.trim() || 'New participant intake'}
              </h2>
            </div>
            <label className="block">
              <span className="sr-only">Intake status</span>
              <select className="input min-h-11 !w-auto font-bold" value={data.status}
                onChange={(e) => setTop('status', e.target.value)}>
                {INTAKE_STATUSES.map((s) => (
                  <option key={s} value={s}>{INTAKE_STATUS_LABELS[s]}</option>
                ))}
              </select>
            </label>
            <button type="button" className="btn-ghost !p-2.5 min-h-11" onClick={onClose} aria-label="Close intake">
              <X size={18} />
            </button>
          </div>

          <div className="mt-3" aria-label={`Intake ${completeness.percent}% complete`}>
            <div className="flex justify-between text-xs font-bold mb-1">
              <span>Completeness</span>
              <span>{completeness.percent}% · {completeness.completed}/{completeness.total} key fields</span>
            </div>
            <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}>
              <div className="h-full rounded-full transition-all"
                style={{ width: `${completeness.percent}%`, background: 'linear-gradient(90deg,var(--primary),#0891b2)' }} />
            </div>
          </div>

          <nav className="flex gap-2 mt-3 overflow-x-auto pb-1 no-scrollbar" aria-label="Intake steps">
            {INTAKE_STEPS.map((s, i) => (
              <button key={s.id} type="button" onClick={() => setStep(s.id)}
                aria-current={s.id === step ? 'step' : undefined}
                className={`pill min-h-11 shrink-0 ${s.id === step ? 'pill-active' : ''}`}>
                {i + 1}. {s.label}
              </button>
            ))}
          </nav>
        </header>

        {resumed && (
          <div className="rounded-2xl border p-4 mb-4 flex flex-wrap items-center gap-3"
            style={{ borderColor: '#f59e0b', background: 'var(--surface)' }} role="status">
            <TriangleAlert size={20} color="#b45309" className="shrink-0" />
            <p className="text-sm flex-1 min-w-[220px]">
              <b>Draft resumed from this device</b>
              {boot.savedAt ? ` (saved ${new Date(boot.savedAt).toLocaleString('en-AU')})` : ''}.
              It has not been saved to {organisationName ?? 'the organisation'} yet.
            </p>
            <button type="button" className="btn-ghost !py-2 min-h-11" onClick={discardDraft}>
              Discard draft
            </button>
          </div>
        )}

        {duplicates.length > 0 && (
          <div className="rounded-2xl border p-4 mb-4"
            style={{
              borderColor: exactDuplicates.length ? '#ef4444' : '#f59e0b',
              background: 'var(--surface)',
            }} role="alert">
            <div className="flex items-start gap-3">
              <TriangleAlert size={20} className="shrink-0 mt-0.5"
                color={exactDuplicates.length ? '#b91c1c' : '#b45309'} />
              <div className="flex-1 min-w-0">
                <div className="font-extrabold">
                  {exactDuplicates.length
                    ? 'Possible duplicate — this person may already be a participant'
                    : 'A participant with this name already exists'}
                </div>
                <ul className="text-sm mt-1.5 space-y-1" style={{ color: 'var(--muted)' }}>
                  {duplicates.map((d) => (
                    <li key={d.participant.id}>
                      <b style={{ color: 'var(--text)' }}>
                        {d.participant.display_name ?? d.participant.fullName ?? d.participant.name ?? 'Existing participant'}
                      </b>
                      {d.participant.status ? ` (${d.participant.status})` : ''} — matched on{' '}
                      {d.reasons.map((r) => r === 'name_and_dob' ? 'name + date of birth'
                        : r === 'ndis_number' ? 'NDIS number' : 'name only').join(', ')}.
                    </li>
                  ))}
                </ul>
                {exactDuplicates.length > 0 && (
                  <label className="flex items-start gap-3 mt-3 min-h-11 cursor-pointer">
                    <input type="checkbox" className="w-5 h-5 mt-0.5 shrink-0" checked={duplicateAck}
                      onChange={(e) => setDuplicateAck(e.target.checked)} />
                    <span className="text-sm font-semibold">
                      I have checked the existing record and this is a different person,
                      or a deliberate new intake for the same person.
                    </span>
                  </label>
                )}
              </div>
            </div>
          </div>
        )}

        {saveError && (
          <div className="rounded-2xl border p-4 mb-4 text-sm font-semibold" role="alert"
            style={{ borderColor: '#ef4444', background: 'var(--surface)', color: '#b91c1c' }}>
            {saveError}
          </div>
        )}
        {savedMessage && (
          <div className="rounded-2xl border p-4 mb-4 text-sm font-semibold flex items-center gap-2" role="status"
            style={{ borderColor: '#22c55e', background: 'var(--surface)' }}>
            <CheckCircle2 size={18} color="#15803d" /> {savedMessage}
          </div>
        )}

        <main className="card card-top p-4 sm:p-6">
          <div className="mb-5">
            <div className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
              Step {stepIndex + 1} of {INTAKE_STEPS.length}
            </div>
            <h3 className="text-lg font-black mt-0.5">{INTAKE_STEPS[stepIndex].label}</h3>
            <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
              {INTAKE_STEPS[stepIndex].description}
            </p>
          </div>

          {stepIssues.length > 0 && (
            <div className="rounded-2xl border p-4 mb-5" role="alert"
              style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
              <ul className="space-y-1.5 text-sm">
                {stepIssues.map((issue, i) => (
                  <li key={`${issue.field}-${i}`} className="flex gap-2">
                    <TriangleAlert size={16} className="shrink-0 mt-0.5"
                      color={issue.severity === 'error' ? '#b91c1c' : '#b45309'} />
                    <span>
                      <b>{issue.severity === 'error' ? 'Fix: ' : 'Check: '}</b>{issue.message}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {renderStep()}

          {completeness.missing.length > 0 && step === 'consent' && (
            <p className="text-sm mt-5" style={{ color: 'var(--muted)' }}>
              Still to collect: {completeness.missing.join('; ')}.
            </p>
          )}
        </main>

        <p className="text-xs mt-4 px-1" style={{ color: 'var(--muted)' }}>
          {draftSavedAt
            ? `Draft autosaved on this device at ${draftSavedAt}. It clears after a successful save — do not leave intake drafts on shared devices.`
            : 'Edits autosave as a draft on this device only, keyed to this organisation, until you save.'}
        </p>

        <footer className="fixed bottom-0 left-0 right-0 z-10 border-t"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <div className="max-w-4xl mx-auto px-3 sm:px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex flex-wrap gap-2">
            <button type="button" className="btn-ghost min-h-11" onClick={goBack} disabled={stepIndex === 0}>
              <ChevronLeft size={17} /> Back
            </button>
            <button type="button" className="btn-ghost min-h-11" onClick={printSummary}>
              <Printer size={16} /> <span className="hidden sm:inline">Print summary</span><span className="sm:hidden">Print</span>
            </button>
            <span className="flex-1" />
            <button type="button" className="btn-ghost min-h-11" disabled={saving}
              onClick={() => void save(data.status)}>
              {saving ? 'Saving…' : `Save ${INTAKE_STATUS_LABELS[data.status].toLowerCase()}`}
            </button>
            {stepIndex < INTAKE_STEPS.length - 1 ? (
              <button type="button" className="btn-primary min-h-11" onClick={goNext}>
                Next <ChevronRight size={17} />
              </button>
            ) : data.status !== 'active' ? (
              <button type="button" className="btn-primary min-h-11" disabled={saving}
                onClick={() => void save('active')}>
                <CheckCircle2 size={17} /> Convert to active
              </button>
            ) : (
              <button type="button" className="btn-primary min-h-11" disabled={saving}
                onClick={() => void save('active')}>
                <CheckCircle2 size={17} /> {saving ? 'Saving…' : 'Save active participant'}
              </button>
            )}
          </div>
        </footer>
      </div>
      {printArea}
    </div>
  )
}
