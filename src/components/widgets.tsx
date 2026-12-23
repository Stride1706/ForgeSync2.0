/**
 * ForgeSync reusable widgets — dependency-free (lucide-react icons only).
 * Surfaces/text use the CSS vars from src/index.css so dark mode just works;
 * accent colours are fixed hexes matching the Badge tones in App.tsx.
 */
import { Fragment, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, HeartHandshake, Maximize2, Minimize2, X, type LucideIcon } from 'lucide-react'

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** AUD currency, e.g. money(1234.5) → "$1,235" · money(1234.5, 2) → "$1,234.50" */
export function money(n: number | null | undefined, decimals = 0): string {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0
  return v.toLocaleString('en-AU', {
    style: 'currency', currency: 'AUD',
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  })
}

/** Percentage label. Values ≤ 1 are treated as fractions: pct(0.85) → "85%", pct(85) → "85%". */
export function pct(n: number | null | undefined, decimals = 0): string {
  const v = typeof n === 'number' && Number.isFinite(n) ? n : 0
  const scaled = Math.abs(v) <= 1 ? v * 100 : v
  return `${scaled.toFixed(decimals)}%`
}

export type Tone = 'blue' | 'cyan' | 'green' | 'amber' | 'red' | 'purple' | 'slate'

const TONE_HEX: Record<Tone, string> = {
  blue: '#2563eb', cyan: '#06b6d4', green: '#16a34a', amber: '#f59e0b',
  red: '#dc2626', purple: '#7c3aed', slate: '#64748b',
}
const TONE_SOFT: Record<Tone, [string, string]> = {
  blue: ['#dbeafe', '#1d4ed8'], cyan: ['#cffafe', '#0e7490'], green: ['#dcfce7', '#15803d'],
  amber: ['#fef3c7', '#b45309'], red: ['#fee2e2', '#b91c1c'], purple: ['#ede9fe', '#6d28d9'],
  slate: ['#e2e8f0', '#475569'],
}
const clamp100 = (v: number) => Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0))
const muted: CSSProperties = { color: 'var(--muted)' }

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

export type TabItem = { id: string; label: string; badge?: string | number; icon?: string }

