/**
 * ExpansionPanel — elite-depth expansion mounted under every bespoke screen.
 *
 * Self-contained on purpose: no lib/pageExpansion (parallel workstream).
 * State (workflow stage + stage notes, checklist ticks, handover notes,
 * attachment metadata, activity log) persists in localStorage keyed by
 * organisation + page + demo/live, so it never mixes tenants or demo data
 * with live data. It is a local working aid, NOT a synced care record —
 * the panel says so plainly. Attachment entries are metadata only; no file
 * content is read, stored or uploaded.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, CheckCheck, ChevronRight, Download, FileText, Gauge, Keyboard,
  Lightbulb, Link2, ListChecks, Notebook, Paperclip, Pin, Plus, Printer,
  RotateCcw, ShieldCheck, Sparkles, Trash2, Workflow,
} from 'lucide-react'
import { PAGES } from '../pages/registry'
import { supportWorkerCanOpen } from '../lib/supportAccess'
import { Checklist, EmptyState, InfoCard, ProgressBar, ProgressRing } from './widgets'

export interface ExpansionDef {
  id: string
  label: string
  group?: string
  kind?: string
  dataset?: string
  features?: string[]
  blurb?: string
  roles?: string[]
  bespoke?: string
}

interface Note { id: string; text: string; at: string; author: string; pinned: boolean }
interface AttachmentMeta { id: string; name: string; kind: string; sizeKb: number | null; at: string }
interface ActivityEntry { id: string; at: string; text: string }
interface PanelState {
  stage: number
  stageNotes: Record<string, string>
  checked: string[]
  notes: Note[]
  attachments: AttachmentMeta[]
  activity: ActivityEntry[]
}

const EMPTY: PanelState = { stage: 0, stageNotes: {}, checked: [], notes: [], attachments: [], activity: [] }
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const fmtAt = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
const escHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

/* Workflow stages tailored by dataset first, then group. */
const DATASET_STAGES: Record<string, string[]> = {
  shifts: ['Draft roster', 'Published', 'Cover check', 'Shift delivered', 'Notes written', 'Approved'],
  clocks: ['Scheduled', 'Clocked in', 'On shift', 'Clocked out', 'Variance checked', 'Approved'],
  incidents: ['Logged', 'Triaged', 'Under review', 'Actions assigned', 'Actions closed', 'Reviewed & closed'],
  participants: ['Referral', 'Intake', 'Plan in place', 'Supports running', 'Review due', 'Plan reviewed'],
  workers: ['Applied', 'Checks complete', 'Inducted', 'Rostered', 'Supervision', 'Appraisal due'],
  funding: ['Budget set', 'Supports delivered', 'Claimed', 'Reconciled', 'Forecast checked', 'Plan review'],
  invoices: ['Draft', 'Validated', 'Submitted', 'Paid / rejected', 'Reconciled', 'Archived'],
  training: ['Assigned', 'Enrolled', 'In progress', 'Completed', 'Certificate filed', 'Refresher set'],
  credentials: ['Evidence requested', 'Uploaded', 'Verified', 'Current', 'Renewal due', 'Renewed'],
  documents: ['Draft', 'In review', 'Approved', 'Published', 'Acknowledged', 'Review due'],
  policies: ['Draft', 'Consultation', 'Approved', 'Published', 'Staff acknowledged', 'Review due'],
  medications: ['Chart checked', 'Round prepared', 'Administered', 'Effect recorded', 'Stock checked', 'Reorder placed'],
  tasks: ['Backlog', 'Assigned', 'In progress', 'Waiting', 'Done', 'Verified'],
  messages: ['Draft', 'Sent', 'Delivered', 'Read', 'Replied', 'Filed'],
  organisations: ['Requested', 'Approved', 'Set up', 'Team invited', 'Live', 'Reviewed'],
  audit: ['Event recorded', 'Flagged', 'Investigated', 'Explained', 'Actioned', 'Closed'],
  properties: ['Logged', 'Triaged', 'Quoted', 'Approved', 'Completed', 'Verified'],
  fleet: ['Booked', 'Checked out', 'In use', 'Returned', 'Fuel / km logged', 'Serviced'],
  goals: ['Goal set', 'Baseline', 'Strategies running', 'Progress evidence', 'Reviewed', 'Achieved / reset'],
  risks: ['Identified', 'Assessed', 'Controls in place', 'Monitored', 'Reviewed', 'Closed / accepted'],
  notifications: ['Triggered', 'Sent', 'Seen', 'Actioned', 'Snoozed / cleared', 'Audited'],
  activity: ['Event', 'Noticed', 'Triaged', 'Actioned', 'Followed up', 'Closed'],
  announcements: ['Draft', 'Approved', 'Published', 'Read receipts', 'Reminders sent', 'Archived'],
  leave: ['Requested', 'Cover checked', 'Decided', 'Roster updated', 'Taken', 'Returned'],
  agreements: ['Draft', 'Sent', 'Signed', 'Active', 'Variation / review', 'Renewed'],
  invites: ['Invited', 'Accepted', 'Role assigned', 'Inducted', 'First shift', 'Confirmed'],
}
const GROUP_STAGES: Record<string, string[]> = {
  Dashboards: ['Check today', 'Spot exceptions', 'Assign owners', 'Act', 'Verify', 'Hand over'],
  Today: ['Plan the day', 'Confirm shifts', 'Deliver supports', 'Write notes', 'Flag issues', 'Hand over'],
  People: ['Intake', 'Assess', 'Plan', 'Support', 'Review', 'Improve'],
  Operations: ['Plan', 'Schedule', 'Confirm cover', 'Deliver', 'Record', 'Review'],
  'Safety & Compliance': ['Identify', 'Assess risk', 'Control', 'Monitor', 'Report', 'Review'],
  Money: ['Budget', 'Deliver', 'Claim / invoice', 'Reconcile', 'Forecast', 'Review'],
  Training: ['Assign', 'Enrol', 'Complete', 'Verify', 'File evidence', 'Refresh'],
  Hubs: ['Configure', 'Pilot', 'Roll out', 'Monitor', 'Optimise', 'Review'],
  AI: ['Ask', 'Draft', 'Human review', 'Approve', 'File', 'Audit'],
  'Comms & Documents': ['Draft', 'Review', 'Approve', 'Share', 'Acknowledge', 'Archive'],
  Admin: ['Configure', 'Invite', 'Assign roles', 'Verify access', 'Audit', 'Review'],
  Developer: ['Build', 'Test', 'Stage', 'Release', 'Monitor', 'Iterate'],
  System: ['Detect', 'Triage', 'Act', 'Verify', 'Record', 'Review'],
}
const stagesFor = (def: ExpansionDef): string[] =>
  (def.dataset && DATASET_STAGES[def.dataset]) || GROUP_STAGES[def.group ?? ''] ||
  ['Not started', 'In progress', 'Waiting', 'Review', 'Done', 'Archived']

