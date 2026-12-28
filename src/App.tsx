import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  LayoutDashboard, CalendarClock, Bell, MessageSquare, Users, UserRound, BadgeCheck,
  CalendarRange, Clock3, ListTodo, FolderOpen, Palmtree, TriangleAlert, ShieldAlert,
  FileText, ScrollText, Wallet, FileSignature, Receipt, Banknote, Sparkles, Building2,
  Settings, KeyRound, Palette, Activity, Search, Sun, Moon, Menu, X, Plus, ChevronLeft,
  ChevronRight, LogOut, Flame, HeartHandshake, GraduationCap, Landmark, Brain, Baby,
  ShieldCheck, CheckCircle2, Send, UserPlus, Copy, Link2, Timer, Play, Square,
  Trash2, Mail, ChevronDown, Megaphone, ArrowRight, Eye, EyeOff, Star, Pill, ClipboardList,
  DatabaseBackup, UserCheck, Code2, Blocks, Gem, type LucideIcon,
} from 'lucide-react'
import { supabase, isMockMode } from './lib/supabase'
import { isPlatformOwnerEmail } from './lib/platformOwner'
import {
  organisations as mockOrgs, audit as mockAudit,
  notifications as mockNotifications, invitations as mockInvitations,
  shiftClocks as mockShiftClocks,
} from './data/mock'
import {
  demoParticipants as ecoParticipants, demoWorkers as ecoWorkers, demoShifts as ecoShifts,
  demoIncidents as ecoIncidents, demoCredentials, demoAnnouncements, demoActivity,
  demoTasks, demoGoals, demoRisks, demoDocuments, demoMedications,
} from './data/ecosystem'
import { PAGES, PAGE_GROUPS, pageById, resolvePageId } from './pages/registry'
import {
  applyCustomCss, applyTerminology, customCodeFromSettings, emptyCustomCode,
  featureOn, isSafeMode, parseConfig, sanitiseHtml, type CustomCodeBundle,
} from './lib/customCode'
import { layoutsFromSettings, type LayoutWidget, type OrgLayouts } from './lib/layout'
import { LayoutBoard } from './components/LayoutBoard'
import ParticipantIntake from './components/ParticipantIntake'
import WorkerIntake from './components/WorkerIntake'
import { AvatarEditor } from './components/AvatarEditor'
import { intakeToParticipantRow, intakeToRecord, type IntakeData, type IntakeStatus } from './lib/participantIntake'
import { splitForStorage, type WorkerIntakeData } from './lib/workerIntake'
import { parseAvatarStyle, serialiseAvatarStyle, type AvatarStyle } from './lib/avatar'
import { SandboxFrame } from './components/SandboxFrame'
import {
  OrgSummaryCard, OrgDetailSections, OrgProfileForm, emptyOrgProfile,
  profileFromSettings, validAbn, orgCompleteness, ORG_SERVICES, type OrgProfile,
} from './components/organisation'
import { supportGroup, SUPPORT_GROUPS, CORE_PAGE_LABELS, loadPinned, loadRecent, savePinned, recordRecent } from './lib/navigation'
import {
  appearanceFromSettings, applyAppearance, defaultAppearance, groupIconFor,
  type OrgAppearance,
} from './lib/appearance'
import {
  AppearancePanel, GroupIcon, ImageUploadField, OrgLogo, PersonalColoursPanel,
  ProfilePhotoPanel,
} from './components/appearance'
// Code-split: the 138 generic pages and Care Command centres load on demand,
// keeping the first paint (dashboard/roster) fast on phones.
const CodeStudioPage = lazy(() => import('./pages/CodeStudio').then((m) => ({ default: m.CodeStudioPage })))
const GenericPage = lazy(() => import('./pages/GenericPage').then((m) => ({ default: m.GenericPage })))
const FormLibraryPage = lazy(() => import('./pages/FormLibrary').then((m) => ({ default: m.FormLibraryPage })))
const UltimateElitePage = lazy(() => import('./pages/UltimateElite').then((m) => ({ default: m.UltimateElitePage })))
const RosterOptimiserPage = lazy(() => import('./pages/CareCommand').then((m) => ({ default: m.RosterOptimiserPage })))
const ClaimsCentrePage = lazy(() => import('./pages/CareCommand').then((m) => ({ default: m.ClaimsCentrePage })))
const PayrollCentrePage = lazy(() => import('./pages/CareCommand').then((m) => ({ default: m.PayrollCentrePage })))
const BehaviourCentrePage = lazy(() => import('./pages/CareCommand').then((m) => ({ default: m.BehaviourCentrePage })))
const MedicationCentrePage = lazy(() => import('./pages/CareCommand').then((m) => ({ default: m.MedicationCentrePage })))
const PipelinePage = lazy(() => import('./pages/CareCommand').then((m) => ({ default: m.PipelinePage })))
const OfflineCentrePage = lazy(() => import('./pages/CareCommand').then((m) => ({ default: m.OfflineCentrePage })))
const AccessibilityCentrePage = lazy(() => import('./pages/CareCommand').then((m) => ({ default: m.AccessibilityCentrePage })))
const IntegrationsCentrePage = lazy(() => import('./pages/CareCommand').then((m) => ({ default: m.IntegrationsCentrePage })))
const AlertsCentrePage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.AlertsCentrePage })))
const FamilyPortalPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.FamilyPortalPage })))
const VoiceNotesPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.VoiceNotesPage })))
const UploadsPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.UploadsPage })))
const CalendarSyncPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.CalendarSyncPage })))
const SecurityCentrePage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.SecurityCentrePage })))
const PrintablePage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.PrintablePage })))
const AuditTrailPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.AuditTrailPage })))
const AvailabilityPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.AvailabilityPage })))
const ExpensesPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.ExpensesPage })))
const OnboardingWizardPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.OnboardingWizardPage })))
const CustomisationStudioPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.CustomisationStudioPage })))
const AccessMatrixPage = lazy(() => import('./pages/AddAll').then((m) => ({ default: m.AccessMatrixPage })))
const FirstAidHubPage = lazy(() => import('./pages/FirstAid').then((m) => ({ default: m.FirstAidHubPage })))
const MedicationReferencePage = lazy(() => import('./pages/MedicationReference').then((m) => ({ default: m.MedicationReferencePage })))
const CompetitorGapCentre = lazy(() => import('./pages/CompetitorGaps').then((m) => ({ default: m.CompetitorGapCentre })))
const BillingPage = lazy(() => import('./pages/Billing').then((m) => ({ default: m.BillingPage })))
const PricingPage = lazy(() => import('./pages/Billing').then((m) => ({ default: m.PricingPage })))
const ExpansionPanel = lazy(() => import('./components/ExpansionPanel').then((m) => ({ default: m.ExpansionPanel })))
import { PoweredByForgeSync } from './components/ForgeSyncLogo'
import { ABN, CONTACT_EMAIL, LEGAL_ENTITY, PRIVACY_VERSION, PUBLIC_LINKS, TERMS_VERSION } from './lib/legal'
import { HEROES, LogoMark, Hero, Kpi, Badge, riskTone, statusTone, Modal, Field, Empty, Toasts, type Toast } from './components/ui'
import {
  Tabs, ProgressBar, ProgressRing, Donut, BarChart, HBars, Timeline, Checklist,
  InfoCard, DetailRow, Drawer, Dialogue, Breadcrumbs, Avatar, SeverityMatrix, money,
} from './components/widgets'
import {
  assignedParticipantIds, captureGps, directionsUrl, personScope,
  supportWorkerCanOpen, stripWorkerUnsafeFields,
} from './lib/supportAccess'
import {
  planAllowsPage, subscriptionAccess,
  type BillingStatusResponse, type OrganisationSubscription,
} from './lib/billing'

const SECTORS = [
  ['disability', 'Disability / NDIS'], ['aged_home_care', 'Aged & home care'],
  ['mental_health', 'Mental health'], ['youth', 'Youth'], ['family', 'Family'],
  ['security', 'Security'], ['other', 'Other'],
] as const
const sectorLabel = (s?: string | null) => SECTORS.find(([v]) => v === s)?.[1] ?? s ?? '—'
const roleLabel = (r: string) => r.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

type Org = { id: string; name: string; slug: string; sector: string; status: string; created_at?: string; users?: number; participants?: number }
type Membership = { organisation_id: string; role: string; status?: string; organisations: Org | null }
type AccessRequest = {
  id: string; kind: 'join_org' | 'create_org'; organisation_id: string | null
  org_name?: string | null; org_sector?: string | null; user_id: string
  email: string; full_name?: string | null; requested_role: string
  assigned_role?: string | null; message?: string | null; status: string
  created_at: string
}
type Participant = { id: string; organisation_id?: string; display_name: string; sector: string | null; risk_level: string | null; notes: string | null; created_at: string; status?: string; goal?: string; photo_url?: string | null }
type Shift = { id: string; organisation_id?: string; participant_id: string | null; worker_id?: string | null; worker_name?: string; starts_at: string; ends_at: string; status: string; location: string | null }
type Incident = { id: string; organisation_id?: string; title: string; description: string | null; severity: string; status: string; participant_id: string | null; created_at: string }
type Notification = { id: string; organisation_id?: string | null; title: string; body: string | null; read_at: string | null; created_at: string }
type AuditRow = { id: string; organisation_id?: string | null; actor?: string; actor_id?: string | null; action: string; entity: string | null; risk: string; created_at: string }
type Worker = { id: string; name: string; role: string; status: string; credentials: string; hours: number }
type Member = { id: string; user_id: string; organisation_id: string; role: string; name: string; email: string; status: string; credentials: string; hours: number; avatar_url?: string | null }
type Invitation = { id: string; organisation_id: string; email: string; role: string; token: string; status: string; invited_by?: string | null; expires_at: string; created_at: string }
type ShiftClock = { id: string; organisation_id: string; shift_id: string; worker_id: string; clock_in: string; clock_out: string | null; clock_in_note: string | null; clock_out_note: string | null; created_at: string; clock_in_latitude?: number | null; clock_in_longitude?: number | null; clock_in_accuracy_m?: number | null; clock_out_latitude?: number | null; clock_out_longitude?: number | null; clock_out_accuracy_m?: number | null }
type InviteInfo = { organisation_name: string; role: string; email: string; email_match?: boolean; status: string; expires_at: string }
const APP_ROLES = ['developer', 'org_admin', 'coordinator', 'support_worker', 'participant', 'family'] as const
const DEMO_ME = 'demo-me'