export function Tabs({ tabs, active, onChange, ariaLabel = 'Tabs' }: {
  tabs: TabItem[]; active: string; onChange: (id: string) => void; ariaLabel?: string
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const i = tabs.findIndex((t) => t.id === active)
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
    if (!next) return
    e.preventDefault()
    onChange(next.id)
    listRef.current?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(next.id)}"]`)?.focus()
  }
  return (
    <div ref={listRef} role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown}
      className="no-scrollbar flex gap-2 overflow-x-auto pb-1 -mb-1">
      {tabs.map((t) => {
        const isActive = t.id === active
        return (
          <button key={t.id} type="button" role="tab" data-tab={t.id} aria-selected={isActive}
            tabIndex={isActive ? 0 : -1} onClick={() => onChange(t.id)}
            className={`pill inline-flex shrink-0 items-center gap-2 transition hover:border-blue-300 ${isActive ? 'pill-active' : ''}`}>
            {t.icon && <span aria-hidden>{t.icon}</span>}{t.label}
            {t.badge !== undefined && t.badge !== '' && (
              <span className="badge !px-1.5 !py-0 text-[11px]"
                style={isActive
                  ? { background: 'rgba(255,255,255,.25)', color: '#fff' }
                  : { background: 'var(--surface-2)', color: 'var(--muted)', border: '1px solid var(--border)' }}>
                {t.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Progress                                                            */
/* ------------------------------------------------------------------ */

export function ProgressBar({ value, tone = 'blue', color, label, showLabel = false, height = 10 }: {
  /** 0–100 */ value: number; tone?: Tone; color?: string
  /** Optional caption shown left of the bar; the % sits on the right. */
  label?: string; showLabel?: boolean; height?: number
}) {
  const v = clamp100(value)
  return (
    <div>
      {(label || showLabel) && (
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
          <span className="font-semibold" style={muted}>{label ?? ''}</span>
          <span className="font-extrabold tabular-nums">{Math.round(v)}%</span>
        </div>
      )}
      <div role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}
        aria-label={label ?? 'Progress'} className="w-full overflow-hidden rounded-full"
        style={{ height, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
        <div className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{
            width: `${v}%`,
            background: color ?? `linear-gradient(90deg, ${TONE_HEX[tone]}, ${tone === 'blue' ? '#06b6d4' : TONE_HEX[tone]})`,
          }} />
      </div>
    </div>
  )
}

export function ProgressRing({ value, size = 96, label, tone = 'blue', color }: {
  /** 0–100 */ value: number; size?: number; label?: string; tone?: Tone; color?: string
}) {
  const v = clamp100(value)
  const stroke = Math.max(6, Math.round(size * 0.09))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }} role="img"
        aria-label={`${label ?? 'Progress'}: ${Math.round(v)}%`}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke}
            style={{ stroke: 'var(--border)' }} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke}
            strokeLinecap="round" stroke={color ?? TONE_HEX[tone]}
            strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)}
            style={{ transition: 'stroke-dashoffset .5s ease-out' }} />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center font-black tabular-nums"
          style={{ fontSize: Math.max(13, size * 0.24) }}>
          {Math.round(v)}%
        </div>
      </div>
      {label && <div className="text-center text-[13px] font-semibold" style={muted}>{label}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Charts                                                              */
/* ------------------------------------------------------------------ */

export type DonutSegment = { label: string; value: number; color: string }

export function Donut({ segments, centreLabel, centreValue, size = 176 }: {
  segments: DonutSegment[]; centreLabel?: string; centreValue?: string | number; size?: number
}) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value || 0), 0)
  const stroke = Math.max(16, Math.round(size * 0.14))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  let offset = 0
  const arcs = segments.map((s) => {
    const frac = total > 0 ? Math.max(0, s.value || 0) / total : 0
    const arc = { ...s, frac, dash: Math.max(0, frac * c - (frac > 0 ? 2 : 0)), start: offset }
    offset += frac * c
    return arc
  })
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }} role="img"
        aria-label={segments.map((s) => `${s.label}: ${s.value}`).join(', ') || 'No data'}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke}
            style={{ stroke: 'var(--surface-2)' }} />
          {arcs.filter((a) => a.frac > 0).map((a) => (
            <circle key={a.label} cx={size / 2} cy={size / 2} r={r} fill="none"
              stroke={a.color} strokeWidth={stroke} strokeLinecap="butt"
              strokeDasharray={`${a.dash} ${c - a.dash}`} strokeDashoffset={-a.start}>
              <title>{`${a.label}: ${a.value} (${pct(a.frac)})`}</title>
            </circle>
          ))}
        </svg>
        {(centreValue !== undefined || centreLabel) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            {centreValue !== undefined && (
              <div className="font-black leading-none tabular-nums" style={{ fontSize: Math.max(18, size * 0.17) }}>
                {centreValue}
              </div>
            )}
            {centreLabel && (
              <div className="mt-1 text-[11px] font-semibold uppercase tracking-wide" style={muted}>{centreLabel}</div>
            )}
          </div>
        )}
      </div>
      <ul className="min-w-[160px] flex-1 space-y-2">
        {segments.length === 0 && <li className="text-sm" style={muted}>No data yet.</li>}
        {arcs.map((a) => (
          <li key={a.label} className="flex items-center gap-2.5 text-sm">
            <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: a.color }} />
            <span className="min-w-0 flex-1 truncate font-medium">{a.label}</span>
            <span className="font-extrabold tabular-nums">{a.value}</span>
            <span className="w-11 text-right tabular-nums" style={muted}>{total > 0 ? pct(a.frac) : '—'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export type Bar = { label: string; value: number; color?: string }

export function BarChart({ bars, height = 180, formatValue }: {
  bars: Bar[]; height?: number; formatValue?: (v: number) => string
}) {
  const max = Math.max(0, ...bars.map((b) => b.value || 0))
  const fmt = formatValue ?? ((v: number) => String(v))
  if (bars.length === 0) return <p className="py-8 text-center text-sm" style={muted}>No data yet.</p>
  return (
    <div>
      <div className="relative flex items-end gap-2 sm:gap-3" style={{ height }}
        role="img" aria-label={bars.map((b) => `${b.label}: ${fmt(b.value)}`).join(', ')}>
        {[0.25, 0.5, 0.75].map((f) => (
          <div key={f} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed"
            style={{ bottom: `${f * 100}%`, borderColor: 'var(--border)' }} />
        ))}
        {bars.map((b) => {
          const v = Math.max(0, b.value || 0)
          const h = max > 0 ? (v / max) * (height - 34) : 0
          return (
            <div key={b.label} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              title={`${b.label}: ${fmt(b.value)}`}>
              <div className="mb-1.5 max-w-full truncate text-[12px] font-extrabold tabular-nums">{fmt(b.value)}</div>
              <div className="w-full max-w-14 rounded-t-xl transition-[height] duration-500 ease-out group-hover:brightness-110"
                style={{
                  height: Math.max(v > 0 ? 6 : 3, h),
                  background: v > 0
                    ? (b.color ?? 'linear-gradient(180deg,#06b6d4,#2563eb)')
                    : 'var(--border)',
                }} />
            </div>
          )
        })}
      </div>
      <div className="flex gap-2 border-t pt-2 sm:gap-3" style={{ borderColor: 'var(--border)' }}>
        {bars.map((b) => (
          <div key={b.label} className="min-w-0 flex-1 truncate text-center text-[12px] font-semibold"
            style={muted} title={b.label}>{b.label}</div>
        ))}
      </div>
      {max === 0 && <p className="mt-2 text-center text-[13px]" style={muted}>All values are zero for this period.</p>}
    </div>
  )
}

export type HBarRow = { label: string; value: number; max?: number; display?: string; color?: string }

export function HBars({ rows }: { rows: HBarRow[] }) {
  const sharedMax = Math.max(0, ...rows.map((r) => r.max ?? r.value ?? 0))
  if (rows.length === 0) return <p className="py-4 text-sm" style={muted}>No data yet.</p>
  return (
    <ul className="space-y-3.5">
      {rows.map((row) => {
        const max = row.max ?? sharedMax
        const w = max > 0 ? clamp100(((row.value || 0) / max) * 100) : 0
        return (
          <li key={row.label}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-semibold">{row.label}</span>
              <span className="shrink-0 font-extrabold tabular-nums">{row.display ?? row.value}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
              role="progressbar" aria-valuenow={Math.round(w)} aria-valuemin={0} aria-valuemax={100} aria-label={row.label}>
              <div className="h-full rounded-full transition-[width] duration-500 ease-out"
                style={{ width: `${w}%`, background: row.color ?? 'linear-gradient(90deg,#2563eb,#06b6d4)' }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Timeline & checklist                                                */
/* ------------------------------------------------------------------ */

const fmtWhen = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleString('en-AU', {
    weekday: 'short', day: 'numeric', month: 'short',
    ...(sameYear ? {} : { year: 'numeric' as const }),
    hour: 'numeric', minute: '2-digit',
  })
}

export type TimelineItem = { at: string; actor?: string; event: string; tone?: Tone }

export function Timeline({ items }: { items: TimelineItem[] }) {
  if (items.length === 0) return <p className="py-4 text-sm" style={muted}>Nothing recorded yet.</p>
  return (
    <ol className="relative ml-1.5 space-y-5 border-l-2 pl-6" style={{ borderColor: 'var(--border)' }}>
      {items.map((item, i) => (
        <li key={`${item.at}-${i}`} className="relative">
          <span aria-hidden className="absolute top-1 h-3.5 w-3.5 rounded-full border-[3px]"
            style={{
              left: 'calc(-1.5rem - 8px)',
              background: TONE_HEX[item.tone ?? 'blue'],
              borderColor: 'var(--surface)',
              boxShadow: '0 0 0 1px var(--border)',
            }} />
          <div className="text-[12px] font-semibold uppercase tracking-wide" style={muted}>{fmtWhen(item.at)}</div>
          <div className="mt-0.5 text-sm leading-relaxed">
            {item.actor && <span className="font-extrabold">{item.actor} </span>}
            <span>{item.event}</span>
          </div>
        </li>
      ))}
    </ol>
  )
}

export type ChecklistItem = { id: string; label: string; done: boolean; meta?: string }

export function Checklist({ items, onToggle }: {
  items: ChecklistItem[]
  /** When given, rows are interactive checkboxes; otherwise read-only. */
  onToggle?: (id: string, done: boolean) => void
}) {
  if (items.length === 0) return <p className="py-4 text-sm" style={muted}>No checklist items.</p>
  const doneCount = items.filter((i) => i.done).length
  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <div className="flex-1"><ProgressBar value={(doneCount / items.length) * 100} tone="green" height={8} /></div>
        <span className="text-[13px] font-extrabold tabular-nums">{doneCount}/{items.length}</span>
      </div>
      <ul className="divide-y" style={{ borderColor: 'var(--border)' }}>
        {items.map((item) => {
          const box = (
            <span aria-hidden className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md border-2 transition"
              style={item.done
                ? { background: '#16a34a', borderColor: '#16a34a', color: '#fff' }
                : { background: 'var(--surface)', borderColor: 'var(--border)', color: 'transparent' }}>
              <Check size={14} strokeWidth={3.5} />
            </span>
          )
          const text = (
            <>
              <span className={`min-w-0 flex-1 text-sm font-medium ${item.done ? 'line-through' : ''}`}
                style={item.done ? muted : undefined}>{item.label}</span>
              {item.meta && <span className="badge shrink-0" style={{ background: 'var(--surface-2)', color: 'var(--muted)', border: '1px solid var(--border)' }}>{item.meta}</span>}
            </>
          )
          return (
            <li key={item.id} style={{ borderColor: 'var(--border)' }}>
              {onToggle ? (
                <label className="-mx-2 flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-[var(--surface-2)]">
                  <input type="checkbox" className="sr-only" checked={item.done}
                    onChange={(e) => onToggle(item.id, e.target.checked)} />
                  {box}{text}
                </label>
              ) : (
                <div className="flex items-center gap-3 py-2.5" aria-label={`${item.label}: ${item.done ? 'done' : 'not done'}`}>
                  {box}{text}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Cards, stats & detail rows                                          */
/* ------------------------------------------------------------------ */

export function InfoCard({ title, icon: Icon, children, action, className = '' }: {
  title: string; icon?: LucideIcon; children: ReactNode; action?: ReactNode; className?: string
}) {
  return (
    <section className={`card p-5 sm:p-6 ${className}`}>
      <div className="flex items-center gap-3">
        {Icon && (
          <div className="shrink-0 rounded-2xl p-2.5" style={{ background: '#dbeafe' }}>
            <Icon size={20} color="#2563eb" />
          </div>
        )}
        <h2 className="min-w-0 flex-1 truncate text-[17px] font-extrabold">{title}</h2>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

export type StatItem = { label: string; value: string | number; sub?: string }

export function StatGrid({ items, cols = 4, children }: {
  items?: StatItem[]; cols?: 2 | 3 | 4; children?: ReactNode
}) {
  const colCls = cols === 2 ? 'grid-cols-2' : cols === 3 ? 'grid-cols-2 md:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'
  return (
    <div className={`grid gap-3 ${colCls}`}>
      {items?.map((s) => (
        <div key={s.label} className="rounded-2xl p-4" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
          <div className="text-[11px] font-bold uppercase tracking-wide" style={muted}>{s.label}</div>
          <div className="mt-1 truncate text-2xl font-black leading-tight tabular-nums" title={String(s.value)}>{s.value}</div>
          {s.sub && <div className="mt-0.5 text-[13px]" style={muted}>{s.sub}</div>}
        </div>
      ))}
      {children}
    </div>
  )
}

export function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-b py-2.5 last:border-b-0"
      style={{ borderColor: 'var(--border)' }}>
      <span className="shrink-0 text-sm font-semibold" style={muted}>{label}</span>
      <span className="min-w-0 text-right text-sm font-bold [overflow-wrap:anywhere]">{value ?? '—'}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Dialogue — the one app-wide dialogue system                         */
/* ------------------------------------------------------------------ */

export type DialogueSize = 'small' | 'medium' | 'large' | 'extra-large'

const DIALOGUE_WIDTH: Record<DialogueSize, number> = {
  small: 480, medium: 640, large: 860, 'extra-large': 1120,
}

type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

function formSnapshot(root: HTMLElement | null): string {
  if (!root) return ''
  return Array.from(root.querySelectorAll<FormControl>('input, select, textarea'))
    .filter((el) => !(el instanceof HTMLInputElement && ['button', 'submit', 'reset', 'hidden'].includes(el.type)))
    .map((el) => {
      const key = el.name || el.id || el.getAttribute('aria-label') || el.tagName
      const value = el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')
        ? String(el.checked)
        : el instanceof HTMLInputElement && el.type === 'file'
          ? Array.from(el.files ?? []).map((f) => `${f.name}:${f.size}`).join(',')
          : el.value
      return `${key}=${value}`
    }).join('\u001f')
}

function focusableIn(root: HTMLElement | null): HTMLElement[] {
  if (!root) return []
  return Array.from(root.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )).filter((el) => !el.hasAttribute('hidden') && el.getClientRects().length > 0)
}

/**
 * Every ForgeSync dialogue uses this component: modal, drawer, command
 * palette, confirmation and form dialogues alike.
 *
 * - Full-screen by default on phone/tablet (<=1023px), viewport-capped on
 *   desktop, with an expand full-screen / restore toggle on every dialogue.
 * - Sticky plain-title header and sticky actions; exactly one scroll region
 *   (the body) between them, so content and actions never overlap.
 * - Focus is trapped, Escape/backdrop request close, and focus returns to
 *   the control that opened the dialogue.
 * - Dirty form fields trigger an inline unsaved-changes warning instead of
 *   silently discarding work. Pass `dirty` to override field detection.
 */
export function Dialogue({
  open, title, onClose, children, footer, size = 'medium', dirty,
  initialFocus = 'first-field', labelledBy,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: DialogueSize
  dirty?: boolean
  initialFocus?: 'first-field' | 'close' | 'heading'
  labelledBy?: string
}) {
  const panelRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const keepEditingRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const initialSnapshotRef = useRef('')
  const [expanded, setExpanded] = useState(false)
  const [fieldDirty, setFieldDirty] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const generatedId = useId().replace(/:/g, '')
  const titleId = labelledBy ?? `dialogue-title-${generatedId}`
  const isDirty = dirty ?? fieldDirty

  const requestClose = () => {
    if (isDirty) {
      setConfirmDiscard(true)
      return
    }
    onClose()
  }
  const requestCloseRef = useRef(requestClose)
  requestCloseRef.current = requestClose

  useEffect(() => {
    if (!open) return
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setExpanded(window.matchMedia('(max-width: 1023px)').matches)
    setFieldDirty(false)
    setConfirmDiscard(false)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => {
      initialSnapshotRef.current = formSnapshot(panelRef.current)
      const firstField = panelRef.current?.querySelector<FormControl>(
        'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])',
      )
      if (initialFocus === 'first-field' && firstField) firstField.focus()
      else if (initialFocus === 'heading') headingRef.current?.focus()
      else closeRef.current?.focus()
    }, 30)
    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = prevOverflow
      openerRef.current?.focus?.()
    }
    // Reset only when a dialogue opens; callbacks/options are read live.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (confirmDiscard) keepEditingRef.current?.focus()
  }, [confirmDiscard])

  if (!open) return null

  const checkDirty = () => {
    if (dirty === undefined) setFieldDirty(formSnapshot(panelRef.current) !== initialSnapshotRef.current)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation()
      if (confirmDiscard) setConfirmDiscard(false)
      else requestCloseRef.current()
      return
    }
    if (e.key !== 'Tab') return
    const items = focusableIn(panelRef.current)
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault(); last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus()
    }
  }

  const onClickCapture = (e: React.MouseEvent) => {
    if (!isDirty || confirmDiscard) return
    const button = (e.target as HTMLElement).closest('button')
    const label = (button?.textContent ?? '').trim().toLowerCase()
    if (button && ['cancel', 'close', 'dismiss'].includes(label)) {
      e.preventDefault(); e.stopPropagation()
      setConfirmDiscard(true)
    }
  }

  return (
    <div className="dialogue-root fixed inset-0 z-50" data-expanded={expanded || undefined}>
      <button type="button" aria-hidden="true" tabIndex={-1} onClick={requestClose}
        className="widget-backdrop absolute inset-0 h-full w-full cursor-default bg-slate-950/55" />
      <section ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={`dialogue-panel ${expanded ? 'dialogue-panel-expanded' : ''}`}
        style={expanded ? undefined : { width: `min(${DIALOGUE_WIDTH[size]}px, calc(100vw - 2rem))` }}
        onKeyDown={onKeyDown} onClickCapture={onClickCapture}
        onInput={checkDirty} onChange={checkDirty}>
        <header className="dialogue-header">
          <h2 ref={headingRef} id={titleId} tabIndex={-1} className="dialogue-title">{title}</h2>
          <div className="dialogue-header-actions">
            <button type="button" className="btn-ghost dialogue-icon-button"
              aria-pressed={expanded}
              aria-label={expanded ? 'Restore dialogue size' : 'Expand dialogue full screen'}
              title={expanded ? 'Restore' : 'Expand full screen'}
              onClick={() => setExpanded((v) => !v)}>
              {expanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              <span className="hidden sm:inline">{expanded ? 'Restore' : 'Expand'}</span>
            </button>
            <button ref={closeRef} type="button" className="btn-ghost dialogue-icon-button"
              onClick={requestClose} aria-label="Close dialogue">
              <X size={18} />
            </button>
          </div>
        </header>
        <div className="dialogue-body">{children}</div>
        {confirmDiscard && (
          <div className="dialogue-discard" role="alertdialog" aria-labelledby={`${titleId}-discard`}
            aria-describedby={`${titleId}-discard-detail`}>
            <div className="min-w-0 flex-1">
              <div id={`${titleId}-discard`} className="font-extrabold">Discard unsaved changes?</div>
              <p id={`${titleId}-discard-detail`} className="text-sm" style={muted}>
                You have changes that have not been saved.
              </p>
            </div>
            <button ref={keepEditingRef} type="button" className="btn-ghost"
              onClick={() => setConfirmDiscard(false)}>Keep editing</button>
            <button type="button" className="btn-primary"
              onClick={() => { setConfirmDiscard(false); onClose() }}>Discard changes</button>
          </div>
        )}
        {footer && <footer className="dialogue-footer">{footer}</footer>}
      </section>
    </div>
  )
}

/** Backwards-compatible drawer name; rendering is the shared Dialogue. */
export function Drawer({ open, title, onClose, children, footer, width = 480, dirty }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode
  /** Legacy panel width in px, mapped to the nearest dialogue size. */
  width?: number
  dirty?: boolean
}) {
  const size: DialogueSize = width <= 520 ? 'small' : width <= 760 ? 'medium' : width <= 980 ? 'large' : 'extra-large'
  return (
    <Dialogue open={open} title={title} onClose={onClose} footer={footer} size={size} dirty={dirty}>
      {children}
    </Dialogue>
  )
}

/* ------------------------------------------------------------------ */
/* Navigation bits                                                     */
/* ------------------------------------------------------------------ */

export type Crumb = { label: string; onClick?: () => void }

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1 text-sm">
        {items.map((item, i) => {
          const last = i === items.length - 1
          return (
            <li key={`${item.label}-${i}`} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={15} aria-hidden style={muted} />}
              {item.onClick && !last ? (
                <button type="button" onClick={item.onClick}
                  className="rounded-lg px-1.5 py-1 font-semibold transition hover:bg-[var(--surface-2)] hover:text-blue-600"
                  style={muted}>
                  {item.label}
                </button>
              ) : (
                <span aria-current={last ? 'page' : undefined}
                  className={`px-1.5 py-1 ${last ? 'font-extrabold' : 'font-semibold'}`}
                  style={last ? undefined : muted}>
                  {item.label}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export function BackButton({ label = 'Back', onClick }: { label?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn-ghost !px-3 !py-2 text-sm">
      <ChevronLeft size={17} aria-hidden />{label}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Loading & empty states                                              */
/* ------------------------------------------------------------------ */

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading">
      {Array.from({ length: Math.max(1, count) }, (_, i) => (
        <div key={i} className="card space-y-3 p-5" aria-hidden>
          <div className="flex items-center gap-3">
            <div className="skeleton h-11 w-11 !rounded-2xl" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-3.5 w-2/3" />
              <div className="skeleton h-3 w-1/3" />
            </div>
          </div>
          <div className="skeleton h-3 w-full" />
          <div className="skeleton h-3 w-5/6" />
          <div className="skeleton h-9 w-28 !rounded-xl" />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ icon: Icon = HeartHandshake, title, sub, cta }: {
  icon?: LucideIcon; title: string; sub: string
  cta?: { label: string; onClick: () => void }
}) {
  return (
    <div className="card px-6 py-10 text-center" style={{ borderStyle: 'dashed', borderWidth: 1.5 }}>
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl"
        style={{ background: 'linear-gradient(135deg,#dbeafe,#cffafe)' }}>
        <Icon size={30} color="#2563eb" />
      </div>
      <div className="mt-4 text-lg font-extrabold">{title}</div>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed" style={muted}>{sub}</p>
      {cta && <button type="button" className="btn-primary mt-5" onClick={cta.onClick}>{cta.label}</button>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Avatar                                                              */
/* ------------------------------------------------------------------ */

const AVATAR_GRADIENTS: Record<Tone, string> = {
  blue: 'linear-gradient(135deg,#2563eb,#06b6d4)', cyan: 'linear-gradient(135deg,#0891b2,#22d3ee)',
  green: 'linear-gradient(135deg,#16a34a,#34d399)', amber: 'linear-gradient(135deg,#f59e0b,#f97316)',
  red: 'linear-gradient(135deg,#dc2626,#f97316)', purple: 'linear-gradient(135deg,#7c3aed,#2563eb)',
  slate: 'linear-gradient(135deg,#475569,#94a3b8)',
}
const AVATAR_TONES = Object.keys(AVATAR_GRADIENTS) as Tone[]

export function Avatar({ name, size = 40, tone, photoUrl, shape = 'circle' }: {
  name: string; size?: number; tone?: Tone
  photoUrl?: string | null; shape?: 'rounded' | 'square' | 'circle'
}) {
  const radius = shape === 'circle' ? '999px' : shape === 'square' ? '6px' : '16px'
  if (photoUrl) {
    return <img src={photoUrl} alt={`${name} photo`} draggable={false}
      className="shrink-0 object-cover" style={{ width: size, height: size, borderRadius: radius }} />
  }
  const initials = name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'FS'
  const hash = [...name].reduce((s, ch) => s + ch.charCodeAt(0), 0)
  const gradient = AVATAR_GRADIENTS[tone ?? AVATAR_TONES[hash % AVATAR_TONES.length]]
  return (
    <span role="img" aria-label={name} title={name}
      className="inline-flex shrink-0 select-none items-center justify-center font-extrabold text-white"
      style={{ width: size, height: size, borderRadius: radius, background: gradient, fontSize: Math.max(10, size * 0.36), boxShadow: '0 4px 12px rgba(15,42,90,.18)' }}>
      {initials}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Severity (risk) matrix                                              */
/* ------------------------------------------------------------------ */

const LIKELIHOOD = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'] as const
const CONSEQUENCE = ['Insignificant', 'Minor', 'Moderate', 'Major', 'Catastrophic'] as const

/** Accepts 1–5, a label ("Likely" / "Major"), or low/medium/high-style words. */
function matrixIndex(value: number | string, labels: readonly string[]): number {
  if (typeof value === 'number') return Math.min(5, Math.max(1, Math.round(value)))
  const v = value.trim().toLowerCase().replace(/[\s_-]+/g, ' ')
  const exact = labels.findIndex((l) => l.toLowerCase() === v)
  if (exact >= 0) return exact + 1
  if (/^(low|minor|rare)/.test(v)) return 1
  if (/^(medium|moderate|possible)/.test(v)) return 3
  if (/^(high|major|likely)/.test(v)) return 4
  if (/^(critical|extreme|catastrophic|almost)/.test(v)) return 5
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.min(5, Math.max(1, Math.round(n))) : 1
}

const cellColour = (score: number) =>
  score >= 20 ? '#b91c1c' : score >= 15 ? '#dc2626' : score >= 10 ? '#f97316'
  : score >= 5 ? '#f59e0b' : score >= 3 ? '#a3e635' : '#22c55e'
const ratingLabel = (score: number) =>
  score >= 15 ? 'Extreme' : score >= 10 ? 'High' : score >= 5 ? 'Moderate' : 'Low'

export function SeverityMatrix({ likelihood, consequence }: {
  /** 1–5 or label, e.g. 4 or "Likely" */ likelihood: number | string
  /** 1–5 or label, e.g. 4 or "Major" */ consequence: number | string
}) {
  const l = matrixIndex(likelihood, LIKELIHOOD)
  const c = matrixIndex(consequence, CONSEQUENCE)
  const score = l * c
  return (
    <div>
      <div className="no-scrollbar overflow-x-auto pb-1">
        <div className="min-w-[340px]">
          <div className="grid gap-1" style={{ gridTemplateColumns: '92px repeat(5, 1fr)' }}
            role="img" aria-label={`Risk rating ${ratingLabel(score)}, score ${score}: ${LIKELIHOOD[l - 1]} likelihood, ${CONSEQUENCE[c - 1]} consequence`}>
            {[5, 4, 3, 2, 1].map((row) => (
              <Fragment key={row}>
                <div className="flex items-center justify-end pr-2 text-right text-[11px] font-bold leading-tight" style={muted}>
                  {LIKELIHOOD[row - 1]}
                </div>
                {[1, 2, 3, 4, 5].map((col) => {
                  const s = row * col
                  const active = row === l && col === c
                  return (
                    <div key={`${row}-${col}`} aria-hidden
                      className="flex h-10 items-center justify-center rounded-lg text-[13px] font-extrabold tabular-nums transition sm:h-11"
                      style={{
                        background: cellColour(s),
                        color: s >= 5 && s < 10 ? '#451a03' : '#fff',
                        opacity: active ? 1 : 0.55,
                        boxShadow: active ? '0 0 0 3px var(--surface), 0 0 0 6px var(--text)' : undefined,
                        transform: active ? 'scale(1.06)' : undefined,
                        zIndex: active ? 1 : undefined,
                      }}>
                      {s}
                    </div>
                  )
                })}
              </Fragment>
            ))}
            <div aria-hidden />
            {CONSEQUENCE.map((label) => (
              <div key={label} className="px-0.5 pt-1.5 text-center text-[10px] font-bold leading-tight" style={muted}>
                {label}
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] font-semibold" style={muted}>
            <span>← Likelihood</span><span>Consequence →</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="badge" style={{ background: cellColour(score), color: score >= 5 && score < 10 ? '#451a03' : '#fff' }}>
          {ratingLabel(score)} risk · {score}
        </span>
        <span style={muted}>{LIKELIHOOD[l - 1]} × {CONSEQUENCE[c - 1]}</span>
      </div>
    </div>
  )
}

/** Soft badge colours matching App.tsx's Badge, for callers building their own chips. */
export const toneSoft = (tone: Tone): [string, string] => TONE_SOFT[tone]
export const toneHex = (tone: Tone): string => TONE_HEX[tone]