/* Checklist categories derived from feature wording. */
function categorise(feature: string): string {
  const f = feature.toLowerCase()
  if (/incident|risk|safety|credential|screening|compliance|audit|restrictive|emergency|duress|medication|allergy|behaviour|reportable/.test(f)) return 'Safety & compliance'
  if (/invoice|funding|claim|pay|price|budget|billing|stripe|cost|revenue|margin|expense|kilometre|km\b/.test(f)) return 'Money'
  if (/shift|roster|clock|leave|swap|cover|availability|schedule|calendar|sleepover|fatigue/.test(f)) return 'Scheduling'
  if (/document|evidence|certificate|policy|report|export|file|record|form|template|letter|print|pdf|csv/.test(f)) return 'Documents & evidence'
  if (/\bai\b|agent|draft|summar|predict|forecast|insight|optimis|suggest/.test(f)) return 'AI & automation'
  if (/message|notif|alert|announce|broadcast|email|sms|remind|chat|portal|family/.test(f)) return 'Communication'
  if (/participant|worker|staff|team|goal|plan|support|training|induction|onboard|supervision/.test(f)) return 'People'
  return 'General'
}

const GROUP_INSIGHTS: Record<string, string[]> = {
  Dashboards: [
    'Start with exceptions, not averages: unfilled shifts, overdue actions and high-severity items first.',
    'Compare today against the same weekday last fortnight before reacting to a single spike.',
    'Assign an owner to every red item before leaving this screen — unowned alerts age fastest.',
    'Check credential and plan-review expiries weekly; both become roster problems if left late.',
  ],
  Today: [
    'Confirm cover for the next 72 hours before approving swaps or leave.',
    'Notes written the same day are shorter, more accurate and rarely returned for edit.',
    'Flag a late clock-in early so payroll variance is explained, not discovered.',
    'Hand over one clear next action per participant, not a wall of text.',
  ],
  People: [
    'Keep the “about me” and communication profile current — cover workers rely on it first.',
    'Link progress notes to goals so plan-review evidence collects itself.',
    'Review restrictive practices and behaviour plans together, never in isolation.',
    'Check funding runway before promising extra supports.',
  ],
  Operations: [
    'Run award, fatigue and credential checks before publishing, not after complaints.',
    'A roster copied from last fortnight still needs leave, expiry and preference checks.',
    'Broadcast cover requests to eligible workers only — irrelevant alerts get muted.',
    'Log vehicle kilometres at return; reconstructed logs fail claim audits.',
  ],
  'Safety & Compliance': [
    'Reportable-incident clocks start at awareness — triage severity the same shift.',
    'Close the loop: every incident needs a corrective action with an owner and date.',
    'Evidence linked to the standard beats evidence buried in a shared drive.',
    'Debrief workers after serious incidents; it is both care and compliance.',
  ],
  Money: [
    'Validate price-guide caps and duplicates before submitting claims, not after rejection.',
    'Watch funding burn rate monthly so run-out warnings arrive with time to act.',
    'Reconcile claimed vs delivered hours — variance is either lost revenue or audit risk.',
    'Keep plan-managed, agency-managed and self-managed views separate when reporting.',
  ],
  Training: [
    'Block solo shifts until mandatory induction items are verified, not just ticked.',
    'Chase refreshers at 90/30/7 days so expiries never surprise the roster.',
    'File certificates straight to the credential register — one source of truth.',
    'Track no-shows; repeated misses usually mean rostering, not motivation, problems.',
  ],
  Hubs: [
    'Pilot hub changes with one team before rolling out organisation-wide.',
    'Sector language matters: rename terms to what your staff already say.',
    'Turn off modules you do not use — a shorter menu gets used more.',
    'Review hub defaults after the first month of real use.',
  ],
  AI: [
    'AI drafts, humans approve — never file an AI output unread.',
    'Ground prompts in the record; vague questions get vague, risky answers.',
    'Label AI-assisted documents so auditors can see the human decision.',
    'Check names, dates and numbers in every AI summary against the source.',
  ],
  'Comms & Documents': [
    'Read receipts turn “I never saw it” into a solvable follow-up list.',
    'Version documents instead of overwriting — audits ask what changed, when.',
    'File attachments to the participant record at send time, not later.',
    'Plain-English summaries get read; policy-length messages get skimmed.',
  ],
  Admin: [
    'Review admin and dormant accounts quarterly; stale access is silent risk.',
    'Assign the minimum role that does the job, then widen only on evidence.',
    'Preview the app as each role after permission changes.',
    'Keep an export of your data on your own storage — your records are yours.',
  ],
  Developer: [
    'Ship behind a flag, watch errors, then widen — never big-bang a tenant change.',
    'Audit logs should answer who, what and when without a database query.',
    'Test with a support-worker account; admin views hide permission bugs.',
    'Rotate keys on schedule and immediately after any suspected exposure.',
  ],
  System: [
    'Verify backups by restoring, not by trusting a green tick.',
    'Accessibility settings are per-person — check them with the person, not for them.',
    'Keep an eye on sync queues in low-coverage areas before shifts start.',
    'Record consent changes with date and author, every time.',
  ],
}