const fmtDT = (iso: string) => new Date(iso).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })
const fmtDay = (d: Date) => d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })
const slugify = (n: string) => n.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'organisation'
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'FS'
const cap = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
const inviteLink = (token: string) => `${window.location.origin}/?invite=${encodeURIComponent(token)}`
function newInviteToken() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
const fmtElapsed = (fromIso: string, nowMs: number) => {
  const mins = Math.max(0, Math.floor((nowMs - new Date(fromIso).getTime()) / 60000))
  const h = Math.floor(mins / 60); const m = mins % 60
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`
}

export default function App() {
  const sb = supabase
  const [page, setPage] = useState('dashboard')
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(isMockMode)
  const [demoMode, setDemoMode] = useState(() => localStorage.getItem('fs-demo-mode') === '1')
  // Demo-only role preview: Michael can see exactly what each assigned role sees.
  const [demoRole, setDemoRole] = useState<string>(() => localStorage.getItem('fs-demo-role') ?? 'org_admin')
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([])
  const [demoAccessRequests, setDemoAccessRequests] = useState<AccessRequest[]>([
    { id: 'demo-req-1', kind: 'join_org', organisation_id: 'org-livedream', user_id: 'demo-applicant-1',
      email: 'applicant@example.com', full_name: 'Demo Applicant', requested_role: 'support_worker',
      message: 'Demo request — approve and assign a role to see the flow.', status: 'pending',
      created_at: new Date().toISOString() },
  ])
  const [busy, setBusy] = useState(false)
  const [loadingData, setLoadingData] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('fs-theme') as 'light' | 'dark') || 'light')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState('')
  const [modal, setModal] = useState<null | 'participant' | 'shift' | 'incident' | 'org' | 'invite' | 'remove-member' | 'delete-participant'>(null)
  const [showParticipantIntake, setShowParticipantIntake] = useState(false)
  const [showWorkerIntake, setShowWorkerIntake] = useState(false)
  const [myAvatarStyle, setMyAvatarStyle] = useState<AvatarStyle>(() => {
    try { return parseAvatarStyle(localStorage.getItem('fs-avatar-style:me')) } catch { return parseAvatarStyle(null) }
  })
  const [nowMs, setNowMs] = useState(() => Date.now())
  // Invite token: captured from ?invite= on load, kept across sign-up/sign-in.
  const [inviteToken, setInviteToken] = useState<string>(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('invite')
    if (fromUrl) {
      localStorage.setItem('fs-invite', fromUrl)
      const url = new URL(window.location.href)
      url.searchParams.delete('invite')
      window.history.replaceState({}, '', url.toString())
      return fromUrl
    }
    return localStorage.getItem('fs-invite') ?? ''
  })
  const [billingReturn] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    const billing = params.get('billing')
    if (!billing) return null
    const organisationId = params.get('organisation_id') ?? ''
    const url = new URL(window.location.href)
    ;['billing', 'organisation_id', 'session_id'].forEach((k) => url.searchParams.delete(k))
    window.history.replaceState({}, '', url.toString())
    return { billing, organisationId }
  })
  const [inviteInfo, setInviteInfo] = useState<InviteInfo | null>(null)
  const [inviteError, setInviteError] = useState('')
  const [inviteBusy, setInviteBusy] = useState(false)

  const toast = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, kind, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5200)
  }, [])

  const openLiveDream = useCallback(() => {
    localStorage.setItem('fs-demo-mode', '1')
    localStorage.setItem('fs-live-dream-seeded', new Date().toISOString())
    localStorage.setItem('fs-org', 'org-livedream')
    setDemoMode(true); setOrgId('org-livedream'); setPage('dashboard')
    toast('success', 'Live Dream demo organisation created — fictional mock data loaded across every module (DEMO DATA).')
  }, [toast])

  useEffect(() => {
    // Re-apply saved accessibility preferences (text size/motion/contrast).
    import('./pages/CareCommand').then((m) => m.applyAccessibilityPrefs()).catch(() => {})
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('fs-theme', theme)
  }, [theme])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen((o) => !o) }
      if (e.key === 'Escape') { setPaletteOpen(false); setModal(null); setSidebarOpen(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // live data
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [liveParticipants, setLiveParticipants] = useState<Participant[]>([])
  const [liveShifts, setLiveShifts] = useState<Shift[]>([])
  const [liveIncidents, setLiveIncidents] = useState<Incident[]>([])
  const [liveNotifications, setLiveNotifications] = useState<Notification[]>([])
  const [liveAudit, setLiveAudit] = useState<AuditRow[]>([])
  const [liveMembers, setLiveMembers] = useState<Member[]>([])
  const [liveInvitations, setLiveInvitations] = useState<Invitation[]>([])
  const [liveClocks, setLiveClocks] = useState<ShiftClock[]>([])
  const [teamWarning, setTeamWarning] = useState('')
  // demo data (local copies so demo actions work, never touches live)
  const [demoOrgs, setDemoOrgs] = useState<Org[]>(mockOrgs)
  const [demoParticipants, setDemoParticipants] = useState<Participant[]>(ecoParticipants as unknown as Participant[])
  const [demoShifts, setDemoShifts] = useState<Shift[]>(ecoShifts as unknown as Shift[])
  const [demoIncidents, setDemoIncidents] = useState<Incident[]>(ecoIncidents as unknown as Incident[])
  const [demoNotifications, setDemoNotifications] = useState<Notification[]>(mockNotifications as Notification[])
  const [demoMembers, setDemoMembers] = useState<Member[]>(() => [
    ...mockOrgs.filter((o) => o.id !== 'org-brocare').map((o) => ({
      id: `mem-me-${o.id}`, user_id: DEMO_ME, organisation_id: o.id, role: 'org_admin',
      name: 'Michael (Demo)', email: 'michael@example.com', status: 'active',
      credentials: 'WWVP · First Aid', hours: 20,
    })),
    ...ecoWorkers.map((w) => ({
      id: `mem-${w.id}`, user_id: w.user_id, organisation_id: w.organisation_id, role: w.app_role,
      name: w.name, email: w.email, status: w.status,
      credentials: demoCredentials.filter((c) => c.worker_id === w.id).slice(0, 2).map((c) => c.type).join(' · ') || 'Credentials pending',
      hours: w.hours,
    })),
  ])
  const [demoInvitations, setDemoInvitations] = useState<Invitation[]>(mockInvitations as Invitation[])
  const [demoClocks, setDemoClocks] = useState<ShiftClock[]>(mockShiftClocks as ShiftClock[])
  const [orgId, setOrgId] = useState<string>(() => localStorage.getItem('fs-org') ?? '')

  const live = !!supabase && !!session && !demoMode
  const demo = !live
  const myOrgs: Org[] = useMemo(
    () => (live ? memberships.filter((m) => (m.status ?? 'active') === 'active')
      .map((m) => m.organisations).filter((o): o is Org => !!o) : demoOrgs),
    [live, memberships, demoOrgs],
  )
  const currentOrg = myOrgs.find((o) => o.id === orgId) ?? myOrgs[0]
  const actualRole = live ? memberships.find((m) => m.organisation_id === currentOrg?.id && (m.status ?? 'active') === 'active')?.role ?? '' : demoRole
  // Admin read-only impersonation preview: view as a role/person, never act.
  const [previewAs, setPreviewAs] = useState<{ role: string; person?: string; personId?: string } | null>(null)
  const [previewAudit, setPreviewAudit] = useState<AuditRow[]>([])
  const myRole = previewAs?.role ?? actualRole
  const isSupportWorker = myRole === 'support_worker'
  const readOnlyPreview = !!previewAs
  const actualUserId = live ? session!.user.id : DEMO_ME
  const actualUserName = live
    ? (session!.user.user_metadata?.full_name as string) || session!.user.email?.split('@')[0] || 'User'
    : 'Michael (Demo)'
  const actualUserEmail = live ? session!.user.email ?? '' : 'michael@example.com'
  // Platform owner (controls ForgeSync itself) is recognised by owner email
  // allowlist OR a developer membership — not by org role. Michael is Org
  // Admin of BroCare, so role-only checks locked him out of org creation.
  // DB enforces the same rule in is_platform_owner() (migration 0014).
  const isPlatformOwner = live && !readOnlyPreview && (isPlatformOwnerEmail(actualUserEmail) ||
    memberships.some((m) => (m.status ?? 'active') === 'active' && m.role === 'developer'))

  const allParticipants = useMemo(
    () => (live ? liveParticipants.filter((r) => r.organisation_id === currentOrg?.id) : demoParticipants.filter((r) => r.organisation_id === currentOrg?.id)),
    [live, liveParticipants, demoParticipants, currentOrg?.id],
  )
  const allShifts = useMemo(
    () => (live ? liveShifts.filter((r) => r.organisation_id === currentOrg?.id) : demoShifts.filter((r) => r.organisation_id === currentOrg?.id)),
    [live, liveShifts, demoShifts, currentOrg?.id],
  )
  const allIncidents = useMemo(
    () => (live ? liveIncidents.filter((r) => r.organisation_id === currentOrg?.id) : demoIncidents.filter((r) => r.organisation_id === currentOrg?.id)),
    [live, liveIncidents, demoIncidents, currentOrg?.id],
  )
  const allMembers: Member[] = useMemo(
    () => (live ? liveMembers.filter((r) => r.organisation_id === currentOrg?.id) : demoMembers.filter((r) => r.organisation_id === currentOrg?.id)),
    [live, liveMembers, demoMembers, currentOrg?.id],
  )
  const allInvitations = useMemo(
    () => (live ? liveInvitations.filter((r) => r.organisation_id === currentOrg?.id) : demoInvitations.filter((r) => r.organisation_id === currentOrg?.id)),
    [live, liveInvitations, demoInvitations, currentOrg?.id],
  )
  const allClocks = useMemo(
    () => (live ? liveClocks.filter((r) => r.organisation_id === currentOrg?.id) : demoClocks.filter((r) => r.organisation_id === currentOrg?.id)),
    [live, liveClocks, demoClocks, currentOrg?.id],
  )

  // Effective identity: who the portal is scoped to. A live support worker is
  // themselves; a person preview is that member; a role preview / demo role
  // switch picks the first active support worker in this organisation so the
  // preview shows a real scoped portal, never the admin's own data.
  const previewWorker = useMemo(() => {
    if (!isSupportWorker) return null
    if (previewAs?.personId) {
      return allMembers.find((m) => m.user_id === previewAs.personId) ?? null
    }
    if (live && !previewAs && actualRole === 'support_worker') {
      return allMembers.find((m) => m.user_id === actualUserId) ?? null
    }
    return [...allMembers]
      .filter((m) => m.role === 'support_worker' && m.status === 'active')
      .sort((a, b) => a.name.localeCompare(b.name))[0] ?? null
  }, [isSupportWorker, previewAs, allMembers, live, actualRole, actualUserId])
  const effectiveUserId = isSupportWorker
    ? (previewWorker?.user_id ?? previewAs?.personId ?? '')
    : (previewAs?.personId ?? actualUserId)
  const effectiveMember = allMembers.find((m) => m.user_id === effectiveUserId)
  const userName = isSupportWorker || previewAs
    ? (effectiveMember?.name ?? previewAs?.person ?? actualUserName)
    : actualUserName
  const effectiveUserEmail = effectiveMember?.email ?? actualUserEmail
  const firstName = userName.split(/\s+/)[0]
  const myUserId = effectiveUserId
  const myPersonScope = personScope(currentOrg?.id, effectiveUserId || actualUserId)
  const assignedIds = useMemo(
    () => isSupportWorker ? assignedParticipantIds(allShifts, effectiveUserId) : [],
    [isSupportWorker, allShifts, effectiveUserId],
  )
  const assignedSet = useMemo(() => new Set(assignedIds), [assignedIds])

  // Scoped datasets: everything downstream (pages, palette, child centres)
  // receives these, so unassigned/admin/finance data never reaches a
  // support worker's screen. RLS (migration 0010) enforces the same live.
  const participants = useMemo(
    () => isSupportWorker
      ? allParticipants.filter((p) => assignedSet.has(p.id))
          .map((p) => stripWorkerUnsafeFields(p as unknown as Record<string, unknown>) as unknown as Participant)
      : allParticipants,
    [isSupportWorker, allParticipants, assignedSet],
  )
  const shifts = useMemo(
    () => isSupportWorker ? allShifts.filter((s) => s.worker_id === effectiveUserId) : allShifts,
    [isSupportWorker, allShifts, effectiveUserId],
  )
  const incidents = useMemo(
    () => isSupportWorker
      ? allIncidents.filter((i) => (i.participant_id && assignedSet.has(i.participant_id)) ||
          (i as unknown as Record<string, unknown>).reported_by === effectiveUserId ||
          (i as unknown as Record<string, unknown>).reported_by === userName)
      : allIncidents,
    [isSupportWorker, allIncidents, assignedSet, effectiveUserId, userName],
  )
  const notifications = useMemo(() => {
    const base = (live ? liveNotifications : demoNotifications)
      .filter((n) => !n.organisation_id || n.organisation_id === currentOrg?.id)
    if (!isSupportWorker) return base
    return base.filter((n) => !/funding|invoice|claim|payroll|billing|subscription|approval queue|access request|cover needed|uncovered/i
      .test(`${n.title} ${n.body ?? ''}`))
  }, [live, liveNotifications, demoNotifications, isSupportWorker, currentOrg?.id])
  const audit = isSupportWorker ? [] : [...previewAudit, ...(live ? liveAudit.filter((a) => !a.organisation_id || a.organisation_id === currentOrg?.id) : (mockAudit as AuditRow[]))]
  const unread = notifications.filter((n) => !n.read_at).length
  const members: Member[] = useMemo(
    () => isSupportWorker
      ? allMembers
          .filter((m) => m.user_id === effectiveUserId ||
            ['developer', 'org_admin', 'coordinator'].includes(m.role))
          .map((m) => m.user_id === effectiveUserId ? m
            : { ...m, email: '', credentials: '', hours: 0 })
      : allMembers,
    [isSupportWorker, allMembers, effectiveUserId],
  )
  const workers: Worker[] = useMemo(
    () => members.map((m) => ({
      id: m.user_id, name: m.name, role: roleLabel(m.role), status: m.status,
      credentials: m.credentials, hours: m.hours,
    })),
    [members],
  )
  const invitations = isSupportWorker ? [] : allInvitations
  const pendingInvitations = invitations.filter(
    (i) => i.status === 'pending' && new Date(i.expires_at) > new Date(),
  )
  const clocks = useMemo(
    () => isSupportWorker ? allClocks.filter((c) => c.worker_id === effectiveUserId) : allClocks,
    [isSupportWorker, allClocks, effectiveUserId],
  )
  const openClocks = clocks.filter((c) => !c.clock_out)
  const canInvite = !readOnlyPreview && ['developer', 'org_admin'].includes(myRole)
  const memberName = useCallback(
    (userId: string | null | undefined) => members.find((m) => m.user_id === userId)?.name ?? 'Unassigned',
    [members],
  )
  const openClockFor = useCallback(
    (shiftId: string) => openClocks.find((c) => c.shift_id === shiftId && c.worker_id === effectiveUserId),
    [openClocks, effectiveUserId],
  )
  const myOpenClock = openClocks.find((c) => c.worker_id === effectiveUserId)
  const participantName = useCallback(
    (id: string | null) => participants.find((p) => p.id === id)?.display_name ?? (id ? 'Participant' : '—'),
    [participants],
  )
  const openIncidents = incidents.filter((i) => i.status === 'open').length
  const upcomingShifts = shifts.filter((s) => new Date(s.ends_at) >= new Date()).sort((a, b) => a.starts_at.localeCompare(b.starts_at))

  // Billing state for plan gating. Demo/setup mode never gates and never
  // charges; only a connected live subscription can restrict features.
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null)
  useEffect(() => {
    let cancelled = false
    if (!live || !currentOrg?.id || !['developer', 'org_admin'].includes(actualRole)) {
      setBilling(null); return
    }
    ;(async () => {
      try {
        const token = session?.access_token
        const res = await fetch(`/api/billing/status?organisation_id=${encodeURIComponent(currentOrg.id)}`, {
          headers: token ? { authorization: `Bearer ${token}` } : {},
        })
        const data = await res.json().catch(() => null)
        if (!cancelled && data) setBilling(data as BillingStatusResponse)
      } catch { if (!cancelled) setBilling(null) }
    })()
    return () => { cancelled = true }
  }, [live, currentOrg?.id, actualRole, session?.access_token])
  const billingSubscription: OrganisationSubscription | null = billing?.subscription ?? null
  const billingAccess = subscriptionAccess(billing?.connected ? billingSubscription : null, new Date(), !!billing?.connected)
  const billingReadOnly = billingAccess.state === 'read_only'
  const safetyPages = ['my-shifts', 'incidents', 'IncidentDetail', 'first-aid-hub', 'medication-reference', 'dashboard']
  const canWrite = !readOnlyPreview && ['developer', 'org_admin', 'coordinator'].includes(myRole) &&
    (!billingReadOnly || safetyPages.includes(page))
  const canWorkerWrite = !readOnlyPreview && isSupportWorker &&
    (!billingReadOnly || safetyPages.includes(page))
  const isAdmin = ['developer', 'org_admin'].includes(myRole)
  const actualIsAdmin = ['developer', 'org_admin'].includes(actualRole)

  function startPreview(role: string, person?: string, personId?: string) {
    if (!actualIsAdmin && live) { toast('error', 'Only Developer / Org Admin can preview as another role.'); return }
    setPreviewAs({ role, person, personId })
    setPreviewAudit((a) => [{ id: `preview-${Date.now()}`, actor: userName, action: 'preview.started',
      entity: person ? `person:${person}` : `role:${role}`, risk: 'normal', created_at: new Date().toISOString() }, ...a])
    setPage('dashboard')
    toast('success', `Read-only preview as ${person ?? roleLabel(role)}. Actions are blocked; exit from the banner.`)
  }
  function exitPreview() {
    setPreviewAudit((a) => [{ id: `preview-${Date.now()}`, actor: userName, action: 'preview.ended',
      entity: previewAs?.person ? `person:${previewAs.person}` : `role:${previewAs?.role}`, risk: 'normal', created_at: new Date().toISOString() }, ...a])
    setPreviewAs(null); setPage('access-matrix')
  }
  // Sign-out must leave no organisation data on a shared device. Theme,
  // pinned/recent pages and accessibility prefs are kept; every org-scoped
  // overlay/queue/form cache and the selected-organisation pointer go.
  const clearOrgScopedDeviceData = () => {
    try {
      const prefixes = ['forgesync:page:', 'fs-expansion-v1:', 'fs-addall:',
        'forgesync-forms-', 'fs-offline-queue', 'fs-emar-demo:', 'fs-org-profile:',
        'fs-integration-checklist:', 'fs-ultimate:', 'fs-custom-code:', 'fs-layout:', 'fs-layout-personal:',
        'fs-appearance:', 'fs-appearance-personal:', 'fs-avatar:']
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i)
        if (key && prefixes.some((pre) => key.startsWith(pre))) localStorage.removeItem(key)
      }
      localStorage.removeItem('fs-org')
      localStorage.removeItem('fs-invite')
    } catch { /* storage unavailable — in-memory state still clears below */ }
    setLiveParticipants([]); setLiveShifts([]); setLiveIncidents([])
    setLiveNotifications([]); setLiveAudit([]); setLiveMembers([])
    setLiveInvitations([]); setLiveClocks([]); setMemberships([])
    setAccessRequests([]); setLiveEco({}); setPreviewAudit([])
    setOrgAppearance({}); setAppearancePreview(null); setPersonalAppearance(null); setMyAvatar('')
    applyAppearance(defaultAppearance(), false)
  }
  const signOut = async () => {
    setPreviewAs(null)
    clearOrgScopedDeviceData()
    if (live && supabase) await supabase.auth.signOut()
    else setDemoMode(false)
  }

  // ---- auth ----
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s); setAuthReady(true)
      if (s) setDemoMode(false)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const ensureProfile = useCallback(async (s: Session) => {
    if (!sb) return
    const { error } = await sb.from('profiles').upsert(
      { id: s.user.id, email: s.user.email ?? '', full_name: (s.user.user_metadata?.full_name as string) || null },
      { onConflict: 'id', ignoreDuplicates: true },
    )
    if (error) throw new Error(`Could not create your profile (${error.message}). Has migration 0002 been run in the Supabase SQL Editor?`)
  }, [sb])

  const loadMemberships = useCallback(async (s: Session) => {
    if (!sb) return
    await ensureProfile(s)
    let { data, error } = await sb.from('memberships')
      .select('organisation_id, role, status, organisations(id, name, slug, sector, status, created_at)')
      .eq('user_id', s.user.id)
    if (error && /status|column/i.test(error.message)) {
      // Migration 0008 not applied yet — fall back, all memberships treated active.
      ;({ data, error } = await sb.from('memberships')
        .select('organisation_id, role, organisations(id, name, slug, sector, status, created_at)')
        .eq('user_id', s.user.id) as any)
    }
    if (error) throw new Error(error.message)
    setMemberships((data ?? []) as unknown as Membership[])
    // Own access requests + (for owners) the approval queue. RLS scopes rows:
    // requester sees own, org owner sees their org queue, developer sees
    // organisation-creation requests. Missing table = migration 0008 pending.
    const { data: reqs } = await sb.from('access_requests')
      .select('*').order('created_at', { ascending: false }).limit(100)
    setAccessRequests((reqs ?? []) as AccessRequest[])
  }, [sb, ensureProfile])

  useEffect(() => {
    if (!session) { setMemberships([]); return }
    loadMemberships(session).catch((e) => toast('error', String(e.message ?? e)))
  }, [session, loadMemberships, toast])
  useEffect(() => {
    if (currentOrg && (!live || memberships.some((m) => m.organisation_id === currentOrg.id))) {
      localStorage.setItem('fs-org', currentOrg.id)
    }
  }, [currentOrg, live, memberships])
  // Stripe Checkout/portal return: restore the organisation that was
  // billing (only if this user is still a member) and land on Billing.
  useEffect(() => {
    if (!billingReturn || !live || !memberships.length) return
    const target = memberships.find((m) => m.organisation_id === billingReturn.organisationId
      && (m.status ?? 'active') === 'active')
    if (target) { setOrgId(target.organisation_id); localStorage.setItem('fs-org', target.organisation_id) }
    setPage('Billing')
    toast(billingReturn.billing === 'cancelled' ? 'error' : 'success',
      billingReturn.billing === 'success' ? 'Stripe checkout complete — subscription status is shown in Billing.'
        : billingReturn.billing === 'cancelled' ? 'Stripe checkout cancelled — no subscription was started.'
          : 'Back from the Stripe customer portal.')
    // Run once memberships first load after return.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billingReturn, live, memberships.length])

  const loadOrgData = useCallback(async () => {
    if (!sb || !currentOrg || !session) return
    const forOrgId = currentOrg.id
    setLoadingData(true)
    try {
      const [p, sh, inc, notif, aud, mem, inv, clk] = await Promise.all([
        sb.from('participants').select('*').eq('organisation_id', currentOrg.id).order('created_at'),
        sb.from('shifts').select('*').eq('organisation_id', currentOrg.id).order('starts_at'),
        sb.from('incidents').select('*').eq('organisation_id', currentOrg.id).order('created_at', { ascending: false }),
        sb.from('notifications').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false }).limit(30),
        sb.from('audit_log').select('*').eq('organisation_id', currentOrg.id).order('created_at', { ascending: false }).limit(50),
        sb.from('memberships').select('id, user_id, organisation_id, role, status').eq('organisation_id', currentOrg.id),
        sb.from('invitations').select('*').eq('organisation_id', currentOrg.id).order('created_at', { ascending: false }),
        sb.from('shift_clocks').select('*').eq('organisation_id', currentOrg.id).order('clock_in', { ascending: false }).limit(100),
      ])
      // Org switched mid-flight: never paint the previous org's rows.
      if (localStorage.getItem('fs-org') !== forOrgId) return
      const firstError = [p, sh, inc, notif, aud].find((r) => r.error)?.error
      if (firstError) toast('error', firstError.message)
      // Team/invite/clock tables arrive with migration 0003 — degrade with a
      // clear hint instead of breaking the whole dashboard if it isn't run yet.
      const teamError = [mem, inv, clk].find((r) => r.error)?.error
      setTeamWarning(teamError
        ? 'Team invites and clock in/out need supabase/migrations/0003_invites_clock.sql run in the Supabase SQL Editor.'
        : '')
      setLiveParticipants((p.data ?? []) as Participant[])
      setLiveShifts((sh.data ?? []) as Shift[])
      setLiveIncidents((inc.data ?? []) as Incident[])
      setLiveNotifications((notif.data ?? []) as Notification[])
      setLiveAudit((aud.data ?? []) as AuditRow[])
      setLiveInvitations((inv.data ?? []) as Invitation[])
      setLiveClocks((clk.data ?? []) as ShiftClock[])
      const memberRows = (mem.data ?? []) as { id: string; user_id: string; organisation_id: string; role: string; status?: string }[]
      if (memberRows.length) {
        const { data: profiles } = await sb.from('profiles')
          .select('id, email, full_name')
          .in('id', memberRows.map((m) => m.user_id))
        // Worker photos (profiles.avatar_url, migration 0016) — separate
        // query so a pre-0016 database never breaks the team list.
        const { data: avatars } = await sb.from('profiles')
          .select('id, avatar_url')
          .in('id', memberRows.map((m) => m.user_id))
        const avatarById = new Map((avatars ?? []).map((a) => [a.id as string, a.avatar_url as string | null]))
        const byId = new Map((profiles ?? []).map((pr) => [pr.id as string, pr]))
        setLiveMembers(memberRows.map((m) => {
          const pr = byId.get(m.user_id)
          return {
            ...m,
            name: (pr?.full_name as string) || (pr?.email as string)?.split('@')[0] || 'Team member',
            email: (pr?.email as string) || '',
            status: m.status ?? 'active', credentials: 'Credentials on roadmap', hours: 0,
            avatar_url: avatarById.get(m.user_id) ?? null,
          }
        }))
      } else {
        setLiveMembers([])
      }
    } finally { setLoadingData(false) }
  }, [sb, currentOrg, session, toast])

  useEffect(() => { if (live && currentOrg) loadOrgData() }, [live, currentOrg?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- organisation profiles (organisation_settings.settings.profile) ----
  // Keyed by organisation id; a profile is only ever read/written for the
  // organisation it belongs to. Customisation keys in the same settings
  // object are preserved by merge-on-save.
  const [orgProfiles, setOrgProfiles] = useState<Record<string, OrgProfile>>({})
  const [orgCustomCode, setOrgCustomCode] = useState<Record<string, CustomCodeBundle>>({})
  const [orgLayouts, setOrgLayouts] = useState<Record<string, OrgLayouts>>({})
  const [orgAppearance, setOrgAppearance] = useState<Record<string, OrgAppearance>>({})
  const [appearancePreview, setAppearancePreview] = useState<OrgAppearance | null>(null)
  const [codePreview, setCodePreview] = useState<{ css: string; htmlBanner: string; htmlFooter: string } | null>(null)
  const [personalAppearance, setPersonalAppearance] = useState<OrgAppearance | null>(null)
  const [myAvatar, setMyAvatar] = useState('')
  const appearanceFor = (orgId?: string): OrgAppearance =>
    (orgId && orgAppearance[orgId]) || defaultAppearance()
  const safeMode = isSafeMode()
  const customCodeFor = (orgId?: string): CustomCodeBundle =>
    (orgId && orgCustomCode[orgId]) || emptyCustomCode()
  const [orgProfileWarning, setOrgProfileWarning] = useState('')
  const profileFor = (orgId?: string): OrgProfile =>
    (orgId && orgProfiles[orgId]) || emptyOrgProfile()
  useEffect(() => {
    let cancelled = false
    if (demo) {
      const next: Record<string, OrgProfile> = {}
      for (const o of demoOrgs) {
        try {
          const raw = localStorage.getItem(`fs-org-profile:${o.id}`)
          next[o.id] = raw ? profileFromSettings({ profile: JSON.parse(raw) }) : emptyOrgProfile()
        } catch { next[o.id] = emptyOrgProfile() }
      }
      setOrgProfiles(next); setOrgProfileWarning('')
      const codeNext: Record<string, CustomCodeBundle> = {}
      for (const o of demoOrgs) {
        try {
          const raw = localStorage.getItem(`fs-custom-code:${o.id}`)
          codeNext[o.id] = raw ? customCodeFromSettings({ customCode: JSON.parse(raw) }) : emptyCustomCode()
        } catch { codeNext[o.id] = emptyCustomCode() }
      }
      setOrgCustomCode(codeNext)
      const layoutNext: Record<string, OrgLayouts> = {}
      for (const o of demoOrgs) {
        try {
          const raw = localStorage.getItem(`fs-layout:${o.id}`)
          layoutNext[o.id] = raw ? layoutsFromSettings({ layout: JSON.parse(raw) }) : {}
        } catch { layoutNext[o.id] = {} }
      }
      setOrgLayouts(layoutNext)
      const appearanceNext: Record<string, OrgAppearance> = {}
      for (const o of demoOrgs) {
        try {
          const raw = localStorage.getItem(`fs-appearance:${o.id}`)
          appearanceNext[o.id] = raw ? appearanceFromSettings({ appearance: JSON.parse(raw) }) : defaultAppearance()
        } catch { appearanceNext[o.id] = defaultAppearance() }
      }
      setOrgAppearance(appearanceNext)
      return
    }
    if (!live || !sb || !myOrgs.length) return
    ;(async () => {
      const { data, error } = await sb.from('organisation_settings')
        .select('organisation_id, settings')
        .in('organisation_id', myOrgs.map((o) => o.id))
      if (cancelled) return
      if (error) {
        setOrgProfileWarning('Organisation profile details could not load live — organisation_settings may need Data API exposure in Supabase. Showing blank profile fields; saving will report honestly if blocked.')
        return
      }
      setOrgProfileWarning('')
      const next: Record<string, OrgProfile> = {}
      const codeNext: Record<string, CustomCodeBundle> = {}
      for (const row of data ?? []) {
        next[row.organisation_id as string] = profileFromSettings(row.settings)
        codeNext[row.organisation_id as string] = customCodeFromSettings(row.settings)
      }
      const layoutNext: Record<string, OrgLayouts> = {}
      const appearanceNext: Record<string, OrgAppearance> = {}
      for (const row of data ?? []) {
        layoutNext[row.organisation_id as string] = layoutsFromSettings(row.settings)
        appearanceNext[row.organisation_id as string] = appearanceFromSettings(row.settings)
      }
      setOrgProfiles(next); setOrgCustomCode(codeNext); setOrgLayouts(layoutNext)
      setOrgAppearance(appearanceNext)
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, demo, myOrgs.map((o) => o.id).join(',')])

  async function saveOrgProfile(
    org: Org, orgPatch: { name: string; sector: string; status: string }, profile: OrgProfile,
  ) {
    if (readOnlyPreview) throw new Error('Read-only preview — exit preview to edit organisation details.')
    if (demo) {
      setDemoOrgs((list) => list.map((o) => o.id === org.id ? { ...o, ...orgPatch } : o))
      try { localStorage.setItem(`fs-org-profile:${org.id}`, JSON.stringify(profile)) } catch { /* in-memory still applies */ }
      setOrgProfiles((m) => ({ ...m, [org.id]: profile }))
      toast('success', `Details saved for ${orgPatch.name} (demo, this device). Other organisations are unaffected.`)
      return
    }
    if (!sb || !session) throw new Error('Sign in first.')
    if (!actualIsAdmin && !isPlatformOwner) throw new Error('Only Org Admins can edit organisation details.')
    const { error: orgError } = await sb.from('organisations')
      .update(orgPatch).eq('id', org.id).select('id')
    if (orgError) throw new Error(`Organisation update failed: ${orgError.message}`)
    const { data: existing, error: readError } = await sb.from('organisation_settings')
      .select('settings').eq('organisation_id', org.id).maybeSingle()
    if (readError) {
      throw new Error(`Name/sector/status saved, but profile details could not load existing settings (${readError.message}). Profile not saved — check Data API exposure for organisation_settings.`)
    }
    const merged = { ...((existing?.settings as Record<string, unknown>) ?? {}), profile }
    const { error: settingsError } = await sb.from('organisation_settings')
      .upsert({ organisation_id: org.id, settings: merged, updated_by: session.user.id },
        { onConflict: 'organisation_id' })
    if (settingsError) {
      throw new Error(`Name/sector/status saved, but profile details failed: ${settingsError.message}. Check Data API exposure for organisation_settings.`)
    }
    setOrgProfiles((m) => ({ ...m, [org.id]: profile }))
    await loadMemberships(session)
    toast('success', `Details saved live for ${orgPatch.name} only.`)
  }
  async function saveCustomCode(bundle: CustomCodeBundle, note: string) {
    if (!currentOrg) throw new Error('Select an organisation first.')
    if (readOnlyPreview) throw new Error('Read-only preview — exit preview to save code.')
    if (demo) {
      try { localStorage.setItem(`fs-custom-code:${currentOrg.id}`, JSON.stringify(bundle)) } catch { /* in-memory */ }
      setOrgCustomCode((m) => ({ ...m, [currentOrg.id]: bundle }))
      toast('success', `Custom code saved for ${currentOrg.name} (demo, this device). Other organisations are unaffected.`)
      return
    }
    if (!sb || !session) throw new Error('Sign in first.')
    if (!actualIsAdmin && !isPlatformOwner) throw new Error('Only Org Admins / the platform owner can edit custom code.')
    const { data: existing, error: readError } = await sb.from('organisation_settings')
      .select('settings').eq('organisation_id', currentOrg.id).maybeSingle()
    if (readError) throw new Error(`Custom code not saved — could not load settings (${readError.message}). Check Data API exposure for organisation_settings.`)
    const merged = { ...((existing?.settings as Record<string, unknown>) ?? {}), customCode: bundle }
    const { error } = await sb.from('organisation_settings')
      .upsert({ organisation_id: currentOrg.id, settings: merged, updated_by: session.user.id },
        { onConflict: 'organisation_id' })
    if (error) throw new Error(`Custom code not saved: ${error.message}. Check Data API exposure for organisation_settings.`)
    setOrgCustomCode((m) => ({ ...m, [currentOrg.id]: bundle }))
    try { await sb.rpc('log_audit', { p_organisation_id: currentOrg.id, p_action: 'custom_code_saved', p_entity: 'organisation_settings', p_entity_id: currentOrg.id, p_metadata: { summary: `Code Studio: ${note}`, note } }) } catch { /* audit best-effort */ }
    toast('success', `Custom code saved live for ${currentOrg.name} only.`)
  }
  async function saveOrgLayout(pageKey: string, widgets: LayoutWidget[]) {
    if (!currentOrg) throw new Error('Select an organisation first.')
    if (readOnlyPreview) throw new Error('Read-only preview — exit preview to save layout.')
    const nextLayouts: OrgLayouts = {
      ...(orgLayouts[currentOrg.id] ?? {}),
      [pageKey]: { ...((orgLayouts[currentOrg.id] ?? {})[pageKey] ?? {}), [myRole]: widgets },
    }
    if (demo) {
      try { localStorage.setItem(`fs-layout:${currentOrg.id}`, JSON.stringify(nextLayouts)) } catch { /* in-memory */ }
      setOrgLayouts((m) => ({ ...m, [currentOrg.id]: nextLayouts }))
      toast('success', `Layout saved for ${currentOrg.name} (demo, this device). Other organisations keep their own layout.`)
      return
    }
    if (!sb || !session) throw new Error('Sign in first.')
    if (!actualIsAdmin && !isPlatformOwner) throw new Error('Only Org Admins / the platform owner can save the organisation layout.')
    const { data: existing, error: readError } = await sb.from('organisation_settings')
      .select('settings').eq('organisation_id', currentOrg.id).maybeSingle()
    if (readError) throw new Error(`Layout not saved — could not load settings (${readError.message}). Check Data API exposure for organisation_settings.`)
    const merged = { ...((existing?.settings as Record<string, unknown>) ?? {}), layout: nextLayouts }
    const { error } = await sb.from('organisation_settings')
      .upsert({ organisation_id: currentOrg.id, settings: merged, updated_by: session.user.id },
        { onConflict: 'organisation_id' })
    if (error) throw new Error(`Layout not saved: ${error.message}. Check Data API exposure for organisation_settings.`)
    setOrgLayouts((m) => ({ ...m, [currentOrg.id]: nextLayouts }))
    try { await sb.rpc('log_audit', { p_organisation_id: currentOrg.id, p_action: 'layout_saved', p_entity: 'organisation_settings', p_entity_id: currentOrg.id, p_metadata: { summary: `Layout Builder: ${pageKey} (${myRole})`, pageKey, role: myRole } }) } catch { /* best-effort */ }
    toast('success', `Layout saved live for ${currentOrg.name} (${roleLabel(myRole)}). Other organisations are unaffected.`)
  }
  async function saveAppearance(
    org: Org, appearance: OrgAppearance, logoBlob: Blob | null,
  ): Promise<OrgAppearance> {
    if (readOnlyPreview) throw new Error('Read-only preview — exit preview to change appearance.')
    let saved: OrgAppearance = { ...appearance }
    if (demo) {
      try { localStorage.setItem(`fs-appearance:${org.id}`, JSON.stringify(saved)) } catch { /* in-memory */ }
      setOrgAppearance((m) => ({ ...m, [org.id]: saved }))
      toast('success', `Appearance saved for ${org.name} (demo, this device). Other organisations keep their own look.`)
      return saved
    }
    if (!sb || !session) throw new Error('Sign in first.')
    if (!actualIsAdmin && !isPlatformOwner) throw new Error('Only Org Admins / the platform owner can change appearance.')
    // Logo: org-branding bucket first (org-scoped path, admin-write policy
    // from migration 0009); compressed data URL in settings as fallback.
    if (logoBlob) {
      const path = `${org.id}/logo.png`
      const { error: uploadError } = await sb.storage.from('org-branding')
        .upload(path, logoBlob, { upsert: true, contentType: 'image/png' })
      if (!uploadError) {
        const { data: pub } = sb.storage.from('org-branding').getPublicUrl(path)
        saved = { ...saved, logoUrl: `${pub.publicUrl}?v=${Date.now()}`, logoSource: 'storage' }
      } else {
        saved = { ...saved, logoSource: 'data' } // logoUrl already the data URL
      }
    }
    if (!saved.logoUrl) saved = { ...saved, logoSource: '' }
    const { data: existing, error: readError } = await sb.from('organisation_settings')
      .select('settings').eq('organisation_id', org.id).maybeSingle()
    if (readError) throw new Error(`Appearance not saved — could not load settings (${readError.message}). Check Data API exposure for organisation_settings.`)
    const merged = { ...((existing?.settings as Record<string, unknown>) ?? {}), appearance: saved }
    const { error } = await sb.from('organisation_settings')
      .upsert({ organisation_id: org.id, settings: merged, updated_by: session.user.id },
        { onConflict: 'organisation_id' })
    if (error) throw new Error(`Appearance not saved: ${error.message}. Check Data API exposure for organisation_settings.`)
    setOrgAppearance((m) => ({ ...m, [org.id]: saved }))
    try { await sb.rpc('log_audit', { p_organisation_id: org.id, p_action: 'appearance_saved', p_entity: 'organisation_settings', p_entity_id: org.id, p_metadata: { summary: `Appearance: ${saved.preset}${saved.logoUrl ? `, logo (${saved.logoSource})` : ''}`, preset: saved.preset, logoSource: saved.logoSource } }) } catch { /* audit best-effort */ }
    toast('success', `Appearance saved live for ${org.name} only.`)
    return saved
  }
  // Personal colour override: device-local, per user + organisation.
  const personalKey = currentOrg && (session?.user.id || demo)
    ? `fs-appearance-personal:${session?.user.id ?? 'demo'}:${currentOrg.id}` : ''
  useEffect(() => {
    if (!personalKey) { setPersonalAppearance(null); return }
    try {
      const raw = localStorage.getItem(personalKey)
      setPersonalAppearance(raw ? appearanceFromSettings({ appearance: JSON.parse(raw) }) : null)
    } catch { setPersonalAppearance(null) }
  }, [personalKey])
  const savePersonalAppearance = (a: OrgAppearance | null) => {
    try {
      if (a && personalKey) localStorage.setItem(personalKey, JSON.stringify(a))
      else if (personalKey) localStorage.removeItem(personalKey)
    } catch { /* in-memory still applies */ }
    setPersonalAppearance(a)
    toast('success', a
      ? `Your colours are on for ${currentOrg?.name ?? 'this organisation'} (this device only).`
      : `Back to ${currentOrg?.name ?? 'organisation'} colours.`)
  }
  // Own profile picture: user_preferences (own-row) + profiles.avatar_url
  // when migration 0016 is applied; demo = device.
  useEffect(() => {
    let cancelled = false
    if (demo) {
      try { setMyAvatar(localStorage.getItem('fs-avatar:demo') ?? '') } catch { setMyAvatar('') }
      return
    }
    if (!live || !sb || !session) { setMyAvatar(''); return }
    ;(async () => {
      const { data } = await sb.from('user_preferences')
        .select('preferences').eq('user_id', session.user.id).maybeSingle()
      const fromPrefs = (data?.preferences as Record<string, unknown> | undefined)?.avatar
      if (!cancelled && typeof fromPrefs === 'string') { setMyAvatar(fromPrefs); return }
      const { data: prof } = await sb.from('profiles')
        .select('avatar_url').eq('id', session.user.id).maybeSingle()
      if (!cancelled && typeof prof?.avatar_url === 'string') setMyAvatar(prof.avatar_url)
    })()
    return () => { cancelled = true }
  }, [live, demo, session?.user.id]) // eslint-disable-line react-hooks/exhaustive-deps
  async function saveMyAvatar(dataUrl: string | null) {
    if (readOnlyPreview) throw new Error('Read-only preview — exit preview to change your picture.')
    if (demo) {
      try {
        if (dataUrl) localStorage.setItem('fs-avatar:demo', dataUrl)
        else localStorage.removeItem('fs-avatar:demo')
      } catch { /* in-memory */ }
      setMyAvatar(dataUrl ?? '')
      toast('success', dataUrl ? 'Profile picture saved (demo, this device).' : 'Profile picture removed.')
      return
    }
    if (!sb || !session) throw new Error('Sign in first.')
    const { data: existing } = await sb.from('user_preferences')
      .select('preferences').eq('user_id', session.user.id).maybeSingle()
    const prefs = { ...((existing?.preferences as Record<string, unknown>) ?? {}) }
    if (dataUrl) prefs.avatar = dataUrl; else delete prefs.avatar
    const { error } = await sb.from('user_preferences')
      .upsert({ user_id: session.user.id, preferences: prefs }, { onConflict: 'user_id' })
    if (error) throw new Error(`Profile picture not saved: ${error.message}. Check Data API exposure for user_preferences.`)
    // Best-effort mirror to profiles.avatar_url (migration 0016).
    try { await sb.from('profiles').update({ avatar_url: dataUrl } as never).eq('id', session.user.id) } catch { /* pre-0016 */ }
    setMyAvatar(dataUrl ?? '')
    toast('success', dataUrl ? 'Profile picture saved.' : 'Profile picture removed.')
  }
  const layoutBoard = (pageKey: string) => currentOrg ? (
    <LayoutBoard pageKey={pageKey} role={myRole} safeMode={safeMode}
      canEditOrg={(actualIsAdmin || isPlatformOwner) && !readOnlyPreview && featureOn(appConfig, 'layoutBuilder')}
      orgLayout={(orgLayouts[currentOrg.id] ?? {})[pageKey]?.[myRole]
        ?? (pageKey === 'dashboard' && !safeMode && appConfig.dashboardWidgets.length
          ? appConfig.dashboardWidgets.map((kind, i) => ({ uid: `cfg-${kind}-${i}`, kind, width: 'half' as const }))
          : undefined)}
      data={{
        orgName: currentOrg.name, sector: sectorLabel(currentOrg.sector),
        participants: participants.length, workers: workers.length,
        clockedIn: openClocks.length, upcomingShifts: upcomingShifts.length,
        coverNeeded: shifts.filter((x) => /cover/i.test(x.status)).length,
        openIncidents,
        completenessPct: orgCompleteness(currentOrg, profileFor(currentOrg.id), orgCounts(currentOrg), appearanceFor(currentOrg.id)).pct,
        complianceDue: [profileFor(currentOrg.id).insuranceExpiry && `Insurance ${profileFor(currentOrg.id).insuranceExpiry}`,
          profileFor(currentOrg.id).policyReviewDate && `Policy review ${profileFor(currentOrg.id).policyReviewDate}`].filter(Boolean) as string[],
        recentIncidents: incidents.slice(0, 5).map((i) => `${i.title} · ${cap(i.severity)} · ${cap(i.status)}`),
        upcomingShiftLines: upcomingShifts.slice(0, 5).map((x) => `${participantName(x.participant_id)} · ${fmtDT(x.starts_at)}`),
        demo, customJs: customCodeFor(currentOrg.id).js,
      }}
      onSaveOrg={(widgets) => saveOrgLayout(pageKey, widgets)}
      onNavigate={go} toast={toast} />
  ) : null
  const orgCounts = (o: Org) => o.id === currentOrg?.id
    ? {
        members: members.length, participants: participants.length,
        shifts: shifts.length, incidents: incidents.length,
        forms: undefined, invites: pendingInvitations.length,
      }
    : {
        members: demo ? demoMembers.filter((m) => m.organisation_id === o.id).length : undefined,
        participants: demo ? demoParticipants.filter((x) => x.organisation_id === o.id).length : undefined,
      }
  const currentCustomCode = customCodeFor(currentOrg?.id)
  const appConfig = parseConfig(safeMode ? '{}' : currentCustomCode.configJson).config
  // landingPageByRole config: first page after sign-in/org load, once.
  const landingApplied = useRef('')
  useEffect(() => {
    if (safeMode || !currentOrg || !myRole) return
    const target = appConfig.landingPageByRole[myRole]
    const key = `${currentOrg.id}:${myRole}`
    if (!target || landingApplied.current === key) return
    landingApplied.current = key
    const def = pageById(resolvePageId(target))
    if (def && roleAllowed(def.roles, def.id)) go(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentOrg?.id, myRole, appConfig.landingPageByRole[myRole]])
  const effectiveCss = codePreview?.css ?? currentCustomCode.css
  useEffect(() => {
    applyCustomCss(effectiveCss, !!currentOrg && !safeMode)
    return () => applyCustomCss('', false)
  }, [currentOrg?.id, effectiveCss, safeMode]) // eslint-disable-line react-hooks/exhaustive-deps
  // Appearance: preview draft wins, then personal override, then org look.
  // Safe mode / no organisation removes every variable (default blue).
  const currentAppearance = appearanceFor(currentOrg?.id)
  // Personal override recolours only — logo/symbols always follow the org.
  const effectiveAppearance = appearancePreview ?? (personalAppearance
    ? { ...currentAppearance, preset: personalAppearance.preset,
        sidebarFrom: personalAppearance.sidebarFrom, sidebarTo: personalAppearance.sidebarTo,
        headerFrom: personalAppearance.headerFrom, headerTo: personalAppearance.headerTo,
        accent: personalAppearance.accent }
    : currentAppearance)
  useEffect(() => {
    applyAppearance(effectiveAppearance, !!currentOrg && !safeMode, theme === 'dark', myRole)
    return () => applyAppearance(defaultAppearance(), false)
  }, [currentOrg?.id, effectiveAppearance, safeMode, theme, myRole]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; pageId?: string; message?: string }
      if (d?.type === 'fs-custom-navigate' && d.pageId) go(d.pageId)
      if (d?.type === 'fs-custom-toast' && d.message) toast('success', d.message)
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!openClocks.length) return
    const t = setInterval(() => setNowMs(Date.now()), 30000)
    return () => clearInterval(t)
  }, [openClocks.length])

  async function run(fn: () => Promise<void>, success?: string) {
    setBusy(true)
    try { await fn(); if (success) toast('success', success) }
    catch (e) { toast('error', e instanceof Error ? e.message : String(e)); throw e }
    finally { setBusy(false) }
  }

  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'forgot'>('signin')
  const [showPricing, setShowPricing] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  const [honeypot, setHoneypot] = useState('')
  const [authStartedAt] = useState(() => Date.now())
  const turnstileSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || ''
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault()
    if (!sb) return
    setAuthError(''); setAuthNotice('')
    if (!/^\S+@\S+\.\S+$/.test(email)) { setAuthError('Enter a valid email address.'); return }
    if (authMode !== 'forgot' && password.length < 6) { setAuthError('Password must be at least 6 characters.'); return }
    if (authMode === 'signup') {
      if (!termsAccepted) { setAuthError('Please accept the Terms of Service and Privacy Policy to create an account.'); return }
      if (honeypot) { setAuthError('Signup could not be completed. Please try again.'); return }
      if (Date.now() - authStartedAt < 2500) { setAuthError('Please take a moment to check your details, then try again.'); return }
      // Turnstile-ready: when VITE_TURNSTILE_SITE_KEY is set the widget
      // token is required by Supabase Auth captcha settings; until keys
      // are configured, honeypot + min-time + worker rate limit apply.
      try {
        const gate = await fetch('/api/signup-gate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ honeypot, elapsedMs: Date.now() - authStartedAt }) })
        if (gate.status === 429) { setAuthError('Too many signup attempts from this connection. Please wait a minute and try again.'); return }
      } catch { /* gate is defence-in-depth; Supabase Auth still applies */ }
    }
    setBusy(true)
    try {
      if (authMode === 'signup') {
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: fullName, terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, terms_accepted_at: new Date().toISOString() } } })
        if (error) throw new Error(error.message)
        if (!data.session) {
          setAuthNotice(`Account created for ${email}. Check your inbox and click the confirmation link, then come back and sign in.`)
          setAuthMode('signin')
        }
      } else if (authMode === 'forgot') {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
        if (error) throw new Error(error.message)
        setAuthNotice(`If an account exists for ${email}, a password reset link is on its way. Check spam too.`)
        setAuthMode('signin')
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password })
        if (error) throw new Error(error.message)
      }
    } catch (err) { setAuthError(err instanceof Error ? err.message : String(err)) }
    finally { setBusy(false) }
  }

  // ---- create organisation (live + demo) ----
  const [orgName, setOrgName] = useState('')
  const [orgSector, setOrgSector] = useState('disability')
  const [orgError, setOrgError] = useState('')
  const [orgDraft, setOrgDraft] = useState({ abn: '', contactEmail: '', contactPhone: '', suburb: '', state: 'TAS', services: [] as string[] })
  async function createOrganisation() {
    if (orgName.trim().length < 2) { setOrgError('Organisation name needs at least 2 characters.'); return }
    if (!validAbn(orgDraft.abn)) { setOrgError('That ABN does not pass the ATO checksum — check the 11 digits or leave it blank.'); return }
    setOrgError('')
    const draftProfile: OrgProfile = {
      ...emptyOrgProfile(), abn: orgDraft.abn, contactEmail: orgDraft.contactEmail,
      contactPhone: orgDraft.contactPhone, suburb: orgDraft.suburb,
      state: orgDraft.state, services: orgDraft.services,
    }
    try {
      await run(async () => {
        if (demo) {
          const org: Org = { id: `org-${Date.now()}`, name: orgName.trim(), slug: slugify(orgName), sector: orgSector, status: 'active', users: 1, participants: 0 }
          setDemoOrgs((o) => [...o, org]); setOrgId(org.id)
          try { localStorage.setItem(`fs-org-profile:${org.id}`, JSON.stringify(draftProfile)) } catch { /* in-memory below */ }
          setOrgProfiles((m) => ({ ...m, [org.id]: draftProfile }))
        } else if (sb && session) {
          await ensureProfile(session)
          // Owner-approved tenancy (migration 0008): direct creation only for
          // the first organisation or a platform developer; otherwise the RPC
          // refuses and the user submits an organisation request instead.
          const { data, error } = await sb.rpc('create_organisation',
            { p_name: orgName.trim(), p_sector: orgSector })
          if (error) throw new Error(/create_organisation|function/i.test(error.message)
            ? 'Organisation approval needs migration 0008 applied in the Supabase SQL Editor.'
            : isPlatformOwner && /platform-owner approval/i.test(error.message)
              ? 'The database does not recognise your owner email yet — apply migration 0014 (platform owner email) in the Supabase SQL Editor, then try again.'
              : error.message)
          await loadMemberships(session)
          if (typeof data === 'string') {
            setOrgId(data)
            // Profile details save into the NEW organisation's settings only.
            // Partial failure is reported, never silently rolled back.
            const { error: profileError } = await sb.from('organisation_settings')
              .upsert({ organisation_id: data, settings: { profile: draftProfile }, updated_by: session.user.id },
                { onConflict: 'organisation_id' })
            if (profileError) {
              toast('error', `Organisation created, but profile details did not save (${profileError.message}). Add them in Organisation Management.`)
            } else {
              setOrgProfiles((m) => ({ ...m, [data]: draftProfile }))
            }
          }
        }
        setOrgName(''); setOrgDraft({ abn: '', contactEmail: '', contactPhone: '', suburb: '', state: 'TAS', services: [] })
        setModal(null); setPage('organisations')
      }, 'Organisation created — you are its Org Admin.')
    } catch { /* toast already shown; keep modal open */ }
  }

  // ---- owner-approved access: request, approve/reject with role assignment ----
  const [reqOrgCode, setReqOrgCode] = useState('')
  const [reqRole, setReqRole] = useState('support_worker')
  const [reqMessage, setReqMessage] = useState('')
  const [reqError, setReqError] = useState('')
  const [assignRoles, setAssignRoles] = useState<Record<string, string>>({})
  const myAccessRequests = live ? accessRequests.filter((r) => r.user_id === session?.user.id) : []
  const pendingQueue = (live ? accessRequests : demoAccessRequests)
    .filter((r) => r.status === 'pending' &&
      (demo ? true : r.kind === 'create_org'
        ? isPlatformOwner
        : r.organisation_id === currentOrg?.id))
  async function submitAccessRequest(kind: 'join_org' | 'create_org') {
    setReqError('')
    if (kind === 'join_org' && reqOrgCode.trim().length < 2) {
      setReqError('Enter the organisation code the owner gave you.'); return
    }
    if (kind === 'create_org' && orgName.trim().length < 2) {
      setReqError('Enter the organisation name you are requesting.'); return
    }
    try {
      await run(async () => {
        if (!sb || !session) throw new Error('Sign in first.')
        await ensureProfile(session)
        const { error } = kind === 'join_org'
          ? await sb.rpc('request_access', {
              p_org_slug: reqOrgCode.trim(), p_requested_role: reqRole,
              p_message: reqMessage.trim() || null })
          : await sb.rpc('request_organisation', {
              p_name: orgName.trim(), p_sector: orgSector,
              p_message: reqMessage.trim() || null })
        if (error) throw new Error(/request_access|request_organisation|function/i.test(error.message)
          ? 'Access requests need migration 0008 applied in the Supabase SQL Editor.'
          : error.message)
        await loadMemberships(session)
        setReqMessage('')
        if (kind === 'create_org') { setOrgName(''); setModal(null) }
      }, kind === 'join_org'
        ? 'Access requested. You get in only when the owner approves and assigns your role.'
        : 'Organisation requested. The platform owner must approve it before it exists.')
    } catch (e) { setReqError(e instanceof Error ? e.message : String(e)) }
  }
  async function decideRequest(req: AccessRequest, approve: boolean) {
    const assigned = assignRoles[req.id] ?? req.requested_role
    try {
      await run(async () => {
        if (demo) {
          setDemoAccessRequests((list) => list.map((r) => r.id === req.id
            ? { ...r, status: approve ? 'approved' : 'rejected', assigned_role: approve ? assigned : null } : r))
          if (approve && req.kind === 'join_org') {
            setDemoMembers((list) => [...list, {
              id: `mem-${req.id}`, user_id: req.user_id, organisation_id: currentOrg!.id,
              role: assigned, name: req.full_name ?? req.email, email: req.email,
              status: 'active', credentials: 'Credentials pending', hours: 0,
            }])
          }
          return
        }
        if (!sb || !session) throw new Error('Sign in first.')
        const { error } = await sb.rpc('decide_access_request', {
          p_request_id: req.id, p_approve: approve,
          p_assigned_role: approve ? assigned : null })
        if (error) throw new Error(error.message)
        await loadMemberships(session)
        await loadOrgData()
      }, approve
        ? `Approved — ${req.full_name ?? req.email} now has ${roleLabel(assigned)} access.`
        : `Request from ${req.full_name ?? req.email} rejected. They see no organisation data.`)
    } catch { /* toast shown */ }
  }
  async function setMemberStatus(member: Member, status: 'active' | 'suspended') {
    try {
      await run(async () => {
        if (demo) {
          setDemoMembers((list) => list.map((m) => m.id === member.id ? { ...m, status } : m))
          return
        }
        if (!sb) throw new Error('Not connected.')
        const { error } = await sb.from('memberships').update({ status }).eq('id', member.id).eq('organisation_id', currentOrg!.id)
        if (error) throw new Error(error.message)
        await loadOrgData()
      }, status === 'suspended'
        ? `${member.name} suspended — they immediately lose access to this organisation.`
        : `${member.name} reactivated with ${roleLabel(member.role)} access.`)
    } catch { /* toast shown */ }
  }

  // ---- add participant / shift / incident ----
  const [pName, setPName] = useState(''); const [pRisk, setPRisk] = useState('low'); const [pNotes, setPNotes] = useState(''); const [pError, setPError] = useState('')
  const [pPhoto, setPPhoto] = useState('')
  async function saveParticipantPhoto(participantId: string, dataUrl: string | null) {
    if (readOnlyPreview) throw new Error('Read-only preview — exit preview to change photos.')
    if (demo) {
      setDemoParticipants((list) => list.map((x) => x.id === participantId ? { ...x, photo_url: dataUrl } : x))
      toast('success', dataUrl ? 'Participant photo saved (demo, this device).' : 'Participant photo removed.')
      return
    }
    if (!sb || !currentOrg) throw new Error('Sign in first.')
    const { data, error } = await sb.from('participants')
      .update({ photo_url: dataUrl } as never).eq('id', participantId)
      .eq('organisation_id', currentOrg.id).select('id')
    if (error) throw new Error(/photo_url|column/i.test(error.message)
      ? 'Photo not saved — migration 0016 (participants.photo_url) has not been applied yet.'
      : `Photo not saved: ${error.message}`)
    if (!data?.length) throw new Error('Photo not saved — row-level security blocked the change for your role.')
    await loadOrgData()
    toast('success', dataUrl ? 'Participant photo saved.' : 'Participant photo removed.')
  }
  async function saveParticipantIntake(data: IntakeData, status: IntakeStatus) {
    if (!currentOrg) throw new Error('Select an organisation first.')
    if (!canWrite) throw new Error('Only Org Admins and coordinators can run participant intake.')
    const intakeData = { ...data, status }
    if (demo || !live || !sb) {
      if (status === 'active' || status === 'approved') {
        const row = intakeToParticipantRow(intakeData, currentOrg.id, status)
        setDemoParticipants((list) => [...list, {
          id: `demo-intake-${Date.now()}`, organisation_id: currentOrg.id,
          display_name: row.display_name, sector: row.sector, risk_level: row.risk_level,
          notes: row.notes, created_at: new Date().toISOString(), status: row.status, photo_url: null,
        } as Participant])
      }
      toast('success', `Intake saved as ${status} (demo, this device).`)
      return
    }
    let participantId: string | null = null
    if (status === 'active' || status === 'approved') {
      const row = intakeToParticipantRow(intakeData, currentOrg.id, status)
      let { data: created, error } = await sb.from('participants').insert(row as never).select('id').single()
      if (error && /preferred_name|pronouns|column/i.test(error.message)) {
        const { preferred_name: _pn, pronouns: _pr, ...rest } = row
        ;({ data: created, error } = await sb.from('participants').insert(rest as never).select('id').single())
      }
      if (error) throw new Error(error.message)
      participantId = (created as { id: string }).id
    }
    const { error: intakeError } = await sb.from('participant_intakes')
      .insert(intakeToRecord(intakeData, currentOrg.id, participantId) as never)
    if (intakeError) {
      throw new Error(/participant_intakes|relation|schema cache/i.test(intakeError.message)
        ? 'Participant created, but the full intake needs migration 0019 applied in Supabase. Your draft is kept on this device.'
        : intakeError.message)
    }
    toast('success', status === 'active' ? 'Intake complete — participant is active.' : `Intake saved as ${status}.`)
    await loadOrgData()
  }

  async function saveWorkerIntake(data: WorkerIntakeData) {
    if (!currentOrg) throw new Error('Select an organisation first.')
    if (!canWrite) throw new Error('Only Org Admins and coordinators can run worker intake.')
    if (demo || !live || !sb) { toast('success', 'Worker intake saved (demo, this device).'); return }
    const row = splitForStorage({ ...data, organisationId: currentOrg.id })
    const { error } = await sb.from('worker_intakes').upsert(row as never, { onConflict: 'organisation_id,email' })
    if (error) {
      throw new Error(/worker_intakes|relation|schema cache/i.test(error.message)
        ? 'Worker intake needs migration 0020 applied in Supabase. Your draft is kept on this device (sensitive fields are never stored in the draft).'
        : error.message)
    }
    toast('success', 'Worker intake saved.')
  }

  async function addParticipant() {
    if (pName.trim().length < 2) { setPError('Enter the participant’s name (at least 2 characters).'); return }
    setPError('')
    try {
      await run(async () => {
        if (demo) {
          setDemoParticipants((list) => [...list, {
            id: `p-${Date.now()}`, organisation_id: currentOrg!.id, display_name: pName.trim(),
            sector: currentOrg!.sector, risk_level: pRisk, notes: pNotes.trim() || null,
            status: 'active', goal: 'Goals to be set', created_at: new Date().toISOString(),
            photo_url: pPhoto || null,
          }])
        } else if (sb && currentOrg) {
          const row = {
            organisation_id: currentOrg.id, display_name: pName.trim(), sector: currentOrg.sector,
            risk_level: pRisk, notes: pNotes.trim() || null,
          }
          let { error } = await sb.from('participants')
            .insert((pPhoto ? { ...row, photo_url: pPhoto } : row) as never)
          if (error && pPhoto && /photo_url|column/i.test(error.message)) {
            // Pre-0016 database: save the participant, report the photo honestly.
            ;({ error } = await sb.from('participants').insert(row))
            if (!error) toast('error', 'Participant saved, but the photo needs migration 0016 (participants.photo_url). Add it from their profile after it is applied.')
          }
          if (error) throw new Error(error.message)
          await loadOrgData()
        }
        setPName(''); setPNotes(''); setPPhoto(''); setModal(null)
      }, demo ? 'Participant added to the demo.' : 'Participant added.')
    } catch { /* keep modal open */ }
  }

  const [sParticipant, setSParticipant] = useState(''); const [sWorker, setSWorker] = useState(''); const [sStart, setSStart] = useState(''); const [sEnd, setSEnd] = useState(''); const [sLocation, setSLocation] = useState(''); const [sError, setSError] = useState('')
  async function addShift() {
    if (!sStart || !sEnd) { setSError('Choose both a start and an end time.'); return }
    if (new Date(sEnd) <= new Date(sStart)) { setSError('Shift end must be after shift start.'); return }
    setSError('')
    try {
      await run(async () => {
        if (demo) {
          setDemoShifts((list) => [...list, {
            id: `s-${Date.now()}`, organisation_id: currentOrg!.id, participant_id: sParticipant || null,
            worker_id: sWorker || null, worker_name: sWorker ? memberName(sWorker) : 'Unassigned',
            starts_at: new Date(sStart).toISOString(), ends_at: new Date(sEnd).toISOString(),
            status: sWorker ? 'scheduled' : 'cover needed', location: sLocation.trim() || null,
          }])
        } else if (sb && currentOrg && session) {
          const { error } = await sb.from('shifts').insert({
            organisation_id: currentOrg.id, participant_id: sParticipant || null, worker_id: sWorker || null,
            starts_at: new Date(sStart).toISOString(), ends_at: new Date(sEnd).toISOString(),
            location: sLocation.trim() || null, status: 'scheduled',
          })
          if (error) throw new Error(error.message)
          await loadOrgData()
        }
        setSLocation(''); setModal(null)
      }, demo ? 'Shift added to the demo roster.' : 'Shift added to the roster.')
    } catch { /* keep modal open */ }
  }

  const [iTitle, setITitle] = useState(''); const [iSeverity, setISeverity] = useState('low'); const [iDesc, setIDesc] = useState(''); const [iParticipant, setIParticipant] = useState(''); const [iError, setIError] = useState('')
  async function reportIncident() {
    if (iTitle.trim().length < 4) { setIError('Give the incident a clear title (at least 4 characters).'); return }
    setIError('')
    try {
      await run(async () => {
        if (demo) {
          setDemoIncidents((list) => [{
            id: `i-${Date.now()}`, organisation_id: currentOrg!.id, participant_id: iParticipant || null,
            title: iTitle.trim(), description: iDesc.trim() || null, severity: iSeverity, status: 'open',
            created_at: new Date().toISOString(),
          }, ...list])
        } else if (sb && currentOrg && session) {
          const { error } = await sb.from('incidents').insert({
            organisation_id: currentOrg.id, participant_id: iParticipant || null, reported_by: session.user.id,
            title: iTitle.trim(), description: iDesc.trim() || null, severity: iSeverity,
          })
          if (error) throw new Error(error.message)
          await loadOrgData()
        }
        setITitle(''); setIDesc(''); setModal(null)
      }, demo ? 'Incident reported in the demo.' : 'Incident reported.')
    } catch { /* keep modal open */ }
  }

  async function markRead(n: Notification) {
    if (n.read_at) return
    if (demo) {
      setDemoNotifications((list) => list.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)))
      return
    }
    if (!sb) return
    const { error } = await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id).eq('user_id', session!.user.id)
    if (error) toast('error', error.message); else loadOrgData()
  }


  // ---- worker invites, roles, clock in/out ----
  const [invEmail, setInvEmail] = useState('')
  const [invRole, setInvRole] = useState('support_worker')
  const [invError, setInvError] = useState('')
  const [createdInvite, setCreatedInvite] = useState<Invitation | null>(null)
  const [memberToRemove, setMemberToRemove] = useState<Member | null>(null)
  const [participantToDelete, setParticipantToDelete] = useState<Participant | null>(null)
  const [clockNotes, setClockNotes] = useState<Record<string, string>>({})

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast('success', `${label} copied — send it to your worker however you like.`)
    } catch {
      toast('error', 'Copy failed — select the link and copy it manually.')
    }
  }

  async function createInvite() {
    if (!/^\S+@\S+\.\S+$/.test(invEmail.trim())) { setInvError('Enter a valid email address for the invitee.'); return }
    if (members.some((m) => m.email.toLowerCase() === invEmail.trim().toLowerCase())) {
      setInvError('That person is already a member of this organisation.'); return
    }
    if (pendingInvitations.some((i) => i.email.toLowerCase() === invEmail.trim().toLowerCase())) {
      setInvError('There is already a pending invite for that email — revoke it first to re-invite.'); return
    }
    setInvError('')
    try {
      await run(async () => {
        const token = newInviteToken()
        if (demo) {
          const inv: Invitation = {
            id: `inv-${Date.now()}`, organisation_id: currentOrg!.id, email: invEmail.trim().toLowerCase(),
            role: invRole, token, status: 'pending', invited_by: DEMO_ME,
            expires_at: new Date(Date.now() + 14 * 86400_000).toISOString(), created_at: new Date().toISOString(),
          }
          setDemoInvitations((list) => [inv, ...list])
          setCreatedInvite(inv)
        } else if (sb && currentOrg && session) {
          const { data, error } = await sb.from('invitations').insert({
            organisation_id: currentOrg.id, email: invEmail.trim().toLowerCase(),
            role: invRole, token, invited_by: session.user.id,
          }).select('*').single()
          if (error) throw new Error(error.message)
          setCreatedInvite(data as Invitation)
          await loadOrgData()
        }
        setInvEmail('')
      }, demo ? 'Demo invite created — copy the link below.' : 'Invite created — copy the link and send it to your worker.')
    } catch { /* keep modal open */ }
  }

  async function revokeInvite(inv: Invitation) {
    try {
      await run(async () => {
        if (demo) {
          setDemoInvitations((list) => list.map((i) => (i.id === inv.id ? { ...i, status: 'revoked' } : i)))
        } else if (sb) {
          const { error } = await sb.from('invitations').update({ status: 'revoked' }).eq('id', inv.id).eq('organisation_id', currentOrg!.id)
          if (error) throw new Error(error.message)
          await loadOrgData()
        }
      }, `Invite for ${inv.email} revoked.`)
    } catch { /* toast shown */ }
  }

  const adminCount = members.filter((m) => ['developer', 'org_admin'].includes(m.role)).length
  async function changeMemberRole(member: Member, role: string) {
    if (member.user_id === myUserId) { toast('error', 'You can’t change your own role — ask another admin.'); return }
    if (['developer', 'org_admin'].includes(member.role) && !['developer', 'org_admin'].includes(role) && adminCount <= 1) {
      toast('error', 'This is the last admin — promote someone else before demoting them.'); return
    }
    try {
      await run(async () => {
        if (demo) {
          setDemoMembers((list) => list.map((m) => (m.id === member.id ? { ...m, role } : m)))
        } else if (sb) {
          const { error } = await sb.from('memberships').update({ role }).eq('id', member.id).eq('organisation_id', currentOrg!.id)
          if (error) throw new Error(error.message)
          await loadOrgData()
        }
      }, `${member.name} is now ${roleLabel(role)}.`)
    } catch { /* toast shown */ }
  }

  async function removeMember(member: Member) {
    if (member.user_id === myUserId) { toast('error', 'You can’t remove yourself.'); return }
    if (['developer', 'org_admin'].includes(member.role) && adminCount <= 1) {
      toast('error', 'This is the last admin — promote someone else before removing them.'); return
    }
    try {
      await run(async () => {
        if (demo) {
          setDemoMembers((list) => list.filter((m) => m.id !== member.id))
        } else if (sb) {
          const { error } = await sb.from('memberships').delete().eq('id', member.id).eq('organisation_id', currentOrg!.id)
          if (error) throw new Error(error.message)
          await loadOrgData()
        }
        setMemberToRemove(null); setModal(null)
      }, `${member.name} removed from ${currentOrg?.name}.`)
    } catch { /* toast shown */ }
  }

  // Participant archive/delete: Org Admin/coordinator/developer only
  // (canWrite) — support workers can never delete. Org-scoped live writes
  // (id + organisation_id); RLS participants_write enforces the same roles.
  async function archiveParticipant(participant: Participant) {
    if (!canWrite) { toast('error', 'Only Org Admins and coordinators can archive participants.'); return }
    const nextStatus = participant.status === 'archived' ? 'active' : 'archived'
    try {
      await run(async () => {
        if (demo) {
          setDemoParticipants((list) => list.map((x) => x.id === participant.id ? { ...x, status: nextStatus } : x))
        } else if (sb && currentOrg) {
          const { data, error } = await sb.from('participants')
            .update({ status: nextStatus }).eq('id', participant.id)
            .eq('organisation_id', currentOrg.id).select('id')
          if (error) throw new Error(/status|column|schema cache/i.test(error.message)
            ? `Archive needs migration 0017 (participants.status) applied in Supabase. (${error.message})`
            : `Archive failed: ${error.message}`)
          if (!data?.length) throw new Error('No participant updated — row-level security blocked it for your role, or the record belongs to another organisation.')
          try { await sb.rpc('log_audit', { p_organisation_id: currentOrg.id, p_action: nextStatus === 'archived' ? 'participant_archived' : 'participant_restored', p_entity: 'participants', p_entity_id: participant.id, p_metadata: { summary: `${nextStatus === 'archived' ? 'Archived' : 'Restored'} participant ${participant.display_name}`, name: participant.display_name } }) } catch { /* audit best-effort */ }
          await loadOrgData()
        }
      }, `${participant.display_name} ${nextStatus === 'archived' ? 'archived in' : 'restored in'} ${currentOrg?.name}${demo ? ' (demo, this device)' : ''}.`)
    } catch { /* toast shown */ }
  }

  async function deleteParticipant(participant: Participant) {
    if (!canWrite) { toast('error', 'Only Org Admins and coordinators can delete participants.'); return }
    try {
      await run(async () => {
        if (demo) {
          setDemoParticipants((list) => list.filter((x) => x.id !== participant.id))
        } else if (sb && currentOrg) {
          const { data, error } = await sb.from('participants').delete()
            .eq('id', participant.id).eq('organisation_id', currentOrg.id).select('id')
          if (error) throw new Error(/foreign key|violates/i.test(error.message)
            ? `Delete blocked: ${participant.display_name} still has linked shifts/incidents/records in ${currentOrg.name}. Archive instead, or remove the linked records first. (${error.message})`
            : `Delete failed: ${error.message}`)
          if (!data?.length) throw new Error('No participant deleted — row-level security blocked it for your role, or the record belongs to another organisation.')
          try { await sb.rpc('log_audit', { p_organisation_id: currentOrg.id, p_action: 'participant_deleted', p_entity: 'participants', p_entity_id: participant.id, p_metadata: { summary: `Deleted participant ${participant.display_name}`, name: participant.display_name } }) } catch { /* audit best-effort */ }
          await loadOrgData()
        }
        setParticipantToDelete(null); setModal(null); go('participants')
      }, `${participant.display_name} deleted from ${currentOrg?.name}${demo ? ' (demo, this device)' : ''}. Other organisations are untouched.`)
    } catch { /* toast shown */ }
  }

  // Accept-invite preview once signed in (live) or in demo mode.
  useEffect(() => {
    if (!inviteToken) { setInviteInfo(null); return }
    if (demo) {
      const inv = demoInvitations.find((i) => i.token === inviteToken)
      if (inv) {
        setInviteInfo({
          organisation_name: demoOrgs.find((o) => o.id === inv.organisation_id)?.name ?? 'Organisation',
          role: inv.role, email: inv.email, email_match: true,
          status: inv.status === 'pending' && new Date(inv.expires_at) <= new Date() ? 'expired' : inv.status,
          expires_at: inv.expires_at,
        })
        setInviteError('')
      } else {
        setInviteInfo(null)
        setInviteError('Invitation not found in the demo. Create one under People → Workers, or sign in to accept a live invite.')
      }
      return
    }
    if (!sb || !session) return
    let cancelled = false
    ;(async () => {
      try {
        await ensureProfile(session)
        const { data, error } = await sb.rpc('get_invitation', { invite_token: inviteToken })
        if (cancelled) return
        if (error) throw new Error(error.message)
        const row = Array.isArray(data) ? data[0] : data
        if (!row) {
          setInviteInfo(null)
          setInviteError('Invitation not found. Check the link, or ask your coordinator for a new invite.')
        } else {
          setInviteInfo(row as InviteInfo)
          setInviteError('')
        }
      } catch (e) {
        if (!cancelled) setInviteError(e instanceof Error ? e.message : String(e))
      }
    })()
    return () => { cancelled = true }
  }, [inviteToken, demo, session]) // eslint-disable-line react-hooks/exhaustive-deps

  function clearInvite() {
    localStorage.removeItem('fs-invite')
    setInviteToken(''); setInviteInfo(null); setInviteError('')
  }

  async function acceptInvite() {
    if (!inviteToken) return
    setInviteBusy(true)
    try {
      if (demo) {
        const inv = demoInvitations.find((i) => i.token === inviteToken)
        if (!inv) throw new Error('Invitation not found in the demo.')
        if (inv.status !== 'pending') throw new Error(`This invitation is ${inv.status}.`)
        if (new Date(inv.expires_at) <= new Date()) throw new Error('This invitation has expired.')
        setDemoInvitations((list) => list.map((i) => (i.id === inv.id ? { ...i, status: 'accepted' } : i)))
        setOrgId(inv.organisation_id)
        toast('success', `Demo invite accepted — welcome to ${inviteInfo?.organisation_name ?? 'the organisation'} as ${roleLabel(inv.role)}.`)
      } else if (sb && session) {
        await ensureProfile(session)
        const { data, error } = await sb.rpc('accept_invitation', { invite_token: inviteToken })
        if (error) throw new Error(error.message)
        await loadMemberships(session)
        if (typeof data === 'string') setOrgId(data)
        toast('success', `Invite accepted — welcome to ${inviteInfo?.organisation_name ?? 'your organisation'} as ${roleLabel(inviteInfo?.role ?? 'member')}.`)
      }
      clearInvite()
      setPage('dashboard')
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : String(e))
    } finally { setInviteBusy(false) }
  }

  async function clockIn(shift: Shift) {
    if (readOnlyPreview) { toast('error', 'Read-only preview — you cannot clock in as this person.'); return }
    if (isSupportWorker && shift.worker_id !== effectiveUserId) {
      toast('error', 'That shift is not assigned to you.'); return
    }
    if (myOpenClock) {
      toast('error', 'You are already clocked in to another shift — clock out first.')
      return
    }
    const note = clockNotes[shift.id]?.trim() || null
    const gps = await captureGps()
    const gpsNote = gps ? `GPS ${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)} (±${Math.round(gps.accuracyMetres ?? 0)} m)` : null
    try {
      await run(async () => {
        if (demo) {
          setDemoClocks((list) => [{
            id: `c-${Date.now()}`, organisation_id: currentOrg!.id, shift_id: shift.id, worker_id: effectiveUserId,
            clock_in: new Date().toISOString(), clock_out: null,
            clock_in_note: [note, gpsNote].filter(Boolean).join(' · ') || null,
            clock_out_note: null, created_at: new Date().toISOString(),
            clock_in_latitude: gps?.latitude ?? null, clock_in_longitude: gps?.longitude ?? null,
            clock_in_accuracy_m: gps?.accuracyMetres ?? null,
          }, ...list])
          setDemoShifts((list) => list.map((s) => (s.id === shift.id ? { ...s, status: 'in_progress' } : s)))
        } else if (sb && currentOrg && session) {
          const base = {
            organisation_id: currentOrg.id, shift_id: shift.id, worker_id: session.user.id,
            clock_in_note: [note, gpsNote].filter(Boolean).join(' · ') || null,
          }
          let { error } = await sb.from('shift_clocks').insert({
            ...base,
            clock_in_latitude: gps?.latitude ?? null,
            clock_in_longitude: gps?.longitude ?? null,
            clock_in_accuracy_m: gps?.accuracyMetres ?? null,
            clock_in_gps_at: gps?.capturedAt ?? null,
          })
          if (error && /clock_in_latitude|clock_in_gps|column|schema cache/i.test(error.message)) {
            // Migration 0010 not applied yet: clock still works, GPS in note.
            ;({ error } = await sb.from('shift_clocks').insert(base))
          }
          if (error) throw new Error(error.message)
          const { error: statusErr } = await sb.from('shifts').update({ status: 'in_progress' }).eq('id', shift.id).eq('organisation_id', currentOrg!.id)
          if (statusErr) throw new Error(`Clocked in, but shift status did not update: ${statusErr.message}`)
          await loadOrgData()
        }
        setClockNotes((n) => ({ ...n, [shift.id]: '' }))
        setNowMs(Date.now())
      }, gps ? 'Clocked in with GPS location.' : 'Clocked in — GPS unavailable, no location faked.')
    } catch { /* toast shown */ }
  }

  async function clockOut(shift: Shift) {
    if (readOnlyPreview) { toast('error', 'Read-only preview — you cannot clock out as this person.'); return }
    const open = openClockFor(shift.id)
    if (!open) { toast('error', 'No open clock found for this shift.'); return }
    const note = clockNotes[shift.id]?.trim() || null
    const gps = await captureGps()
    const gpsNote = gps ? `GPS ${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)} (±${Math.round(gps.accuracyMetres ?? 0)} m)` : null
    try {
      await run(async () => {
        if (demo) {
          setDemoClocks((list) => list.map((c) => (c.id === open.id
            ? { ...c, clock_out: new Date().toISOString(),
                clock_out_note: [note, gpsNote].filter(Boolean).join(' · ') || null,
                clock_out_latitude: gps?.latitude ?? null, clock_out_longitude: gps?.longitude ?? null,
                clock_out_accuracy_m: gps?.accuracyMetres ?? null } : c)))
          setDemoShifts((list) => list.map((s) => (s.id === shift.id ? { ...s, status: 'completed' } : s)))
        } else if (sb) {
          const base = {
            clock_out: new Date().toISOString(),
            clock_out_note: [note, gpsNote].filter(Boolean).join(' · ') || null,
          }
          let { error } = await sb.from('shift_clocks').update({
            ...base,
            clock_out_latitude: gps?.latitude ?? null,
            clock_out_longitude: gps?.longitude ?? null,
            clock_out_accuracy_m: gps?.accuracyMetres ?? null,
            clock_out_gps_at: gps?.capturedAt ?? null,
          }).eq('id', open.id).eq('organisation_id', currentOrg!.id)
          if (error && /clock_out_latitude|clock_out_gps|column|schema cache/i.test(error.message)) {
            ;({ error } = await sb.from('shift_clocks').update(base).eq('id', open.id).eq('organisation_id', currentOrg!.id))
          }
          if (error) throw new Error(error.message)
          const { error: statusErr } = await sb.from('shifts').update({ status: 'completed' }).eq('id', shift.id).eq('organisation_id', currentOrg!.id)
          if (statusErr) throw new Error(`Clocked out, but shift status did not update: ${statusErr.message}`)
          await loadOrgData()
        }
        setClockNotes((n) => ({ ...n, [shift.id]: '' }))
      }, demo ? 'Clocked out (demo).' : 'Clocked out — timesheet entry saved.')
    } catch { /* toast shown */ }
  }

  function ClockedInNow() {
    if (!openClocks.length) return null
    return (
      <div className="card card-top p-5">
        <div className="flex items-center gap-2.5">
          <span className="rounded-2xl p-2.5" style={{ background: '#dcfce7' }}><Timer size={20} color="#15803d" /></span>
          <h2 className="font-extrabold text-lg">Clocked in now ({openClocks.length})</h2>
        </div>
        <div className="mt-2">
          {openClocks.map((c) => {
            const shift = shifts.find((s) => s.id === c.shift_id)
            return (
              <div key={c.id} className="flex flex-wrap items-center gap-3 py-3 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-white font-extrabold shrink-0"
                  style={{ background: 'linear-gradient(135deg,#16a34a,#06b6d4)' }}>{initials(memberName(c.worker_id))}</div>
                <div className="flex-1 min-w-[180px]">
                  <div className="font-bold">{memberName(c.worker_id)}</div>
                  <div className="text-[13px]" style={{ color: 'var(--muted)' }}>
                    {shift ? `${participantName(shift.participant_id)} · ${fmtTime(shift.starts_at)} – ${fmtTime(shift.ends_at)}${shift.location ? ` · ${shift.location}` : ''}` : 'Shift details unavailable'}
                  </div>
                </div>
                <Badge text={`In since ${fmtTime(c.clock_in)} · ${fmtElapsed(c.clock_in, nowMs)}`} tone="green" />
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  function MyShiftCard({ s }: { s: Shift }) {
    const open = openClockFor(s.id)
    const done = s.status === 'completed'
    return (
      <div className="card card-top p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-extrabold text-lg">{participantName(s.participant_id)}</div>
            <div className="text-sm mt-0.5" style={{ color: 'var(--muted)' }}>
              {fmtDT(s.starts_at)} – {fmtTime(s.ends_at)}{s.location ? ` · ${s.location}` : ''}
            </div>
          </div>
          <Badge text={cap(s.status)} tone={statusTone(s.status)} />
        </div>
        {open && (
          <p className="text-sm font-semibold mt-3" style={{ color: '#15803d' }}>
            Clocked in at {fmtTime(open.clock_in)} · elapsed {fmtElapsed(open.clock_in, nowMs)}
            {open.clock_in_note ? ` · “${open.clock_in_note}”` : ''}
          </p>
        )}
        {!done && (
          <div className="flex flex-col sm:flex-row gap-2.5 mt-4">
            <input key={`${s.id}-${open ? 'out' : 'in'}`} className="input flex-1"
              placeholder={open ? 'Clock-out note (optional)' : 'Clock-in note (optional)'}
              defaultValue={clockNotes[s.id] ?? ''}
              onInput={(e) => { clockNotes[s.id] = (e.target as HTMLInputElement).value }} />
            {open ? (
              <button className="btn-primary" disabled={busy || readOnlyPreview} onClick={() => clockOut(s)}>
                <Square size={16} />Clock out
              </button>
            ) : (
              <button className="btn-primary" disabled={busy || !!myOpenClock || readOnlyPreview} onClick={() => clockIn(s)}
                title={myOpenClock ? 'Clock out of your current shift first' : undefined}>
                <Play size={16} />Clock in
              </button>
            )}
          </div>
        )}
        {done && <p className="text-sm mt-3" style={{ color: 'var(--muted)' }}>Completed — clock times are saved for timesheets.</p>}
        <div className="flex flex-wrap gap-2 mt-4">
          {s.location && (
            <a className="btn-ghost !py-2" href={directionsUrl(s.location) ?? undefined} target="_blank" rel="noreferrer">
              Directions
            </a>)}
          {s.participant_id && (
            <button className="btn-ghost !py-2" onClick={() => openParticipant(s.participant_id!)}>
              Participant profile
            </button>)}
          <button className="btn-ghost !py-2" onClick={() => go('voice-notes')}>Progress note / handover</button>
          <button className="btn-ghost !py-2" onClick={() => setModal('incident')}>Report incident</button>
        </div>
        <p className="text-xs mt-3" style={{ color: 'var(--muted)' }}>
          Clock in/out captures GPS with your permission and shows accuracy. If location is denied,
          no location is faked — add a clock note explaining arrival/departure.
        </p>
      </div>
    )
  }

  const go = (id: string) => {
    // Registry ids resolve to their bespoke screen key so every caller
    // (nav, palette, in-page links) lands on the same route.
    const resolved = resolvePageId(id)
    const target = pageById(resolved)?.bespoke ?? resolved
    setPage(target); setSidebarOpen(false); setPaletteOpen(false); window.scrollTo({ top: 0 })
    setRecent(recordRecent(target))
  }
  const togglePin = (id: string) =>
    setPinned((list) => savePinned(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))

  // ---- page-local state ----
  const [pSearch, setPSearch] = useState(''); const [pFilter, setPFilter] = useState('all')
  const [wSearch, setWSearch] = useState('')
  const [iFilter, setIFilter] = useState('all')
  const [rosterView, setRosterView] = useState<'board' | 'list'>('board')
  const [selParticipant, setSelParticipant] = useState<string>('')
  const [selWorker, setSelWorker] = useState<string>('')
  const [selIncident, setSelIncident] = useState<string>('')
  const [drawerShift, setDrawerShift] = useState<Shift | null>(null)
  const [rosterWorker, setRosterWorker] = useState('all')
  const [rosterParticipant, setRosterParticipant] = useState('all')
  const [rosterStatus, setRosterStatus] = useState('all')
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ Home: true, Today: true, People: true, Operations: true })
  const [pinned, setPinned] = useState<string[]>(() => loadPinned())
  const [recent, setRecent] = useState<string[]>(() => loadRecent())
  const [followDone, setFollowDone] = useState<Record<string, boolean>>({})
  const [liveEco, setLiveEco] = useState<Record<string, any[]>>({})
  const [ecoWarning, setEcoWarning] = useState('')
  useEffect(() => {
    if (!live || !sb || !currentOrg) return
    let cancelled = false
    ;(async () => {
      const tables = ['participant_goals','credentials','tasks','leave_requests','announcements','activity_events','incident_follow_ups']
      const out: Record<string, any[]> = {}
      let missing = false
      for (const t of tables) {
        const { data, error } = await sb.from(t).select('*').eq('organisation_id', currentOrg.id).limit(200)
        if (error) { missing = true; out[t] = [] } else out[t] = data ?? []
      }
      if (!cancelled) {
        setLiveEco(out)
        setEcoWarning(missing ? 'Ecosystem detail tables need supabase/migrations/0004_ecosystem_core.sql run in the Supabase SQL Editor, then exposed in Integrations → Data API settings.' : '')
      }
    })()
    return () => { cancelled = true }
  }, [live, currentOrg?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // Tenant isolation on org switch: nothing selected, searched, previewed or
  // loaded under the previous organisation may render under the new one.
  const prevOrgIdRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    const id = currentOrg?.id
    if (prevOrgIdRef.current === undefined) { prevOrgIdRef.current = id; return }
    if (prevOrgIdRef.current === id) return
    prevOrgIdRef.current = id
    resetOrgScopedState()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentOrg?.id])
  function resetOrgScopedState() {
    setSelParticipant(''); setSelWorker(''); setSelIncident('')
    setPSearch(''); setWSearch(''); setPaletteQuery(''); setPaletteOpen(false)
    setDrawerShift(null); setModal(null); setPreviewAs(null)
    setLiveEco({}); setEcoWarning(''); setFollowDone({})
    setLiveParticipants([]); setLiveShifts([]); setLiveIncidents([])
    setLiveAudit([]); setLiveMembers([]); setLiveInvitations([]); setLiveClocks([])
    setAiChat([]); setAiInput('')
  }
  const openParticipant = (id: string) => { setSelParticipant(id); go('ParticipantDetail') }
  const openWorker = (id: string) => { setSelWorker(id); go('WorkerDetail') }
  const openIncident = (id: string) => { setSelIncident(id); go('IncidentDetail') }
  const shiftConflicts = useMemo(() => {
    const bad = new Set<string>()
    const byWorker = new Map<string, Shift[]>()
    shifts.filter((x) => x.worker_id && x.status !== 'cancelled').forEach((x) => {
      const list = byWorker.get(x.worker_id!) ?? []; list.push(x); byWorker.set(x.worker_id!, list)
    })
    byWorker.forEach((list) => {
      const sorted = [...list].sort((a,b)=>a.starts_at.localeCompare(b.starts_at))
      for (let i=0;i<sorted.length;i++) for (let j=i+1;j<sorted.length;j++) {
        if (new Date(sorted[j].starts_at) < new Date(sorted[i].ends_at)) { bad.add(sorted[i].id); bad.add(sorted[j].id) }
      }
    })
    return bad
  }, [shifts])
  const [weekOffset, setWeekOffset] = useState(0)
  const [aiInput, setAiInput] = useState('')
  const [aiChat, setAiChat] = useState<{ role: 'user' | 'ai'; text: string; provider?: string; model?: string; sources?: { source: string; heading: string }[] }[]>([])
  const [aiLive, setAiLive] = useState<boolean | null>(null) // null = checking
  const [aiProviders, setAiProviders] = useState<{ cloudflare: boolean; groq: boolean; gemini: boolean } | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  useEffect(() => {
    if (page !== 'ai' || aiLive !== null) return
    let cancelled = false
    fetch('/api/ai/health')
      .then(async (r) => {
        const data = r.ok ? await r.json().catch(() => null) : null
        if (!cancelled) {
          setAiLive(!!data?.aiConfigured)
          if (data?.providers) setAiProviders({
            cloudflare: !!data.providers.cloudflare,
            groq: !!data.providers.groq,
            gemini: !!data.providers.gemini,
          })
        }
      })
      .catch(() => { if (!cancelled) setAiLive(false) })
    return () => { cancelled = true }
  }, [page, aiLive])
  const paletteRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (paletteOpen) setTimeout(() => paletteRef.current?.focus(), 30) }, [paletteOpen])

  function offlineAiAnswer(q: string) {
    const lower = q.toLowerCase()
    if (lower.includes('cover') || lower.includes('unassigned') || lower.includes('roster'))
      return `Offline summary: ${shifts.filter((s) => /cover/i.test(s.status)).length} shift(s) currently need cover. Check Rostering → week board for the unassigned cards highlighted in red.`
    if (lower.includes('incident') || lower.includes('risk')) {
      const sev = ['critical', 'high', 'medium', 'low']
        .map((s) => ({ s, n: incidents.filter((i) => i.status === 'open' && i.severity === s).length }))
        .filter((x) => x.n > 0).map((x) => `${x.n} ${x.s}`).join(', ')
      return `Offline summary: ${openIncidents} incident(s) are open${sev ? ` (${sev} severity)` : ''}. Open Safety & Compliance → Incidents to review them.`
    }
    if (lower.includes('funding') || lower.includes('ndis') || lower.includes('plan'))
      return 'Offline summary: funding tracking is on the roadmap (Money & Funding → Funding Tracker). Once connected, Forge AI will forecast plan burn-rate and flag overspend risk early.'
    if (lower.includes('compliance') || lower.includes('credential') || lower.includes('expir'))
      return 'Offline summary: credential expiry tracking is on the roadmap (Safety & Compliance → My Credentials). Forge AI will alert you before WWVP and First Aid lapse.'
    return `Offline summary: I can see ${participants.length} participants, ${upcomingShifts.length} upcoming shifts and ${openIncidents} open incidents in ${currentOrg?.name ?? 'your organisation'}. Live AI is unavailable right now, so this is a canned summary, not model reasoning.`
  }

  async function askAi(prompt: string) {
    const q = prompt.trim()
    if (!q || aiBusy) return
    setAiInput('')
    const history = [...aiChat, { role: 'user' as const, text: q }]
    setAiChat(history)
    // Aggregates only — no participant names or details ever leave the browser.
    const coverNeeded = shifts.filter((s) => /cover/i.test(s.status)).length
    const context = `Organisation: ${currentOrg?.name ?? 'not selected'} (${currentOrg ? sectorLabel(currentOrg.sector) : 'unknown sector'}). Participants: ${participants.length}. Upcoming shifts: ${upcomingShifts.length}. Shifts needing cover: ${coverNeeded}. Open incidents: ${openIncidents} of ${incidents.length} total. Mode: ${demo ? 'demo data' : 'live data'}.`
    setAiBusy(true)
    try {
      // Organisation context for per-org AI quotas: the Worker only trusts
      // organisation_id after verifying this session token's membership.
      const orgId = currentOrg?.id ?? ''
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(session?.access_token ? { authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          messages: history.slice(-20).map((m) => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text.slice(0, 2000) })),
          context,
          ...(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orgId)
            ? { organisation_id: orgId } : {}),
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.reply) throw new Error(data?.error || `AI request failed (${res.status})`)
      setAiLive(true)
      setAiChat((c) => [...c, { role: 'ai', text: data.reply, provider: data.provider, model: data.model, sources: Array.isArray(data.sources) ? data.sources : undefined }])
    } catch (err) {
      setAiLive(false)
      toast('error', err instanceof Error ? err.message : 'Live AI unavailable — showing offline summary.')
      setAiChat((c) => [...c, { role: 'ai', text: offlineAiAnswer(q) }])
    } finally {
      setAiBusy(false)
    }
  }

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  function ShiftRow({ s }: { s: Shift }) {
    return (
      <button className="w-full text-left flex items-center gap-4 py-3.5 border-b last:border-0 hover:bg-blue-500/5 rounded-xl px-1" style={{ borderColor: 'var(--border)' }}
        onClick={() => setDrawerShift(s)} aria-label={`Shift details for ${participantName(s.participant_id)}`}>
        <div className="rounded-2xl p-2.5 shrink-0" style={{ background: '#dbeafe' }}><CalendarClock size={19} color="#2563eb" /></div>
        <div className="flex-1 min-w-0">
          <div className="font-bold truncate">{participantName(s.participant_id)}</div>
          <div className="text-[13px] truncate" style={{ color: 'var(--muted)' }}>
            {fmtDT(s.starts_at)} – {fmtTime(s.ends_at)}{s.location ? ` · ${s.location}` : ''} · {s.worker_name ?? memberName(s.worker_id)}
          </div>
        </div>
        <Badge text={cap(s.status)} tone={statusTone(s.status)} />
        {shiftConflicts.has(s.id) && <Badge text="Overlap" tone="red" />}
      </button>
    )
  }
  function IncidentRow({ i }: { i: Incident }) {
    const bar = i.severity === 'critical' || i.severity === 'high' ? '#dc2626' : i.severity === 'medium' ? '#f59e0b' : '#22c55e'
    return (
      <div className="flex gap-4 py-3.5 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
        <div className="w-1.5 rounded-full shrink-0" style={{ background: bar }} />
        <div className="flex-1 min-w-0">
          <div className="font-bold">{i.title}</div>
          <div className="text-[13px]" style={{ color: 'var(--muted)' }}>
            {participantName(i.participant_id)} · {fmtDT(i.created_at)}
          </div>
          {i.description && <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>{i.description}</p>}
        </div>
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <Badge text={`${cap(i.severity)} severity`} tone={riskTone(i.severity)} />
          <Badge text={cap(i.status)} tone={statusTone(i.status)} />
        </div>
      </div>
    )
  }

  // ── Distinct home per assigned role ──────────────────────────────────────
  // Every role lands on a different dashboard with only its own work:
  // owner/admin = organisation + approvals, coordinator = cover & follow-ups,
  // support worker = my shifts/clock, participant = my supports in plain
  // language, family = upcoming supports & updates. Nav is filtered the same.
  function RoleHome() {
    const cover = shifts.filter((x) => /cover/i.test(x.status) && new Date(x.ends_at) >= new Date())
    const mine = shifts.filter((x) => x.worker_id === myUserId && new Date(x.ends_at) >= new Date())
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    const todayMine = mine.filter((x) => new Date(x.starts_at).toDateString() === new Date().toDateString() || x.status === 'in_progress')
    const nextShift = mine[0]
    const roleName = roleLabel(myRole || 'member')
    const cfg: Record<string, {
      eyebrow: string; title: string; subtitle: string; gradient: string
      stats: { label: string; value: string | number }[]
      actions: { label: string; icon: LucideIcon; chip: string; act: () => void }[]
      focusTitle: string; focus: string[]
    }> = {
      developer: {
        eyebrow: 'Platform owner', gradient: HEROES.ai,
        title: `${greeting}, ${firstName} — platform control`,
        subtitle: 'You approve organisations, assign roles and keep every tenant isolated. Each organisation only ever sees its own data.',
        stats: [{ label: 'Organisations', value: myOrgs.length },
          { label: 'Approval queue', value: pendingQueue.length },
          { label: 'Open incidents', value: openIncidents }],
        actions: [
          { label: 'Approval queue', icon: UserPlus, chip: '#fef3c7', act: () => go('workers') },
          { label: 'Organisations', icon: Building2, chip: '#dbeafe', act: () => go('organisations') },
          { label: 'Audit log', icon: ScrollText, chip: '#ede9fe', act: () => go('audit') },
          { label: 'Ask Forge AI', icon: Sparkles, chip: '#cffafe', act: () => go('ai') },
        ],
        focusTitle: 'Owner controls',
        focus: ['Approve or reject access requests and assign the exact role.',
          'Invite people directly with a pre-assigned role — links are email-bound.',
          'Suspend a member to cut their access instantly; RLS does the rest.',
          'New organisations need your approval before they exist.'],
      },
      org_admin: {
        eyebrow: 'Organisation owner / admin', gradient: HEROES.dashboard,
        title: `${greeting}, ${firstName} — ${currentOrg?.name ?? 'your organisation'}`,
        subtitle: 'Staffing, compliance, funding and risk for your organisation only. You approve every person and assign every role.',
        stats: [{ label: 'Participants', value: participants.length },
          { label: 'Team', value: members.length },
          { label: 'Approval queue', value: pendingQueue.length },
          { label: 'Open incidents', value: openIncidents }],
        actions: [
          { label: 'Approve people', icon: UserPlus, chip: '#fef3c7', act: () => go('workers') },
          { label: 'Add participant', icon: Users, chip: '#dbeafe', act: () => setModal('participant') },
          { label: 'Roster', icon: CalendarRange, chip: '#dcfce7', act: () => go('roster') },
          { label: 'Claims centre', icon: Receipt, chip: '#ede9fe', act: () => go('claims-centre') },
        ],
        focusTitle: 'Needs your decision',
        focus: [`${pendingQueue.length} access request${pendingQueue.length === 1 ? '' : 's'} waiting for approval.`,
          `${cover.length} upcoming shift${cover.length === 1 ? '' : 's'} need cover.`,
          `${openIncidents} open incident${openIncidents === 1 ? '' : 's'} to review.`,
          `${pendingInvitations.length} invite${pendingInvitations.length === 1 ? '' : 's'} not yet accepted.`],
      },
      coordinator: {
        eyebrow: 'Coordinator control room', gradient: HEROES.default,
        title: `${greeting}, ${firstName} — today’s operations`,
        subtitle: 'Cover, follow-ups and reviews first. You run the roster; the owner controls who has access and their roles.',
        stats: [{ label: 'Need cover', value: cover.length },
          { label: 'Upcoming shifts', value: upcomingShifts.length },
          { label: 'Open incidents', value: openIncidents },
          { label: 'Clocked in', value: openClocks.length }],
        actions: [
          { label: 'Fill cover', icon: CalendarClock, chip: '#fee2e2', act: () => go('roster-optimiser') },
          { label: 'Roster board', icon: CalendarRange, chip: '#dcfce7', act: () => go('roster') },
          { label: 'Incidents', icon: TriangleAlert, chip: '#fef3c7', act: () => go('incidents') },
          { label: 'Participants', icon: Users, chip: '#dbeafe', act: () => go('participants') },
        ],
        focusTitle: 'Coordinator focus',
        focus: [`${cover.length} shift${cover.length === 1 ? '' : 's'} need cover — optimiser ranks eligible workers.`,
          `${openClocks.length} worker${openClocks.length === 1 ? '' : 's'} clocked in right now.`,
          `${openIncidents} open incident${openIncidents === 1 ? '' : 's'} needing follow-up.`,
          'Credential expiries block rostering — check the compliance centre.'],
      },
      support_worker: {
        eyebrow: 'Support worker', gradient: HEROES.training,
        title: `${greeting}, ${firstName} — your shifts`,
        subtitle: 'Your assigned participants and shifts only: roster, GPS clock, care plans, notes, incidents, handover, availability, timesheets, training and safety tools. No admin, no finance, no unassigned records.',
        stats: [{ label: 'Shifts today', value: todayMine.length },
          { label: 'Upcoming', value: mine.length },
          { label: 'Clocked in', value: myOpenClock ? fmtElapsed(myOpenClock.clock_in, nowMs) : 'No' },
          { label: 'Unread', value: unread }],
        actions: [
          { label: 'My shifts & clock', icon: Timer, chip: '#cffafe', act: () => go('my-shifts') },
          { label: 'My participants', icon: Users, chip: '#dbeafe', act: () => go('participants') },
          { label: 'Progress note', icon: FileText, chip: '#dcfce7', act: () => go('voice-notes') },
          { label: 'Report incident', icon: TriangleAlert, chip: '#fee2e2', act: () => setModal('incident') },
          { label: 'First Aid Hub', icon: ShieldCheck, chip: '#fee2e2', act: () => go('first-aid-hub') },
          { label: 'Medication reference', icon: FileText, chip: '#ede9fe', act: () => go('medication-reference') },
          { label: 'Availability & leave', icon: Palmtree, chip: '#fef3c7', act: () => go('availability-swaps') },
          { label: 'Training & credentials', icon: GraduationCap, chip: '#cffafe', act: () => go('WorkerCredentials') },
        ],
        focusTitle: 'Your day',
        focus: [nextShift
            ? `Next: ${participantName(nextShift.participant_id)} · ${fmtDT(nextShift.starts_at)}${nextShift.location ? ` · ${nextShift.location}` : ''}`
            : 'No upcoming shifts rostered to you yet.',
          myOpenClock ? `Clocked in for ${fmtElapsed(myOpenClock.clock_in, nowMs)} — clock out when you finish.` : 'Clock in from My Shifts when you arrive.',
          'Write shift notes before they lock; report incidents straight away.',
          'Offline? Notes and clocks queue on your phone and sync later.'],
      },
      participant: {
        eyebrow: 'My supports', gradient: HEROES.funding,
        title: `${greeting}, ${firstName}`,
        subtitle: 'Your supports, your goals and your messages — in plain language. You only see information about you.',
        stats: [{ label: 'Upcoming supports', value: upcomingShifts.length },
          { label: 'Unread messages', value: unread }],
        actions: [
          { label: 'My upcoming supports', icon: CalendarClock, chip: '#dcfce7', act: () => go('FamilyDashboard') },
          { label: 'Messages', icon: Bell, chip: '#fef3c7', act: () => go('notifications') },
          { label: 'Accessibility', icon: HeartHandshake, chip: '#dbeafe', act: () => go('accessibility') },
        ],
        focusTitle: 'Good to know',
        focus: ['Your support team shares updates here after each visit.',
          'Tell your coordinator if a time does not suit you.',
          'You choose what family members can see — ask us to change it any time.',
          'Easy Read versions of your rights and complaints process are available.'],
      },
      family: {
        eyebrow: 'Family view', gradient: HEROES.funding,
        title: `${greeting}, ${firstName}`,
        subtitle: 'Upcoming supports and updates for your loved one — only what they have consented to share with you.',
        stats: [{ label: 'Upcoming supports', value: upcomingShifts.length },
          { label: 'Unread updates', value: unread }],
        actions: [
          { label: 'Upcoming supports', icon: CalendarClock, chip: '#dcfce7', act: () => go('FamilyDashboard') },
          { label: 'Updates', icon: Bell, chip: '#fef3c7', act: () => go('notifications') },
          { label: 'Accessibility', icon: HeartHandshake, chip: '#dbeafe', act: () => go('accessibility') },
        ],
        focusTitle: 'Family focus',
        focus: ['See who is rostered and when, before each support.',
          'Progress updates appear here in plain language.',
          'Plan review dates and funding remaining, when shared with you.',
          'Message the coordinator if something changes at home.'],
      },
    }
    const c = cfg[myRole] ?? cfg.support_worker
    return (
      <div className="space-y-5">
        <Hero gradient={c.gradient} eyebrow={`${c.eyebrow} · ${currentOrg?.name ?? ''}${demo ? ' · DEMO' : ''}`}
          title={c.title} subtitle={c.subtitle} stats={c.stats} />
        <div className="flex flex-wrap items-center gap-2">
          <Badge text={`Your role: ${roleName}`} tone="purple" />
          <Badge text={demo ? 'Demo preview — switch roles in the sidebar' : 'Assigned by the organisation owner'} tone="blue" />
          {pendingQueue.length > 0 && isAdmin &&
            <button className="pill" onClick={() => go('workers')}>{pendingQueue.length} waiting for approval →</button>}
        </div>
        <div className="card card-top p-5">
          <h2 className="font-extrabold text-lg">Quick actions for {roleName}</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            {c.actions.map((q) => (
              <button key={q.label} onClick={q.act}
                className="rounded-2xl border p-4 text-left hover:-translate-y-0.5 transition-transform min-h-[96px]"
                style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
                <span className="inline-flex rounded-xl p-2.5" style={{ background: q.chip }}>
                  <q.icon size={20} color="#1e3a8a" /></span>
                <span className="block font-bold text-sm mt-2.5">{q.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="card p-5">
            <h2 className="font-extrabold text-lg">{c.focusTitle}</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {c.focus.map((f, i) => <li key={i} className="flex gap-2.5">
                <CheckCircle2 size={17} color="#16a34a" className="shrink-0 mt-0.5" /><span>{f}</span></li>)}
            </ul>
          </div>
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-lg">
                {['support_worker'].includes(myRole) ? 'Your upcoming shifts'
                  : ['participant', 'family'].includes(myRole) ? 'Upcoming supports'
                  : 'Upcoming shifts'}</h2>
              <button className="text-sm font-bold text-blue-600"
                onClick={() => go(myRole === 'support_worker' ? 'my-shifts' : 'roster')}>View all</button>
            </div>
            {(myRole === 'support_worker' ? mine : upcomingShifts).length
              ? (myRole === 'support_worker' ? mine : upcomingShifts).slice(0, 4)
                  .map((s) => <ShiftRow key={s.id} s={s} />)
              : <p className="text-sm py-4" style={{ color: 'var(--muted)' }}>
                  Nothing upcoming yet — new supports appear here as soon as they are rostered.</p>}
          </div>
        </div>
      </div>
    )
  }

  function DashboardPage() {
    const byStatus = ['confirmed', 'scheduled', 'in_progress', 'cover needed', 'completed'].map((st) => ({
      st, n: shifts.filter((s) => s.status.toLowerCase() === st).length,
    })).filter((x) => x.n > 0)
    const total = Math.max(1, byStatus.reduce((a, x) => a + x.n, 0))
    const colours: Record<string, string> = { confirmed: '#22c55e', scheduled: '#2563eb', in_progress: '#06b6d4', 'cover needed': '#ef4444', completed: '#94a3b8' }
    let acc = 0
    const donut = byStatus.length
      ? `conic-gradient(${byStatus.map((x) => { const from = (acc / total) * 360; acc += x.n; return `${colours[x.st]} ${from}deg ${(acc / total) * 360}deg` }).join(',')})`
      : 'conic-gradient(#e2e8f0 0deg 360deg)'
    const sev = ['low', 'medium', 'high', 'critical'].map((sv) => ({ sv, n: incidents.filter((i) => i.severity === sv).length }))
    const sevMax = Math.max(1, ...sev.map((x) => x.n))
    const quick = [
      { label: 'Add participant', icon: Users, chip: '#dbeafe', act: () => setModal('participant') },
      { label: 'Add shift', icon: CalendarRange, chip: '#dcfce7', act: () => setModal('shift') },
      { label: 'Report incident', icon: TriangleAlert, chip: '#fee2e2', act: () => setModal('incident') },
      { label: 'Ask Forge AI', icon: Sparkles, chip: '#ede9fe', act: () => go('ai') },
      { label: 'View roster', icon: CalendarClock, chip: '#fef3c7', act: () => go('roster') },
      canInvite
        ? { label: 'Invite worker', icon: UserPlus, chip: '#ede9fe', act: () => { setCreatedInvite(null); setModal('invite') } }
        : { label: 'My Shifts', icon: Timer, chip: '#cffafe', act: () => go('my-shifts') },
    ]
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.dashboard} eyebrow={currentOrg ? `${currentOrg.name} · ${sectorLabel(currentOrg.sector)}` : 'ForgeSync'}
          title={`${greeting}, ${firstName}`}
          subtitle="Predict funding risks, automate compliance, and empower every role from workers to families — in one modern system."
          stats={[
            { label: 'Participants', value: participants.length },
            { label: 'Upcoming shifts', value: upcomingShifts.length },
            { label: 'Open incidents', value: openIncidents },
          ]}
          cta={{ label: 'Add shift', onClick: () => setModal('shift') }} />
        {loadingData ? (
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{[1, 2, 3, 4].map((n) => <div key={n} className="skeleton h-32" />)}</div>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Kpi icon={Users} chip="#dbeafe" label="Participants" value={participants.length} sub={currentOrg ? `In ${currentOrg.name}` : ''} />
            <Kpi icon={UserRound} chip="#dcfce7" label={live ? 'Team members' : 'Workers'} value={workers.length} sub={`${openClocks.length} clocked in now · ${pendingInvitations.length} pending invite${pendingInvitations.length === 1 ? '' : 's'}`} />
            <Kpi icon={TriangleAlert} chip="#fee2e2" label="Open incidents" value={openIncidents} sub={openIncidents ? 'Needs coordinator review' : 'All clear'} />
            <Kpi icon={CalendarClock} chip="#fef3c7" label="Upcoming shifts" value={upcomingShifts.length} sub={`${shifts.filter((s) => /cover/i.test(s.status)).length} need cover`} />
          </div>
        )}
        {layoutBoard('dashboard')}
        {!safeMode && currentOrg && featureOn(appConfig, 'customJsPanel')
          && currentCustomCode.js.trim() && (
          <div className="card p-4 mt-5">
            <div className="font-extrabold mb-1">Custom JS — {currentOrg.name}</div>
            <p className="text-[13px] mb-3" style={{ color: 'var(--muted)' }}>
              Sandboxed panel from Code Studio. It cannot see sign-in or care data.
            </p>
            <SandboxFrame title="Custom JS panel" html="" css="" js={currentCustomCode.js}
              orgName={currentOrg.name} sector={currentOrg.sector} role={myRole} theme={theme}
              className="w-full h-56 rounded-2xl border bg-white" style={{ borderColor: 'var(--border)' }} />
          </div>
        )}
        {currentOrg && (() => {
          const profile = profileFor(currentOrg.id)
          const { pct, missing } = orgCompleteness(currentOrg, profile, orgCounts(currentOrg))
          const due = [
            profile.insuranceExpiry && `Insurance expires ${profile.insuranceExpiry}`,
            profile.policyReviewDate && `Policy review ${profile.policyReviewDate}`,
          ].filter(Boolean) as string[]
          return (
            <section className="card card-top p-5" aria-label={`Organisation snapshot for ${currentOrg.name}`}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-extrabold text-lg">{currentOrg.name} snapshot</h2>
                <Badge text={sectorLabel(currentOrg.sector)} tone="blue" />
                <Badge text={`${pct}% set up`} tone={pct >= 80 ? 'green' : 'amber'} />
                <button className="btn-ghost ml-auto !py-2" onClick={() => go('organisation-profile')}>
                  Organisation Profile <ArrowRight size={15} />
                </button>
              </div>
              <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-4 text-sm">
                <div><div className="font-bold">Workforce</div>
                  <div style={{ color: 'var(--muted)' }}>{members.length} members · {openClocks.length} clocked in · {pendingInvitations.length} pending invites</div></div>
                <div><div className="font-bold">Quality &amp; safety</div>
                  <div style={{ color: 'var(--muted)' }}>{openIncidents} open incidents · {participants.length} participants</div></div>
                <div><div className="font-bold">Compliance due</div>
                  <div style={{ color: 'var(--muted)' }}>{due.length ? due.join(' · ') : 'No insurance/policy dates recorded yet'}</div></div>
                <div><div className="font-bold">Services</div>
                  <div style={{ color: 'var(--muted)' }}>{profile.services.length ? profile.services.slice(0, 3).join(', ') : 'Not recorded yet'}{missing.length ? ` · Missing: ${missing[0]}` : ''}</div></div>
              </div>
            </section>
          )
        })()}
        {canWrite && <ClockedInNow />}
        {(() => {
          const myToday = shifts
            .filter((sh) => sh.worker_id === myUserId)
            .filter((sh) => sh.status === 'in_progress' || new Date(sh.starts_at).toDateString() === new Date().toDateString())
            .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
          return myToday.length ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-lg">My shift today</h2>
                <button className="text-sm font-bold text-blue-600" onClick={() => go('my-shifts')}>All my shifts</button>
              </div>
              <div className="grid lg:grid-cols-2 gap-4">{myToday.map((sh) => <MyShiftCard key={sh.id} s={sh} />)}</div>
            </section>
          ) : null
        })()}
        <div className="card card-top p-5">
          <h2 className="font-extrabold text-lg">Quick Actions</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mt-4">
            {quick.map((q) => (
              <button key={q.label} onClick={q.act} className="rounded-2xl border p-4 text-left hover:-translate-y-0.5 transition-transform"
                style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
                <span className="inline-flex rounded-xl p-2.5" style={{ background: q.chip }}><q.icon size={20} color="#1e3a8a" /></span>
                <span className="block font-bold text-sm mt-2.5">{q.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid xl:grid-cols-5 gap-5">
          <div className="card p-5 xl:col-span-3">
            <div className="flex items-center justify-between"><h2 className="font-extrabold text-lg">Upcoming shifts</h2>
              <button className="text-sm font-bold text-blue-600" onClick={() => go('roster')}>Open roster</button></div>
            {upcomingShifts.length ? upcomingShifts.slice(0, 5).map((s) => <ShiftRow key={s.id} s={s} />)
              : <p className="text-sm py-4" style={{ color: 'var(--muted)' }}>No upcoming shifts. Add one from Quick Actions.</p>}
          </div>
          <div className="card p-5 xl:col-span-2">
            <h2 className="font-extrabold text-lg">Shifts by status</h2>
            <div className="flex items-center gap-5 mt-4">
              <div className="rounded-full shrink-0" style={{ width: 118, height: 118, background: donut, WebkitMask: 'radial-gradient(circle, transparent 56%, #000 57%)', mask: 'radial-gradient(circle, transparent 56%, #000 57%)' }} />
              <div className="space-y-2 text-sm">
                {byStatus.length ? byStatus.map((x) => (
                  <div key={x.st} className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded" style={{ background: colours[x.st] }} />
                    <span className="capitalize">{x.st.replace(/_/g, ' ')}</span><b>{x.n}</b>
                  </div>
                )) : <span style={{ color: 'var(--muted)' }}>No shifts yet</span>}
              </div>
            </div>
            <h3 className="font-extrabold mt-6">Incidents by severity</h3>
            <div className="space-y-2.5 mt-3">
              {sev.map((x) => (
                <div key={x.sv} className="flex items-center gap-3 text-sm">
                  <span className="w-16 capitalize" style={{ color: 'var(--muted)' }}>{x.sv}</span>
                  <div className="flex-1 h-3 rounded-full" style={{ background: 'var(--surface-2)' }}>
                    <div className="h-3 rounded-full" style={{ width: `${(x.n / sevMax) * 100}%`, background: x.sv === 'critical' || x.sv === 'high' ? '#dc2626' : x.sv === 'medium' ? '#f59e0b' : '#22c55e' }} />
                  </div>
                  <b className="w-6 text-right">{x.n}</b>
                </div>
              ))}
            </div>
          </div>
        </div>
        {(() => {
          const expiring = demo ? demoCredentials.filter((c) => c.organisation_id === currentOrg?.id && c.status !== 'verified') : []
          const cover = shifts.filter((x) => /cover/i.test(x.status))
          const overdueFu = demo ? ecoIncidents.filter((i) => i.organisation_id === currentOrg?.id)
            .flatMap((i) => i.follow_ups.filter((f) => !f.done && new Date(f.due_at) < new Date())) : []
          const setup = [
            { id:'org', label:'Organisation created', done: myOrgs.length > 0 },
            { id:'team', label:'Invite your team', done: members.length > 1 },
            { id:'participants', label:'Add participants', done: participants.length > 0 },
            { id:'roster', label:'Publish a roster', done: shifts.length > 0 },
            { id:'clock', label:'First clock in/out', done: clocks.length > 0 },
            { id:'ai', label:'Ask Forge AI', done: aiChat.length > 0 },
          ]
          const setupPct = Math.round((setup.filter((x) => x.done).length / setup.length) * 100)
          const trend = Array.from({ length: 14 }, (_, i) => {
            const d = new Date(); d.setDate(d.getDate() - (13 - i))
            return { label: d.toLocaleDateString('en-AU', { day: 'numeric' }),
              value: incidents.filter((x) => new Date(x.created_at).toDateString() === d.toDateString()).length,
              color: '#dc2626' }
          })
          const fundingRows = demo ? ecoParticipants.filter((x) => x.organisation_id === currentOrg?.id)
            .map((x) => ({ label: x.display_name, value: x.funding_budget ? Math.round((x.funding_used / x.funding_budget) * 100) : 0,
              display: `${x.funding_budget ? Math.round((x.funding_used / x.funding_budget) * 100) : 0}%`, color: '#0f766e' }))
            .sort((a,b)=>b.value-a.value).slice(0,5) : []
          const roleRows = Object.entries(members.reduce<Record<string, number>>((acc, m) => { acc[roleLabel(m.role)] = (acc[roleLabel(m.role)] ?? 0) + 1; return acc }, {}))
            .map(([label, value]) => ({ label, value, color: '#7c3aed' }))
          const announcements = demo ? demoAnnouncements.filter((a) => a.organisation_id === currentOrg?.id)
            : (liveEco.announcements ?? [])
          const activity = demo ? demoActivity.filter((a) => a.organisation_id === currentOrg?.id)
            : (liveEco.activity_events ?? []).map((a:any)=>({id:a.id,actor:a.actor_id?'Team member':'System',summary:a.summary,created_at:a.created_at,risk:'normal'}))
          return (
            <>
              {(cover.length > 0 || expiring.length > 0 || overdueFu.length > 0 || shiftConflicts.size > 0) && (
                <div className="card p-5" style={{ borderColor: '#f59e0b' }}>
                  <h2 className="font-extrabold text-lg flex items-center gap-2"><TriangleAlert size={20} color="#d97706" />Compliance & cover alerts</h2>
                  <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3 mt-4 text-sm">
                    <button className="rounded-2xl border p-4 text-left" style={{borderColor:'var(--border)'}} onClick={()=>go('CoverNeededBoard')}>
                      <b className="text-xl">{cover.length}</b><br/>shifts need cover</button>
                    <button className="rounded-2xl border p-4 text-left" style={{borderColor:'var(--border)'}} onClick={()=>go('CredentialExpiryCentre')}>
                      <b className="text-xl">{expiring.length}</b><br/>credentials expiring/expired{demo?'':' (demo detail)'}</button>
                    <button className="rounded-2xl border p-4 text-left" style={{borderColor:'var(--border)'}} onClick={()=>go('incidents')}>
                      <b className="text-xl">{overdueFu.length}</b><br/>overdue incident follow-ups</button>
                    <button className="rounded-2xl border p-4 text-left" style={{borderColor:'var(--border)'}} onClick={()=>go('roster')}>
                      <b className="text-xl">{shiftConflicts.size}</b><br/>shifts in worker overlap conflicts</button>
                  </div>
                </div>
              )}
              <div className="grid xl:grid-cols-3 gap-5">
                <InfoCard title="Setup checklist">
                  <div className="flex items-center gap-4 mb-3"><ProgressRing value={setupPct} label="set up" />
                    <p className="text-sm" style={{color:'var(--muted)'}}>{setup.filter((x)=>x.done).length} of {setup.length} steps complete for {currentOrg?.name}.</p></div>
                  <Checklist items={setup} />
                  {setup.some((x) => !x.done) && (
                    <div className="flex flex-wrap gap-2 mt-4">
                      {!setup.find((x) => x.id === 'team')?.done &&
                        <button className="btn-ghost !py-2" onClick={() => go('workers')}>Invite team →</button>}
                      {!setup.find((x) => x.id === 'participants')?.done &&
                        <button className="btn-ghost !py-2" onClick={() => go('participants')}>Add participants →</button>}
                      {!setup.find((x) => x.id === 'roster')?.done &&
                        <button className="btn-ghost !py-2" onClick={() => go('roster')}>Publish roster →</button>}
                      {!setup.find((x) => x.id === 'clock')?.done &&
                        <button className="btn-ghost !py-2" onClick={() => go('my-shifts')}>Clock in →</button>}
                      {!setup.find((x) => x.id === 'ai')?.done &&
                        <button className="btn-ghost !py-2" onClick={() => go('ai')}>Ask Forge AI →</button>}
                    </div>
                  )}
                  {setup.every((x) => x.done) &&
                    <p className="text-sm font-semibold mt-3" style={{ color: '#15803d' }}>Setup complete — your organisation is live in ForgeSync.</p>}
                </InfoCard>
                <InfoCard title="Incidents — last 14 days"><BarChart bars={trend} height={150} /></InfoCard>
                <InfoCard title="Workforce by role"><HBars rows={roleRows} /></InfoCard>
              </div>
              <div className="grid xl:grid-cols-3 gap-5">
                <InfoCard title="Funding utilisation (top 5)">
                  {fundingRows.length ? <HBars rows={fundingRows} /> : <p className="text-sm" style={{color:'var(--muted)'}}>Live funding plans in Money & Funding → Funding Tracker.</p>}
                  <button className="btn-ghost mt-4" onClick={()=>go('FundingTracker')}>Funding Tracker <ArrowRight size={15}/></button>
                </InfoCard>
                <InfoCard title="Announcements">
                  {announcements.length ? announcements.slice(0,3).map((a:any)=>(
                    <div key={a.id} className="py-2.5 border-b last:border-0" style={{borderColor:'var(--border)'}}>
                      <div className="font-bold text-sm flex gap-2 items-center"><Megaphone size={15} color="#2563eb"/>{a.title}{a.pinned && <Badge text="Pinned" tone="amber"/>}</div>
                      <p className="text-sm mt-1" style={{color:'var(--muted)'}}>{a.body}</p>
                      <div className="text-xs mt-1" style={{color:'var(--muted)'}}>{a.author ?? 'Admin'} · {fmtDT(a.created_at)}</div>
                    </div>)) : <p className="text-sm" style={{color:'var(--muted)'}}>No announcements yet.</p>}
                  <button className="btn-ghost mt-3" onClick={()=>go('Announcements')}>All announcements <ArrowRight size={15}/></button>
                </InfoCard>
                <InfoCard title="Activity feed">
                  {activity.length ? <Timeline items={activity.slice(0,5).map((a:any)=>({at:a.created_at,actor:a.actor,event:a.summary,tone:a.risk==='high'?'red':'blue'}))} />
                    : <p className="text-sm" style={{color:'var(--muted)'}}>Activity appears here as the team works.</p>}
                  <button className="btn-ghost mt-3" onClick={()=>go('ActivityFeed')}>Full activity feed <ArrowRight size={15}/></button>
                </InfoCard>
              </div>
            </>
          )
        })()}
        <div className="card p-5">
          <div className="flex items-center justify-between"><h2 className="font-extrabold text-lg">Recent incidents</h2>
            <button className="text-sm font-bold text-blue-600" onClick={() => go('incidents')}>View all</button></div>
          {incidents.length ? incidents.slice(0, 3).map((i) => <IncidentRow key={i.id} i={i} />)
            : <p className="text-sm py-4" style={{ color: 'var(--muted)' }}>No incidents reported. Good news travels fast here too.</p>}
        </div>
      </div>
    )
  }

  function ParticipantsPage() {
    const filtered = participants.filter((p) =>
      (pFilter === 'all' || (p.status ?? 'active') === pFilter || p.risk_level === pFilter) &&
      p.display_name.toLowerCase().includes(pSearch.toLowerCase()))
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.default} eyebrow="People" title={isSupportWorker ? 'My participants' : 'Participants'}
          subtitle={isSupportWorker ? 'Only participants assigned to your shifts. Care needs, goals, risks, behaviour strategies, authorised medication, allergies and emergency information — no funding or admin.' : 'Privacy-safe cards — contact details and NDIS numbers stay in the record, never on the card.'}
          stats={[{ label: isSupportWorker ? 'Assigned participants' : 'Participants', value: participants.length }, { label: 'High risk', value: participants.filter((p) => p.risk_level === 'high').length }]}
          cta={canWrite ? { label: 'Add participant', onClick: () => setModal('participant') } : undefined} />
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2" color="#94a3b8" />
            <input className="input !pl-10" placeholder="Search participants…" value={pSearch} onChange={(e) => setPSearch(e.target.value)} />
          </div>
          {['all', 'active', 'review', 'high'].map((f) => (
            <button key={f} className={`pill ${pFilter === f ? 'pill-active' : ''}`} onClick={() => setPFilter(f)}>
              {f === 'all' ? 'All' : f === 'high' ? 'High risk' : cap(f)}
            </button>
          ))}
        </div>
        {canWrite && <button className="btn-primary" onClick={() => setShowParticipantIntake(true)}>Participant intake</button>}
        {isSupportWorker && <p className="text-sm" style={{ color: 'var(--muted)' }}>Support workers cannot create participants. Ask your coordinator if an assigned participant is missing.</p>}
        {filtered.length ? (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((p) => {
              const next = upcomingShifts.find((s) => s.participant_id === p.id)
              const ecoP: any = demo ? ecoParticipants.find((x) => x.id === p.id) : null
              return (
                <div key={p.id} className="card card-top p-5 cursor-pointer hover:-translate-y-0.5 transition-transform" role="button" tabIndex={0}
                  onClick={() => openParticipant(p.id)} onKeyDown={(e) => { if (e.key === 'Enter') openParticipant(p.id) }}
                  aria-label={`Open ${p.display_name}`}>
                  <div className="flex items-start gap-3.5">
                    <Avatar name={p.display_name} photoUrl={p.photo_url} size={48} shape="rounded" tone="blue" />
                    <div className="min-w-0">
                      <div className="font-extrabold truncate">{p.display_name}</div>
                      <div className="text-[13px]" style={{ color: 'var(--muted)' }}>{sectorLabel(p.sector)}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-4">
                    <Badge text={`${cap(p.risk_level ?? 'low')} risk`} tone={riskTone(p.risk_level)} />
                    <Badge text={cap(p.status ?? 'active')} tone={statusTone(p.status ?? 'active')} />
                  </div>
                  {p.goal && <p className="text-sm mt-3" style={{ color: 'var(--muted)' }}><b style={{ color: 'var(--text)' }}>Goal:</b> {p.goal}</p>}
                  <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>
                    <b style={{ color: 'var(--text)' }}>Next shift:</b> {next ? fmtDT(next.starts_at) : 'Not rostered'}
                  </p>
                  {ecoP && !isSupportWorker && <div className="mt-3"><div className="flex justify-between text-xs font-semibold" style={{color:'var(--muted)'}}>
                    <span>{ecoP.funding_type}</span><span>{Math.round((ecoP.funding_used/ecoP.funding_budget)*100)}% used</span></div>
                    <ProgressBar value={(ecoP.funding_used/ecoP.funding_budget)*100} tone={(ecoP.funding_used/ecoP.funding_budget)>0.85?'red':'blue'} /></div>}
                  {ecoP && isSupportWorker && (
                    <p className="text-sm mt-3" style={{ color: 'var(--muted)' }}>
                      <b style={{ color: 'var(--text)' }}>Support needs:</b> {ecoP.support_needs?.join(', ') || 'See care plan'}
                      {ecoP.suburb ? ` · ${ecoP.suburb}` : ''}
                    </p>)}
                  <div className="flex items-center gap-2 mt-3">
                    <span className="text-sm font-bold text-blue-600">Open profile <ArrowRight size={14} className="inline" /></span>
                    <span className="flex-1" />
                    {canWrite && (
                      <button className="btn-ghost !py-1.5 !px-2.5 text-[13px]" style={{ color: '#b91c1c' }}
                        aria-label={`Delete ${p.display_name}`}
                        onClick={(e) => { e.stopPropagation(); setParticipantToDelete(p); setModal('delete-participant') }}>
                        <Trash2 size={14} />Delete
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : <Empty title="No participants match" sub={participants.length ? 'Try a different search or filter.' : isSupportWorker ? 'No participants are assigned to your shifts in the current assignment window yet.' : 'Add your first participant to get started.'} />}
      </div>
    )
  }

  function WorkersPage() {
    const filtered = members.filter((m) =>
      `${m.name} ${m.email} ${roleLabel(m.role)}`.toLowerCase().includes(wSearch.toLowerCase()))
    const roleOptions = APP_ROLES.filter((r) => r !== 'developer' || myRole === 'developer')
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.training} eyebrow="People" title="Workers"
          subtitle="No open access: you invite people or approve their request, and you assign every role. Suspended members see nothing."
          stats={[
            { label: 'Team members', value: members.length },
            { label: 'Pending invites', value: pendingInvitations.length },
            { label: 'Clocked in', value: openClocks.length },
          ]}
          cta={canInvite ? { label: 'Invite worker', onClick: () => { setCreatedInvite(null); setInvError(''); setModal('invite') } } : undefined} />
        {teamWarning && live && (
          <div className="card p-4 text-sm font-medium" style={{ borderColor: '#f59e0b' }}>{teamWarning}</div>
        )}
        {isAdmin && (
          <div className="card card-top p-5" style={{ borderColor: pendingQueue.length ? '#f59e0b' : undefined }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-extrabold text-lg">Approval queue ({pendingQueue.length})</h2>
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  Nobody gets access by signing up. Approve here and assign the role, or reject — either way they see no data until you approve.{demo ? ' Demo queue.' : ''}
                </p>
              </div>
              <Badge text={pendingQueue.length ? 'Action needed' : 'All decided'} tone={pendingQueue.length ? 'amber' : 'green'} />
            </div>
            {pendingQueue.length ? pendingQueue.map((req) => (
              <div key={req.id} className="flex flex-wrap items-center gap-3 py-3.5 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                <span className="rounded-2xl p-2.5 shrink-0" style={{ background: '#fef3c7' }}><UserPlus size={19} color="#b45309" /></span>
                <div className="flex-1 min-w-[200px]">
                  <div className="font-bold">{req.full_name ?? req.email}
                    {req.kind === 'create_org' && <span style={{ color: 'var(--muted)' }}> — new organisation “{req.org_name}”</span>}</div>
                  <div className="text-[13px]" style={{ color: 'var(--muted)' }}>
                    {req.email} · requested {roleLabel(req.requested_role)} · {fmtDT(req.created_at)}
                    {req.message ? ` · “${req.message}”` : ''}
                  </div>
                </div>
                {req.kind === 'join_org' && (
                  <label className="text-[13px] font-bold">Assign role
                    <select className="input !w-auto ml-2" aria-label={`Role to assign to ${req.email}`}
                      value={assignRoles[req.id] ?? req.requested_role}
                      onChange={(e) => setAssignRoles((a) => ({ ...a, [req.id]: e.target.value }))}>
                      {APP_ROLES.filter((r) => r !== 'developer' || myRole === 'developer')
                        .map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                    </select></label>
                )}
                <button className="btn-primary" disabled={busy} onClick={() => decideRequest(req, true)}>Approve</button>
                <button className="btn-ghost" disabled={busy} onClick={() => decideRequest(req, false)}>Reject</button>
              </div>
            )) : <p className="text-sm py-3" style={{ color: 'var(--muted)' }}>No pending requests. Share an invite link, or give people your organisation code ({currentOrg?.slug}) to request access.</p>}
          </div>
        )}
        {canWrite && <div className="flex flex-wrap gap-2"><button className="btn-primary" onClick={() => setShowWorkerIntake(true)}>Worker intake / onboarding</button></div>}
        {!canInvite && (
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Your role ({roleLabel(myRole)}) can view the team. Coordinators and admins send invites and manage roles.
          </p>
        )}
        <div className="relative max-w-md">
          <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2" color="#94a3b8" />
          <input className="input !pl-10" placeholder="Search team…" value={wSearch} onChange={(e) => setWSearch(e.target.value)} />
        </div>
        {filtered.length ? (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((m) => {
              const clock = openClocks.find((c) => c.worker_id === m.user_id)
              const isSelf = m.user_id === myUserId
              return (
                <div key={m.id} className="card card-top p-5">
                  <div className="flex items-start gap-3.5">
                    <Avatar name={m.name} photoUrl={m.user_id === session?.user.id && myAvatar ? myAvatar : m.avatar_url} size={48} shape="rounded" tone="purple" />
                    <div className="min-w-0">
                      <div className="font-extrabold truncate">{m.name}{isSelf ? ' (you)' : ''}</div>
                      <div className="text-[13px] truncate" style={{ color: 'var(--muted)' }}>{m.email || roleLabel(m.role)}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-4">
                    <Badge text={roleLabel(m.role)} tone="purple" />
                    <Badge text={cap(m.status)} tone={statusTone(m.status)} />
                    {clock && <Badge text={`Clocked in · ${fmtElapsed(clock.clock_in, nowMs)}`} tone="green" />}
                  </div>
                  <p className="text-sm mt-3" style={{ color: 'var(--muted)' }}>
                    {m.credentials}{m.hours ? <> · <b style={{ color: 'var(--text)' }}>{m.hours} hrs</b> rostered this week</> : null}
                  </p>
                  {isAdmin && !isSelf && (
                    <div className="flex gap-2 mt-4">
                      <select className="input flex-1" aria-label={`Role for ${m.name}`} value={m.role}
                        onChange={(e) => changeMemberRole(m, e.target.value)}>
                        {roleOptions.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                      </select>
                      <button className="btn-ghost" aria-label={`${m.status === 'suspended' ? 'Reactivate' : 'Suspend'} ${m.name}`}
                        onClick={() => setMemberStatus(m, m.status === 'suspended' ? 'active' : 'suspended')}>
                        {m.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                      </button>
                      <button className="btn-ghost" aria-label={`Remove ${m.name}`}
                        onClick={() => { setMemberToRemove(m); setModal('remove-member') }}>
                        <Trash2 size={16} />Remove
                      </button>
                    </div>
                  )}
                  {isAdmin && isSelf && (
                    <p className="text-xs mt-4" style={{ color: 'var(--muted)' }}>Your role can only be changed by another admin.</p>
                  )}
                  <button className="btn-ghost w-full mt-4" onClick={() => openWorker(m.user_id)}>Open worker profile <ArrowRight size={15} /></button>
                </div>
              )
            })}
          </div>
        ) : <Empty title="No team members match" sub={members.length ? 'Try a different search.' : 'Invite your first worker to build the team.'} />}
        {canInvite && (
          <div className="card card-top p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-extrabold text-lg">Pending invitations</h2>
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  Links expire after 14 days. Anyone holding a link can accept it once signed in — revoke it if it leaks.
                </p>
              </div>
              <button className="btn-primary" onClick={() => { setCreatedInvite(null); setInvError(''); setModal('invite') }}>
                <UserPlus size={17} />Invite worker
              </button>
            </div>
            {pendingInvitations.length ? (
              <div className="mt-2">
                {pendingInvitations.map((inv) => (
                  <div key={inv.id} className="flex flex-wrap items-center gap-3 py-3.5 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <span className="rounded-2xl p-2.5 shrink-0" style={{ background: '#ede9fe' }}><Mail size={19} color="#6d28d9" /></span>
                    <div className="flex-1 min-w-[190px]">
                      <div className="font-bold break-all">{inv.email}</div>
                      <div className="text-[13px]" style={{ color: 'var(--muted)' }}>
                        {roleLabel(inv.role)} · expires {fmtDT(inv.expires_at)}
                      </div>
                    </div>
                    <Badge text="Pending" tone="amber" />
                    <button className="btn-ghost" onClick={() => copyText(inviteLink(inv.token), 'Invite link')}>
                      <Copy size={15} />Copy link
                    </button>
                    <button className="btn-ghost" disabled={busy} onClick={() => revokeInvite(inv)}>Revoke</button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm py-4" style={{ color: 'var(--muted)' }}>No pending invitations.</p>
            )}
          </div>
        )}
      </div>
    )
  }

  function RosterPage() {
    const monday = new Date()
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + weekOffset * 7)
    monday.setHours(0, 0, 0, 0)
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return d })
    const sameDay = (iso: string, d: Date) => new Date(iso).toDateString() === d.toDateString()
    const rosterShifts = shifts.filter((x) =>
      (rosterWorker === 'all' || (rosterWorker === 'unassigned' ? !x.worker_id : x.worker_id === rosterWorker)) &&
      (rosterParticipant === 'all' || x.participant_id === rosterParticipant) &&
      (rosterStatus === 'all' || x.status === rosterStatus))
    const shiftColour = (s: Shift) => /cover/i.test(s.status) ? '#ef4444' : /confirm/i.test(s.status) ? '#22c55e' : /complete/i.test(s.status) ? '#94a3b8' : '#2563eb'
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.default} eyebrow="Operations" title={isSupportWorker ? 'My roster' : 'Rostering'}
          subtitle={isSupportWorker ? 'Your assigned shifts only, with directions and GPS clock in/out. Unassigned shifts and other workers are not shown.' : 'Week board first — unassigned shifts glow red until covered. Switch to list view any time.'}
          stats={isSupportWorker ? [{ label: 'My shifts', value: shifts.length }, { label: 'Upcoming', value: upcomingShifts.length }] : [{ label: 'Shifts', value: shifts.length }, { label: 'Need cover', value: shifts.filter((s) => /cover/i.test(s.status)).length }]}
          cta={canWrite ? { label: 'Add shift', onClick: () => setModal('shift') } : undefined} />
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-ghost !px-3" onClick={() => setWeekOffset((w) => w - 1)} aria-label="Previous week"><ChevronLeft size={17} /></button>
          <button className="pill" onClick={() => setWeekOffset(0)}>This week</button>
          <button className="btn-ghost !px-3" onClick={() => setWeekOffset((w) => w + 1)} aria-label="Next week"><ChevronRight size={17} /></button>
          <span className="font-bold">{fmtDay(days[0])} – {fmtDay(days[6])}</span>
          <span className="flex-1" />
          {(['board', 'list'] as const).map((v) => (
            <button key={v} className={`pill ${rosterView === v ? 'pill-active' : ''}`} onClick={() => setRosterView(v)}>{cap(v)} view</button>
          ))}
        </div>
        {isSupportWorker && <p className="text-sm" style={{ color: 'var(--muted)' }}>Need a change? Use Availability & Swaps or message your coordinator — support workers do not edit the roster.</p>}
        {canWrite && <ClockedInNow />}
        <div className="flex flex-wrap gap-3">
          {!isSupportWorker && (
            <select className="input !w-auto" aria-label="Filter by worker" value={rosterWorker} onChange={(e)=>setRosterWorker(e.target.value)}>
              <option value="all">All workers</option><option value="unassigned">Unassigned</option>
              {members.map((m)=><option key={m.user_id} value={m.user_id}>{m.name}</option>)}
            </select>)}
          <select className="input !w-auto" aria-label="Filter by participant" value={rosterParticipant} onChange={(e)=>setRosterParticipant(e.target.value)}>
            <option value="all">{isSupportWorker ? 'My assigned participants' : 'All participants'}</option>
            {participants.map((x)=><option key={x.id} value={x.id}>{x.display_name}</option>)}
          </select>
          <select className="input !w-auto" aria-label="Filter by status" value={rosterStatus} onChange={(e)=>setRosterStatus(e.target.value)}>
            <option value="all">All statuses</option>
            {['scheduled','confirmed','in_progress','cover needed','completed','cancelled'].map((x)=><option key={x} value={x}>{cap(x)}</option>)}
          </select>
          {(rosterWorker!=='all'||rosterParticipant!=='all'||rosterStatus!=='all') &&
            <button className="pill" onClick={()=>{setRosterWorker('all');setRosterParticipant('all');setRosterStatus('all')}}>Clear filters</button>}
        </div>
        {(() => {
          const pool = shifts.filter((x) => /cover/i.test(x.status) || !x.worker_id)
            .filter((x) => new Date(x.ends_at) >= new Date()).sort((a,b)=>a.starts_at.localeCompare(b.starts_at))
          return !isSupportWorker && pool.length ? (
            <div className="card p-5" style={{ borderColor: '#ef4444' }}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-extrabold text-lg flex items-center gap-2"><TriangleAlert size={20} color="#dc2626" />Cover-needed pool ({pool.length})</h2>
                <button className="btn-ghost" onClick={()=>go('CoverNeededBoard')}>Open cover board <ArrowRight size={15}/></button>
              </div>
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
                {pool.slice(0,6).map((x)=>(
                  <button key={x.id} className="rounded-2xl border p-4 text-left hover:bg-red-500/5" style={{borderColor:'var(--border)'}} onClick={()=>setDrawerShift(x)}>
                    <div className="font-extrabold">{participantName(x.participant_id)}</div>
                    <div className="text-sm" style={{color:'var(--muted)'}}>{fmtDT(x.starts_at)} – {fmtTime(x.ends_at)}{x.location?` · ${x.location}`:''}</div>
                    <div className="mt-2"><Badge text="Cover needed" tone="red" /></div>
                  </button>))}
              </div>
            </div>
          ) : null
        })()}
        {rosterView === 'board' ? (
          <div className="overflow-x-auto pb-2">
            <div className="grid grid-cols-7 gap-3 min-w-[980px]">
              {days.map((d) => {
                const dayShifts = rosterShifts.filter((s) => sameDay(s.starts_at, d)).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
                const isToday = d.toDateString() === new Date().toDateString()
                return (
                  <div key={d.toISOString()} className="rounded-3xl border p-3 min-h-[180px]"
                    style={{ borderColor: isToday ? '#38bdf8' : 'var(--border)', background: isToday ? 'rgba(56,189,248,.08)' : 'var(--surface)' }}>
                    <div className="text-[12px] font-extrabold uppercase tracking-wide" style={{ color: isToday ? '#0284c7' : 'var(--muted)' }}>
                      {d.toLocaleDateString('en-AU', { weekday: 'short' })} {d.getDate()}{isToday ? ' · Today' : ''}
                    </div>
                    <div className="text-[11px] font-semibold mt-1" style={{ color: 'var(--muted)' }}>
                      {dayShifts.length} shifts · {(dayShifts.reduce((a,x)=>a+(new Date(x.ends_at).getTime()-new Date(x.starts_at).getTime()),0)/3600000).toFixed(1)} hrs · {new Set(dayShifts.map((x)=>x.worker_id).filter(Boolean)).size} workers
                    </div>
                    <div className="space-y-2.5 mt-3">
                      {dayShifts.map((s) => (
                        <div key={s.id} className="rounded-2xl border-l-4 p-3 text-[13px] cursor-pointer hover:shadow-md transition-shadow" role="button" tabIndex={0}
                          onClick={() => setDrawerShift(s)} onKeyDown={(e)=>{if(e.key==='Enter')setDrawerShift(s)}}
                          style={{ borderLeftColor: shiftColour(s), background: 'var(--surface-2)', borderTop: '1px solid var(--border)', borderRight: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                          <div className="font-extrabold">{fmtTime(s.starts_at)} – {fmtTime(s.ends_at)}</div>
                          <div className="font-semibold mt-0.5">{participantName(s.participant_id)}</div>
                          <div style={{ color: 'var(--muted)' }}>{s.worker_name ?? memberName(s.worker_id)}</div>
                          {s.location && <div style={{ color: 'var(--muted)' }}>{s.location}</div>}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <Badge text={cap(s.status)} tone={statusTone(s.status)} />
                            {shiftConflicts.has(s.id) && <Badge text="⚠ Overlap" tone="red" />}
                            {s.worker_id === myUserId && s.status !== 'completed' && (
                              openClockFor(s.id)
                                ? <button className="pill" disabled={busy} onClick={(e) => { e.stopPropagation(); clockOut(s) }}><Square size={13} /> Clock out · {fmtElapsed(openClockFor(s.id)!.clock_in, nowMs)}</button>
                                : <button className="pill" disabled={busy || !!myOpenClock} onClick={(e) => { e.stopPropagation(); clockIn(s) }}><Play size={13} /> Clock in</button>
                            )}
                          </div>
                        </div>
                      ))}
                      {!dayShifts.length && <div className="text-[13px] py-3 text-center" style={{ color: 'var(--muted)' }}>No shifts</div>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="card p-5">
            {rosterShifts.length ? [...rosterShifts].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((s) => <ShiftRow key={s.id} s={s} />)
              : <p className="text-sm" style={{ color: 'var(--muted)' }}>No shifts yet.</p>}
          </div>
        )}
      </div>
    )
  }

  function IncidentsPage() {
    const filtered = incidents.filter((i) => iFilter === 'all' || i.status === iFilter || i.severity === iFilter)
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.incidents} eyebrow="Safety & Compliance" title="Incidents"
          subtitle="Report fast, review properly. Severity colours match the original — the follow-through is better."
          stats={[{ label: 'Open', value: openIncidents }, { label: 'Total', value: incidents.length }]}
          cta={{ label: 'Report incident', onClick: () => setModal('incident') }} />
        <div className="flex flex-wrap gap-2.5">
          {[['all', 'All'], ['open', 'Open'], ['in review', 'In review'], ['closed', 'Closed'], ['high', 'High severity']].map(([v, l]) => (
            <button key={v} className={`pill ${iFilter === v ? 'pill-active' : ''}`} onClick={() => setIFilter(v)}>{l}</button>
          ))}
        </div>
        {filtered.length ? (
          <div className="grid lg:grid-cols-2 gap-4">
            {filtered.map((i) => (
              <div key={i.id} className="card p-5 cursor-pointer hover:-translate-y-0.5 transition-transform" role="button" tabIndex={0}
                onClick={() => openIncident(i.id)} onKeyDown={(e) => { if (e.key === 'Enter') openIncident(i.id) }}
                style={{ borderTop: `4px solid ${i.severity === 'high' || i.severity === 'critical' ? '#dc2626' : i.severity === 'medium' ? '#f59e0b' : '#22c55e'}` }}>
                <div className="flex items-start justify-between gap-3">
                  <div className="font-extrabold">{i.title}</div>
                  <Badge text={cap(i.status)} tone={statusTone(i.status)} />
                </div>
                <div className="text-[13px] mt-1" style={{ color: 'var(--muted)' }}>{participantName(i.participant_id)} · {fmtDT(i.created_at)}</div>
                {i.description && <p className="text-sm mt-2.5" style={{ color: 'var(--muted)' }}>{i.description}</p>}
                <div className="mt-3.5 flex items-center gap-2"><Badge text={`${cap(i.severity)} severity`} tone={riskTone(i.severity)} />
                  <span className="text-sm font-bold text-blue-600">Open incident <ArrowRight size={14} className="inline" /></span></div>
              </div>
            ))}
          </div>
        ) : <Empty title="No incidents here" sub="Nothing matches this filter. Report an incident if something happened." />}
      </div>
    )
  }

  function NotificationsPage() {
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.default} eyebrow="Today" title="Notifications"
          subtitle="One source of truth — the bell badge and this list always agree."
          stats={[{ label: 'Unread', value: unread }, { label: 'Total', value: notifications.length }]} />
        {unread > 0 && (
          <div className="flex justify-end">
            <button className="btn-ghost" disabled={busy} onClick={async () => {
              const unreadList = notifications.filter((n) => !n.read_at)
              if (demo) {
                setDemoNotifications((list) => list.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })))
                toast('success', `Marked ${unreadList.length} notifications read (demo).`)
              } else if (sb) {
                const { error } = await sb.from('notifications')
                  .update({ read_at: new Date().toISOString() })
                  .in('id', unreadList.map((n) => n.id))
                  .eq('user_id', session!.user.id)
                if (error) toast('error', error.message)
                else { toast('success', `Marked ${unreadList.length} notifications read.`); loadOrgData() }
              }
            }}>Mark all {unread} as read</button>
          </div>
        )}
        {notifications.length ? (
          <div className="card p-2 sm:p-3">
            {notifications.map((n) => (
              <button key={n.id} onClick={() => markRead(n)} className="w-full text-left flex gap-4 p-4 rounded-2xl hover:bg-slate-500/5">
                <span className="rounded-2xl p-2.5 h-fit shrink-0" style={{ background: n.read_at ? '#e2e8f0' : '#cffafe' }}>
                  <Bell size={19} color={n.read_at ? '#64748b' : '#0891b2'} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className={`block font-bold ${n.read_at ? 'opacity-60' : ''}`}>{n.title}</span>
                  {n.body && <span className="block text-sm" style={{ color: 'var(--muted)' }}>{n.body}</span>}
                  <span className="block text-xs mt-1" style={{ color: 'var(--muted)' }}>{fmtDT(n.created_at)}{n.read_at ? ' · Read' : ' · Click to mark read'}</span>
                </span>
                {!n.read_at && <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 mt-2 shrink-0" />}
              </button>
            ))}
          </div>
        ) : <Empty title="All caught up" sub="No notifications yet. Shift cover requests and incident reviews will land here." />}
        <div className="grid lg:grid-cols-2 gap-5">
          <InfoCard title="Announcements">
            {(demo ? demoAnnouncements.filter((a) => a.organisation_id === currentOrg?.id) : (liveEco.announcements ?? [])).slice(0,4).map((a:any)=>(
              <div key={a.id} className="py-2.5 border-b last:border-0" style={{borderColor:'var(--border)'}}>
                <div className="font-bold text-sm flex gap-2 items-center"><Megaphone size={15} color="#2563eb"/>{a.title}{a.pinned && <Badge text="Pinned" tone="amber"/>}</div>
                <p className="text-sm mt-1" style={{color:'var(--muted)'}}>{a.body}</p>
              </div>))}
            <button className="btn-ghost mt-3" onClick={()=>go('Announcements')}>All announcements <ArrowRight size={15}/></button>
          </InfoCard>
          <InfoCard title="Recent activity">
            {(demo ? demoActivity.filter((a) => a.organisation_id === currentOrg?.id) : []).length
              ? <Timeline items={demoActivity.filter((a) => a.organisation_id === currentOrg?.id).slice(0,5).map((a)=>({at:a.created_at,actor:a.actor,event:a.summary,tone:a.risk==='high'?'red':'blue'}))} />
              : <p className="text-sm" style={{color:'var(--muted)'}}>Live activity events appear after migration 0004 triggers start recording.</p>}
            <button className="btn-ghost mt-3" onClick={()=>go('ActivityFeed')}>Full activity feed <ArrowRight size={15}/></button>
          </InfoCard>
        </div>
      </div>
    )
  }

  function OrganisationsPage() {
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.default} eyebrow="Administration" title="Organisation Management"
          subtitle="The one place to create an organisation. Every organisation has its own profile, people and data — nothing crosses between them."
          stats={[{ label: 'Organisations', value: myOrgs.length }]}
          cta={{ label: 'Create organisation', onClick: () => setModal('org') }} />
        {orgProfileWarning && (
          <div className="card p-4 text-sm font-semibold" role="status" style={{ borderColor: '#f59e0b' }}>
            {orgProfileWarning}
          </div>
        )}
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {myOrgs.map((o) => (
            <OrgSummaryCard key={o.id} org={o}
              role={roleLabel(live ? memberships.find((m) => m.organisation_id === o.id)?.role ?? 'member' : 'org_admin')}
              profile={profileFor(o.id)} counts={orgCounts(o)} appearance={appearanceFor(o.id)}
              selected={o.id === currentOrg?.id} sectorLabel={sectorLabel(o.sector)}
              onSwitch={o.id !== currentOrg?.id
                ? () => { setOrgId(o.id); toast('success', `Switched to ${o.name}.`) } : undefined}
              onManage={() => { setOrgId(o.id); go('organisation-profile') }} />
          ))}
        </div>
        {currentOrg && (
          <>
            <OrgDetailSections org={currentOrg} profile={profileFor(currentOrg.id)}
              counts={orgCounts(currentOrg)} appearance={appearanceFor(currentOrg.id)} sectorLabel={sectorLabel(currentOrg.sector)}
              planLabel={billingSubscription ? `${billingSubscription.plan} · ${billingSubscription.status}` : demo ? 'Demo' : 'Not connected'}
              audit={audit.map((a) => ({ id: a.id, action: a.action, actor: a.actor, created_at: a.created_at }))} />
            <div className="grid lg:grid-cols-2 gap-5 items-start">
              <div className="card p-5">
                <h3 className="font-extrabold">Members &amp; roles — {currentOrg.name}</h3>
                {members.length ? members.slice(0, 10).map((m) => (
                  <div key={m.id} className="flex items-center gap-3 py-2 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <span className="flex-1 min-w-0"><span className="block font-bold truncate">{m.name}</span>
                      <span className="block text-[13px] truncate" style={{ color: 'var(--muted)' }}>{m.email}</span></span>
                    <Badge text={roleLabel(m.role)} tone="purple" />
                    <Badge text={cap(m.status)} tone={statusTone(m.status)} />
                  </div>
                )) : <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>No members loaded for this organisation yet.</p>}
                <button className="btn-ghost mt-4" onClick={() => go('workers')}>Open team management <ArrowRight size={15} /></button>
              </div>
              <div className="card p-5">
                <h3 className="font-extrabold">Invites &amp; access — {currentOrg.name}</h3>
                <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>
                  {pendingInvitations.length} pending invite{pendingInvitations.length === 1 ? '' : 's'} for this organisation.
                  Nobody joins without owner approval and an assigned role.
                </p>
                {pendingInvitations.slice(0, 5).map((i) => (
                  <div key={i.id} className="flex items-center gap-3 py-2 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <span className="flex-1 truncate font-semibold">{i.email}</span>
                    <Badge text={roleLabel(i.role)} tone="blue" />
                  </div>
                ))}
                <button className="btn-ghost mt-4" onClick={() => go('access-matrix')}>Open access matrix <ArrowRight size={15} /></button>
              </div>
            </div>
            <OrgProfileForm org={currentOrg} profile={profileFor(currentOrg.id)} sectors={SECTORS}
              readOnly={readOnlyPreview || (!actualIsAdmin && !isPlatformOwner && live)} demo={demo}
              onSave={(patch, profile) => saveOrgProfile(currentOrg, patch, profile)} />
            {layoutBoard('organisation-management')}
          </>
        )}
      </div>
    )
  }

  function OrganisationSelectorPage() {
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.default} eyebrow="Administration" title="Organisation Selector"
          subtitle="Switch between the organisations you belong to. Each one keeps its own people, records and settings. Creating an organisation happens only in Organisation Management."
          stats={[{ label: 'Organisations', value: myOrgs.length }]} />
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {myOrgs.map((o) => (
            <OrgSummaryCard key={o.id} org={o}
              role={roleLabel(live ? memberships.find((m) => m.organisation_id === o.id)?.role ?? 'member' : 'org_admin')}
              profile={profileFor(o.id)} counts={orgCounts(o)} appearance={appearanceFor(o.id)}
              selected={o.id === currentOrg?.id} sectorLabel={sectorLabel(o.sector)}
              onSwitch={o.id !== currentOrg?.id && !readOnlyPreview
                ? () => { setOrgId(o.id); toast('success', `Switched to ${o.name}.`) } : undefined}
              onManage={() => { setOrgId(o.id); go('organisation-profile') }} />
          ))}
        </div>
        {layoutBoard('organisation-selector')}
        {(isAdmin || isPlatformOwner || demo) ? (
          <div className="card p-5 flex flex-wrap items-center gap-3">
            <p className="text-sm flex-1 min-w-[220px]" style={{ color: 'var(--muted)' }}>
              Need another organisation? Organisation Management is the only place one can be created.
            </p>
            <button className="btn-primary" onClick={() => go('OrganizationManagement')}>
              Open Organisation Management <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Organisation creation is handled by an Org Admin in Organisation Management.
          </p>
        )}
      </div>
    )
  }

  function OrganisationProfilePage() {
    if (!currentOrg) return <Empty title="No organisation selected" sub="Choose an organisation first — its profile lives with that organisation only." />
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.default} eyebrow="Administration" title="Organisation Profile"
          subtitle={`Everything about ${currentOrg.name} in one place — profile, contact, compliance, services and setup completeness.`}
          stats={[{ label: 'Members', value: members.length }, { label: 'Participants', value: participants.length }]} />
        {orgProfileWarning && (
          <div className="card p-4 text-sm font-semibold" role="status" style={{ borderColor: '#f59e0b' }}>{orgProfileWarning}</div>
        )}
        <OrgDetailSections org={currentOrg} profile={profileFor(currentOrg.id)}
          counts={orgCounts(currentOrg)} appearance={appearanceFor(currentOrg.id)} sectorLabel={sectorLabel(currentOrg.sector)}
          planLabel={billingSubscription ? `${billingSubscription.plan} · ${billingSubscription.status}` : demo ? 'Demo' : 'Not connected'}
          audit={audit.map((a) => ({ id: a.id, action: a.action, actor: a.actor, created_at: a.created_at }))} />
        <OrgProfileForm org={currentOrg} profile={profileFor(currentOrg.id)} sectors={SECTORS}
          readOnly={readOnlyPreview || (!actualIsAdmin && !isPlatformOwner && live)} demo={demo}
          onSave={(patch, profile) => saveOrgProfile(currentOrg, patch, profile)} />
        <AppearancePanel key={currentOrg.id} orgId={currentOrg.id} orgName={currentOrg.name}
          appearance={appearanceFor(currentOrg.id)} groups={PAGE_GROUPS}
          readOnly={readOnlyPreview || (!actualIsAdmin && !isPlatformOwner && live)} demo={demo}
          onPreview={setAppearancePreview}
          onSave={(a, blob) => saveAppearance(currentOrg, a, blob)} />
      </div>
    )
  }

  function OrganisationSettingsPage() {
    if (!currentOrg) return <Empty title="No organisation selected" sub="Choose an organisation first — settings apply to that organisation only." />
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.default} eyebrow="Administration" title="Organisation Settings"
          subtitle={`Defaults, modules and profile for ${currentOrg.name} only. Other organisations keep their own settings.`}
          stats={[{ label: 'Timezone', value: profileFor(currentOrg.id).timezone }]} />
        {orgProfileWarning && (
          <div className="card p-4 text-sm font-semibold" role="status" style={{ borderColor: '#f59e0b' }}>{orgProfileWarning}</div>
        )}
        <div className="card p-5 flex flex-wrap items-center gap-3">
          <p className="text-sm flex-1 min-w-[220px]" style={{ color: 'var(--muted)' }}>
            Branding, terminology and per-team customisation live in the Customisation Studio and save into the same per-organisation settings — neither form overwrites the other.
          </p>
          <button className="btn-primary" onClick={() => go('customisation-studio')}>
            Open Customisation Studio <ArrowRight size={16} />
          </button>
          <button className="btn-ghost" onClick={() => go('organisation-profile')}>
            Organisation Profile <ArrowRight size={16} />
          </button>
        </div>
        <OrgProfileForm org={currentOrg} profile={profileFor(currentOrg.id)} sectors={SECTORS}
          readOnly={readOnlyPreview || (!actualIsAdmin && !isPlatformOwner && live)} demo={demo}
          onSave={(patch, profile) => saveOrgProfile(currentOrg, patch, profile)} />
        <AppearancePanel key={currentOrg.id} orgId={currentOrg.id} orgName={currentOrg.name}
          appearance={appearanceFor(currentOrg.id)} groups={PAGE_GROUPS}
          readOnly={readOnlyPreview || (!actualIsAdmin && !isPlatformOwner && live)} demo={demo}
          onPreview={setAppearancePreview}
          onSave={(a, blob) => saveAppearance(currentOrg, a, blob)} />
        <PersonalColoursPanel key={currentOrg.id} orgId={currentOrg.id} orgName={currentOrg.name}
          orgAppearance={appearanceFor(currentOrg.id)} personal={personalAppearance}
          onSavePersonal={savePersonalAppearance} />
      </div>
    )
  }

  function AuditPage() {
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.ai} eyebrow="Safety & Compliance" title="Audit Log"
          subtitle="Who did what, when. Written server-side only — the browser can never forge an entry."
          stats={[{ label: 'Entries', value: isAdmin ? audit.length : 0 }]} />
        {!isAdmin ? (
          <Empty title="Admins only" sub={`The audit log is visible to Developer and Org Admin roles. Your role: ${roleLabel(myRole)}.`} />
        ) : audit.length ? (
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[560px]">
              <thead><tr className="border-b" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                <th className="p-4 font-bold">Actor</th><th className="p-4 font-bold">Action</th>
                <th className="p-4 font-bold">Entity</th><th className="p-4 font-bold">Risk</th><th className="p-4 font-bold">When</th>
              </tr></thead>
              <tbody>
                {audit.map((a) => (
                  <tr key={a.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <td className="p-4 font-semibold">{a.actor ?? 'System / server'}</td>
                    <td className="p-4"><code className="text-[13px]">{a.action}</code></td>
                    <td className="p-4">{a.entity ?? '—'}</td>
                    <td className="p-4"><Badge text={cap(a.risk)} tone={riskTone(a.risk === 'normal' ? 'low' : a.risk)} /></td>
                    <td className="p-4" style={{ color: 'var(--muted)' }}>{fmtDT(a.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty title="No audit entries yet" sub="Entries appear as server-side functions and triggers record activity." />}
      </div>
    )
  }

  function HubsPage() {
    const hubs = [
      { name: 'NDIS Hub', icon: HeartHandshake, chip: '#dbeafe', desc: 'Plans, funding, service agreements and claims for disability providers.' },
      { name: 'Aged Care Hub', icon: Users, chip: '#dcfce7', desc: 'Home care packages, visit scheduling and wellness checks.' },
      { name: 'Mental Health Hub', icon: Brain, chip: '#ede9fe', desc: 'Check-ins, outcomes tracking and crisis escalation pathways.' },
      { name: 'Youth Hub', icon: GraduationCap, chip: '#fef3c7', desc: 'Mentoring, education support and family engagement.' },
      { name: 'Family Hub', icon: Baby, chip: '#fce7f3', desc: 'Family portal, visit notes and shared calendars.' },
      { name: 'Security Hub', icon: ShieldCheck, chip: '#e2e8f0', desc: 'Sites, patrols, duress alarms and incident response.' },
    ]
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.training} eyebrow="Operations" title="Sector Hubs"
          subtitle="One platform, tuned per sector — NDIS, aged care, mental health, youth, family and security."
          stats={[{ label: 'Hubs', value: hubs.length }]} />
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {hubs.map((h) => (
            <div key={h.name} className="card card-top p-5">
              <span className="inline-flex rounded-2xl p-3" style={{ background: h.chip }}><h.icon size={24} color="#1e3a8a" /></span>
              <div className="font-extrabold text-lg mt-3.5">{h.name}</div>
              <p className="text-sm mt-1.5" style={{ color: 'var(--muted)' }}>{h.desc}</p>
              <div className="mt-4"><Badge text="On the roadmap" tone="purple" /></div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  function AiPage() {
    const caps = [
      { icon: CalendarRange, chip: '#dbeafe', title: 'Roster intelligence', desc: 'Spot cover gaps and suggest the right worker for each shift.' },
      { icon: ShieldAlert, chip: '#fee2e2', title: 'Compliance watch', desc: 'Flag expiring credentials, overdue reviews and reportable incidents.' },
      { icon: Wallet, chip: '#dcfce7', title: 'Funding forecasts', desc: 'Predict plan burn-rate and warn before budgets run dry.' },
      { icon: FileText, chip: '#ede9fe', title: 'Note drafting', desc: 'Turn rough shift notes into clean, audit-ready records.' },
    ]
    const suggestions = ['Which shifts need cover?', 'Summarise open incidents', 'Any compliance risks?', 'How is NDIS funding tracking?']
    const providerNames = aiProviders
      ? [
          aiProviders.cloudflare && 'Cloudflare',
          aiProviders.groq && 'Groq',
          aiProviders.gemini && 'Gemini',
        ].filter(Boolean) as string[]
      : []
    const providerLabel = providerNames.length > 1
      ? `${providerNames.join(' + ')} free tiers`
      : providerNames.length === 1
        ? `${providerNames[0]} free tier`
        : 'free-tier providers'
    const providerDisplay = (p?: string) =>
      p === 'cloudflare' ? 'Cloudflare Workers AI' : p === 'groq' ? 'Groq' : p === 'gemini' ? 'Google Gemini' : p
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.ai} eyebrow="Forge AI" title="Forge AI"
          subtitle="Your care-operations copilot, powered by free-tier AI providers with automatic fallback. No API keys in the browser — providers are connected server-side to this site."
          stats={[{ label: 'Mode', value: aiLive === null ? 'Checking…' : aiLive ? 'Live AI' : 'Offline demo' }]} />
        <div className="card p-4 flex gap-3 items-start" style={{ borderColor: aiLive ? '#22c55e' : '#f59e0b' }}>
          <Sparkles size={20} color={aiLive ? '#16a34a' : '#d97706'} className="shrink-0 mt-0.5" />
          <p className="text-sm">
            {aiLive === null && <><b>Checking AI connection…</b></>}
            {aiLive === true && <><b>Live AI · {providerLabel}.</b> <span style={{ color: 'var(--muted)' }}>
              Replies come from a real model{providerNames.length > 1 ? ', with automatic fallback if one provider hits its free limit' : ''}. Only aggregate counts (participants, shifts, incidents) are sent as context — never participant names or details.</span></>}
            {aiLive === false && <><b>Offline demo.</b> <span style={{ color: 'var(--muted)' }}>
              Live AI isn’t reachable from here (local dev, or no provider is configured / free limits are used up), so replies are honest offline summaries from your current data. On the deployed site, add the Workers AI binding named <code>AI</code> and/or <code>GROQ_API_KEY</code> / <code>GEMINI_API_KEY</code> in Cloudflare Pages settings to switch it on.</span></>}
          </p>
        </div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {caps.map((c) => (
            <div key={c.title} className="card card-top p-5">
              <span className="inline-flex rounded-2xl p-3" style={{ background: c.chip }}><c.icon size={22} color="#1e3a8a" /></span>
              <div className="font-extrabold mt-3">{c.title}</div>
              <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>{c.desc}</p>
            </div>
          ))}
        </div>
        <div className="card p-5">
          <div className="space-y-3.5 max-h-[380px] overflow-y-auto pr-1">
            {!aiChat.length && <p className="text-sm" style={{ color: 'var(--muted)' }}>Ask about rosters, incidents, compliance or funding — or tap a suggestion.</p>}
            {aiChat.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className="max-w-[85%] rounded-3xl py-3 text-sm px-4"
                  style={m.role === 'user'
                    ? { background: 'linear-gradient(90deg,#2563eb,#0891b2)', color: '#fff', borderBottomRightRadius: 8 }
                    : { background: 'var(--surface-2)', border: '1px solid var(--border)', borderBottomLeftRadius: 8 }}>
                  {m.text}
                  {m.role === 'ai' && (m.provider || m.sources?.length) && (
                    <div className="text-[11px] mt-2 pt-2" style={{ color: 'var(--muted)', borderTop: '1px solid var(--border)' }}>
                      {m.provider && <>Answered by {providerDisplay(m.provider)}{m.model ? ` · ${m.model}` : ''}</>}
                      {!!m.sources?.length && (
                        <div className="mt-1">Sources: {m.sources.map((s) => `${s.source} › ${s.heading}`).join(' · ')}</div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {aiBusy && (
              <div className="flex justify-start">
                <div className="rounded-3xl py-3 text-sm px-4" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderBottomLeftRadius: 8, color: 'var(--muted)' }}>
                  Forge AI is thinking…
                </div>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2 mt-4">
            {suggestions.map((s) => <button key={s} className="pill" disabled={aiBusy} onClick={() => askAi(s)}>{s}</button>)}
            {!!aiChat.length && <button className="pill" disabled={aiBusy} onClick={() => setAiChat([])}>New chat</button>}
          </div>
          <form className="flex gap-2.5 mt-4" onSubmit={(e) => { e.preventDefault(); askAi(aiInput) }}>
            <input className="input flex-1" placeholder="Ask Forge AI…" value={aiInput} disabled={aiBusy} onChange={(e) => setAiInput(e.target.value)} />
            <button className="btn-primary" type="submit" disabled={aiBusy || !aiInput.trim()}><Send size={17} />{aiBusy ? 'Sending…' : 'Send'}</button>
          </form>
          <p className="text-xs mt-2.5" style={{ color: 'var(--muted)' }}>
            Forge AI can be wrong — a human must review its output before acting on it. It is not medical, clinical or legal advice; follow your organisation's policies and escalate safety incidents to a supervisor. In an emergency call 000. Privacy: don't paste identifying participant information (names, addresses, NDIS numbers, health details); it only receives aggregate counts from this screen.
          </p>
        </div>
      </div>
    )
  }

  function DesignPage() {
    const swatches = [
      ['Primary', '#2563eb'], ['Cyan', '#06b6d4'], ['Amber accent', '#f59e0b'],
      ['Background', '#f0f4f8'], ['Ink', '#0f172a'], ['Muted', '#64748b'],
    ]
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.ai} eyebrow="Developer Tools" title="Design System"
          subtitle="Original ForgeSync identity, fixed: WCAG-safe primary, Inter, blueprint grid, gradient heroes, pastel icon chips."
          stats={[{ label: 'Theme', value: cap(theme) }]} />
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {swatches.map(([name, hex]) => (
            <div key={hex} className="card overflow-hidden">
              <div className="h-20" style={{ background: hex }} />
              <div className="p-4"><div className="font-extrabold">{name}</div>
                <code className="text-sm" style={{ color: 'var(--muted)' }}>{hex}</code></div>
            </div>
          ))}
        </div>
        <div className="card card-top p-6 space-y-5">
          <div><div className="text-3xl font-black">Heading — Inter Black</div>
            <p style={{ color: 'var(--muted)' }}>Body text in Inter. Australian spelling throughout: Organisation, Rostering, NDIS.</p></div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-primary" onClick={() => toast('success', 'Primary button preview — this is how main actions look.')}>Primary button (preview)</button>
            <button type="button" className="btn-ghost" onClick={() => toast('success', 'Ghost button preview — this is how secondary actions look.')}>Ghost button (preview)</button>
            <Badge text="Active" tone="green" /><Badge text="Cover needed" tone="red" />
            <Badge text="In review" tone="amber" /><Badge text="NDIS" tone="blue" />
          </div>
          <button className="btn-ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />} Switch to {theme === 'dark' ? 'light' : 'dark'} mode
          </button>
        </div>
      </div>
    )
  }

  function ApiPage() {
    const rows: [string, string, boolean][] = [
      ['Supabase project', isMockMode ? 'No env vars — pure mock mode' : 'Configured (publishable key + RLS)', !isMockMode],
      ['Session', live ? `Signed in as ${session!.user.email}` : demo ? 'Demo mode — no account' : 'Signed out', live],
      ['Database', 'Postgres · 10 tables · row-level security on every table', true],
      ['Data API', 'Public schema exposed; anonymous access revoked', true],
      ['AI Edge Function', 'ai-assistant scaffolded, provider not configured ($0)', false],
      ['Hosting', 'Cloudflare Pages free tier', true],
    ]
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.ai} eyebrow="Developer Tools" title="API Status"
          subtitle="Plain-English status — no raw JSON dumps of your data, ever."
          stats={[{ label: 'Mode', value: live ? 'Live' : 'Demo' }]} />
        <div className="card p-2 sm:p-3">
          {rows.map(([name, desc, ok]) => (
            <div key={name} className="flex items-center gap-4 p-4 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
              <span className="w-3 h-3 rounded-full shrink-0" style={{ background: ok ? '#22c55e' : '#f59e0b' }} />
              <div className="flex-1 min-w-0"><div className="font-bold">{name}</div>
                <div className="text-sm" style={{ color: 'var(--muted)' }}>{desc}</div></div>
              <Badge text={ok ? 'Ready' : 'Pending'} tone={ok ? 'green' : 'amber'} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  function MyShiftsPage() {
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0)
    const mine = shifts
      .filter((s) => s.worker_id === myUserId)
      .filter((s) => s.status === 'in_progress' || new Date(s.ends_at) >= startOfToday)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    const today = mine.filter((s) => new Date(s.starts_at).toDateString() === new Date().toDateString() || s.status === 'in_progress')
    const upcoming = mine.filter((s) => !today.includes(s))
    return (
      <div className="space-y-5">
        <Hero gradient={HEROES.default} eyebrow="Today" title="My Shifts"
          subtitle="Clock in when you arrive, clock out when you finish — times flow to timesheets for coordinator approval."
          stats={[
            { label: 'Today', value: today.length },
            { label: 'Upcoming', value: upcoming.length },
            { label: 'Clocked in', value: myOpenClock ? fmtElapsed(myOpenClock.clock_in, nowMs) : 'No' },
          ]}
          cta={{ label: 'Open roster', onClick: () => go('roster') }} />
        {canWrite && <ClockedInNow />}
        {mine.length ? (
          <>
            {!!today.length && (
              <section className="space-y-3">
                <h2 className="font-extrabold text-lg">Today</h2>
                <div className="grid lg:grid-cols-2 gap-4">{today.map((s) => <MyShiftCard key={s.id} s={s} />)}</div>
              </section>
            )}
            {!!upcoming.length && (
              <section className="space-y-3">
                <h2 className="font-extrabold text-lg">Upcoming</h2>
                <div className="grid lg:grid-cols-2 gap-4">{upcoming.map((s) => <MyShiftCard key={s.id} s={s} />)}</div>
              </section>
            )}
          </>
        ) : (
          <Empty title="No shifts assigned to you yet"
            sub={canWrite ? 'Add a shift in Rostering and assign it to yourself, or assign shifts to your workers.' : 'When a coordinator rosters you, your shifts and clock in/out buttons appear here.'} />
        )}
      </div>
    )
  }


  function AcceptInviteCard() {
    if (!inviteToken) return null
    const alreadyMember = !!inviteInfo && memberships.some(
      (m) => m.organisations?.name === inviteInfo.organisation_name,
    )
    // Migration 0018: get_invitation masks the invited email and reports
    // email_match for a non-matching account — trust that flag when present
    // (comparing against a masked address would always mismatch). Older
    // databases return the full email, so fall back to comparing.
    const wrongEmail = live && !!inviteInfo && !!session?.user.email
      && (inviteInfo.email_match === false
        || (inviteInfo.email_match === undefined
          && inviteInfo.email.toLowerCase() !== session.user.email.toLowerCase()))
    return (
      <div className="card card-top p-6 max-w-xl mx-auto w-full" role="region" aria-label="Accept invitation">
        <div className="flex items-start gap-3.5">
          <span className="rounded-2xl p-3 shrink-0" style={{ background: '#ede9fe' }}><UserPlus size={24} color="#6d28d9" /></span>
          <div className="min-w-0">
            <h2 className="font-extrabold text-xl">You’ve been invited to ForgeSync</h2>
            {inviteInfo ? (
              <p className="text-sm mt-1.5" style={{ color: 'var(--muted)' }}>
                Join <b style={{ color: 'var(--text)' }}>{inviteInfo.organisation_name}</b> as{' '}
                <b style={{ color: 'var(--text)' }}>{roleLabel(inviteInfo.role)}</b>.
                Invited email: {inviteInfo.email}{wrongEmail ? ' (masked — this invitation was issued to a different email address)' : ''}.
                Link expires {fmtDT(inviteInfo.expires_at)}.
              </p>
            ) : (
              <p className="text-sm mt-1.5" style={{ color: 'var(--muted)' }}>
                {inviteError ? 'We couldn’t load this invitation.' : 'Loading invitation details…'}
              </p>
            )}
          </div>
        </div>
        {inviteInfo && inviteInfo.status !== 'pending' && (
          <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-800 p-4 text-sm font-medium">
            This invitation is {inviteInfo.status}. Ask your coordinator for a fresh invite link.
          </div>
        )}
        {wrongEmail && inviteInfo?.status === 'pending' && (
          <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-800 p-4 text-sm font-medium">
            This invitation was issued to a different email address ({inviteInfo!.email}), and you’re signed in
            as {session!.user.email}. Invitations can only be accepted by the invited email — sign out and
            sign in with the invited email, then open this link again. Accepting is blocked for this account.
          </div>
        )}
        {alreadyMember && !wrongEmail && inviteInfo?.status === 'pending' && (
          <p className="text-sm mt-4" style={{ color: 'var(--muted)' }}>
            You may already be a member — accepting again is safe and won’t duplicate your membership.
          </p>
        )}
        {inviteError && (
          <div className="mt-4 rounded-2xl border border-red-300 bg-red-50 text-red-700 p-4 text-sm font-medium">{inviteError}</div>
        )}
        <div className="flex flex-wrap gap-3 mt-5">
          <button className="btn-primary" disabled={inviteBusy || !inviteInfo || inviteInfo.status !== 'pending' || wrongEmail}
            onClick={acceptInvite}>
            <CheckCircle2 size={17} />{inviteBusy ? 'Accepting…' : 'Accept invitation'}
          </button>
          <button className="btn-ghost" disabled={inviteBusy} onClick={clearInvite}>Dismiss</button>
        </div>
        {demo && <p className="text-xs mt-3" style={{ color: 'var(--muted)' }}>Demo mode: accepting simulates joining with sample data.</p>}
      </div>
    )
  }

  // ---- Detail pages ----
  function ParticipantDetailPage() {
    const [tab, setTab] = useState('overview')
    const p: any = participants.find((x) => x.id === selParticipant) ?? (isSupportWorker ? null : participants[0])
    if (!p) return <Empty title={isSupportWorker ? 'Participant not assigned to you' : 'No participant selected'} sub={isSupportWorker ? 'Support workers can only open participants assigned to their shifts.' : 'Pick a participant from People → Participants.'} />
    const ecoP: any = demo ? ecoParticipants.find((x) => x.id === p.id) : null
    const pShifts = shifts.filter((x) => x.participant_id === p.id).sort((a,b)=>b.starts_at.localeCompare(a.starts_at))
    const pIncidents = incidents.filter((x) => x.participant_id === p.id)
    const goals: any[] = demo ? demoGoals.filter((g) => g.participant_id === p.id)
      : (liveEco.participant_goals ?? []).filter((g:any)=>g.participant_id===p.id)
    const risks: any[] = demo ? demoRisks.filter((r) => r.participant_id === p.id) : []
    const docs: any[] = demo ? demoDocuments.filter((d) => d.participant_id === p.id) : []
    const meds: any[] = demo ? demoMedications.filter((m) => m.participant_id === p.id) : []
    const budget = ecoP?.funding_budget ?? 0, used = ecoP?.funding_used ?? 0
    const util = budget ? Math.round((used / budget) * 100) : 0
    const tabs = isSupportWorker ? [
      { id:'overview',label:'Care & Support',icon:'🤝' },{ id:'goals',label:'Goals',badge:goals.length,icon:'🎯' },
      { id:'risks',label:'Risks & Behaviour',badge:risks.length,icon:'🛡️' },{ id:'shifts',label:'My Shifts',badge:pShifts.length,icon:'📅' },
      { id:'incidents',label:'Incidents',badge:pIncidents.length,icon:'🚨' },
      { id:'documents',label:'Plans & Documents',badge:docs.length,icon:'📄' },
    ] : [
      { id:'overview',label:'Overview',icon:'👁️' },{ id:'goals',label:'Goals & Plan',badge:goals.length,icon:'🎯' },
      { id:'risks',label:'Risks & Safety',badge:risks.length,icon:'🛡️' },{ id:'shifts',label:'Shifts',badge:pShifts.length,icon:'📅' },
      { id:'incidents',label:'Incidents',badge:pIncidents.length,icon:'🚨' },{ id:'funding',label:'Funding',icon:'💰' },
      { id:'documents',label:'Documents',badge:docs.length,icon:'📄' },{ id:'family',label:'Family',icon:'❤️' },
    ]
    return (
      <div className="space-y-5">
        <Breadcrumbs items={[{label:'People',onClick:()=>go('participants')},{label:'Participants',onClick:()=>go('participants')},{label:p.display_name}]} />
        <Hero gradient={HEROES.default} eyebrow={`${sectorLabel(p.sector)} · ${currentOrg?.name ?? ''}${demo?' · DEMO':''}`}
          title={p.display_name} subtitle={p.goal ?? ecoP?.goal ?? 'Participant profile'}
          stats={[{label:'Risk',value:cap(p.risk_level??'low')},{label:'Upcoming shifts',value:pShifts.filter((x:Shift)=>new Date(x.ends_at)>=new Date()).length},{label:'Open incidents',value:pIncidents.filter((x:Incident)=>x.status==='open').length},...(isSupportWorker ? [{label:'Assigned to you',value:'Yes'}] : [{label:'Funding used',value:budget?`${util}%`:'—'}])]} />
        <div className="flex flex-wrap gap-2">
          <Badge text={`${cap(p.risk_level??'low')} risk`} tone={riskTone(p.risk_level)} />
          <Badge text={cap(p.status??'active')} tone={statusTone(p.status??'active')} />
          {ecoP && !isSupportWorker && <Badge text={ecoP.funding_type} tone="blue" />}
          {ecoP && <Badge text={ecoP.suburb} tone="slate" />}
          <span className="flex-1" />
          <button className="btn-ghost" onClick={()=>go('participants')}>Back to participants</button>
          {canWrite && <button className="btn-ghost" disabled={busy} onClick={()=>archiveParticipant(p)}>
            {p.status === 'archived' ? 'Restore participant' : 'Archive participant'}</button>}
          {canWrite && <button className="btn-ghost" style={{ color: '#b91c1c' }}
            onClick={()=>{setParticipantToDelete(p);setModal('delete-participant')}}>
            <Trash2 size={16}/>Delete participant</button>}
          {canWrite && <button className="btn-primary" onClick={()=>{setSParticipant(p.id);setModal('shift')}}><Plus size={16}/>Add shift</button>}
        </div>
        <Tabs tabs={tabs} active={tab} onChange={setTab} ariaLabel="Participant sections" />
        {tab==='overview' && (
          <div className="grid lg:grid-cols-3 gap-5">
            <InfoCard title="About" className="lg:col-span-2">
              <div className="flex items-center gap-4 pb-3">
                <Avatar name={p.display_name} photoUrl={p.photo_url} size={72} shape="rounded" tone="blue" />
                <div>
                  <div className="font-extrabold text-lg">{p.display_name}</div>
                  <div className="text-sm" style={{ color: 'var(--muted)' }}>
                    {p.photo_url ? 'Photo on record — visible to this organisation only.' : 'No photo yet — initials show on cards.'}
                    {demo ? ' Demo data.' : ''}
                  </div>
                </div>
              </div>
              {canWrite && (
                <div className="pb-3">
<details>
                    <summary className="btn-ghost cursor-pointer">Customise participant photo</summary>
                    <div className="pt-3">
                      <AvatarEditor key={p.id} name={p.display_name} photoUrl={p.photo_url ?? null}
                        subjectLabel="Participant"
                        initialStyle={(() => { try { return parseAvatarStyle(localStorage.getItem(`fs-avatar-style:${currentOrg?.id}:${p.id}`)) } catch { return parseAvatarStyle(null) } })()}
                        onSave={async (dataUrl, style) => {
                          try { localStorage.setItem(`fs-avatar-style:${currentOrg?.id}:${p.id}`, serialiseAvatarStyle(style)) } catch { /* device only */ }
                          await saveParticipantPhoto(p.id, dataUrl)
                        }} />
                      <p className="text-xs mt-2" style={{ color: 'var(--muted)' }}>Photo saves to the participant record; framing/filter style is saved on this device.</p>
                    </div>
                  </details>
                </div>
              )}
              <DetailRow label="Goal" value={p.goal ?? '—'} />
              <DetailRow label="Notes" value={p.notes ?? 'No notes recorded.'} />
              <DetailRow label="Coordinator" value={ecoP?.coordinator ?? (live?'See Workers':'—')} />
              <DetailRow label="Preferred times" value={ecoP?.preferred_times ?? '—'} />
              <DetailRow label="Communication" value={ecoP?.communication ?? '—'} />
              <DetailRow label="Support needs" value={ecoP ? ecoP.support_needs.join(', ') : 'Recorded in support plan (live detail via migration 0004 goals).'} />
              <DetailRow label="Participant since" value={fmtDT(p.created_at)} />
            </InfoCard>
            <div className="space-y-5">
              {isSupportWorker ? (
                <InfoCard title="Allergies, emergency & handover">
                  <DetailRow label="Allergies" value={ecoP?.allergies ?? p.allergies ?? 'Check emergency plan in First Aid Hub'} />
                  <DetailRow label="Emergency plan" value={docs.find((d:any)=>/emergency|first aid|action plan/i.test(`${d.title} ${d.category}`))?.title ?? 'Open First Aid Hub for the assigned emergency plan'} />
                  <DetailRow label="Behaviour strategies" value={ecoP?.behaviour_strategies ?? 'See Risks & Behaviour tab and behaviour support plan'} />
                  <DetailRow label="Authorised medication" value={meds.length ? meds.map((m:any)=>`${m.medication} ${m.dose}`).join('; ') : 'No authorised medication chart shown — check eMAR before administering'} />
                  <div className="flex flex-wrap gap-2 mt-4">
                    <button className="btn-ghost !py-2" onClick={()=>go('first-aid-hub')}>First Aid Hub</button>
                    <button className="btn-ghost !py-2" onClick={()=>go('emar')}>eMAR</button>
                    <button className="btn-ghost !py-2" onClick={()=>go('voice-notes')}>Handover / progress note</button>
                    <button className="btn-ghost !py-2" onClick={()=>go('behaviour-centre')}>Behaviour support</button>
                  </div>
                </InfoCard>
              ) : (
              <InfoCard title="Funding snapshot">
                {budget ? <><div className="flex items-center gap-4"><ProgressRing value={util} label="used" />
                  <div className="text-sm"><b>{money(used)}</b> of {money(budget)}<br/><span style={{color:'var(--muted)'}}>{ecoP.funding_type}</span></div></div>
                  <ProgressBar value={util} tone={util>85?'red':util>65?'amber':'green'} showLabel /></>
                : <p className="text-sm" style={{color:'var(--muted)'}}>No live funding plan linked yet. Funding plans arrive with the Money module; demo mode shows the full picture.</p>}
              </InfoCard>)}
              <InfoCard title="Next shift">
                {pShifts.find((x:Shift)=>new Date(x.ends_at)>=new Date())
                  ? <ShiftRow s={pShifts.find((x:Shift)=>new Date(x.ends_at)>=new Date())!} />
                  : <p className="text-sm" style={{color:'var(--muted)'}}>Not rostered. Add a shift to get support booked.</p>}
              </InfoCard>
            </div>
          </div>
        )}
        {tab==='goals' && (goals.length ? (
          <div className="grid md:grid-cols-2 gap-4">{goals.map((g:any)=>(
            <div key={g.id} className="card card-top p-5">
              <div className="flex justify-between gap-3"><div className="font-extrabold">{g.title}</div><Badge text={cap(g.status)} tone={statusTone(g.status)} /></div>
              <div className="text-sm mt-1" style={{color:'var(--muted)'}}>{g.category} · Owner {g.owner ?? 'Coordinator'} · Target {fmtDT(g.target_at ?? g.target_date)}</div>
              <div className="mt-4"><ProgressBar value={g.progress_percent ?? 0} showLabel /></div>
            </div>))}</div>
        ) : <Empty title="No goals recorded yet" sub={live?'Goals table is live after migration 0004 — add goals from Case Management.':'No demo goals for this participant.'} />)}
        {tab==='risks' && (
          <div className="space-y-5">
            {risks.length ? risks.map((r:any)=>(
              <div key={r.id} className="card card-top p-5 grid lg:grid-cols-2 gap-5">
                <div>
                  <div className="flex gap-2 flex-wrap"><div className="font-extrabold text-lg">{r.category}</div><Badge text={`${cap(r.rating)} risk`} tone={riskTone(r.rating)} /></div>
                  <p className="text-sm mt-2" style={{color:'var(--muted)'}}>{r.hazard}</p>
                  <div className="mt-3"><DetailRow label="Owner" value={r.owner} /><DetailRow label="Review" value={fmtDT(r.review_at)} /></div>
                  <h3 className="font-bold mt-4 mb-2">Controls</h3>
                  <Checklist items={r.controls.map((c:string,i:number)=>({id:`${r.id}-${i}`,label:c,done:true}))} />
                </div>
                <SeverityMatrix likelihood={r.likelihood} consequence={r.consequence} />
              </div>)) : <Empty title="No risk assessments" sub={live?'Risk register detail is demo-populated; live assessments land with the safety suite.':'No demo risks for this participant.'} />}
            {!!meds.length && <InfoCard title="Medication schedule (demo)">
              {meds.map((m:any)=><DetailRow key={m.id} label={`${m.medication} ${m.dose}`} value={`${m.times.join(', ')} · ${m.stock_days} days stock · ${m.instructions}`} />)}
            </InfoCard>}
          </div>
        )}
        {tab==='shifts' && <div className="card p-5">{pShifts.length?pShifts.slice(0,20).map((x:Shift)=><ShiftRow key={x.id} s={x}/>):<p className="text-sm" style={{color:'var(--muted)'}}>No shifts yet.</p>}</div>}
        {tab==='incidents' && <div className="card p-5">{pIncidents.length?pIncidents.map((x:Incident)=><button key={x.id} className="w-full text-left" onClick={()=>openIncident(x.id)}><IncidentRow i={x}/></button>):<p className="text-sm" style={{color:'var(--muted)'}}>No incidents — good news.</p>}</div>}
        {tab==='funding' && !isSupportWorker && (
          <div className="grid lg:grid-cols-2 gap-5">
            <InfoCard title="Plan budget">
              {budget ? <><DetailRow label="Funding type" value={ecoP.funding_type} /><DetailRow label="Budget" value={money(budget)} />
                <DetailRow label="Used" value={money(used)} /><DetailRow label="Remaining" value={money(budget-used)} />
                <DetailRow label="Plan period" value={`${fmtDT(ecoP.plan_start)} → ${fmtDT(ecoP.plan_end)}`} />
                <div className="mt-4"><ProgressBar value={util} tone={util>85?'red':util>65?'amber':'green'} showLabel /></div>
                {util>85 && <p className="text-sm font-semibold text-red-600 mt-3">Burn-rate warning: over 85% used — review before plan end.</p>}</>
              : <p className="text-sm" style={{color:'var(--muted)'}}>Live funding plans are in Money & Funding → Funding Tracker. No plan linked to this live record yet.</p>}
            </InfoCard>
            <InfoCard title="Utilisation">
              <Donut centreValue={budget?`${util}%`:'—'} centreLabel="used" segments={budget?[{label:'Used',value:used,color:'#2563eb'},{label:'Remaining',value:Math.max(0,budget-used),color:'#22c55e'}]:[]} />
            </InfoCard>
          </div>
        )}
        {tab==='documents' && (docs.length ? <div className="grid md:grid-cols-2 gap-4">{docs.map((d:any)=>(
          <div key={d.id} className="card card-top p-5"><div className="font-extrabold">{d.title}</div>
            <div className="text-sm mt-1" style={{color:'var(--muted)'}}>{d.category} · {d.owner} · {d.size_kb} KB · Updated {fmtDT(d.updated_at)}</div>
            <div className="mt-3"><Badge text={cap(d.status)} tone={statusTone(d.status)} /></div></div>))}</div>
          : <Empty title="No documents" sub="Support plans, consents and reports will live here with version history." />)}
        {tab==='family' && !isSupportWorker && (
          <div className="grid lg:grid-cols-2 gap-5">
            <InfoCard title="Family contact (privacy-safe)">
              <DetailRow label="Primary contact" value={ecoP?.family_contact_role ?? 'Recorded in secure record'} />
              <DetailRow label="Communication" value={ecoP?.communication ?? '—'} />
              <p className="text-sm mt-3" style={{color:'var(--muted)'}}>Names and phone numbers stay in the secure record — cards and family views show role only until consent is verified.</p>
            </InfoCard>
            <InfoCard title="Family portal preview">
              <p className="text-sm" style={{color:'var(--muted)'}}>Families see upcoming shifts, shared updates and plan dates in Family Portal — never other participants or worker private details.</p>
              <button className="btn-ghost mt-4" onClick={()=>go('FamilyPortal')}>Open Family Portal <ArrowRight size={16}/></button>
            </InfoCard>
          </div>
        )}
      </div>
    )
  }

  function WorkerDetailPage() {
    const [tab, setTab] = useState('overview')
    const m = isSupportWorker
      ? members.find((x) => x.user_id === effectiveUserId)
      : members.find((x) => x.user_id === selWorker) ?? members[0]
    if (!m) return <Empty title="No worker selected" sub="Pick a worker from People → Workers." />
    const ecoW: any = demo ? ecoWorkers.find((x) => x.id === m.user_id) : null
    const creds: any[] = demo ? demoCredentials.filter((c) => c.worker_id === m.user_id)
      : (liveEco.credentials ?? []).filter((c:any)=>c.worker_id===m.user_id)
    const wShifts = shifts.filter((x) => x.worker_id === m.user_id).sort((a,b)=>b.starts_at.localeCompare(a.starts_at))
    const wClocks = clocks.filter((c) => c.worker_id === m.user_id)
    const tabs = isSupportWorker
      ? [{id:'overview',label:'My Profile',icon:'👁️'},{id:'credentials',label:'My Credentials',badge:creds.length,icon:'🎓'},
        {id:'availability',label:'Availability',icon:'📅'},{id:'training',label:'Training',icon:'📚'},
        {id:'shifts',label:'My Shifts & Timesheets',badge:wShifts.length,icon:'⏰'}]
      : [{id:'overview',label:'Overview',icon:'👁️'},{id:'credentials',label:'Credentials',badge:creds.length,icon:'🎓'},
        {id:'availability',label:'Availability',icon:'📅'},{id:'training',label:'Training',icon:'📚'},
        {id:'shifts',label:'Shifts & Clock',badge:wShifts.length,icon:'⏰'},{id:'appraisals',label:'Appraisals',icon:'⭐'}]
    return (
      <div className="space-y-5">
        <Breadcrumbs items={[{label:'People',onClick:()=>go('workers')},{label:'Workers',onClick:()=>go('workers')},{label:m.name}]} />
        <Hero gradient={HEROES.training} eyebrow={`${roleLabel(m.role)} · ${currentOrg?.name ?? ''}${demo?' · DEMO':''}`}
          title={m.name} subtitle={ecoW?.role ?? roleLabel(m.role)}
          stats={[{label:'Hours / fortnight',value:m.hours||'—'},{label:'Training',value:ecoW?`${ecoW.training_completion}%`:'—'},{label:'Credentials',value:creds.length},{label:'Upcoming shifts',value:wShifts.filter((x:Shift)=>new Date(x.ends_at)>=new Date()).length}]} />
        <div className="flex flex-wrap gap-2">
          <Badge text={roleLabel(m.role)} tone="purple" /><Badge text={cap(m.status)} tone={statusTone(m.status)} />
          {openClocks.some((c)=>c.worker_id===m.user_id) && <Badge text="Clocked in now" tone="green" />}
          <span className="flex-1" />
          {isAdmin && m.user_id !== myUserId && (
            <button className="btn-ghost" style={{ color: '#b91c1c' }}
              onClick={()=>{setMemberToRemove(m);setModal('remove-member')}}>
              <Trash2 size={16}/>Remove from {currentOrg?.name ?? 'organisation'}</button>
          )}
          {!isSupportWorker && <button className="btn-ghost" onClick={()=>go('workers')}>Back to workers</button>}
        </div>
        <Tabs tabs={tabs} active={tab} onChange={setTab} ariaLabel="Worker sections" />
        {tab==='overview' && <div className="grid lg:grid-cols-2 gap-5">
          <InfoCard title="Profile">
            <div className="flex items-center gap-4 pb-3">
              <Avatar name={m.name} photoUrl={m.user_id === session?.user.id && myAvatar ? myAvatar : m.avatar_url} size={72} shape="rounded" tone="purple" />
              <div>
                <div className="font-extrabold text-lg">{m.name}</div>
                <div className="text-sm" style={{ color: 'var(--muted)' }}>
                  {m.user_id === session?.user.id
                    ? 'Your photo — change it in Account & Security → My profile picture.'
                    : 'Workers set their own profile picture in Account & Security.'}
                </div>
                {m.user_id === session?.user.id && (
                  <button className="btn-ghost !py-2 mt-2" onClick={() => go('security-centre')}>Change my picture</button>
                )}
              </div>
            </div>
            <DetailRow label="Email" value={m.email || '—'} /><DetailRow label="Role" value={roleLabel(m.role)} />
            <DetailRow label="Job title" value={ecoW?.role ?? roleLabel(m.role)} />
            <DetailRow label="Suburb" value={ecoW?.suburb ?? '—'} />
            <DetailRow label="Started" value={ecoW ? fmtDT(ecoW.started_at) : '—'} />
            <DetailRow label="Credentials summary" value={m.credentials} />
          </InfoCard>
          <InfoCard title="This fortnight">
            <div className="flex items-center gap-4"><ProgressRing value={ecoW?.training_completion ?? 0} label="training" />
              <div className="text-sm"><b>{m.hours} hrs</b> rostered<br/><span style={{color:'var(--muted)'}}>{wClocks.length} clock records · {wShifts.filter((x:Shift)=>x.status==='completed').length} completed shifts</span></div></div>
          </InfoCard>
        </div>}
        {tab==='credentials' && (creds.length ? <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{creds.map((c:any)=>{
          const days = Math.ceil((new Date(c.expires_at).getTime()-Date.now())/86400000)
          return <div key={c.id} className="card card-top p-5"><div className="flex justify-between gap-3"><div className="font-extrabold">{c.type}</div>
            <Badge text={cap(c.status)} tone={c.status==='verified'?'green':c.status==='expired'?'red':'amber'} /></div>
            <div className="text-sm mt-2" style={{color:'var(--muted)'}}>Issued {fmtDT(c.issued_at)}<br/>Expires {fmtDT(c.expires_at)} ({days<0?`${-days} days ago`:`in ${days} days`})<br/>Verified by {c.verified_by ?? '—'}</div>
            {days<30 && <p className="text-sm font-semibold mt-3" style={{color:days<0?'#dc2626':'#d97706'}}>{days<0?'Expired — block rostering until renewed.':'Renewal due soon — reminder sent.'}</p>}
          </div>})}</div>
          : <Empty title="No credentials recorded" sub={live?'Credentials table is live after migration 0004 — add WWVP, First Aid and checks here.':'No demo credentials for this worker.'} />)}
        {tab==='availability' && <InfoCard title="Availability">
          {ecoW ? <><div className="flex flex-wrap gap-2">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d)=>(
            <span key={d} className="pill" style={ecoW.availability.days.includes(d)?{background:'#2563eb',color:'#fff',borderColor:'#2563eb'}:{opacity:.55}}>{d}</span>))}</div>
            <p className="text-sm mt-4" style={{color:'var(--muted)'}}>{ecoW.availability.notes}</p></>
          : <p className="text-sm" style={{color:'var(--muted)'}}>Live availability preferences land with worker onboarding; coordinators currently confirm by message.</p>}
        </InfoCard>}
        {tab==='training' && <div className="grid lg:grid-cols-2 gap-5">
          <InfoCard title="Completion"><div className="flex items-center gap-4"><ProgressRing value={ecoW?.training_completion ?? 0} label="complete" />
            <p className="text-sm" style={{color:'var(--muted)'}}>Mandatory modules, enrolments and certificates are tracked in the Training suite.</p></div>
            <button className="btn-ghost mt-4" onClick={()=>go('TrainingEnrollments')}>Open Training Enrolments <ArrowRight size={16}/></button></InfoCard>
          <InfoCard title="Next due"><DetailRow label="Manual Handling refresher" value="Due this quarter (demo)" /><DetailRow label="Medication Administration" value="Booked — see Training Attendance" /></InfoCard>
        </div>}
        {tab==='shifts' && <div className="space-y-5">
          <div className="card p-5"><h2 className="font-extrabold text-lg mb-1">Shifts</h2>
            {wShifts.length?wShifts.slice(0,15).map((x:Shift)=><ShiftRow key={x.id} s={x}/>):<p className="text-sm" style={{color:'var(--muted)'}}>No shifts assigned.</p>}</div>
          <InfoCard title="Clock records">
            {wClocks.length?wClocks.slice(0,10).map((c)=><DetailRow key={c.id} label={`In ${fmtDT(c.clock_in)}`} value={c.clock_out?`Out ${fmtDT(c.clock_out)} · ${fmtElapsed(c.clock_in,new Date(c.clock_out).getTime())}`:`Still clocked in · ${fmtElapsed(c.clock_in,nowMs)}`} />)
            :<p className="text-sm" style={{color:'var(--muted)'}}>No clock records yet.</p>}
          </InfoCard>
        </div>}
        {tab==='appraisals' && !isSupportWorker && <div className="grid lg:grid-cols-2 gap-5">
          <InfoCard title="Latest appraisal (demo)"><DetailRow label="Overall" value="Meets expectations — strong participant rapport" />
            <DetailRow label="Strengths" value="Reliability, de-escalation, note quality" />
            <DetailRow label="Development" value="Medication administration competency sign-off" />
            <DetailRow label="Next review" value="Next quarter" /></InfoCard>
          <InfoCard title="Feedback"><p className="text-sm" style={{color:'var(--muted)'}}>Family kudos and coordinator feedback collect here; formal appraisals are in People → Staff Appraisals.</p>
            <button className="btn-ghost mt-4" onClick={()=>go('StaffAppraisals')}>Open Staff Appraisals <ArrowRight size={16}/></button></InfoCard>
        </div>}
      </div>
    )
  }

  function IncidentDetailPage() {
    const i: any = incidents.find((x) => x.id === selIncident) ?? (isSupportWorker ? null : incidents[0])
    if (!i) return <Empty title={isSupportWorker ? 'Incident not in your scope' : 'No incident selected'} sub={isSupportWorker ? 'Support workers can only open incidents for assigned participants or incidents they reported.' : 'Pick an incident from Safety & Compliance → Incidents.'} />
    const ecoI: any = demo ? ecoIncidents.find((x) => x.id === i.id) : null
    const followUps: any[] = ecoI?.follow_ups ?? (liveEco.incident_follow_ups ?? []).filter((f:any)=>f.incident_id===i.id)
      .map((f:any)=>({id:f.id,label:f.label,done:f.done,due_at:f.due_at,owner:memberName(f.owner_id)}))
    const timeline = ecoI?.timeline ?? [
      { at: i.created_at, actor: i.reported_by ? memberName(i.reported_by) : 'Reporter', event: 'Incident reported in ForgeSync.' },
      { at: i.created_at, actor: 'System', event: `Status: ${cap(i.status)} · Severity: ${cap(i.severity)}` },
    ]
    const sevScore = i.severity==='critical'?5:i.severity==='high'?4:i.severity==='medium'?3:2
    async function setStatus(status: string) {
      if (demo) { setDemoIncidents((list)=>list.map((x)=>x.id===i.id?{...x,status}:x)); toast('success',`Incident marked ${status} (demo).`); return }
      if (!sb) return
      const { error } = await sb.from('incidents').update({ status }).eq('id', i.id).eq('organisation_id', currentOrg!.id)
      if (error) toast('error', error.message); else { toast('success',`Incident marked ${status}.`); loadOrgData() }
    }
    return (
      <div className="space-y-5">
        <Breadcrumbs items={[{label:'Safety & Compliance',onClick:()=>go('incidents')},{label:'Incidents',onClick:()=>go('incidents')},{label:i.title}]} />
        <Hero gradient={HEROES.incidents} eyebrow={`${ecoI?.category ?? 'Incident'} · ${fmtDT(i.created_at)}${demo?' · DEMO':''}`}
          title={i.title} subtitle={i.description ?? 'No description recorded.'}
          stats={[{label:'Severity',value:cap(i.severity)},{label:'Status',value:cap(i.status)},{label:'Follow-ups',value:`${followUps.filter((f:any)=>f.done).length}/${followUps.length}`}]} />
        <div className="flex flex-wrap gap-2 items-center">
          <Badge text={`${cap(i.severity)} severity`} tone={riskTone(i.severity)} />
          <Badge text={cap(i.status)} tone={statusTone(i.status)} />
          <span className="text-sm" style={{color:'var(--muted)'}}>Participant: <button className="font-bold text-blue-600" onClick={()=>i.participant_id&&openParticipant(i.participant_id)}>{participantName(i.participant_id)}</button>
            {' · '}Reported by {ecoI?.reported_by ?? (i.reported_by?memberName(i.reported_by):'—')}</span>
          <span className="flex-1" />
          <button className="btn-ghost" onClick={()=>go('incidents')}>Back to incidents</button>
          {canWrite && i.status!=='in review' && <button className="btn-ghost" onClick={()=>setStatus('in review')}>Start review</button>}
          {canWrite && i.status!=='closed' && <button className="btn-primary" onClick={()=>setStatus('closed')}>Close incident</button>}
          {canWrite && i.status==='closed' && <button className="btn-ghost" onClick={()=>setStatus('open')}>Reopen</button>}
        </div>
        {!canWrite && <p className="text-sm" style={{color:'var(--muted)'}}>Your role can view this incident; coordinators and admins update status and follow-ups.</p>}
        <div className="grid lg:grid-cols-2 gap-5">
          <InfoCard title="Timeline"><Timeline items={timeline} /></InfoCard>
          <div className="space-y-5">
            <InfoCard title="Follow-up actions">
              {followUps.length ? <Checklist items={followUps.map((f:any)=>({id:f.id,label:f.label,done:followDone[f.id] ?? f.done,meta:`${f.owner} · due ${fmtDT(f.due_at)}`}))}
                onToggle={canWrite ? (id,done)=>{ setFollowDone((s)=>({...s,[id]:done})); toast('success', done?'Follow-up marked done.':'Follow-up reopened.') } : undefined} />
              : <p className="text-sm" style={{color:'var(--muted)'}}>No follow-ups recorded. Live follow-ups arrive with migration 0004 (incident_follow_ups).</p>}
            </InfoCard>
            <InfoCard title="Severity matrix"><SeverityMatrix likelihood={sevScore>=4?'likely':'possible'} consequence={sevScore} /></InfoCard>
          </div>
        </div>
      </div>
    )
  }

  function renderPage() {
    if (inviteToken && (demo || live) && myOrgs.length === 0) {
      return <div className="space-y-5 py-6"><AcceptInviteCard /></div>
    }
    if (live && myOrgs.length === 0 && isPlatformOwner &&
        (page === 'OrganizationManagement' || page === 'organisations')) {
      // Platform owner with zero memberships: Organisation Management (the
      // sole creation place) must always be reachable.
      return <OrganisationsPage />
    }
    if (live && myOrgs.length === 0) {
      // No open access: account exists, but no owner has approved this user
      // for any organisation yet, so there is deliberately no data to show.
      return (
        <div className="space-y-5">
          <Hero gradient={HEROES.dashboard} eyebrow="Owner-approved access" title={`G’day, ${firstName}`}
            subtitle="Your account is ready, but ForgeSync has no open sign-up: an organisation owner must invite you, or approve your request and assign your role, before you can see any data." />
          {myAccessRequests.length > 0 && (
            <div className="card card-top p-6 max-w-xl">
              <h2 className="font-extrabold text-lg">Your access requests</h2>
              {myAccessRequests.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center gap-3 py-3 border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex-1 min-w-[200px]">
                    <div className="font-bold">{r.kind === 'create_org' ? `New organisation: ${r.org_name}` : 'Join organisation'}</div>
                    <div className="text-[13px]" style={{ color: 'var(--muted)' }}>
                      Requested {roleLabel(r.requested_role)} · {fmtDT(r.created_at)}
                      {r.assigned_role ? ` · assigned ${roleLabel(r.assigned_role)}` : ''}
                    </div>
                  </div>
                  <Badge text={cap(r.status)} tone={statusTone(r.status)} />
                </div>
              ))}
              <p className="text-sm mt-3" style={{ color: 'var(--muted)' }}>
                Pending means the owner has not decided yet — nothing is visible to you until they approve.
              </p>
            </div>
          )}
          <div className="grid lg:grid-cols-2 gap-5 max-w-4xl">
            <div className="card card-top p-6">
              <h2 className="font-extrabold text-lg">Request access to an organisation</h2>
              <p className="text-sm mt-1.5" style={{ color: 'var(--muted)' }}>
                Ask the owner for their organisation code (or an invite link). They approve you and assign your role — requesting a role does not grant it.
              </p>
              <div className="space-y-4 mt-5">
                <Field label="Organisation code" error={reqError}>
                  <input className="input" placeholder="e.g. brocare-a1b2c3" value={reqOrgCode}
                    onChange={(e) => setReqOrgCode(e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Role you are requesting">
                  <select className="input" value={reqRole} onChange={(e) => setReqRole(e.target.value)}>
                    {APP_ROLES.filter((r) => r !== 'developer').map((r) =>
                      <option key={r} value={r}>{roleLabel(r)}</option>)}
                  </select>
                </Field>
                <Field label="Message for the owner (optional)">
                  <input className="input" placeholder="Who you are / why you need access"
                    value={reqMessage} onChange={(e) => setReqMessage(e.target.value)} />
                </Field>
                <button className="btn-primary w-full" disabled={busy}
                  onClick={() => submitAccessRequest('join_org')}>
                  {busy ? 'Sending…' : 'Request access'}
                </button>
              </div>
            </div>
            <div className="card card-top p-6">
              {isPlatformOwner ? (
                <>
                  <h2 className="font-extrabold text-lg">You are the platform owner</h2>
                  <p className="text-sm mt-1.5" style={{ color: 'var(--muted)' }}>
                    Organisations are created in one place only: Organisation Management.
                    Head there to create the first organisation — you become its Org Admin.
                  </p>
                  <button className="btn-primary w-full mt-5" onClick={() => go('OrganizationManagement')}>
                    Open Organisation Management <ArrowRight size={16} />
                  </button>
                </>
              ) : (
                <>
                  <h2 className="font-extrabold text-lg">Request a new organisation</h2>
                  <p className="text-sm mt-1.5" style={{ color: 'var(--muted)' }}>
                    This is a request, not a creation: the platform owner approves new
                    organisations in Organisation Management. If approved, you become its
                    Org Admin and assign every other role yourself.
                  </p>
                  <div className="space-y-4 mt-5">
                    <Field label="Organisation name">
                      <input className="input" placeholder="e.g. BroCare" value={orgName}
                        onChange={(e) => setOrgName(e.target.value)} />
                    </Field>
                    <Field label="Sector">
                      <select className="input" value={orgSector} onChange={(e) => setOrgSector(e.target.value)}>
                        {SECTORS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </Field>
                    <button className="btn-primary w-full" disabled={busy}
                      onClick={() => submitAccessRequest('create_org')}>
                      {busy ? 'Sending…' : 'Request organisation approval'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )
    }
    // Direct navigation guard: a role cannot open a page outside its menu,
    // even via search, a saved link or the bottom nav.
    const coreAllowed: Record<string, string[]> = {
      dashboard: [...APP_ROLES], notifications: [...APP_ROLES],
      'my-shifts': ['developer', 'org_admin', 'coordinator', 'support_worker'],
      roster: ['developer', 'org_admin', 'coordinator', 'support_worker'],
      participants: ['developer', 'org_admin', 'coordinator', 'support_worker'],
      workers: ['developer', 'org_admin', 'coordinator'],
      incidents: ['developer', 'org_admin', 'coordinator', 'support_worker'],
      audit: ['developer', 'org_admin'],
      organisations: ['developer', 'org_admin'],
      'organisation-selector': ['developer', 'org_admin', 'coordinator'],
      'organisation-profile': ['developer', 'org_admin', 'coordinator'],
      'organisation-settings': ['developer', 'org_admin'], 'code-studio': ['developer', 'org_admin'],
      hubs: ['developer', 'org_admin', 'coordinator'],
      ai: ['developer', 'org_admin', 'coordinator', 'support_worker'],
      design: ['developer', 'org_admin'], api: ['developer', 'org_admin'],
      'alerts-centre': ['developer', 'org_admin', 'coordinator', 'support_worker'],
      'family-portal': ['developer', 'org_admin', 'coordinator', 'participant', 'family'], 'voice-notes': ['developer', 'org_admin', 'coordinator', 'support_worker'],
      uploads: [...APP_ROLES], 'calendar-sync': [...APP_ROLES], 'security-centre': [...APP_ROLES],
      'printable-reports': ['developer', 'org_admin', 'coordinator'],
      'availability-swaps': ['developer', 'org_admin', 'coordinator', 'support_worker'],
      'mileage-expenses': ['developer', 'org_admin', 'coordinator', 'support_worker'],
      'onboarding-wizard': ['developer', 'org_admin'], 'customisation-studio': ['developer', 'org_admin'],
      'access-matrix': ['developer', 'org_admin'], 'first-aid-hub': [...APP_ROLES],
      'medication-reference': ['developer', 'org_admin', 'coordinator', 'support_worker'],
      'form-library': ['developer', 'org_admin', 'coordinator', 'support_worker'], 'ultimate-elite': ['developer', 'org_admin', 'coordinator', 'support_worker'],
      'roster-optimiser': ['developer', 'org_admin', 'coordinator'],
      'claims-centre': ['developer', 'org_admin', 'coordinator'],
      'payroll-centre': ['developer', 'org_admin', 'coordinator'],
      'behaviour-centre': ['developer', 'org_admin', 'coordinator', 'support_worker'],
      emar: ['developer', 'org_admin', 'coordinator', 'support_worker'],
      crm: ['developer', 'org_admin', 'coordinator'],
      recruitment: ['developer', 'org_admin', 'coordinator'],
      quality: ['developer', 'org_admin', 'coordinator'],
      offline: ['developer', 'org_admin', 'coordinator', 'support_worker'],
      accessibility: [...APP_ROLES],
      integrations: ['developer', 'org_admin'],
      billing: ['developer', 'org_admin'], pricing: ['developer', 'org_admin'],
    }
    const pageDef = pageById(page)
    const ownerOrgBypass = isPlatformOwner && (page === 'organisations' || page === 'OrganizationManagement')
    const baseAllowed = ownerOrgBypass ? true
      : coreAllowed[page]
      ? coreAllowed[page].includes(myRole)
      : pageDef ? roleAllowed(pageDef.roles, pageDef.id)
      : ['ParticipantDetail', 'WorkerDetail', 'IncidentDetail'].includes(page)
        ? ['developer', 'org_admin', 'coordinator', 'support_worker'].includes(myRole)
        : true
    const pageAllowed = isSupportWorker
      ? baseAllowed && supportWorkerCanOpen(page)
      : baseAllowed
    if (!pageAllowed) {
      return (
        <div className="space-y-5">
          <div className="card p-5" role="alert" style={{ borderColor: '#f59e0b' }}>
            <h2 className="font-extrabold">That area is not part of the {roleLabel(myRole)} role</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
              Roles are assigned by the organisation owner. If you need this access, ask the owner to change your role.
            </p>
            <button className="btn-primary mt-4" onClick={() => setPage('dashboard')}>Go to my dashboard</button>
          </div>
          <RoleHome />
        </div>
      )
    }
    if (billing?.connected && billingSubscription && page !== 'Billing' && page !== 'Pricing' &&
        !planAllowsPage(billingSubscription.plan, page)) {
      return (
        <div className="space-y-5">
          <div className="card p-6" role="alert" style={{ borderColor: '#f59e0b' }}>
            <h2 className="font-extrabold text-lg">This feature needs a higher ForgeSync plan</h2>
            <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>
              Your organisation is on the {billingSubscription.plan} plan. Safety tools, your roster,
              clock in/out, incidents, First Aid and Medication Reference stay available.
              {isAdmin ? ' Upgrade in Billing to unlock this area.' : ' Ask your organisation admin about upgrading.'}
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              {isAdmin && <button className="btn-primary" onClick={() => setPage('Billing')}>Open Billing</button>}
              <button className="btn-ghost" onClick={() => setPage('dashboard')}>Go to dashboard</button>
            </div>
          </div>
          <RoleHome />
        </div>
      )
    }
    const careCtx = {
      demo, toast, orgId: currentOrg?.id, orgName: currentOrg?.name, userId: effectiveUserId,
      userName, userEmail: effectiveUserEmail,
      actualUserId, actualUserName, actualUserEmail, actualRole,
      role: myRole, canWrite, canWorkerWrite, readOnly: readOnlyPreview, isAdmin, go,
      assignedParticipantIds: assignedIds, personScope: myPersonScope,
      notifications, audit, incidents,
      orgs: myOrgs.map((o) => ({ id: o.id, name: o.name })),
      members: members.map((m) => ({ id: m.id, user_id: m.user_id, name: m.name, email: m.email, role: m.role, status: m.status })),
      appearance: currentOrg ? appearanceFor(currentOrg.id) : undefined,
      appearanceGroups: PAGE_GROUPS,
      onPreviewAppearance: setAppearancePreview,
      onSaveAppearance: currentOrg
        ? (a: OrgAppearance, blob: Blob | null) => saveAppearance(currentOrg, a, blob)
        : undefined,
      onSwitchOrg: (id: string) => { if (readOnlyPreview) { toast('error', 'Exit preview before switching organisation.'); return } setOrgId(id); toast('success', 'Organisation switched — data is fully isolated per organisation.') },
      onSignOut: signOut,
      onPreviewAs: startPreview,
      shifts: shifts.map((x) => ({
        id: x.id, worker: x.worker_name ?? (x.worker_id ? memberName(x.worker_id) : undefined),
        worker_id: x.worker_id ?? null, participant: participantName(x.participant_id),
        participant_id: x.participant_id, starts_at: x.starts_at, ends_at: x.ends_at,
        status: x.status, location: x.location,
      })),
      workers: members.map((m) => ({
        id: m.user_id, name: m.name, role: roleLabel(m.role),
        credentials: m.credentials, hours: m.hours,
      })),
      participants: participants.map((x) => ({ id: x.id, name: x.display_name, goal: x.goal, risk: x.risk_level ?? undefined, notes: x.notes })),
    }
    switch (page) {
      case 'dashboard': return <><RoleHome />{['developer','org_admin','coordinator'].includes(myRole) && <div className="mt-5"><DashboardPage /></div>}</>
      case 'my-shifts': return <MyShiftsPage />
      case 'notifications': return <NotificationsPage />
      case 'participants': return <ParticipantsPage />
      case 'workers': return <WorkersPage />
      case 'roster': return <RosterPage />
      case 'incidents': return <IncidentsPage />
      case 'audit': return <AuditTrailPage {...careCtx} />
      case 'organisations': return <OrganisationsPage />
      case 'organisation-selector': return <OrganisationSelectorPage />
      case 'organisation-profile': return <OrganisationProfilePage />
      case 'organisation-settings': return <OrganisationSettingsPage />
      case 'code-studio': return currentOrg ? (
        <CodeStudioPage orgId={currentOrg.id} orgName={currentOrg.name} sector={currentOrg.sector}
          role={myRole} demo={demo} readOnly={readOnlyPreview} isPlatformOwner={isPlatformOwner}
          bundle={customCodeFor(currentOrg.id)} pageCount={PAGES.length}
          onSave={saveCustomCode} onNavigate={go} toast={toast} onPreview={setCodePreview} />
      ) : <div className="card p-5">Select an organisation first — code applies per organisation.</div>
      case 'hubs': return <HubsPage />
      case 'ai': return <div className="space-y-5"><AiPage /><CompetitorGapCentre {...careCtx} initial="AI note check" /></div>
      case 'design': return <DesignPage />
      case 'api': return <ApiPage />
      case 'ParticipantDetail': return <ParticipantDetailPage />
      case 'roster-optimiser': return <div className="space-y-5"><RosterOptimiserPage {...careCtx} /><CompetitorGapCentre {...careCtx} initial="Vacant shifts" /></div>
      case 'gap-claiming': return <CompetitorGapCentre {...careCtx} initial="Claiming & PRODA file" />
      case 'gap-schads': return <CompetitorGapCentre {...careCtx} initial="SCHADS" />
      case 'gap-offline': return <CompetitorGapCentre {...careCtx} initial="Offline queue" />
      case 'gap-family': return <CompetitorGapCentre {...careCtx} initial="Family portal" />
      case 'gap-vacant': return <CompetitorGapCentre {...careCtx} initial="Vacant shifts" />
      case 'gap-ai': return <CompetitorGapCentre {...careCtx} initial="AI note check" />
      case 'claims-centre': return <div className="space-y-5"><ClaimsCentrePage {...careCtx} /><CompetitorGapCentre {...careCtx} initial="Claiming & PRODA file" /></div>
      case 'payroll-centre': return <div className="space-y-5"><PayrollCentrePage {...careCtx} /><CompetitorGapCentre {...careCtx} initial="SCHADS" /></div>
      case 'behaviour-centre': return <BehaviourCentrePage {...careCtx} />
      case 'emar': return <div className="space-y-5"><MedicationCentrePage {...careCtx} /><CompetitorGapCentre {...careCtx} initial="eMAR depth" /></div>
      case 'crm': return <PipelinePage kind="crm" {...careCtx} />
      case 'recruitment': return <PipelinePage kind="recruitment" {...careCtx} />
      case 'quality': return <PipelinePage kind="quality" {...careCtx} />
      case 'offline': return <div className="space-y-5"><OfflineCentrePage {...careCtx} /><CompetitorGapCentre {...careCtx} initial="Offline queue" /></div>
      case 'accessibility': return <AccessibilityCentrePage {...careCtx} />
      case 'integrations': return <div className="space-y-5"><IntegrationsCentrePage {...careCtx} /><CompetitorGapCentre {...careCtx} initial="Integrations" /></div>
      case 'alerts-centre': return <AlertsCentrePage {...careCtx} />
      case 'family-portal': return <div className="space-y-5"><FamilyPortalPage {...careCtx} /><CompetitorGapCentre {...careCtx} initial="Family portal" /></div>
      case 'form-library': return <FormLibraryPage {...careCtx} />
      case 'ultimate-elite': return <UltimateElitePage orgId={currentOrg?.id} orgName={currentOrg?.name} role={myRole} demo={demo} readOnly={readOnlyPreview} />
      case 'voice-notes': return <VoiceNotesPage {...careCtx} />
      case 'uploads': return <UploadsPage {...careCtx} />
      case 'calendar-sync': return <CalendarSyncPage {...careCtx} />
      case 'security-centre': return (
        <div className="space-y-5">
          <SecurityCentrePage {...careCtx} />
          <div className="card p-5 space-y-3">
            <h2 className="font-extrabold text-lg">My profile picture</h2>
            <p className="text-sm" style={{ color: 'var(--muted)' }}>Upload, crop, frame and filter your picture. {demo ? 'Demo: saved on this device.' : 'Saved to your profile.'}</p>
            <AvatarEditor key={session?.user.id ?? 'demo'} name={userName} photoUrl={myAvatar || null}
              initialStyle={myAvatarStyle} subjectLabel="Your"
              onSave={async (dataUrl, style) => {
                setMyAvatarStyle(style)
                try { localStorage.setItem('fs-avatar-style:me', serialiseAvatarStyle(style)) } catch { /* device only */ }
                await saveMyAvatar(dataUrl)
              }} />
          </div>
          {currentOrg && (
            <PersonalColoursPanel key={currentOrg.id} orgId={currentOrg.id} orgName={currentOrg.name}
              orgAppearance={appearanceFor(currentOrg.id)} personal={personalAppearance}
              onSavePersonal={savePersonalAppearance} />
          )}
        </div>
      )
      case 'printable-reports': return <PrintablePage {...careCtx} />
      case 'availability-swaps': return <AvailabilityPage {...careCtx} />
      case 'mileage-expenses': return <ExpensesPage {...careCtx} />
      case 'onboarding-wizard': return <OnboardingWizardPage {...careCtx} />
      case 'customisation-studio': return <CustomisationStudioPage {...careCtx} />
      case 'access-matrix': return <AccessMatrixPage {...careCtx} />
      case 'first-aid-hub': return <FirstAidHubPage {...careCtx} />
      case 'medication-reference': return <MedicationReferencePage {...careCtx} />
      case 'billing':
      case 'Billing': return (
        <BillingPage demo={demo} orgId={currentOrg?.id} orgName={currentOrg?.name}
          accessToken={live ? session?.access_token : undefined} go={go} toast={toast} />
      )
      case 'pricing':
      case 'Pricing': return <PricingPage demo={demo} toast={toast} orgId={currentOrg?.id} orgName={currentOrg?.name} role={myRole} accessToken={live ? session?.access_token : undefined} go={go} />
      case 'WorkerDetail': return <WorkerDetailPage />
      case 'IncidentDetail': return <IncidentDetailPage />
      default: {
        if (page.startsWith('custom:') && currentOrg && !safeMode && featureOn(appConfig, 'customPages')) {
          const cp = customCodeFor(currentOrg.id).customPages
            .find((x) => `custom:${x.id}` === page && x.enabled && x.roles.includes(myRole))
          if (cp) return (
            <div className="space-y-4">
              <h1 className="text-2xl font-black">{cp.title}</h1>
              <p className="text-sm" style={{ color: 'var(--muted)' }}>Custom page for {currentOrg.name} · sandboxed</p>
              <SandboxFrame title={cp.title} html={cp.html} css={cp.css} js={cp.js}
                orgName={currentOrg.name} sector={currentOrg.sector} role={myRole} theme={theme}
                className="w-full min-h-[70vh] rounded-3xl border bg-white" style={{ borderColor: 'var(--border)' }} />
            </div>
          )
        }
        const def = pageById(page)
        if (def?.bespoke && def.bespoke !== page) {
          // Registry alias for a hand-built screen (e.g. AdminDashboard → dashboard).
          const alias = def.bespoke
          if (alias === 'dashboard') return <DashboardPage />
          if (alias === 'participants') return <ParticipantsPage />
          if (alias === 'workers') return <WorkersPage />
          if (alias === 'roster') return <RosterPage />
          if (alias === 'incidents') return <IncidentsPage />
          if (alias === 'notifications') return <NotificationsPage />
          if (alias === 'audit') return <AuditTrailPage {...careCtx} />
          if (alias === 'organisations') return <OrganisationsPage />
          if (alias === 'organisation-selector') return <OrganisationSelectorPage />
          if (alias === 'ai') return <AiPage />
          if (alias === 'design') return <DesignPage />
          if (alias === 'api') return <ApiPage />
          if (alias === 'my-shifts') return <MyShiftsPage />
          if (alias === 'billing') return (
            <BillingPage demo={demo} orgId={currentOrg?.id} orgName={currentOrg?.name}
              accessToken={live ? session?.access_token : undefined} go={go} toast={toast} />
          )
          if (alias === 'pricing') return <PricingPage demo={demo} toast={toast} orgId={currentOrg?.id} orgName={currentOrg?.name} role={myRole} accessToken={live ? session?.access_token : undefined} go={go} />
          if (alias === 'behaviour-centre') return <BehaviourCentrePage {...careCtx} />
          if (alias === 'emar') return <MedicationCentrePage {...careCtx} />
          if (alias === 'offline') return <OfflineCentrePage {...careCtx} />
          if (alias === 'accessibility') return <AccessibilityCentrePage {...careCtx} />
          if (alias === 'alerts-centre') return <AlertsCentrePage {...careCtx} />
          if (alias === 'voice-notes') return <VoiceNotesPage {...careCtx} />
          if (alias === 'uploads') return <UploadsPage {...careCtx} />
          if (alias === 'calendar-sync') return <CalendarSyncPage {...careCtx} />
          if (alias === 'security-centre') return <SecurityCentrePage {...careCtx} />
          if (alias === 'availability-swaps') return <AvailabilityPage {...careCtx} />
          if (alias === 'mileage-expenses') return <ExpensesPage {...careCtx} />
          if (alias === 'first-aid-hub') return <FirstAidHubPage {...careCtx} />
          if (alias === 'medication-reference') return <MedicationReferencePage {...careCtx} />
          if (alias === 'family-portal') return <FamilyPortalPage {...careCtx} />
          if (alias === 'form-library') return <FormLibraryPage {...careCtx} />
          if (alias.startsWith('gap-')) return <CompetitorGapCentre {...careCtx} initial={alias==='gap-claiming'?'Claiming & PRODA file':alias==='gap-schads'?'SCHADS':alias==='gap-offline'?'Offline queue':alias==='gap-family'?'Family portal':alias==='gap-vacant'?'Vacant shifts':alias==='gap-ai'?'AI note check':'Integrations'} />
        }
        if (def) return (
          <GenericPage def={def} orgId={currentOrg?.id} orgName={currentOrg?.name} demo={demo}
            role={myRole} effectiveUserId={effectiveUserId} effectiveUserName={userName}
            assignedParticipantIds={assignedIds} readOnly={readOnlyPreview}
            canCreate={canWrite}
            liveCounts={{ participants: participants.length, workers: members.length, shifts: shifts.length,
              incidents: incidents.length, notifications: notifications.length, audit: audit.length,
              organisations: myOrgs.length, invites: pendingInvitations.length, clocks: openClocks.length }}
            onNavigate={(id) => { const d = pageById(id); go(d?.bespoke ?? id) }} toast={toast} />
        )
        return <DashboardPage />
      }
    }
  }

  // ---- signed-out landing + auth screen ----
  if (!isMockMode && authReady && !session && !demoMode) {
    const authTitle = authMode === 'signup' ? 'Create your account'
      : authMode === 'forgot' ? 'Reset your password' : 'Welcome back'
    const authSub = authMode === 'signup'
      ? 'Create your login first. An account alone gives no access — the organisation owner must invite or approve you and assign your role.'
      : authMode === 'forgot'
        ? 'Enter your account email and we will send you a secure reset link.'
        : 'Sign in to your organisation. You only ever see the organisations the owner approved you for, with the role they assigned.'
    // Example status cards render in normal flow (never floating over
    // copy) and are labelled illustrative — no live data signed out.
    const statusCards = [
      { icon: CalendarClock, label: 'Shift covered', sub: 'Roster optimiser' },
      { icon: BadgeCheck, label: 'Credentials current', sub: 'Expiry alerts on' },
      { icon: HeartHandshake, label: 'Care plan shared', sub: 'Family portal' },
      { icon: ShieldCheck, label: 'Incident triaged', sub: 'Reportable check' },
    ]
    const sectors = ['NDIS', 'Aged Care', 'Home Care', 'Mental Health', 'Youth', 'Family']
    return (
      <div className="auth-page">
        {!online && <div role="status" aria-live="polite" className="auth-alert auth-alert-invite" style={{ margin: '1rem' }}>You appear to be offline. ForgeSync will reconnect when your connection returns; do not enter care records until you are back online.</div>}
        <a className="skip-link" href="#auth-card">Skip to sign in</a>
        <header className="auth-topbar">
          <div className="flex items-center gap-3 min-w-0">
            <LogoMark size={42} />
            <div className="min-w-0">
              <div className="text-lg font-black leading-none">ForgeSync</div>
              <div className="text-[11px] font-bold tracking-widest mt-1" style={{ color: 'var(--muted)' }}>CARE OPERATIONS PLATFORM</div>
            </div>
          </div>
          <nav className="auth-top-actions" aria-label="ForgeSync">
            <button type="button" className="btn-ghost auth-touch" aria-expanded={showPricing}
              onClick={() => setShowPricing((v) => !v)}>
              {showPricing ? 'Hide pricing' : 'Pricing'}
            </button>
            <button type="button" className="btn-ghost auth-touch" onClick={openLiveDream}>
              🌙 Live Dream demo
            </button>
            <button type="button" className="btn-primary auth-touch"
              onClick={() => document.getElementById('auth-email')?.focus()}>
              Sign in <ArrowRight size={16} aria-hidden />
            </button>
          </nav>
        </header>

        <main className="auth-main">
          <section className="auth-hero auth-rise" aria-labelledby="auth-hero-title">
            <div className="auth-aurora" aria-hidden><span /><span /><span /></div>
            <svg className="auth-gear" viewBox="0 0 200 200" aria-hidden focusable="false">
              <circle cx="100" cy="100" r="72" fill="none" stroke="rgba(251,191,36,.5)" strokeWidth="26" strokeDasharray="18 14" />
              <circle cx="100" cy="100" r="52" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="3" />
            </svg>
            <div className="auth-hero-brand">
              <LogoMark size={54} />
              <div className="min-w-0">
                <div className="auth-wordmark">ForgeSync</div>
                <div className="auth-tagline">YOUR PATHWAY TO SUCCESS</div>
              </div>
            </div>
            <span className="badge auth-eyebrow"><Sparkles size={14} aria-hidden /> Built for Australian care providers</span>
            <h1 id="auth-hero-title">Run your whole care service<br />from one place — <span className="auth-gold">forged properly.</span></h1>
            <p className="auth-hero-sub">
              ForgeSync is the operating system for Australian care providers: roster the
              shifts, support the participants, keep workers compliant, record what happened,
              and claim the funding — without spreadsheets, group chats and five separate apps.
            </p>
            <svg className="auth-path" viewBox="0 0 560 44" preserveAspectRatio="none" aria-hidden focusable="false">
              <path d="M4 34 C 120 6, 210 40, 320 18 S 480 8, 556 26" fill="none" stroke="#f59e0b" strokeWidth="13" strokeLinecap="round" strokeDasharray="20 7" opacity=".9" />
              <path d="M4 34 C 120 6, 210 40, 320 18 S 480 8, 556 26" fill="none" stroke="#fde68a" strokeWidth="3" strokeLinecap="round" strokeDasharray="20 7" />
            </svg>
            <p className="auth-status-caption">Example live updates <span>· illustrative</span></p>
            <ul className="auth-status-grid" aria-label="Example live updates, illustrative only">
              {statusCards.map(({ icon: Icon, label, sub }) => (
                <li key={label} className="auth-status-card">
                  <span className="auth-status-icon"><Icon size={17} aria-hidden /></span>
                  <span className="min-w-0"><strong>{label}</strong><span>{sub}</span></span>
                  <span className="auth-status-dot" aria-hidden />
                </li>
              ))}
            </ul>
            <h2 id="features" className="auth-section-title">Everything your service runs on</h2>
            <ul className="auth-cap-grid" aria-label="What ForgeSync does">
              {[
                { icon: CalendarRange, title: 'Rostering & shift cover', body: 'Build rosters, spot gaps and fill shifts before they become a phone-around.' },
                { icon: Users, title: 'Participants & care plans', body: 'Intake, goals, risks, contacts and plans in one record per person.' },
                { icon: Clock3, title: 'Support worker app', body: 'Workers clock in and out and see only their assigned shifts and people.' },
                { icon: ShieldAlert, title: 'Incidents & reportable triage', body: 'Log it fast, triage severity, and track follow-up to closure.' },
                { icon: Pill, title: 'Medication & eMAR', body: 'Rounds, administration sign-off, stock/PRN/missed-dose signals and a built-in reference.' },
                { icon: BadgeCheck, title: 'Compliance & credentials', body: 'WWVP, screening, first aid and training expiry alerts before they lapse.' },
                { icon: Landmark, title: 'NDIS claiming & funding', body: 'Bulk-file validation, remittance reconciliation and funding tracking. Direct PRODA lodgement needs NDIA approval.' },
                { icon: ClipboardList, title: '1,092-form library', body: 'Fillable care-sector forms — assign, draft, submit, print and export.' },
                { icon: Brain, title: 'Forge AI assistant', body: 'Ask questions and draft notes with AI help inside your organisation.' },
                { icon: HeartHandshake, title: 'First Aid Hub', body: 'Plain-English first-aid guidance workers can open mid-shift.' },
                { icon: Baby, title: 'Family, assets, grants & more', body: 'Family visibility controls, assets, external providers, services catalogue and grants/contracts — included, not add-ons.' },
                { icon: ScrollText, title: 'Audit trail', body: 'Who did what, when — a record you can stand behind at audit time.' },
              ].map(({ icon: Icon, title, body }) => (
                <li key={title} className="auth-cap-card">
                  <span className="auth-cap-icon"><Icon size={17} aria-hidden /></span>
                  <span className="min-w-0"><strong>{title}</strong><span>{body}</span></span>
                </li>
              ))}
            </ul>
            <div className="auth-standout">
              <p className="auth-standout-eyebrow"><Gem size={14} aria-hidden /> Only in ForgeSync</p>
              <h2 className="auth-standout-title">What makes ForgeSync <span>stand out</span></h2>
              <p className="auth-standout-sub">
                Most care software gives you fixed screens and locks features behind higher
                plans. ForgeSync is built to be shaped around your organisation — safely.
              </p>
              <ul className="auth-standout-grid" aria-label="ForgeSync standout features">
                {[
                  { icon: Code2, title: 'Code Studio — change your app with code', body: 'Admins can add custom CSS, pages and sandboxed JavaScript for their organisation only, with a safe-mode escape hatch if anything misbehaves.' },
                  { icon: Blocks, title: 'Layout Builder — move the pieces', body: 'Add, remove, hide and reorder dashboard components per organisation and per role. Your screens, your way.' },
                  { icon: Palette, title: 'Deep personalisation', body: 'Logo, colour schemes, typography, density and symbols per organisation — your brand, not generic software grey.' },
                  { icon: Brain, title: 'Forge AI + First Aid Hub for every worker', body: 'Every support worker gets AI help and plain-English first-aid guidance on shift, not just the office.' },
                  { icon: ClipboardList, title: '1,092-form library', body: 'A deep library of fillable care-sector forms — assign, draft, submit, print and export without rebuilding paperwork.' },
                  { icon: KeyRound, title: 'Owner-approved, assigned-only, strict tenancy', body: 'Nobody self-joins, workers see only their assigned people, and each organisation’s data stays its own.' },
                  { icon: Wallet, title: 'Every feature included — no tiers', body: '$499 founding setup, then $300/month per 10 workers. No feature locks, no upsell ladder.' },
                  { icon: UserPlus, title: 'Deep intake wizards', body: 'Guided participant and worker intake — funding, risks, qualifications, expiry dates and consent, step by step.' },
                ].map(({ icon: Icon, title, body }) => (
                  <li key={title} className="auth-standout-card">
                    <span className="auth-standout-icon"><Icon size={18} aria-hidden /></span>
                    <span className="min-w-0"><strong>{title}</strong><span>{body}</span></span>
                  </li>
                ))}
              </ul>
              <div className="auth-compare" role="table" aria-label="Typical care software compared with ForgeSync">
                <div className="auth-compare-row auth-compare-head" role="row">
                  <span role="columnheader">Typical care software</span>
                  <span role="columnheader">ForgeSync</span>
                </div>
                {[
                  ['Plans and tiers, features locked until you upgrade', 'Everything included for every organisation'],
                  ['Fixed screens, take it or leave it', 'Code Studio + Layout Builder shape it to you'],
                  ['Generic branding on every login', 'Your logo, colours and schemes per organisation'],
                  ['Workers get the roster and little else', 'Workers get Forge AI and the First Aid Hub too'],
                ].map(([typical, forge]) => (
                  <div key={typical} className="auth-compare-row" role="row">
                    <span role="cell">{typical}</span>
                    <span role="cell"><CheckCircle2 size={15} aria-hidden /> {forge}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="auth-standout">
              <p className="auth-standout-eyebrow">Global-ready</p>
              <h2 className="auth-standout-title">Built in Tasmania, <span>ready for the world</span></h2>
              <p className="auth-standout-sub">
                Pick a region — Australia, New Zealand, the UK, US, Canada or Ireland — and its
                pack auto-loads terminology, emergency numbers, tax labels, timezones and
                policy/procedure guidance sourced from official regulators, checked
                28 December 2026. Starter shell languages: English variants, Spanish,
                French, German and Arabic (right-to-left). Indicative multi-currency
                display; billing is AUD. Data lives in Sydney today; regional hosting and
                full-app localisation are roadmap. Local legal review is required before
                launch in each country — no compliance shortcuts claimed.
              </p>
            </div>
            <h2 className="auth-section-title">Built for every role</h2>
            <ul className="auth-role-strip" aria-label="Roles in ForgeSync">
              {[
                ['Owner / Admin', 'Approves people, sets roles, sees the whole organisation'],
                ['Coordinator', 'Rosters, participants, incidents and day-to-day operations'],
                ['Support worker', 'Assigned shifts, clock in/out, notes, Forge AI, First Aid'],
                ['Family', 'Shared updates and care plans, only what you release'],
              ].map(([role, body]) => (
                <li key={role}><strong>{role}</strong><span>{body}</span></li>
              ))}
            </ul>
            <h2 className="auth-section-title">A day in ForgeSync <span>· example</span></h2>
            <ol className="auth-day" aria-label="Example day in ForgeSync">
              {[
                ['Morning', 'Coordinator sees today’s roster gaps and fills cover in minutes.'],
                ['On shift', 'Worker clocks in, opens the care plan and First Aid Hub if needed.'],
                ['Something happens', 'Incident logged and triaged, with follow-up assigned straight away.'],
                ['Family update', 'Approved progress notes shared to the family portal.'],
                ['End of day', 'Shifts, notes and claims line up — ready for funding and audit.'],
              ].map(([when, body]) => (
                <li key={when}><strong>{when}</strong><span>{body}</span></li>
              ))}
            </ol>
            <h2 className="auth-section-title">Why providers can trust it</h2>
            <ul className="auth-points">
              {[
                { icon: KeyRound, title: 'Owner-approved access', body: 'Nobody joins by signing up. Owners invite or approve every person and assign their role.' },
                { icon: Building2, title: 'Strict multi-tenancy — live-tested', body: 'Support-worker isolation, form and clock test passed live 28 Dec 2026: assigned participant only, no other organisation, no admin/finance.' },
                { icon: ShieldCheck, title: 'Safety built in', body: 'First Aid Hub, medication reference, incident triage and credential-expiry alerts on every shift.' },
                { icon: LayoutDashboard, title: 'Role-based dashboards', body: 'Each person lands on a dashboard and menu built for exactly their job — no clutter, no admin tools they should not touch.' },
                { icon: UserCheck, title: 'Assigned-only worker access', body: 'Support workers see only their assigned participants and shifts, never the whole organisation.' },
                { icon: ScrollText, title: 'Audit trail', body: 'Key changes are logged with who and when, so you can answer questions with evidence, not memory.' },
                { icon: BadgeCheck, title: 'Credential expiry alerts', body: 'Screening, WWVP, first aid, CPR and licence expiries flagged before a worker becomes non-compliant.' },
                { icon: Palette, title: 'Your branding, per organisation', body: 'Logo, colours and schemes for your organisation only — never leaking into another provider.' },
                { icon: DatabaseBackup, title: 'Backup & export', body: 'Checksum export and bundle verification; live restore is preview-only by design until the backup drill is complete.' },
              ].map(({ icon: Icon, title, body }) => (
                <li key={title}>
                  <span className="auth-point-icon"><Icon size={18} aria-hidden /></span>
                  <span><strong>{title}</strong><span>{body}</span></span>
                </li>
              ))}
            </ul>
            <ul className="auth-sectors" aria-label="Sectors ForgeSync supports">
              {sectors.map((t) => <li key={t} className="badge auth-sector">{t}</li>)}
            </ul>
            <ol className="auth-steps" aria-label="How access works">
              {[
                ['1', 'Create your account', 'Your login only — no data access yet.'],
                ['2', 'Owner approves you', 'Invite link or organisation code; they assign your role.'],
                ['3', 'Work in your role', 'A dashboard and menu built for exactly your job.'],
              ].map(([n, title, body]) => (
                <li key={n}><span className="auth-step-num" aria-hidden>{n}</span>
                  <span><strong>{title}</strong><span>{body}</span></span></li>
              ))}
            </ol>
            <div className="auth-hero-pricing">
              <div className="min-w-0">
                <strong>$499 founding setup · $300/month per 10 workers</strong>
                <span>Every feature included, no tiers. Prices in AUD, no GST added while not registered; Stripe test mode is connected and passed, so no real payment is taken today; live billing follows legal review and payout approval. Setup is due at checkout, monthly after the 14-day trial.</span>
              </div>
              <button type="button" className="btn-white auth-touch" aria-expanded={showPricing}
                onClick={() => setShowPricing((v) => !v)}>
                {showPricing ? 'Hide pricing' : 'View pricing'}
              </button>
            </div>
          </section>

          <section id="auth-card" className="auth-card auth-rise auth-rise-late" aria-labelledby="auth-title">
            <h2 id="auth-title" className="text-2xl font-black">{authTitle}</h2>
            <p className="text-sm mt-2 leading-relaxed" style={{ color: 'var(--muted)' }}>{authSub}</p>

            {!!inviteToken && (
              <div className="auth-alert auth-alert-invite" role="status">
                <strong>You’ve been invited.</strong> Create an account (or sign in) with the
                invited email address and we’ll show the invitation straight after.
              </div>
            )}
            {authError && <div className="auth-alert auth-alert-error" role="alert">{authError}</div>}
            {authNotice && <div className="auth-alert auth-alert-ok" role="status">{authNotice}</div>}

            <div className="auth-tabs" role="tablist" aria-label="Account options">
              {(['signin', 'signup', 'forgot'] as const).map((m) => (
                <button key={m} type="button" role="tab" aria-selected={authMode === m}
                  className={`auth-tab ${authMode === m ? 'auth-tab-active' : ''}`}
                  onClick={() => { setAuthMode(m); setAuthError('') }}>
                  {m === 'signup' ? 'Create account' : m === 'forgot' ? 'Forgot password' : 'Sign in'}
                </button>
              ))}
            </div>

            <form onSubmit={handleAuth} className="space-y-4 mt-5" noValidate={false}>
              {authMode === 'signup' && (
                <Field label="Full name">
                  <input id="auth-name" className="input auth-input" placeholder="Your name" value={fullName}
                    onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
                </Field>
              )}
              <Field label="Email">
                <input id="auth-email" className="input auth-input" placeholder="you@example.com" type="email"
                  required value={email} onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email" inputMode="email" />
              </Field>
              {authMode !== 'forgot' && (
                <Field label="Password">
                  <div className="auth-password">
                    <input id="auth-password" className="input auth-input" placeholder="Minimum 6 characters"
                      type={showPassword ? 'text' : 'password'} required minLength={6} value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} />
                    <button type="button" className="auth-eye" aria-pressed={showPassword}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}>
                      {showPassword ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
                    </button>
                  </div>
                </Field>
              )}
              {authMode === 'signin' && (
                <div className="flex justify-end">
                  <button type="button" className="auth-link"
                    onClick={() => { setAuthMode('forgot'); setAuthError('') }}>
                    Forgot your password?
                  </button>
                </div>
              )}
              {authMode === 'signup' && (
                <>
                  <label className="flex gap-2.5 text-sm leading-relaxed cursor-pointer">
                    <input type="checkbox" className="mt-1 w-5 h-5 shrink-0" checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)} required
                      aria-label="Accept Terms of Service and Privacy Policy" />
                    <span>I accept the <a className="underline font-bold" href="/terms" target="_blank" rel="noreferrer">Terms of Service</a> (v{TERMS_VERSION}) and <a className="underline font-bold" href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a> (v{PRIVACY_VERSION}).</span>
                  </label>
                  <div aria-hidden className="absolute -left-[9999px] w-px h-px overflow-hidden">
                    <label>Leave this field empty<input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} /></label>
                  </div>
                  {turnstileSiteKey ? <p className="text-xs" style={{ color: 'var(--muted)' }}>Bot protection is enabled for signup.</p> : null}
                </>
              )}
              <button className="btn-primary w-full auth-submit" disabled={busy || (authMode === 'signup' && !termsAccepted)} aria-busy={busy}>
                {busy ? 'Working…' : authMode === 'signup' ? 'Create account'
                  : authMode === 'forgot' ? 'Send reset link' : 'Sign in'}
                {!busy && <ArrowRight size={17} aria-hidden />}
              </button>
              {authMode === 'signup' && (
                <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  You may get a confirmation email — click the link, then sign in here.
                  After that, accept your invite or request access with the organisation code
                  the owner gave you. New organisations are approved by the platform owner.
                </p>
              )}
              {authMode === 'forgot' && (
                <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  For security we never confirm whether an email has an account.
                  If yours does, a reset link is on its way — check spam too.
                </p>
              )}
            </form>

            <div className="auth-divider" aria-hidden><span>or look around first</span></div>
            <button type="button" className="btn-primary w-full auth-submit auth-demo" onClick={openLiveDream}>
              <span id="demo">🌙 Open Live Dream demo organisation</span>
            </button>
            <p className="text-xs text-center mt-2" role="status" aria-live="polite" style={{ color: 'var(--muted)' }}>
              Fictional mock data across every module — no account, nothing real.
            </p>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button type="button" className="btn-ghost auth-touch" aria-expanded={showPricing}
                onClick={() => { setShowPricing(true); requestAnimationFrame(() => document.querySelector('.auth-pricing')?.scrollIntoView({ behavior: 'smooth' })) }}>
                Guided pricing tour
              </button>
              <a className="btn-ghost auth-touch inline-flex items-center justify-center" href="/contact">Book a demo / talk to us</a>
            </div>
            <p className="text-xs text-center mt-2" style={{ color: 'var(--muted)' }}>
              Live Dream is the hands-on demo workspace; the pricing tour and a booked demo are separate.
            </p>

            <p className="auth-secure">
              <ShieldCheck size={15} aria-hidden /> Secure sign-in · owner-approved access ·
              your organisation’s data stays separate from every other organisation.
            </p>
          </section>
        </main>

        <section id="faq" className="auth-pricing" aria-label="Questions and proof">
          <h2 className="text-xl font-black">Questions, answered honestly</h2>
          <div className="grid md:grid-cols-2 gap-4 mt-4 text-sm leading-relaxed">
            {[
              ['What does it cost?', '$499 founding setup ($999 standard), then $300/month per 10 active workers. Every feature, no tiers. Prices in AUD; no GST added while ForgeSync is not registered for GST. Stripe test mode is connected and passed (test cards only, no real payment); live billing follows legal review and payout approval. Setup fee is due at checkout and the monthly amount starts after the 14-day trial.'],
              ['Is my organisation\'s data separate?', 'Yes — owner-approved access, role dashboards and organisation-scoped records. The live support-worker isolation/form/clock test passed 28 Dec 2026. Backup drill and legal review remain gates before real-data onboarding.'],
              ['How many forms and pages?', '1,092 fillable form templates (26 categories × 14 topics × 3 form types) and 179 pages across 11 job-ordered groups — counts from the shipped registry and library.'],
              ['Where is data hosted?', 'Supabase (Sydney region) for database/auth and Cloudflare for hosting. Region packs and starter languages are in; other data regions are roadmap. See Security for current limits.'],
              ['Can I look before I buy?', 'Open the Live Dream demo workspace with fictional data, take the guided pricing tour, or book a demo and talk to us.'],
              ['Who runs ForgeSync?', `${LEGAL_ENTITY}, ABN ${ABN}. Sales, support and security contact: ${CONTACT_EMAIL}.`],
            ].map(([q, a]) => (
              <article key={q} className="card p-4"><h3 className="font-extrabold">{q}</h3><p className="mt-1" style={{ color: 'var(--muted)' }}>{a}</p></article>
            ))}
          </div>
          <p className="text-sm mt-4">More: <a className="underline font-bold" href="/faq">FAQ</a> · <a className="underline font-bold" href="/security">Security &amp; trust</a> · <a className="underline font-bold" href="/contact">Contact</a></p>
        </section>
        {showPricing && (
          <section id="pricing" className="auth-pricing" aria-label="ForgeSync pricing">
            <Suspense fallback={<div className="skeleton h-64" />}>
              <PricingPage demo={false} toast={toast} go={() => {}} publicView onSignIn={() => setShowPricing(false)} />
            </Suspense>
          </section>
        )}
        <footer className="auth-footer">
          <nav aria-label="Legal and help" className="flex flex-wrap justify-center gap-x-4 gap-y-2 font-semibold">
            {PUBLIC_LINKS.map(([label, href]) => <a key={href} className="underline" href={href}>{label}</a>)}
          </nav>
          <p className="mt-2">ForgeSync — care operations for Australian providers. {LEGAL_ENTITY} · ABN {ABN} · <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Demo data is fictional and clearly badged. © {new Date().getFullYear()} ForgeSync · <a className="underline" href="/api/status">Status</a></p>
        </footer>
      <Toasts toasts={toasts} />
      </div>
    )
  }

  // Default-deny for participant/family: only pages explicitly shared with
  // them (plus their home/notifications/accessibility) are visible or openable.
  const roleAllowed = (roles?: string[], id?: string) => {
    // Platform owner can always reach Organisation Management (the sole
    // creation place), even with zero memberships. No other page widens.
    if (isPlatformOwner && id === 'OrganizationManagement') return true
    if (isSupportWorker) {
      return supportWorkerCanOpen(id ?? '') && (!roles || roles.includes(myRole))
    }
    if (['participant', 'family'].includes(myRole)) {
      return !!roles?.includes(myRole) ||
        ['Home', 'FamilyDashboard', 'NotificationsCenter', 'AccessibilityCentre'].includes(id ?? '')
    }
    return !roles || roles.includes(myRole)
  }
  const configHidden = (d: (typeof PAGES)[number]) => !safeMode
    && !['CodeStudio', 'OrganizationManagement'].includes(d.id)
    && (appConfig.hidePages.includes(d.id)
      || appConfig.modules[d.group] === false
      || (d.group === 'Forge AI' && !featureOn(appConfig, 'aiAssistant'))
      || (d.id === 'Announcements' && !featureOn(appConfig, 'announcements')))
  const visiblePages = PAGES
    .filter((d) => roleAllowed(d.roles, d.id))
    .filter((d) => !configHidden(d))
    .map((d) => safeMode ? d : {
      ...d,
      label: appConfig.navLabels[d.id]
        ?? applyTerminology(d.label, appConfig.terminology),
    })
  const customNavPages = (safeMode || !currentOrg || !featureOn(appConfig, 'customPages')) ? [] : customCodeFor(currentOrg.id).customPages
    .filter((cp) => cp.enabled && cp.roles.includes(myRole))
    .map((cp) => ({
      id: `custom:${cp.id}`, label: cp.title, group: cp.group, icon: Sparkles,
      kind: 'centre' as const, hero: 'default' as const, blurb: 'Custom page',
      dataset: 'organisations', features: [] as string[], roles: cp.roles,
    }))
  const visibleNav = isSupportWorker
    ? SUPPORT_GROUPS.map((group) => ({
        group,
        items: visiblePages.filter((d) => supportGroup(d.id) === group),
      })).filter((g) => g.items.length > 0)
    : PAGE_GROUPS.map((group) => ({
        group,
        items: [...visiblePages.filter((d) => d.group === group),
          ...customNavPages.filter((d) => d.group === group)],
      })).filter((g) => g.items.length > 0)
  // Owner with no organisation yet: menu is just the way to create one.
  const shellNav = live && myOrgs.length === 0 && isPlatformOwner
    ? [{ group: 'Administration', items: visiblePages.filter((d) => d.id === 'OrganizationManagement') }]
    : visibleNav
  const pageTarget = (d: (typeof PAGES)[number]) => d.bespoke ?? d.id
  // Elite expansion panel: mounted under bespoke screens only (never under
  // GenericPage pages, which carry their own expansion, and never on Pricing).
  // `page` holds a bespoke key (e.g. 'roster') or a registry id (e.g. 'Billing');
  // shared aliases (dashboard/ai/my-shifts) resolve to their first registry def.
  const expansionDef = pageById(page)?.bespoke
    ? pageById(page)
    : PAGES.find((p) => p.bespoke === page)
      ?? (['ParticipantDetail', 'WorkerDetail', 'IncidentDetail'].includes(page) ? pageById(page) : undefined)
  const showExpansion = !!expansionDef && !!currentOrg && myOrgs.length > 0
    && page !== 'Pricing' && page !== 'pricing' && page !== 'organisation-selector'
    && !(isSupportWorker && ['Money & Funding', 'Administration', 'Developer Tools'].includes(expansionDef.group) && page !== 'mileage-expenses')
    && !(['participant', 'family'].includes(myRole) && ['Money & Funding', 'Administration', 'Developer Tools'].includes(expansionDef.group))
  // Shared bespoke aliases (Home/Admin Dashboard → dashboard) highlight only
  // their first registry page, never two nav rows at once.
  const isActivePage = (d: (typeof PAGES)[number]) =>
    page === d.id ||
    (page === d.bespoke && PAGES.find((p) => p.bespoke === d.bespoke)?.id === d.id)
  const paletteQueryLc = paletteQuery.toLowerCase()
  // Accept US/AU spelling variants (enrollment/enrolment, organization/organisation…)
  const normSearch = (s: string) => s.toLowerCase()
    .replace(/enrollment/g, 'enrolment').replace(/organization/g, 'organisation')
    .replace(/center/g, 'centre').replace(/program(?!me)/g, 'programme')
  const palettePages = visiblePages.filter((d) => {
    const haystack = normSearch(`${d.label} ${d.group} ${d.id} ${d.blurb ?? ''} ${(d.features ?? []).join(' ')}`)
    const tokens = normSearch(paletteQueryLc).split(/\s+/).filter(Boolean)
    return tokens.every((t) => haystack.includes(t) || haystack.includes(t.replace(/s$/, '')))
  }).slice(0, 12)
  const paletteEntities = paletteQuery.trim().length < 2 ? [] : [
    ...participants.filter((x) => x.display_name.toLowerCase().includes(paletteQueryLc)).slice(0, 4)
      .map((x) => ({ key: `p-${x.id}`, label: x.display_name, sub: 'Participant', act: () => openParticipant(x.id) })),
    ...members.filter((x) => x.name.toLowerCase().includes(paletteQueryLc)).slice(0, 4)
      .map((x) => ({ key: `w-${x.user_id}`, label: x.name, sub: `Worker · ${roleLabel(x.role)}`, act: () => openWorker(x.user_id) })),
    ...incidents.filter((x) => x.title.toLowerCase().includes(paletteQueryLc)).slice(0, 4)
      .map((x) => ({ key: `i-${x.id}`, label: x.title, sub: `Incident · ${cap(x.severity)}`, act: () => openIncident(x.id) })),
    ...shifts.filter((x) => `${participantName(x.participant_id)} ${x.location ?? ''}`.toLowerCase().includes(paletteQueryLc)).slice(0, 4)
      .map((x) => ({ key: `s-${x.id}`, label: `${participantName(x.participant_id)} — ${fmtDT(x.starts_at)}`, sub: `Shift · ${cap(x.status)}`, act: () => { setDrawerShift(x); setPaletteOpen(false) } })),
  ]

  return (
    <div className="min-h-screen">
      {/* mobile scrim */}
      {sidebarOpen && <button aria-label="Close menu" className="fixed inset-0 bg-slate-950/50 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* floating sidebar */}
      <aside className={`fs-sidebar fixed z-40 top-3 bottom-3 left-3 w-[264px] rounded-[26px] flex flex-col overflow-hidden transition-transform duration-300 lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-[calc(100%+16px)]'}`}
        style={{
          background: 'linear-gradient(175deg,var(--fs-sidebar-from),var(--fs-sidebar-to))',
          color: 'var(--fs-sidebar-text)', boxShadow: '0 24px 50px rgba(15,42,90,.35)',
        }}>
        <div className="p-5 pb-4">
          <div className="flex items-center gap-3">
            {currentOrg
              ? <OrgLogo orgName={currentOrg.name} appearance={safeMode ? undefined : effectiveAppearance}
                  logoText={profileFor(currentOrg.id).logoText} />
              : <LogoMark />}
            <div className="min-w-0">
              <div className="text-lg font-black leading-none truncate"
                style={!safeMode && effectiveAppearance.wordmark?.show
                  ? { fontFamily: 'var(--fs-wordmark-font)', color: 'var(--fs-wordmark-colour)' } : undefined}>
                {!safeMode && effectiveAppearance.wordmark?.show && effectiveAppearance.wordmark.text
                  ? effectiveAppearance.wordmark.text : currentOrg?.name ?? 'ForgeSync'}
              </div>
              {currentOrg
                ? <PoweredByForgeSync dark compact className="mt-1.5" />
                : <div className="text-[11px] opacity-70 font-bold tracking-wider mt-1">CARE OPERATIONS</div>}
            </div>
            <button className="ml-auto lg:hidden p-1.5" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={20} /></button>
          </div>
          <div className="mt-4 flex items-center gap-2">
            {live
              ? <span className="badge" style={{ background: '#dcfce7', color: '#15803d' }}>● LIVE</span>
              : <span className="badge" style={{ background: '#fef3c7', color: '#b45309' }}>● DEMO DATA</span>}
            <span className="text-[12px] text-white/75 font-medium truncate">{readOnlyPreview ? `Previewing ${userName}` : live ? session!.user.email : 'Sample data only'}</span>
          </div>
          {myOrgs.length > 0 && (
            <div className="mt-3.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-white/65">Organisation</label>
              <select value={currentOrg?.id ?? ''} disabled={readOnlyPreview} onChange={(e) => setOrgId(e.target.value)}
                className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-sm font-semibold text-white border border-white/25 bg-white/15">
                {myOrgs.map((o) => <option key={o.id} value={o.id} className="text-slate-900">{o.name}</option>)}
              </select>
              <div className="text-[12px] text-white/70 mt-1.5">Your role: {roleLabel(myRole || 'member')}</div>
            </div>
          )}
        </div>
        {demo && (
          <div className="px-5 pb-4">
            <label className="text-[11px] font-bold uppercase tracking-wider text-white/65">
              Preview as role (demo)
            </label>
            <select value={demoRole} aria-label="Preview dashboard as role"
              onChange={(e) => { setDemoRole(e.target.value); localStorage.setItem('fs-demo-role', e.target.value); setPage('dashboard') }}
              className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-sm font-semibold text-white border border-white/25 bg-white/15">
              {APP_ROLES.map((r) => <option key={r} value={r} className="text-slate-900">{roleLabel(r)}</option>)}
            </select>
            <div className="text-[12px] text-white/70 mt-1.5">Each role gets a different dashboard and menu.</div>
            <button onClick={openLiveDream} className="mt-3 w-full rounded-xl px-3 py-2.5 text-sm font-bold bg-white/20 border border-white/30">
              🌙 Live Dream demo {currentOrg?.id === 'org-livedream' ? '· loaded ✓' : '· create / open'}
            </button>
            <div className="text-[11px] text-white/65 mt-1.5">Fictional mock data across every module. DEMO DATA.</div>
          </div>
        )}
        <nav className="sidebar-scroll flex-1 overflow-y-auto px-3.5 pb-4" aria-label="ForgeSync sections">
          <button onClick={() => setPaletteOpen(true)} className="nav-item mb-1" style={{ background: 'rgba(255,255,255,.12)' }}>
            <Search size={18} className="shrink-0" /><span className="flex-1">Search everything…</span>
            <kbd className="text-[10px] font-bold bg-white/20 rounded px-1.5 py-0.5">Ctrl K</kbd>
          </button>
          {(() => {
            const byTarget = (t: string) => visiblePages.find((d) => pageTarget(d) === t || d.id === t)
            const pinnedItems = pinned.map(byTarget).filter(Boolean) as typeof visiblePages
            const recentItems = recent.map(byTarget).filter((d): d is (typeof visiblePages)[number] =>
              !!d && !pinned.includes(pageTarget(d)) && !isActivePage(d)).slice(0, 4)
            const quickRow = (item: (typeof visiblePages)[number]) => (
              <div key={`quick-${item.id}`} className="nav-row">
                <button onClick={() => go(pageTarget(item))}
                  className={`nav-item ${isActivePage(item) ? 'nav-item-active' : ''}`}>
                  <item.icon size={18} className="shrink-0" />
                  <span className="flex-1">{item.label}</span>
                </button>
              </div>
            )
            return (<>
              {pinnedItems.length > 0 && (
                <div className="mt-3">
                  <div className="px-2.5 text-[11px] font-extrabold uppercase tracking-[0.14em] opacity-60 flex items-center gap-1.5"><GroupIcon symbol={groupIconFor(effectiveAppearance, 'Pinned')} size={13} />Pinned</div>
                  <div className="mt-1.5 space-y-0.5">{pinnedItems.map(quickRow)}</div>
                </div>
              )}
              {recentItems.length > 0 && (
                <div className="mt-3">
                  <div className="px-2.5 text-[11px] font-extrabold uppercase tracking-[0.14em] opacity-60 flex items-center gap-1.5"><GroupIcon symbol={groupIconFor(effectiveAppearance, 'Recent')} size={13} />Recent</div>
                  <div className="mt-1.5 space-y-0.5">{recentItems.map(quickRow)}</div>
                </div>
              )}
            </>)
          })()}
          {shellNav.map((g) => {
            const hasActive = g.items.some(isActivePage)
            const open = openGroups[g.group] ?? hasActive
            return (
              <div key={g.group} className="mt-3.5 first:mt-1">
                <button className="w-full flex items-center gap-1.5 px-2.5 text-[11px] font-extrabold uppercase tracking-[0.14em] opacity-70 hover:opacity-100"
                  onClick={() => setOpenGroups((o) => ({ ...o, [g.group]: !open }))} aria-expanded={open}>
                  <GroupIcon symbol={groupIconFor(effectiveAppearance, g.group)} size={14} />
                  <span className="flex-1 text-left">{g.group}</span>
                  <span className="opacity-60 normal-case tracking-normal font-bold">{g.items.length}</span>
                  <ChevronDown size={14} style={{ transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform .2s' }} />
                </button>
                {open && (
                  <div className="mt-1.5 space-y-0.5">
                    {g.items.map((item) => (
                      <div key={item.id} className="nav-row">
                        <button onClick={() => go(pageTarget(item))} aria-current={isActivePage(item) ? 'page' : undefined}
                          className={`nav-item ${isActivePage(item) ? 'nav-item-active' : ''}`}>
                          <item.icon size={18} className="shrink-0" />
                          <span className="flex-1">{item.label}</span>
                          {item.id === 'NotificationsCenter' && unread > 0 && (
                            <span className="badge" style={{ background: '#f59e0b', color: '#451a03' }}>{unread}</span>
                          )}
                          {item.id === 'CoverNeededBoard' && shifts.some((x) => /cover/i.test(x.status)) && (
                            <span className="badge" style={{ background: '#ef4444', color: '#fff' }}>{shifts.filter((x) => /cover/i.test(x.status)).length}</span>
                          )}
                        </button>
                        <button className="nav-pin" onClick={() => togglePin(pageTarget(item))}
                          aria-pressed={pinned.includes(pageTarget(item))}
                          aria-label={`${pinned.includes(pageTarget(item)) ? 'Unpin' : 'Pin'} ${item.label}`}
                          title={pinned.includes(pageTarget(item)) ? 'Unpin from sidebar' : 'Pin to sidebar'}>
                          <Star size={15} fill={pinned.includes(pageTarget(item)) ? '#fbbf24' : 'none'}
                            color={pinned.includes(pageTarget(item)) ? '#fbbf24' : 'rgba(255,255,255,.55)'} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          <div className="px-2.5 pt-4 text-[11px] text-white/45 font-semibold">{PAGES.length} pages · organised by job · ★ pins a page here</div>
        </nav>
        <div className="p-4 border-t border-white/15">
          <div className="px-2 pb-2">
            <div className="font-bold text-sm truncate">{userName}{demo ? ' · Demo' : ''}</div>
            <div className="text-[12px] text-white/70 truncate">{effectiveUserEmail}</div>
            <div className="text-[12px] text-white/70">{currentOrg?.name ?? 'No organisation'} · {roleLabel(myRole || 'member')}</div>
          </div>
          <button className="nav-item" onClick={() => go('security-centre')}><KeyRound size={18} />Account &amp; security · MFA</button>
          {live ? (
            <button className="nav-item" onClick={signOut}><LogOut size={18} />Sign out</button>
          ) : !isMockMode ? (
            <button className="nav-item" onClick={() => { localStorage.removeItem('fs-demo-mode'); setDemoMode(false) }}><LogOut size={18} />Exit demo · Sign in</button>
          ) : (
            <div className="text-[12px] text-white/65 px-2">Mock mode — set Supabase env vars for live data.</div>
          )}
        </div>
      </aside>

      <div className="lg:pl-[288px]">
        {/* gradient header */}
        <header className="fs-header sticky top-3 z-20 mx-3 mt-3 rounded-[22px] px-4 sm:px-5 py-3 flex items-center gap-3"
          style={{
            background: 'linear-gradient(90deg,var(--fs-header-from),var(--fs-header-to))',
            color: 'var(--fs-header-text)', boxShadow: '0 16px 36px rgba(37,99,235,.32)',
          }}>
          <button className="lg:hidden p-2 -ml-1 shrink-0" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={22} /></button>
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex shrink-0">
              {currentOrg
                ? <OrgLogo orgName={currentOrg.name} appearance={safeMode ? undefined : effectiveAppearance} size={40} logoText={profileFor(currentOrg.id).logoText} />
                : <LogoMark size={40} />}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-extrabold leading-tight truncate">{currentOrg?.name ?? 'ForgeSync'}</span>
              </div>
              <div className="text-[12px] text-white/75 leading-tight truncate" aria-label="Breadcrumb">
                {(() => {
                  const def = pageById(page) ?? PAGES.find((d) => d.bespoke === page)
                  const core = CORE_PAGE_LABELS[page]
                  const label = def?.label ?? core?.label ?? 'Home'
                  const group = def?.group ?? core?.group ?? 'Home'
                  return <>{group !== label && <>{group} <span aria-hidden>›</span> </>}<span className="font-bold text-white">{label}</span>
                    {currentOrg ? ` · ${sectorLabel(currentOrg.sector)}` : ''}{demo ? ' · Demo' : ''}</>
                })()}
              </div>
            </div>
          </div>
          <button onClick={() => setPaletteOpen(true)}
            className="hidden md:flex flex-1 max-w-md mx-auto items-center gap-2.5 rounded-full px-4 py-2.5 text-sm text-white/85 border border-white/25"
            style={{ background: 'rgba(255,255,255,.14)' }}>
            <Search size={16} /><span className="flex-1 text-left">Search or jump to…</span>
            <kbd className="text-[11px] font-bold bg-white/20 rounded-md px-1.5 py-0.5">Ctrl K</kbd>
          </button>
          <span className="flex-1 md:hidden" />
          <button className="md:hidden p-2 shrink-0" onClick={() => setPaletteOpen(true)} aria-label="Search"><Search size={20} /></button>
          <button className="relative p-2 shrink-0" onClick={() => go('notifications')} aria-label={`Notifications, ${unread} unread`}>
            <Bell size={21} />
            {unread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[19px] h-[19px] px-1 rounded-full bg-amber-400 text-amber-950 text-[11px] font-black flex items-center justify-center">{unread}</span>
            )}
          </button>
          <button className="p-2 shrink-0" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <div className="flex items-center gap-2.5 shrink-0">
            <Avatar name={userName} photoUrl={myAvatar || null} size={40} shape="circle" tone="amber" />
            <button className="text-left leading-tight" onClick={() => go('security-centre')}
              aria-label="Account, security and two-factor">
              <div className="font-bold text-sm max-w-[110px] sm:max-w-[170px] truncate">{userName}</div>
              <div className="text-[12px] text-white/75 truncate max-w-[110px] sm:max-w-[170px]">
                {roleLabel(myRole || 'member')}{demo ? ' · Demo' : ''}{readOnlyPreview ? ' · Read-only preview' : live ? ` · ${session!.user.email}` : ''}
              </div>
            </button>
          </div>
          <button className="flex items-center gap-1.5 shrink-0 rounded-full px-3 py-2 text-sm font-bold border border-white/30"
            style={{ background: 'rgba(255,255,255,.14)' }} onClick={signOut}
            aria-label={live ? 'Sign out' : 'Exit demo and sign in'}>
            <LogOut size={16} /><span className="hidden sm:inline">{live ? 'Sign out' : 'Sign in'}</span>
          </button>
        </header>
        {previewAs && (
          <div className="mx-3 mt-3 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 text-sm font-semibold"
            role="alert" style={{ background: '#fef3c7', color: '#92400e', border: '2px solid #f59e0b' }}>
            <Eye size={18} />
            <span className="flex-1 min-w-[200px]">
              READ-ONLY PREVIEW — viewing as {previewAs.person ?? roleLabel(previewAs.role)}
              {previewAs.person ? ` (${roleLabel(previewAs.role)})` : ''} in {currentOrg?.name}.
              You cannot act as them; mutating actions are blocked and this preview is audit-recorded.
            </span>
            <button className="btn-primary !py-2" onClick={exitPreview}>Exit preview</button>
          </div>
        )}

        {isAdmin && billing && !billing.connected && (
          <div className="mx-3 mt-3 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 text-sm font-semibold"
            role="status" style={{ background: '#fef3c7', color: '#92400e', border: '2px solid #f59e0b' }}>
            <span className="flex-1 min-w-[200px]">
              Stripe billing is not connected — no charges can be made. Connect Stripe and add the
              encrypted secrets to start paid subscriptions.
            </span>
            <button className="btn-primary !py-2" onClick={() => go('Billing')}>Billing setup</button>
          </div>
        )}
        {billing?.connected && ['trial', 'grace', 'read_only'].includes(billingAccess.state) && (
          <div className="mx-3 mt-3 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 text-sm font-semibold"
            role="status" style={{ background: billingAccess.state === 'trial' ? '#dbeafe' : '#fee2e2',
              color: billingAccess.state === 'trial' ? '#1e40af' : '#991b1b',
              border: `2px solid ${billingAccess.state === 'trial' ? '#3b82f6' : '#ef4444'}` }}>
            <span className="flex-1 min-w-[200px]">{billingAccess.label}. {billingAccess.detail}</span>
            {isAdmin && <button className="btn-primary !py-2" onClick={() => go('Billing')}>Open Billing</button>}
          </div>
        )}
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <main id="main-content" className={`fs-main p-4 sm:p-6 pb-28 lg:pb-6 max-w-[1420px] mx-auto w-full ${previewAs ? 'preview-readonly' : ''}`}
          onClickCapture={(e) => {
            if (!previewAs) return
            const t = (e.target as HTMLElement).closest('button,a,input,select,textarea')
            if (!t) return
            const label = (t.textContent ?? '').trim()
            if (!/expand|restore|close|exit preview|keep editing|discard changes/i.test(label) && /save|approve|decline|delete|remove|send|submit|lodge|publish|invite|assign|sign|clock|upload|create|add |mark|checked today|verify|enrol|unenrol|dismiss|advance|queue|sync|discard|export|download|copy|enable|set up|start review|reopen|checked|record|queue note/i.test(label)) {
              e.preventDefault(); e.stopPropagation()
              toast('error', 'Read-only preview — actions as this person/role are blocked. Exit preview to act as yourself.')
            }
          }}>
{!safeMode && appConfig.maintenance.on && (
            <div className="mb-5 rounded-2xl px-4 py-3 font-bold" role="alert"
              style={{ background: '#fef3c7', color: '#92400e' }}>
              Maintenance: {appConfig.maintenance.text || 'Scheduled maintenance in progress.'}
            </div>
          )}
          {!safeMode && featureOn(appConfig, 'announcements') && appConfig.announcement.on && appConfig.announcement.text && (
            <div className="mb-5 rounded-2xl px-4 py-3 font-semibold" role="status"
              style={{ background: '#dbeafe', color: '#1e40af' }}>{appConfig.announcement.text}</div>
          )}
          {!safeMode && currentOrg && (codePreview?.htmlBanner ?? currentCustomCode.htmlBanner).trim() && (
            <div className="mb-5" dangerouslySetInnerHTML={{ __html: sanitiseHtml(codePreview?.htmlBanner ?? currentCustomCode.htmlBanner) }} />
          )}
          {safeMode && (
            <div className="mb-5 rounded-2xl px-4 py-3 font-bold" role="status"
              style={{ background: '#fee2e2', color: '#991b1b' }}>
              Safe mode: custom code, custom layouts and organisation appearance are disabled for this visit. Remove ?safe-mode=1 from the URL to re-enable.
            </div>
          )}
          {!!inviteToken && myOrgs.length > 0 && <div className="mb-5"><AcceptInviteCard /></div>}
          {live && ecoWarning && <div className="card p-4 mb-5 text-sm font-medium" style={{ borderColor: '#f59e0b' }}>{ecoWarning}</div>}
          <Suspense fallback={(
            <div className="space-y-4" role="status" aria-label="Loading page">
              <div className="skeleton h-36" /><div className="skeleton h-24" /><div className="skeleton h-64" />
            </div>
          )}>{renderPage()}{showExpansion && expansionDef && (
            <ExpansionPanel key={`${currentOrg?.id ?? 'no-org'}:${expansionDef.id}:${demo ? 'demo' : 'live'}`}
              def={expansionDef} orgId={currentOrg?.id} orgName={currentOrg?.name} demo={demo}
              role={myRole} readOnly={readOnlyPreview} onNavigate={go} toast={toast} />
          )}</Suspense>
{!safeMode && currentOrg && (codePreview?.htmlFooter ?? currentCustomCode.htmlFooter).trim() && (
            <div className="pt-6" dangerouslySetInnerHTML={{ __html: sanitiseHtml(codePreview?.htmlFooter ?? currentCustomCode.htmlFooter) }} />
          )}
          <footer className="text-center text-[13px] py-8" style={{ color: 'var(--muted)' }}>
            {currentOrg ? `${currentOrg.name} · ` : ''}Powered by ForgeSync · Your organisation’s data stays separate from every other organisation
            <nav aria-label="Legal and help" className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-2 font-semibold">
              {PUBLIC_LINKS.map(([label, href]) => <a key={href} className="underline" href={href}>{label}</a>)}
            </nav>
          </footer>
        </main>
      </div>

            {/* mobile bottom navigation: one-thumb access to daily work */}
      <nav aria-label="Quick navigation" className={`fs-bottom-nav bottom-nav lg:hidden fixed bottom-3 left-3 right-3 z-30 rounded-[22px] text-white px-2 py-2 grid ${['participant','family'].includes(myRole) ? 'grid-cols-4' : 'grid-cols-5'}`}
        style={{
          background: 'linear-gradient(90deg,var(--fs-header-from),var(--fs-header-to))',
          color: 'var(--fs-header-text)', boxShadow: '0 16px 36px rgba(37,99,235,.4)',
        }}>
        {(myRole === 'support_worker'
          ? [['dashboard', LayoutDashboard, 'Home'], ['my-shifts', Clock3, 'My shifts'],
             ['participants', Users, 'Participants'],
             ['first-aid-hub', ShieldCheck, 'First Aid'],
             ['notifications', Bell, unread ? `Alerts ${unread}` : 'Alerts']]
          : ['participant', 'family'].includes(myRole)
          ? [['dashboard', LayoutDashboard, 'Home'], ['FamilyDashboard', CalendarClock, 'Supports'],
             ['notifications', Bell, unread ? `Updates ${unread}` : 'Updates'],
             ['accessibility', HeartHandshake, 'Access']]
          : [['dashboard', LayoutDashboard, 'Home'], ['workers', UserPlus, pendingQueue.length ? `Approve ${pendingQueue.length}` : 'Team'],
             ['roster', CalendarRange, 'Roster'],
             ['notifications', Bell, unread ? `Alerts ${unread}` : 'Alerts'],
             ['ai', Sparkles, 'Forge AI']]
        ).map(([id, Icon, label]: any) => (
          <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined}
            className="flex flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-bold min-h-[52px]"
            style={page === id ? { background: 'rgba(255,255,255,.22)' } : undefined}>
            <Icon size={20} />{label}
          </button>
        ))}
      </nav>

      {/* command palette */}
      <Dialogue open={paletteOpen} title="Search ForgeSync" size="medium" dirty={false}
        onClose={() => setPaletteOpen(false)} initialFocus="first-field"
        footer={<button className="btn-ghost" onClick={() => setPaletteOpen(false)}>Close</button>}>
        <div className="flex items-center gap-3 pb-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <Search size={19} color="#2563eb" />
          <input ref={paletteRef} value={paletteQuery} onChange={(e) => setPaletteQuery(e.target.value)}
            placeholder={isSupportWorker
              ? 'Search your shifts, assigned participants, incidents…'
              : 'Search pages, participants, workers, shifts, incidents…'}
            className="input flex-1" aria-label="Search ForgeSync"
            onKeyDown={(e) => { if (e.key === 'Enter') { if (paletteEntities[0]) { paletteEntities[0].act(); setPaletteOpen(false) } else if (palettePages[0]) go(pageTarget(palettePages[0])) } }} />
          <kbd className="text-[11px] font-bold rounded-md px-1.5 py-0.5" style={{ background: 'var(--surface-2)', color: 'var(--muted)' }}>ESC</kbd>
        </div>
        <div className="pt-2">
          {!!paletteEntities.length && <div className="px-3.5 pt-2 pb-1 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Records</div>}
          {paletteEntities.map((e) => (
            <button key={e.key} onClick={() => { e.act(); setPaletteOpen(false) }}
              className="w-full flex items-center gap-3.5 px-3.5 py-3 rounded-2xl text-left hover:bg-blue-500/10">
              <span className="rounded-xl p-2" style={{ background: '#fef3c7' }}><Search size={18} color="#b45309" /></span>
              <span className="flex-1 min-w-0"><span className="block font-semibold truncate">{e.label}</span>
                <span className="block text-xs" style={{ color: 'var(--muted)' }}>{e.sub}</span></span>
            </button>
          ))}
          {!!palettePages.length && <div className="px-3.5 pt-2 pb-1 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Pages</div>}
          {palettePages.map((n) => (
            <button key={n.id} onClick={() => go(pageTarget(n))}
              className="w-full flex items-center gap-3.5 px-3.5 py-3 rounded-2xl text-left hover:bg-blue-500/10">
              <span className="rounded-xl p-2" style={{ background: '#dbeafe' }}><n.icon size={18} color="#2563eb" /></span>
              <span className="flex-1 font-semibold">{n.label}</span>
              <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>{n.group}</span>
            </button>
          ))}
          {!palettePages.length && !paletteEntities.length && <p className="p-4 text-sm" style={{ color: 'var(--muted)' }}>No pages or records match “{paletteQuery}”.</p>}
        </div>
      </Dialogue>

      {/* modals */}
      {modal === 'participant' && canWrite && (
        <Modal title="Add participant" onClose={() => setModal(null)} footer={<>
          <button className="btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn-primary" disabled={busy} onClick={addParticipant}>{busy ? 'Saving…' : 'Add participant'}</button>
        </>}>
          <div className="space-y-4">
            <Field label="Display name" error={pError}>
              <input className="input" placeholder="e.g. Jamie Carter" value={pName} aria-invalid={!!pError} onChange={(e) => setPName(e.target.value)} />
            </Field>
            <Field label="Risk level">
              <select className="input" value={pRisk} onChange={(e) => setPRisk(e.target.value)}>
                {['low', 'medium', 'high'].map((r) => <option key={r} value={r}>{cap(r)} risk</option>)}
              </select>
            </Field>
            <Field label="Notes (optional)">
              <textarea className="input" rows={3} placeholder="Preferences, goals, anything the team should know…" value={pNotes} onChange={(e) => setPNotes(e.target.value)} />
            </Field>
            <ImageUploadField label="Participant photo (optional)"
              hint="Helps the team recognise the right person. Stored on this participant's record in this organisation only."
              currentUrl={pPhoto} maxDim={512} format="jpeg"
              preview={<Avatar name={pName || 'New participant'} photoUrl={pPhoto || null} size={64} shape="rounded" />}
              onImage={(img) => setPPhoto(img.dataUrl)} onRemove={() => setPPhoto('')} />
            <p className="text-xs" style={{ color: 'var(--muted)' }}>Keep phone, address and NDIS numbers out of notes — they belong in the secure record, not on cards.</p>
          </div>
        </Modal>
      )}
      {modal === 'shift' && canWrite && (
        <Modal title="Add shift" onClose={() => setModal(null)} footer={<>
          <button className="btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn-primary" disabled={busy} onClick={addShift}>{busy ? 'Saving…' : 'Add shift'}</button>
        </>}>
          <div className="space-y-4">
            <Field label="Participant">
              <select className="input" value={sParticipant} onChange={(e) => setSParticipant(e.target.value)}>
                <option value="">No participant</option>
                {participants.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
              </select>
            </Field>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Starts"><input type="datetime-local" className="input" value={sStart} onChange={(e) => setSStart(e.target.value)} /></Field>
              <Field label="Ends" error={sError}><input type="datetime-local" className="input" aria-invalid={!!sError} value={sEnd} onChange={(e) => setSEnd(e.target.value)} /></Field>
            </div>
            <Field label="Worker">
              <select className="input" value={sWorker} onChange={(e) => setSWorker(e.target.value)}>
                <option value="">Unassigned — needs cover</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.name} · {roleLabel(m.role)}{m.user_id === myUserId ? ' (you)' : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Location (optional)">
              <input className="input" placeholder="e.g. Devonport Hub" value={sLocation} onChange={(e) => setSLocation(e.target.value)} />
            </Field>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              {members.length <= 1
                ? 'Only you are in this organisation so far — invite workers under People → Workers to assign shifts to them.'
                : demo ? 'Demo shift — saved locally in this session only.' : 'The assigned worker clocks in/out from My Shifts.'}
            </p>
          </div>
        </Modal>
      )}
      {modal === 'incident' && (canWrite || canWorkerWrite) && (
        <Modal title="Report incident" onClose={() => setModal(null)} footer={<>
          <button className="btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn-primary" disabled={busy} onClick={reportIncident}>{busy ? 'Saving…' : 'Report incident'}</button>
        </>}>
          <div className="space-y-4">
            <Field label="Title" error={iError}>
              <input className="input" placeholder="What happened, in one line" value={iTitle} aria-invalid={!!iError} onChange={(e) => setITitle(e.target.value)} />
            </Field>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Participant">
                <select className="input" value={iParticipant} onChange={(e) => setIParticipant(e.target.value)}>
                  <option value="">No participant</option>
                  {participants.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}
                </select>
              </Field>
              <Field label="Severity">
                <select className="input" value={iSeverity} onChange={(e) => setISeverity(e.target.value)}>
                  {['low', 'medium', 'high', 'critical'].map((r) => <option key={r} value={r}>{cap(r)}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Description (optional)">
              <textarea className="input" rows={4} placeholder="Facts, actions taken, who was notified…" value={iDesc} onChange={(e) => setIDesc(e.target.value)} />
            </Field>
          </div>
        </Modal>
      )}
      {modal === 'org' && (isAdmin || isPlatformOwner || demo) && !readOnlyPreview && (
        <Modal title={demo || isPlatformOwner ? 'Create organisation' : 'Request organisation'} onClose={() => setModal(null)} footer={<>
          <button className="btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          {demo || isPlatformOwner
            ? <button className="btn-primary" disabled={busy} onClick={createOrganisation}>{busy ? 'Creating…' : 'Create organisation'}</button>
            : <button className="btn-primary" disabled={busy} onClick={() => submitAccessRequest('create_org')}>{busy ? 'Sending…' : 'Submit request'}</button>}
        </>}>
          <div className="space-y-4">
            <Field label="Organisation name" error={orgError}>
              <input className="input" placeholder="e.g. BroCare" value={orgName} aria-invalid={!!orgError} onChange={(e) => setOrgName(e.target.value)} />
            </Field>
            <Field label="Sector">
              <select className="input" value={orgSector} onChange={(e) => setOrgSector(e.target.value)}>
                {SECTORS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            {demo || isPlatformOwner ? (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="ABN (optional)">
                    <input className="input" inputMode="numeric" placeholder="51 824 753 556" value={orgDraft.abn}
                      onChange={(e) => setOrgDraft((d) => ({ ...d, abn: e.target.value }))} />
                  </Field>
                  <Field label="Contact email (optional)">
                    <input className="input" type="email" value={orgDraft.contactEmail}
                      onChange={(e) => setOrgDraft((d) => ({ ...d, contactEmail: e.target.value }))} />
                  </Field>
                  <Field label="Contact phone (optional)">
                    <input className="input" type="tel" value={orgDraft.contactPhone}
                      onChange={(e) => setOrgDraft((d) => ({ ...d, contactPhone: e.target.value }))} />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Suburb">
                      <input className="input" value={orgDraft.suburb}
                        onChange={(e) => setOrgDraft((d) => ({ ...d, suburb: e.target.value }))} />
                    </Field>
                    <Field label="State">
                      <select className="input" value={orgDraft.state}
                        onChange={(e) => setOrgDraft((d) => ({ ...d, state: e.target.value }))}>
                        {['TAS', 'VIC', 'NSW', 'QLD', 'SA', 'WA', 'NT', 'ACT'].map((x) => <option key={x}>{x}</option>)}
                      </select>
                    </Field>
                  </div>
                </div>
                <Field label="Services offered (optional)">
                  <div className="flex flex-wrap gap-2">
                    {ORG_SERVICES.map((svc) => (
                      <button key={svc} type="button" aria-pressed={orgDraft.services.includes(svc)}
                        className={`pill ${orgDraft.services.includes(svc) ? 'pill-active' : ''}`}
                        onClick={() => setOrgDraft((d) => ({
                          ...d,
                          services: d.services.includes(svc)
                            ? d.services.filter((x) => x !== svc) : [...d.services, svc],
                        }))}>{svc}</button>
                    ))}
                  </div>
                </Field>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>Slug auto-generated: {slugify(orgName || 'organisation')}-xxxxxx · You become Org Admin.{isPlatformOwner ? ' Created directly — you are the platform owner.' : ''} Profile details save into this organisation only.</p>
              </>
            ) : (
              <>
                <Field label="Message for the platform owner (optional)">
                  <input className="input" placeholder="Who you are / why you need this organisation"
                    value={reqMessage} onChange={(e) => setReqMessage(e.target.value)} />
                </Field>
                {reqError && <p className="text-sm text-red-600">{reqError}</p>}
                <p className="text-xs" style={{ color: 'var(--muted)' }}>New organisations need platform-owner approval. Submit this request and the owner approves it — if approved, you become its Org Admin.</p>
              </>
            )}
          </div>
        </Modal>
      )}


      {modal === 'invite' && canInvite && (
        <Modal title="Invite worker" onClose={() => setModal(null)} footer={createdInvite ? (
          <button className="btn-primary" onClick={() => setModal(null)}>Done</button>
        ) : (<>
          <button className="btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn-primary" disabled={busy} onClick={createInvite}>
            <Link2 size={16} />{busy ? 'Creating…' : 'Create invite link'}
          </button>
        </>)}>
          {createdInvite ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 text-emerald-800 p-4 text-sm font-medium">
                Invite ready for {createdInvite.email} as {roleLabel(createdInvite.role)}.
                Send them this link — it expires {fmtDT(createdInvite.expires_at)}.
                They’ll create an account (or sign in), then accept.
              </div>
              <Field label="Invite link">
                <input className="input" readOnly value={inviteLink(createdInvite.token)}
                  onFocus={(e) => e.target.select()} />
              </Field>
              <button className="btn-primary w-full" onClick={() => copyText(inviteLink(createdInvite.token), 'Invite link')}>
                <Copy size={16} />Copy invite link
              </button>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                No email is sent automatically. Anyone holding the link can accept it once signed in,
                so send it privately and revoke it under People → Workers if it leaks.
                {demo ? ' Demo invite — works in demo mode in this browser session.' : ''}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <Field label="Worker email" error={invError}>
                <input className="input" type="email" placeholder="worker@example.com" value={invEmail}
                  aria-invalid={!!invError} onChange={(e) => setInvEmail(e.target.value)} />
              </Field>
              <Field label="Role">
                <select className="input" value={invRole} onChange={(e) => setInvRole(e.target.value)}>
                  {APP_ROLES.filter((r) => r !== 'developer' || myRole === 'developer')
                    .map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                </select>
              </Field>
              <ul className="text-sm space-y-1.5" style={{ color: 'var(--muted)' }}>
                <li><b style={{ color: 'var(--text)' }}>Coordinator</b> — rosters shifts, manages participants, invites workers.</li>
                <li><b style={{ color: 'var(--text)' }}>Support Worker</b> — My Shifts, clock in/out, participants, report incidents.</li>
                <li><b style={{ color: 'var(--text)' }}>Org Admin</b> — everything, including roles and audit log.</li>
              </ul>
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                You’ll get a copyable link to send yourself — ForgeSync doesn’t email it yet.
              </p>
            </div>
          )}
        </Modal>
      )}
      {modal === 'remove-member' && memberToRemove && isAdmin && !readOnlyPreview && (
        <Modal title={`Remove ${memberToRemove.name}?`} onClose={() => setModal(null)} footer={<>
          <button className="btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn-primary" disabled={busy} onClick={() => removeMember(memberToRemove)}
            style={{ background: 'linear-gradient(90deg,#b91c1c,#dc2626)' }}>
            {busy ? 'Removing…' : 'Remove member'}
          </button>
        </>}>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            {memberToRemove.name} ({memberToRemove.email}) will lose access to {currentOrg?.name} immediately.
            Their account and history in other organisations are untouched, and you can re-invite them later.
            Shifts already assigned to them stay on the roster — reassign them in Rostering.
          </p>
        </Modal>
      )}

      {modal === 'delete-participant' && participantToDelete && canWrite && (
        <Modal title={`Delete ${participantToDelete.display_name}?`} onClose={() => setModal(null)} footer={<>
          <button className="btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn-ghost" disabled={busy}
            onClick={() => { void archiveParticipant(participantToDelete); setModal(null) }}>
            Archive instead
          </button>
          <button className="btn-primary" disabled={busy} onClick={() => deleteParticipant(participantToDelete)}
            style={{ background: 'linear-gradient(90deg,#b91c1c,#dc2626)' }}>
            {busy ? 'Deleting…' : 'Delete participant'}
          </button>
        </>}>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            This permanently deletes <b>{participantToDelete.display_name}</b> from{' '}
            <b>{currentOrg?.name}</b>{demo ? ' (demo data on this device)' : ''}. Records in other
            organisations are untouched. Linked goals/plans cascade; if shifts or incidents still
            reference this participant the delete is blocked and you will be told — Archive keeps the
            record but marks it archived. This cannot be undone.
          </p>
        </Modal>
      )}

      <Drawer open={!!drawerShift} title="Shift details" onClose={() => setDrawerShift(null)}
        footer={drawerShift && (
          <div className="flex flex-wrap gap-2 justify-end">
            {drawerShift.participant_id && <button className="btn-ghost" onClick={() => { const id = drawerShift.participant_id!; setDrawerShift(null); openParticipant(id) }}>Participant profile</button>}
            {drawerShift.worker_id && (!isSupportWorker || drawerShift.worker_id === effectiveUserId) && <button className="btn-ghost" onClick={() => { const id = drawerShift.worker_id!; setDrawerShift(null); openWorker(id) }}>Worker profile</button>}
            {drawerShift.location && <a className="btn-ghost" href={directionsUrl(drawerShift.location) ?? undefined} target="_blank" rel="noreferrer">Directions</a>}
            <button className="btn-primary" onClick={() => setDrawerShift(null)}>Done</button>
          </div>
        )}>
        {drawerShift && (() => {
          const ecoS: any = demo ? ecoShifts.find((x) => x.id === drawerShift.id) : null
          const clock = clocks.find((c) => c.shift_id === drawerShift.id && !c.clock_out)
          const doneClock = clocks.find((c) => c.shift_id === drawerShift.id && c.clock_out)
          return (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge text={cap(drawerShift.status)} tone={statusTone(drawerShift.status)} />
                {shiftConflicts.has(drawerShift.id) && <Badge text="⚠ Worker overlap conflict" tone="red" />}
                {ecoS?.support_type && <Badge text={ecoS.support_type} tone="blue" />}
              </div>
              <DetailRow label="Participant" value={participantName(drawerShift.participant_id)} />
              <DetailRow label="Worker" value={drawerShift.worker_name ?? memberName(drawerShift.worker_id)} />
              <DetailRow label="When" value={`${fmtDT(drawerShift.starts_at)} – ${fmtTime(drawerShift.ends_at)} (${((new Date(drawerShift.ends_at).getTime()-new Date(drawerShift.starts_at).getTime())/3600000).toFixed(1)} hrs)`} />
              <DetailRow label="Location" value={drawerShift.location ?? '—'} />
              <DetailRow label="Clock state" value={clock ? `Clocked in ${fmtTime(clock.clock_in)} · ${fmtElapsed(clock.clock_in, nowMs)}` : doneClock ? `Completed · in ${fmtTime(doneClock.clock_in)}, out ${fmtTime(doneClock.clock_out!)}` : 'Not clocked in'} />
              {ecoS?.notes && <DetailRow label="Notes" value={ecoS.notes} />}
              {shiftConflicts.has(drawerShift.id) && (
                <div className="rounded-2xl border border-red-300 bg-red-50 text-red-700 p-4 text-sm font-medium">
                  This worker has another shift overlapping this time. Reassign one shift or adjust times before publishing.
                </div>
              )}
              {drawerShift.worker_id === myUserId && drawerShift.status !== 'completed' && (
                openClockFor(drawerShift.id)
                  ? <button className="btn-primary w-full" disabled={busy || readOnlyPreview} onClick={() => clockOut(drawerShift)}><Square size={16}/>Clock out · {fmtElapsed(openClockFor(drawerShift.id)!.clock_in, nowMs)}</button>
                  : <button className="btn-primary w-full" disabled={busy || !!myOpenClock || readOnlyPreview} onClick={() => clockIn(drawerShift)}><Play size={16}/>Clock in</button>
              )}
              <button className="btn-ghost w-full" onClick={() => { setDrawerShift(null); go('ShiftDetails') }}>Full shift details page <ArrowRight size={15}/></button>
            </div>
          )
        })()}
      </Drawer>

        {showParticipantIntake && currentOrg && canWrite && (
        <ParticipantIntake key={currentOrg.id} orgId={currentOrg.id} organisationName={currentOrg.name}
          existingParticipants={participants} canEdit={canWrite}
          onSave={saveParticipantIntake} onClose={() => setShowParticipantIntake(false)} />
      )}
      {showWorkerIntake && currentOrg && canWrite && (
        <div className="fixed inset-0 z-50 overflow-y-auto p-3 sm:p-6" style={{ background: 'rgba(2,6,23,.55)' }} role="dialog" aria-modal="true" aria-label="Worker intake">
          <div className="max-w-4xl mx-auto">
            <WorkerIntake key={currentOrg.id} orgId={currentOrg.id} existingWorkers={members}
              canEdit={canWrite} isSelf={false} viewerRole={myRole}
              onSave={saveWorkerIntake} onClose={() => setShowWorkerIntake(false)} />
          </div>
        </div>
      )}
      <Toasts toasts={toasts} />
    </div>
  )
}

