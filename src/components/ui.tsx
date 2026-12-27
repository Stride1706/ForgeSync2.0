// Shared ForgeSync UI primitives (extracted from App.tsx, 2026-12-23
// modernisation). Presentational only — no data, auth or tenancy logic.
import { useState, type ReactNode } from 'react'
import { CheckCircle2, HeartHandshake, Plus, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Dialogue } from './widgets'
import { FORGESYNC_LOGO_SMALL_URL, FORGESYNC_LOGO_URL, LOGO_FALLBACK_SRC, logoSrcForSize } from './ForgeSyncLogo'

export type Toast = { id: number; kind: 'success' | 'error'; text: string }

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toast-stack fixed bottom-4 right-4 z-[60] space-y-2.5 w-[calc(100%-2rem)] max-w-sm" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast rounded-2xl py-3.5 px-4 text-sm font-semibold text-white flex gap-2.5 items-start"
          style={{ background: t.kind === 'success' ? 'linear-gradient(90deg,#15803d,#16a34a)' : 'linear-gradient(90deg,#b91c1c,#dc2626)', boxShadow: '0 16px 36px rgba(0,0,0,.3)' }}>
          {t.kind === 'success' ? <CheckCircle2 size={18} className="shrink-0 mt-0.5" /> : <TriangleAlert size={18} className="shrink-0 mt-0.5" />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  )
}

export const HEROES: Record<string, string> = {
  dashboard: 'linear-gradient(120deg,#172554,#1d4ed8 55%,#0891b2)',
  incidents: 'linear-gradient(120deg,#7f1d1d,#dc2626 55%,#ea580c)',
  funding: 'linear-gradient(120deg,#042f2e,#0f766e 55%,#16a34a)',
  ai: 'linear-gradient(120deg,#020617,#1e293b 60%,#334155)',
  training: 'linear-gradient(120deg,#3b0764,#7c3aed 60%,#4f46e5)',
  default: 'linear-gradient(120deg,#1e3a8a,#2563eb 55%,#06b6d4)',
}
export function LogoMark({ size = 40 }: { size?: number }) {
  // Default ForgeSync logo (Michael's Base44 asset). Normal sizes use
  // the 128px render transform (~10 KB); hero sizes (>80px) the
  // original. Fallback chain: small -> original -> /icon.svg flame.
  // Organisation logo overrides this wherever an org logo is set.
  const [failed, setFailed] = useState<string[]>([])
  const src = [logoSrcForSize(size), FORGESYNC_LOGO_SMALL_URL, FORGESYNC_LOGO_URL, LOGO_FALLBACK_SRC]
    .filter((s, i, a) => a.indexOf(s) === i)
    .find((s) => !failed.includes(s)) ?? LOGO_FALLBACK_SRC
  return (
    <img src={src} alt="ForgeSync logo" width={size} height={size}
      onError={() => setFailed((f) => [...f, src])}
      className="rounded-2xl shrink-0 object-cover bg-white"
      style={{ width: size, height: size, boxShadow: '0 8px 18px rgba(15,42,90,.35)' }} />
  )
}
export function Hero({ gradient, eyebrow, title, subtitle, stats, cta }: {
  gradient: string; eyebrow?: string; title: string; subtitle: string
  stats?: { label: string; value: string | number }[]
  cta?: { label: string; onClick: () => void }
}) {
  return (
    <section className="hero p-6 sm:p-8" style={{ background: gradient }}>
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-[240px] flex-1">
          {eyebrow && <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">{eyebrow}</div>}
          <h1 className="text-2xl sm:text-3xl font-black mt-1 leading-tight">{title}</h1>
          <p className="text-white/85 mt-2 max-w-xl text-[15px]">{subtitle}</p>
          {cta && <button className="btn-white mt-5" onClick={cta.onClick}><Plus size={17} />{cta.label}</button>}
        </div>
        {stats && stats.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {stats.map((s) => (
              <div key={s.label} className="hero-stat min-w-[104px]">
                <div className="text-2xl font-black leading-none">{s.value}</div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-white/75 mt-1.5">{s.label}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
export function Kpi({ icon: Icon, chip, label, value, sub }: { icon: LucideIcon; chip: string; label: string; value: string | number; sub: string }) {
  return (
    <div className="card card-top p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[13px] font-semibold" style={{ color: 'var(--muted)' }}>{label}</div>
          <div className="text-[32px] font-black leading-tight mt-1">{value}</div>
          <div className="text-[13px]" style={{ color: 'var(--muted)' }}>{sub}</div>
        </div>
        <div className="rounded-2xl p-3 shrink-0" style={{ background: chip }}><Icon size={22} color="#1e3a8a" /></div>
      </div>
    </div>
  )
}
export function Badge({ text, tone }: { text: string; tone: 'blue' | 'green' | 'amber' | 'red' | 'purple' | 'slate' }) {
  const map = {
    blue: ['#dbeafe', '#1d4ed8'], green: ['#dcfce7', '#15803d'], amber: ['#fef3c7', '#b45309'],
    red: ['#fee2e2', '#b91c1c'], purple: ['#ede9fe', '#6d28d9'], slate: ['#e2e8f0', '#475569'],
  } as const
  const [bg, fg] = map[tone]
  return <span className="badge" style={{ background: bg, color: fg }}>{text}</span>
}
export const riskTone = (r?: string | null) => (r === 'high' || r === 'critical' ? 'red' : r === 'medium' ? 'amber' : 'green') as 'red' | 'amber' | 'green'
export const statusTone = (s: string) =>
  /confirm|active|closed|completed|approved|accepted/i.test(s) ? 'green' as const
  : /cover|open|high|critical|revoked|expired|cancelled/i.test(s) ? 'red' as const
  : /review|scheduled|setup|leave|pending|in_progress/i.test(s) ? 'amber' as const : 'blue' as const

export function Modal({ title, onClose, children, footer, size = 'medium' }: {
  title: string; onClose: () => void; children: ReactNode; footer: ReactNode
  size?: 'small' | 'medium' | 'large' | 'extra-large'
}) {
  return (
    <Dialogue open title={title} onClose={onClose} footer={footer} size={size}>
      {children}
    </Dialogue>
  )
}
export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-[13px] font-semibold" style={{ color: 'var(--muted)' }}>{label}</span>
      <div className="mt-1.5">{children}</div>
      {error && <span className="block text-[13px] font-medium text-red-600 mt-1.5">{error}</span>}
    </label>
  )
}
export function Empty({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="card p-8 text-center">
      <div className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: '#dbeafe' }}>
        <HeartHandshake size={26} color="#2563eb" />
      </div>
      <div className="font-extrabold mt-4">{title}</div>
      <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>{sub}</p>
    </div>
  )
}