function loadState(key: string): PanelState {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return EMPTY
    const p = JSON.parse(raw) as Partial<PanelState>
    return {
      stage: typeof p.stage === 'number' ? p.stage : 0,
      stageNotes: p.stageNotes && typeof p.stageNotes === 'object' ? p.stageNotes : {},
      checked: Array.isArray(p.checked) ? p.checked.filter((x) => typeof x === 'string') : [],
      notes: Array.isArray(p.notes) ? p.notes : [],
      attachments: Array.isArray(p.attachments) ? p.attachments : [],
      activity: Array.isArray(p.activity) ? p.activity : [],
    }
  } catch { return EMPTY }
}

export function ExpansionPanel({ def, orgId, orgName, demo, role, readOnly, onNavigate, toast }: {
  def: ExpansionDef
  orgId?: string
  orgName?: string
  demo: boolean
  role?: string
  readOnly?: boolean
  onNavigate: (id: string) => void
  toast: (kind: 'success' | 'error', text: string) => void
}) {
  const storageKey = `fs-expansion-v1:${orgId || 'no-org'}:${demo ? 'demo' : 'live'}:${def.id}`
  const [state, setState] = useState<PanelState>(() => loadState(storageKey))
  const [noteDraft, setNoteDraft] = useState('')
  const [noteError, setNoteError] = useState('')
  const [stageNoteDraft, setStageNoteDraft] = useState('')
  const [attachName, setAttachName] = useState('')
  const [attachKind, setAttachKind] = useState('Document')
  const [attachError, setAttachError] = useState('')
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const firstKey = useRef(storageKey)

  // Reload when org/page/mode changes (App also keys by page, belt and braces).
  useEffect(() => {
    if (firstKey.current !== storageKey) {
      firstKey.current = storageKey
      setState(loadState(storageKey))
      setNoteDraft(''); setNoteError(''); setAttachName(''); setAttachError('')
    }
  }, [storageKey])
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(state)) } catch { /* storage full/blocked — panel stays usable in-session */ }
  }, [storageKey, state])
  useEffect(() => { setStageNoteDraft(state.stageNotes[String(state.stage)] ?? '') }, [state.stage]) // eslint-disable-line react-hooks/exhaustive-deps

  const stages = useMemo(() => stagesFor(def), [def])
  const features = useMemo(() => (def.features?.length ? def.features : [def.blurb ?? `Use ${def.label} for your organisation.`]), [def])
  const checkedSet = useMemo(() => new Set(state.checked), [state.checked])
  const doneCount = features.filter((_, i) => checkedSet.has(`f${i}`)).length
  const checklistPct = features.length ? (doneCount / features.length) * 100 : 0
  const stagePct = stages.length > 1 ? (Math.min(state.stage, stages.length - 1) / (stages.length - 1)) * 100 : 100
  const readiness = Math.round(checklistPct * 0.6 + stagePct * 0.25 + (state.notes.length > 0 ? 15 : 0))

  const categories = useMemo(() => {
    const map = new Map<string, { id: string; label: string; done: boolean }[]>()
    features.forEach((f, i) => {
      const cat = categorise(f)
      const item = { id: `f${i}`, label: f, done: checkedSet.has(`f${i}`) }
      map.set(cat, [...(map.get(cat) ?? []), item])
    })
    return [...map.entries()]
  }, [features, checkedSet])

  // Mirror the app menu exactly, or related cards become dead ends (the
  // router bounces roles off pages outside their menu): support workers
  // only get allowlisted pages, participant/family are default-deny.
  const related = useMemo(() => PAGES.filter((p) => {
    if (p.id === def.id || p.group !== def.group) return false
    if (role === 'support_worker')
      return (supportWorkerCanOpen(p.id) || (!!p.bespoke && supportWorkerCanOpen(p.bespoke))) &&
        (!p.roles || p.roles.includes(role))
    if (role === 'participant' || role === 'family')
      return !!p.roles?.includes(role) ||
        ['Home', 'FamilyDashboard', 'NotificationsCenter', 'AccessibilityCentre'].includes(p.id)
    return !role || !p.roles || p.roles.includes(role)
  }).slice(0, 8), [def.id, def.group, role])
  // Billing/Pricing bespoke keys are lowercase ('billing'/'pricing') but
  // the router cases are 'Billing'/'Pricing' — navigating by bespoke key
  // silently lands on the dashboard, so send the registry id for those.
  const relatedTarget = (p: (typeof PAGES)[number]) =>
    p.bespoke && !['billing', 'pricing'].includes(p.bespoke) ? p.bespoke : p.id

  const insights = useMemo(() => {
    const base = [...(GROUP_INSIGHTS[def.group ?? ''] ?? GROUP_INSIGHTS.System)]
    const nextUnchecked = features.find((_, i) => !checkedSet.has(`f${i}`))
    const dynamic = [
      nextUnchecked
        ? `Next capability to verify in ${def.label}: “${nextUnchecked}” — tick it in the checklist only once your team is actually using it (ticking does not switch anything on).`
        : `Every listed ${def.label} capability is ticked — spot-check one with a frontline worker to confirm it works in practice.`,
      `Workflow is at “${stages[Math.min(state.stage, stages.length - 1)]}” (${Math.min(state.stage + 1, stages.length)} of ${stages.length}). ${state.stage >= stages.length - 1 ? 'Reset the tracker to start the next cycle.' : `Advance it when “${stages[Math.min(state.stage + 1, stages.length - 1)]}” is genuinely underway, and leave a stage note.`}`,
      state.notes.length
        ? `${state.notes.length} handover note${state.notes.length === 1 ? '' : 's'} saved locally — pin the one the next shift must read first.`
        : 'No handover note yet. One short note (“what changed, what is next, who owns it”) prevents most follow-up calls.',
      demo
        ? 'You are in demo mode: explore freely — panel state is stored separately from live data and labelled DEMO DATA.'
        : 'Panel state is stored on this device for this organisation only. For the official record, use the module itself above.',
    ]
    return [...dynamic, ...base].slice(0, 8)
  }, [def.group, def.label, features, checkedSet, stages, state.stage, state.notes.length, demo])

  const log = (s: PanelState, text: string): PanelState => ({
    ...s, activity: [{ id: uid(), at: new Date().toISOString(), text }, ...s.activity].slice(0, 50),
  })
  const guard = (): boolean => {
    if (readOnly) { toast('error', 'Read-only preview — expansion panel changes are blocked. Exit preview to act as yourself.'); return false }
    return true
  }

  const toggleFeature = (id: string, done: boolean) => {
    if (!guard()) return
    setState((s) => log({ ...s, checked: done ? [...new Set([...s.checked, id])] : s.checked.filter((x) => x !== id) },
      `${done ? 'Ticked' : 'Unticked'} checklist item ${Number(id.slice(1)) + 1}`))
  }
  const bulkChecklist = (all: boolean) => {
    if (!guard()) return
    setState((s) => log({ ...s, checked: all ? features.map((_, i) => `f${i}`) : [] },
      all ? 'Ticked all checklist items' : 'Reset checklist'))
    toast('success', all ? 'All checklist items ticked.' : 'Checklist reset.')
  }
  const advanceStage = () => {
    if (!guard()) return
    if (state.stage >= stages.length - 1) { toast('error', 'Already at the final stage — reset the tracker to start a new cycle.'); return }
    const next = state.stage + 1
    setState((s) => log({ ...s, stage: next }, `Workflow advanced to “${stages[next]}”`))
    toast('success', `Workflow advanced to “${stages[next]}”.`)
  }
  const resetStage = () => {
    if (!guard()) return
    setState((s) => log({ ...s, stage: 0 }, 'Workflow tracker reset'))
    toast('success', 'Workflow tracker reset to the first stage.')
  }
  const saveStageNote = () => {
    if (!guard()) return
    const text = stageNoteDraft.trim()
    if (text.length > 300) { toast('error', 'Stage note is too long — keep it under 300 characters.'); return }
    setState((s) => log({ ...s, stageNotes: { ...s.stageNotes, [String(s.stage)]: text } },
      `Stage note saved for “${stages[Math.min(s.stage, stages.length - 1)]}”`))
    toast('success', 'Stage note saved on this device.')
  }
  const addNote = () => {
    if (!guard()) return
    const text = noteDraft.trim()
    if (text.length < 3) { setNoteError('Write at least 3 characters — what changed, what is next, who owns it.'); return }
    if (text.length > 500) { setNoteError('Keep handover notes under 500 characters; link the full record instead.'); return }
    setNoteError('')
    const note: Note = { id: uid(), text, at: new Date().toISOString(), author: role ? role.replace(/_/g, ' ') : 'you', pinned: false }
    setState((s) => log({ ...s, notes: [note, ...s.notes] }, 'Handover note added'))
    setNoteDraft('')
    toast('success', 'Handover note saved on this device.')
  }
  const togglePin = (id: string) => {
    if (!guard()) return
    setState((s) => log({ ...s, notes: s.notes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)) }, 'Handover note pin toggled'))
  }
  const deleteNote = (id: string) => {
    if (!guard()) return
    setState((s) => log({ ...s, notes: s.notes.filter((n) => n.id !== id) }, 'Handover note deleted'))
    toast('success', 'Note deleted.')
  }
  const addAttachmentMeta = (name: string, kind: string, sizeKb: number | null) => {
    const entry: AttachmentMeta = { id: uid(), name, kind, sizeKb, at: new Date().toISOString() }
    setState((s) => log({ ...s, attachments: [entry, ...s.attachments] }, `Attachment metadata added: ${name}`))
  }
  const addAttachment = () => {
    if (!guard()) return
    const name = attachName.trim()
    if (name.length < 3) { setAttachError('Give the attachment a recognisable name (at least 3 characters).'); return }
    if (name.length > 120) { setAttachError('Attachment name is too long — keep it under 120 characters.'); return }
    setAttachError('')
    addAttachmentMeta(name, attachKind, null)
    setAttachName('')
    toast('success', 'Attachment metadata saved. No file was uploaded — store the file in Photos & Documents.')
  }
  const onPickFiles = (files: FileList | null) => {
    if (!guard() || !files?.length) return
    Array.from(files).slice(0, 10).forEach((f) =>
      addAttachmentMeta(f.name, f.type || 'File', Math.max(1, Math.round(f.size / 1024))))
    toast('success', 'File metadata recorded locally. File contents were not read or uploaded.')
  }
  const deleteAttachment = (id: string) => {
    if (!guard()) return
    setState((s) => log({ ...s, attachments: s.attachments.filter((a) => a.id !== id) }, 'Attachment metadata removed'))
  }

  const summaryRows = (): (string | number)[][] => [
    ['Module', def.label], ['Page id', def.id], ['Group', def.group ?? ''], ['Kind', def.kind ?? ''],
    ['Dataset', def.dataset ?? ''], ['Organisation', orgName ?? orgId ?? ''], ['Mode', demo ? 'DEMO DATA' : 'Live'],
    ['Readiness score', `${readiness}%`], ['Checklist', `${doneCount}/${features.length}`],
    ['Workflow stage', `${stages[Math.min(state.stage, stages.length - 1)]} (${Math.min(state.stage + 1, stages.length)}/${stages.length})`],
    [], ['Checklist item', 'Category', 'Done'],
    ...features.map((f, i) => [f, categorise(f), checkedSet.has(`f${i}`) ? 'Yes' : 'No']),
    [], ['Stage', 'Note'],
    ...stages.map((s, i) => [s, state.stageNotes[String(i)] ?? '']),
    [], ['Handover note', 'Author role', 'Pinned', 'Saved'],
    ...state.notes.map((n) => [n.text, n.author, n.pinned ? 'Yes' : 'No', n.at]),
    [], ['Attachment (metadata only)', 'Kind', 'Size KB', 'Recorded'],
    ...state.attachments.map((a) => [a.name, a.kind, a.sizeKb ?? '', a.at]),
    [], ['Activity', 'When'],
    ...state.activity.map((a) => [a.text, a.at]),
  ]

  const exportCsv = () => {
    const csv = summaryRows().map((r) => r.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `forgesync-${def.id}-summary${demo ? '-DEMO' : ''}.csv`
    a.click()
    URL.revokeObjectURL(url)
    if (!readOnly) setState((s) => log(s, 'Module summary exported as CSV'))
    toast('success', `${def.label} summary exported as CSV${demo ? ' (DEMO DATA)' : ''}.`)
  }

  const printSummary = () => {
    const w = window.open('', '_blank', 'noopener,width=900,height=700')
    if (!w) { toast('error', 'Print window was blocked — allow pop-ups for ForgeSync, or export the CSV instead.'); return }
    const rows = summaryRows().map((r) => r.length
      ? `<tr>${r.map((c) => `<td>${escHtml(String(c))}</td>`).join('')}</tr>` : '<tr><td colspan="4">&nbsp;</td></tr>').join('')
    w.document.write(`<!doctype html><html><head><title>${escHtml(def.label)} summary${demo ? ' (DEMO DATA)' : ''}</title>
      <style>body{font-family:system-ui,sans-serif;margin:32px;color:#0f172a}table{border-collapse:collapse;width:100%}
      td{border-bottom:1px solid #e2e8f0;padding:6px 8px;vertical-align:top;font-size:13px}h1{font-size:20px}
      .muted{color:#64748b;font-size:12px}</style></head><body>
      <h1>${escHtml(def.label)} — module summary${demo ? ' (DEMO DATA)' : ''}</h1>
      <p class="muted">${escHtml(orgName ?? '')} · Printed ${new Date().toLocaleString('en-AU')} · Local panel state, not the official record.</p>
      <table>${rows}</table><script>window.print()</script></body></html>`)
    w.document.close()
    if (!readOnly) setState((s) => log(s, 'Printable summary opened'))
  }

  const sortedNotes = [...state.notes].sort((a, b) =>
    Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at))
  const btn = 'inline-flex min-h-[44px] items-center justify-center gap-2'
  const chip = 'badge'

  return (
    <section aria-label={`${def.label} expansion panel`} className="mt-5 space-y-5"
      onKeyDown={(e) => {
        if (e.altKey && e.key.toLowerCase() === 'e') { e.preventDefault(); exportCsv() }
        if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); noteRef.current?.focus() }
      }}>
      {/* Header + readiness */}
      <div className="card card-top p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold break-words">{def.label} — command panel</h2>
              {demo && <span className={chip} style={{ background: '#fef3c7', color: '#92400e' }}>DEMO DATA</span>}
              {readOnly && <span className={chip} style={{ background: '#fee2e2', color: '#991b1b' }}>Read-only preview</span>}
            </div>
            <p className="mt-1 text-sm break-words" style={{ color: 'var(--muted)' }}>
              {def.blurb ?? 'Workflow, checklist, handover and insights for this module.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
              {[def.group, def.kind, def.dataset ? `Data: ${def.dataset}` : null, orgName, role ? `Role: ${role.replace(/_/g, ' ')}` : null]
                .filter(Boolean).map((t) => (
                  <span key={String(t)} className={chip} style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--muted)' }}>{t}</span>
                ))}
            </div>
            <p className="mt-3 text-[13px]" style={{ color: 'var(--muted)' }}>
              {readOnly
                ? 'Read-only preview: you can look, export and print, but changes are blocked until you exit preview.'
                : 'Saved on this device for this organisation and module only — a working aid, not the official record. Use the module above for records others must see.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={`btn-primary ${btn}`} onClick={exportCsv} title="Alt+E">
                <Download size={17} /> Export summary CSV
              </button>
              <button type="button" className={`btn-ghost ${btn}`} onClick={printSummary}>
                <Printer size={17} /> Print summary
              </button>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]" style={{ color: 'var(--muted)' }}>
              <Keyboard size={14} aria-hidden /> Shortcuts (when this panel is focused): <span><kbd>Alt</kbd>+<kbd>E</kbd> export</span>
              <span><kbd>Alt</kbd>+<kbd>N</kbd> new handover note</span>
              <span><kbd>Tab</kbd> move</span><span><kbd>Enter</kbd> activate</span>
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-center gap-1">
            <ProgressRing value={readiness} size={112} label="Panel readiness" tone={readiness >= 75 ? 'green' : readiness >= 40 ? 'blue' : 'amber'} />
            <div className="text-center text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
              Checklist {doneCount}/{features.length} · Stage {Math.min(state.stage + 1, stages.length)}/{stages.length}
              <br />{state.notes.length} note{state.notes.length === 1 ? '' : 's'} · {state.attachments.length} attachment{state.attachments.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Workflow tracker */}
        <InfoCard title="Workflow tracker" icon={Workflow}
          action={<span className={chip} style={{ background: '#dbeafe', color: '#1d4ed8' }}>{stages[Math.min(state.stage, stages.length - 1)]}</span>}>
          <ProgressBar value={stagePct} tone="cyan" label="Cycle progress" showLabel />
          <ol className="mt-4 space-y-2">
            {stages.map((stage, i) => {
              const mapped = features.map((_, fi) => fi).filter((fi) => fi % stages.length === i)
              const mappedDone = mapped.filter((fi) => checkedSet.has(`f${fi}`)).length
              const status = i < state.stage ? 'Done' : i === state.stage ? 'Current' : 'Upcoming'
              return (
                <li key={stage} className="flex min-h-[44px] flex-wrap items-center gap-3 rounded-2xl px-3 py-2"
                  style={{
                    background: i === state.stage ? 'var(--surface-2)' : 'transparent',
                    border: `1px solid ${i === state.stage ? 'var(--border)' : 'transparent'}`,
                  }}>
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold"
                    style={i < state.stage
                      ? { background: '#16a34a', color: '#fff' }
                      : i === state.stage ? { background: '#2563eb', color: '#fff' }
                        : { background: 'var(--surface-2)', color: 'var(--muted)', border: '1px solid var(--border)' }}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block truncate text-sm font-bold" title={stage}>{stage}</span>
                    {state.stageNotes[String(i)] && (
                      <span className="block break-words text-[13px]" style={{ color: 'var(--muted)' }}>{state.stageNotes[String(i)]}</span>
                    )}
                  </span>
                  <span className="text-[12px] font-semibold tabular-nums" style={{ color: 'var(--muted)' }}>
                    {mapped.length ? `${mappedDone}/${mapped.length} capabilities` : status}
                  </span>
                  <span className={chip} style={status === 'Done'
                    ? { background: '#dcfce7', color: '#15803d' }
                    : status === 'Current' ? { background: '#dbeafe', color: '#1d4ed8' }
                      : { background: 'var(--surface-2)', color: 'var(--muted)', border: '1px solid var(--border)' }}>{status}</span>
                </li>
              )
            })}
          </ol>
          <label className="mt-4 block text-sm font-bold" htmlFor={`stage-note-${def.id}`}>
            Note for “{stages[Math.min(state.stage, stages.length - 1)]}”
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input id={`stage-note-${def.id}`} className="input min-h-[44px] min-w-0 flex-1 basis-56" value={stageNoteDraft}
              disabled={readOnly} maxLength={300} placeholder="e.g. Waiting on coordinator approval"
              onChange={(e) => setStageNoteDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') saveStageNote() }} />
            <button type="button" className={`btn-ghost ${btn}`} disabled={readOnly} onClick={saveStageNote}
              title={readOnly ? 'Read-only preview — exit preview to save notes' : undefined}>Save stage note</button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={`btn-primary ${btn}`} disabled={readOnly || state.stage >= stages.length - 1} onClick={advanceStage}
              title={readOnly ? 'Read-only preview — exit preview to advance the tracker'
                : state.stage >= stages.length - 1 ? 'Already at the final stage — reset the tracker to start a new cycle' : undefined}>
              Advance stage <ChevronRight size={17} />
            </button>
            <button type="button" className={`btn-ghost ${btn}`} disabled={readOnly} onClick={resetStage}>
              <RotateCcw size={16} /> Reset tracker
            </button>
          </div>
        </InfoCard>

        {/* Categorised checklist */}
        <InfoCard title="Module checklist" icon={ListChecks}
          action={<span className={chip} style={{ background: '#dcfce7', color: '#15803d' }}>{doneCount}/{features.length} in use</span>}>
          <ProgressBar value={checklistPct} tone="green" label="Capabilities your team uses" showLabel />
          <p className="mt-2 text-[13px]" style={{ color: 'var(--muted)' }}>
            Tick what your team actually uses — ticking records adoption on this device, it does not
            switch a feature on. Anything without a live record source is roadmap/preview.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={`btn-ghost ${btn}`} disabled={readOnly} onClick={() => bulkChecklist(true)}>
              <CheckCheck size={16} /> Tick all
            </button>
            <button type="button" className={`btn-ghost ${btn}`} disabled={readOnly} onClick={() => bulkChecklist(false)}>
              <RotateCcw size={16} /> Reset checklist
            </button>
          </div>
          <div className="[&_label]:min-h-[44px]">
            {categories.map(([cat, items]) => (
              <div key={cat} className="mt-4">
                <h3 className="text-[12px] font-extrabold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
                  {cat} · {items.filter((i) => i.done).length}/{items.length}
                </h3>
                <Checklist items={items} onToggle={readOnly ? undefined : toggleFeature} />
              </div>
            ))}
          </div>
          {readOnly && <p className="mt-2 text-[13px] font-semibold" style={{ color: 'var(--muted)' }}>Read-only preview — checklist cannot be changed.</p>}
        </InfoCard>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Handover log */}
        <InfoCard title="Quick note / handover log" icon={Notebook}
          action={<span className={chip} style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--muted)' }}>{state.notes.length} saved</span>}>
          <label className="block text-sm font-bold" htmlFor={`handover-${def.id}`}>Add a handover note</label>
          <textarea id={`handover-${def.id}`} ref={noteRef} className="input mt-2 min-h-[88px]" value={noteDraft}
            disabled={readOnly} maxLength={500} aria-invalid={!!noteError}
            placeholder="What changed, what is next, who owns it… (Alt+N jumps here)"
            onChange={(e) => setNoteDraft(e.target.value)} />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[12px]" style={{ color: 'var(--muted)' }}>
            <span>{noteError || 'Stored on this device only — use the module record for anything the team must see.'}</span>
            <span className="tabular-nums">{noteDraft.trim().length}/500</span>
          </div>
          <button type="button" className={`btn-primary ${btn} mt-3`} disabled={readOnly} onClick={addNote}
            title={readOnly ? 'Read-only preview — exit preview to add notes' : undefined}>
            <Plus size={17} /> Add note
          </button>
          <div className="mt-4 space-y-3">
            {sortedNotes.length === 0
              ? <EmptyState icon={Notebook} title="No handover notes yet" sub="Add the first note so the next person picking up this module knows exactly where things stand."
                  cta={readOnly ? undefined : { label: 'Write a handover note', onClick: () => noteRef.current?.focus() }} />
              : sortedNotes.map((n) => (
                <article key={n.id} className="rounded-2xl p-4" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <p className="break-words text-sm font-medium">{n.text}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]" style={{ color: 'var(--muted)' }}>
                    <span className="capitalize">{n.author}</span><span aria-hidden>·</span><span>{fmtAt(n.at)}</span>
                    {n.pinned && <span className={chip} style={{ background: '#fef3c7', color: '#92400e' }}><Pin size={11} /> Pinned</span>}
                    <span className="ml-auto flex gap-1">
                      <button type="button" aria-label={n.pinned ? 'Unpin note' : 'Pin note'} title={n.pinned ? 'Unpin' : 'Pin'}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
                        disabled={readOnly} onClick={() => togglePin(n.id)}><Pin size={16} /></button>
                      <button type="button" aria-label="Delete note" title="Delete note"
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
                        disabled={readOnly} onClick={() => deleteNote(n.id)}><Trash2 size={16} /></button>
                    </span>
                  </div>
                </article>
              ))}
          </div>
        </InfoCard>

        {/* Attachments metadata + activity */}
        <div className="space-y-5">
          <InfoCard title="Attachments (metadata only)" icon={Paperclip}>
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              Record what belongs with this module. No file content is read, stored or uploaded here —
              keep the actual file in Photos &amp; Documents.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input className="input min-h-[44px] min-w-0 flex-1 basis-52" value={attachName} disabled={readOnly}
                maxLength={120} aria-invalid={!!attachError} aria-label="Attachment name"
                placeholder="e.g. Signed service agreement — J. Citizen"
                onChange={(e) => setAttachName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') addAttachment() }} />
              <select className="input min-h-[44px] w-auto" value={attachKind} disabled={readOnly}
                aria-label="Attachment kind" onChange={(e) => setAttachKind(e.target.value)}>
                {['Document', 'Photo', 'Form', 'Certificate', 'Report', 'Other'].map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
              <button type="button" className={`btn-ghost ${btn}`} disabled={readOnly} onClick={addAttachment}>
                <Plus size={16} /> Record
              </button>
              <label className={`btn-ghost ${btn} ${readOnly ? 'pointer-events-none opacity-50' : 'cursor-pointer'}`}>
                <FileText size={16} /> Pick files (metadata)
                <input type="file" multiple className="sr-only" disabled={readOnly}
                  onChange={(e) => { onPickFiles(e.target.files); e.target.value = '' }} />
              </label>
            </div>
            {attachError && <p className="mt-2 text-[13px] font-semibold" style={{ color: '#b91c1c' }}>{attachError}</p>}
            <ul className="mt-3 space-y-2">
              {state.attachments.length === 0
                ? <li className="text-sm" style={{ color: 'var(--muted)' }}>
                    Nothing recorded yet — name the document above and tap Record, or pick files to record
                    their details. Keep the actual file in Photos &amp; Documents.</li>
                : state.attachments.map((a) => (
                  <li key={a.id} className="flex min-h-[44px] flex-wrap items-center gap-2 rounded-2xl px-3 py-2"
                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                    <FileText size={16} aria-hidden />
                    <span className="min-w-0 flex-1 basis-44 break-words text-sm font-semibold">{a.name}</span>
                    <span className="text-[12px]" style={{ color: 'var(--muted)' }}>
                      {a.kind}{a.sizeKb ? ` · ${a.sizeKb} KB` : ''} · {fmtAt(a.at)}
                    </span>
                    <button type="button" aria-label={`Remove ${a.name}`} title="Remove metadata"
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
                      disabled={readOnly} onClick={() => deleteAttachment(a.id)}><Trash2 size={15} /></button>
                  </li>
                ))}
            </ul>
          </InfoCard>

          <InfoCard title="Panel activity" icon={Activity}>
            {state.activity.length === 0
              ? <p className="text-sm" style={{ color: 'var(--muted)' }}>Actions in this panel (stage moves, ticks, notes, exports) will be logged here on this device.</p>
              : (
                <ul className="space-y-2">
                  {state.activity.slice(0, 8).map((a) => (
                    <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
                      <span className="min-w-0 flex-1 basis-52 break-words font-medium">{a.text}</span>
                      <span className="text-[12px] tabular-nums" style={{ color: 'var(--muted)' }}>{fmtAt(a.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
          </InfoCard>
        </div>
      </div>

      {/* Insights */}
      <InfoCard title={`Insights & next steps for ${def.label}`} icon={Lightbulb}
        action={<span className={chip} style={{ background: '#ede9fe', color: '#6d28d9' }}><Sparkles size={11} /> {insights.length} tailored</span>}>
        <ul className="grid gap-3 md:grid-cols-2">
          {insights.map((text, i) => (
            <li key={i} className="flex gap-3 rounded-2xl p-4" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold"
                style={{ background: '#ede9fe', color: '#6d28d9' }}>{i + 1}</span>
              <span className="min-w-0 break-words text-sm font-medium">{text}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex items-center gap-2 text-[13px]" style={{ color: 'var(--muted)' }}>
          <ShieldCheck size={15} aria-hidden />
          Suggestions are generated on this device from this module’s group, features and your panel progress — no data leaves the browser.
        </p>
      </InfoCard>

      {/* Related modules */}
      <InfoCard title="Related modules" icon={Link2}
        action={<span className={chip} style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--muted)' }}>{def.group ?? 'Same group'}</span>}>
        {related.length === 0
          ? <EmptyState icon={Gauge} title="No related modules for your role"
              sub="Other modules in this group are outside your role, so they are not shown here. Head back to your home dashboard for your next step."
              cta={{ label: 'Go to my dashboard', onClick: () => onNavigate('dashboard') }} />
          : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((p) => {
                const Icon = p.icon
                return (
                  <button key={p.id} type="button" onClick={() => onNavigate(relatedTarget(p))}
                    className="min-h-[44px] rounded-2xl p-4 text-left transition hover:border-blue-300"
                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' }}>
                    <span className="flex items-center gap-2">
                      <Icon size={18} color="#2563eb" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-sm font-extrabold" title={p.label}>{p.label}</span>
                      <ChevronRight size={15} aria-hidden style={{ color: 'var(--muted)' }} />
                    </span>
                    <span className="mt-1.5 line-clamp-2 block text-[13px] leading-snug" style={{ color: 'var(--muted)' }}>{p.blurb}</span>
                    <span className="mt-2 block text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
                      {p.bespoke ? 'Bespoke screen' : 'Module'} · {p.kind}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
      </InfoCard>
    </section>
  )
}
