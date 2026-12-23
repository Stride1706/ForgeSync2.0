// ForgeSync appearance components — one shared panel for colours, nav-group
// symbols and logo, used by Customisation Studio, Organisation Settings /
// Profile and linked from Code Studio. Plus the shared Avatar / OrgLogo /
// GroupIcon renderers and the image upload field (picker + drag-drop,
// client-side resize/compress, validation) reused for logo, profile
// picture and participant/worker photos.
import { useEffect, useRef, useState } from 'react'
import {
  Accessibility, Award, BarChart3, Baby, Bell, BookOpen, Brain, Briefcase,
  Building2, CalendarClock, CalendarRange, Camera, Car, Check, CircleUserRound,
  ClipboardList, Clock3, Code2, Download, Eye, FileText, Flag, Flame,
  FolderOpen, Globe, GraduationCap, HandCoins, Heart, HeartHandshake,
  History, Home, Image as ImageIcon, ImagePlus, KeyRound, LayoutDashboard,
  LayoutGrid, Leaf, ListChecks, Lock, Mail, MapPin, MessageCircle,
  MessagesSquare, Palette, Phone, Pill, Receipt, RotateCcw, Settings,
  ShieldAlert, ShieldCheck, Siren, Sparkles, Star, Stethoscope, Sun, Target,
  Trash2, TrendingUp, Upload, Users, Video, Wallet, Wrench, Zap,
  type LucideIcon,
} from 'lucide-react'
import {
  APPEARANCE_PRESETS, GROUP_ICON_CHOICES, GROUP_SYMBOL_CHOICES,
  defaultAppearance, gradientWhiteContrast, groupIconFor, isHexColour,
  type LogoShape, type OrgAppearance,
} from '../lib/appearance'
import { Badge, Field } from './ui'
import { Avatar } from './widgets'

const ICONS: Record<string, LucideIcon> = {
  Accessibility, Award, BarChart3, Baby, Bell, BookOpen, Brain, Briefcase,
  Building2, CalendarClock, CalendarRange, Camera, Car, CircleUserRound,
  ClipboardList, Clock3, Code2, Eye, FileText, Flag, Flame, FolderOpen,
  Globe, GraduationCap, HandCoins, Heart, HeartHandshake, History, Home,
  Image: ImageIcon, KeyRound, LayoutDashboard, LayoutGrid, Leaf, ListChecks,
  Lock, Mail, MapPin, MessageCircle, MessagesSquare, Palette, Phone, Pill,
  Receipt, Settings, ShieldAlert, ShieldCheck, Siren, Sparkles, Star,
  Stethoscope, Sun, Target, TrendingUp, Users, Video, Wallet, Wrench, Zap,
}

const muted = { color: 'var(--muted)' } as const
export const initialsOf = (n: string) =>
  n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'FS'

/** Nav-group symbol: lucide icon by name, or emoji when stored "emoji:🔥". */
export function GroupIcon({ symbol, size = 15 }: { symbol: string; size?: number }) {
  if (symbol.startsWith('emoji:')) {
    return <span aria-hidden style={{ fontSize: size, lineHeight: 1 }}>{symbol.slice(6)}</span>
  }
  const Icon = ICONS[symbol] ?? LayoutGrid
  return <Icon size={size} aria-hidden className="shrink-0" />
}

const shapeRadius = (shape: LogoShape) =>
  shape === 'circle' ? '999px' : shape === 'square' ? '6px' : '16px'

/** Organisation logo with initials fallback. */
export function OrgLogo({ orgName, appearance, size, logoText }: {
  orgName: string; appearance?: OrgAppearance; size?: number; logoText?: string
}) {
  const px = size ?? appearance?.logoSize ?? 44
  const shape = appearance?.logoShape ?? 'rounded'
  const pad = appearance?.logoPadding ?? 4
  if (appearance?.logoUrl) {
    return (
      <span className="inline-flex items-center justify-center shrink-0 overflow-hidden"
        style={{
          width: px, height: px, borderRadius: shapeRadius(shape),
          background: appearance.logoBg || 'rgba(255,255,255,.18)', padding: pad,
        }}>
        <img src={appearance.logoUrl} alt={`${orgName} logo`}
          className="max-w-full max-h-full object-contain" draggable={false} />
      </span>
    )
  }
  return (
    <span className="inline-flex items-center justify-center shrink-0 text-white font-extrabold"
      style={{
        width: px, height: px, borderRadius: shapeRadius(shape),
        background: `linear-gradient(135deg,${appearance?.headerFrom ?? '#2563eb'},${appearance?.headerTo ?? '#06b6d4'})`,
        fontSize: Math.max(12, px * 0.34),
      }} aria-label={`${orgName} logo`}>
      {logoText || initialsOf(orgName)}
    </span>
  )
}

// ── Image processing ────────────────────────────────────────────────────────
export interface ProcessedImage { dataUrl: string; blob: Blob; width: number; height: number }
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const OK_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']

/** Validate + resize/compress an uploaded image in the browser.
 *  - Types: PNG/JPEG/WebP/GIF/SVG only, max 10 MB before compression.
 *  - SVG with script/handlers/javascript: is rejected outright; clean SVG
 *    is rasterised to PNG so no SVG markup is ever stored or rendered.
 *  - EXIF orientation honoured via createImageBitmap where available.
 *  - Output: PNG (keeps logo transparency) or JPEG (photos), max dimension
 *    capped, aspect kept. */
export async function processImage(
  file: File, opts: { maxDim: number; format: 'png' | 'jpeg'; quality?: number },
): Promise<ProcessedImage> {
  if (!OK_TYPES.includes(file.type)) {
    throw new Error(`"${file.name}" is not a supported image. Use PNG, JPEG, WebP, GIF or SVG.`)
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`"${file.name}" is ${(file.size / 1048576).toFixed(1)} MB — the limit is 10 MB. It is compressed after upload, but the original must be under 10 MB.`)
  }
  if (file.type === 'image/svg+xml') {
    const text = await file.text()
    if (/<\s*script|on\w+\s*=|javascript:|<\s*foreignObject/i.test(text)) {
      throw new Error('That SVG contains script or event handlers and was rejected for safety. Export it as PNG instead.')
    }
  }
  const url = URL.createObjectURL(file)
  try {
    let bitmap: ImageBitmap | null = null
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    } catch { bitmap = null }
    const img = bitmap ?? await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('That image could not be read — it may be corrupt.'))
      el.src = url
    })
    const srcW = bitmap ? bitmap.width : (img as HTMLImageElement).naturalWidth
    const srcH = bitmap ? bitmap.height : (img as HTMLImageElement).naturalHeight
    if (!srcW || !srcH) throw new Error('That image has no readable dimensions.')
    const scale = Math.min(1, opts.maxDim / Math.max(srcW, srcH))
    const width = Math.max(1, Math.round(srcW * scale))
    const height = Math.max(1, Math.round(srcH * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Image processing is not available in this browser.')
    if (opts.format === 'jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height) }
    ctx.drawImage(img as CanvasImageSource, 0, 0, width, height)
    bitmap?.close()
    const mime = opts.format === 'png' ? 'image/png' : 'image/jpeg'
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image compression failed.'))),
        mime, opts.quality ?? 0.85))
    return { dataUrl: canvas.toDataURL(mime, opts.quality ?? 0.85), blob, width, height }
  } finally { URL.revokeObjectURL(url) }
}

/** File picker + drag-drop image field with preview and clear errors. */
export function ImageUploadField({ label, hint, currentUrl, preview, maxDim, format, disabled, onImage, onRemove }: {
  label: string; hint: string; currentUrl?: string
  preview: React.ReactNode; maxDim: number; format: 'png' | 'jpeg'
  disabled?: boolean
  onImage: (img: ProcessedImage) => void
  onRemove?: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  async function handle(file: File | undefined) {
    if (!file || disabled) return
    setError(''); setBusy(true)
    try { onImage(await processImage(file, { maxDim, format })) }
    catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setBusy(false) }
  }
  return (
    <div>
      <div className="text-[13px] font-bold mb-1.5">{label}</div>
      <div
        className="rounded-2xl border-2 border-dashed p-4 flex items-center gap-4"
        style={{
          borderColor: dragging ? 'var(--primary)' : 'var(--border)',
          background: dragging ? 'var(--surface-2)' : 'transparent',
        }}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void handle(e.dataTransfer.files?.[0]) }}>
        {preview}
        <div className="min-w-0">
          <p className="text-sm" style={muted}>{hint}</p>
          <div className="flex flex-wrap gap-2 mt-2.5">
            <button type="button" className="btn-ghost !py-2" disabled={disabled || busy}
              onClick={() => inputRef.current?.click()}>
              <ImagePlus size={15} /> {busy ? 'Processing…' : currentUrl ? 'Replace picture' : 'Upload picture'}
            </button>
            {currentUrl && onRemove && (
              <button type="button" className="btn-ghost !py-2" disabled={disabled || busy} onClick={onRemove}>
                <Trash2 size={15} /> Remove
              </button>
            )}
          </div>
          <p className="text-[12px] mt-2" style={muted}>Drag &amp; drop works too. PNG, JPEG, WebP, GIF or clean SVG · max 10 MB · resized automatically.</p>
        </div>
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
          className="hidden" aria-label={label}
          onChange={(e) => { void handle(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {error && <p className="text-sm font-semibold text-red-600 mt-2" role="alert">{error}</p>}
    </div>
  )
}

function ColourField({ label, value, disabled, onChange }: {
  label: string; value: string; disabled?: boolean; onChange: (v: string) => void
}) {
  return (
    <Field label={label} error={value && !isHexColour(value) ? 'Use a hex colour like #2563eb.' : undefined}>
      <span className="flex gap-2">
        <input type="color" className="w-12 h-11 rounded-lg border shrink-0"
          style={{ borderColor: 'var(--border)' }} disabled={disabled}
          value={isHexColour(value) ? value : '#2563eb'} aria-label={`${label} picker`}
          onChange={(e) => onChange(e.target.value)} />
        <input className="input" disabled={disabled} value={value} spellCheck={false}
          onChange={(e) => onChange(e.target.value)} aria-label={`${label} hex`} />
      </span>
    </Field>
  )
}

/** The one appearance panel: presets, colours, group symbols, logo.
 *  Parent keys it by organisation id so drafts never cross organisations. */
export function AppearancePanel({ orgName, appearance, groups, readOnly, demo, onPreview, onSave }: {
  orgName: string; appearance: OrgAppearance; groups: string[]
  readOnly: boolean; demo: boolean
  onPreview: (a: OrgAppearance | null) => void
  onSave: (a: OrgAppearance, logoBlob: Blob | null) => Promise<OrgAppearance>
}) {
  const [draft, setDraft] = useState<OrgAppearance>(appearance)
  const [logoBlob, setLogoBlob] = useState<Blob | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [savedNote, setSavedNote] = useState('')
  const [iconGroup, setIconGroup] = useState(groups[0] ?? 'Home')
  const importRef = useRef<HTMLInputElement>(null)

  // Live preview: draft colours apply to the real shell while editing.
  useEffect(() => { onPreview(draft) }, [draft]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onPreview(null), []) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (p: Partial<OrgAppearance>) => { setDraft((d) => ({ ...d, ...p })); setSavedNote('') }
  const sidebarContrast = gradientWhiteContrast(draft.sidebarFrom, draft.sidebarTo)
  const headerContrast = gradientWhiteContrast(draft.headerFrom, draft.headerTo)
  const coloursValid = [draft.sidebarFrom, draft.sidebarTo, draft.headerFrom, draft.headerTo, draft.accent]
    .every(isHexColour) && (draft.logoBg === '' || isHexColour(draft.logoBg))

  async function save() {
    if (!coloursValid) { setError('Fix the highlighted colours first — hex like #2563eb.'); return }
    setError(''); setSaving(true)
    try {
      const saved = await onSave(draft, logoBlob)
      setDraft(saved); setLogoBlob(null)
      setSavedNote(saved.logoUrl
        ? `Saved for ${orgName} only. Logo stored ${saved.logoSource === 'storage' ? 'in the org-branding storage bucket' : 'as a compressed image in organisation settings (storage fallback)'}.`
        : `Saved for ${orgName} only.`)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setSaving(false) }
  }

  function exportBundle() {
    const blob = new Blob([JSON.stringify({ forgesyncAppearance: 1, orgName, appearance: draft }, null, 2)],
      { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-appearance.json`
    a.click(); URL.revokeObjectURL(a.href)
  }
  async function importBundle(file: File | undefined) {
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as { appearance?: OrgAppearance }
      if (!parsed.appearance) throw new Error('That file is not a ForgeSync appearance export.')
      setDraft({ ...defaultAppearance(), ...parsed.appearance })
      setLogoBlob(null); setError('')
      setSavedNote('Imported as a draft — preview it, then Save to apply to this organisation.')
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  return (
    <div className="card p-5 space-y-7">
      <div>
        <h2 className="font-extrabold text-lg flex items-center gap-2">
          <Palette size={19} /> Appearance — {orgName}
        </h2>
        <p className="text-sm mt-1" style={muted}>
          Colours, section symbols and logo for {orgName} only. Changes preview live on the
          sidebar and header as you pick; Save keeps them for everyone in this organisation.
          Other organisations keep their own look.
          {demo ? ' Demo mode: saved on this device, labelled demo.' : ''}
          {readOnly ? ' Read-only for your role — Org Admins can edit appearance.' : ''}
        </p>
      </div>

      <section aria-label="Theme presets">
        <h3 className="font-extrabold mb-3">Theme presets</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {APPEARANCE_PRESETS.map((p) => (
            <button key={p.id} type="button" disabled={readOnly} aria-pressed={draft.preset === p.id}
              className="rounded-2xl border p-2.5 text-left"
              style={{
                borderColor: draft.preset === p.id ? 'var(--primary)' : 'var(--border)',
                borderWidth: draft.preset === p.id ? 2 : 1, background: 'var(--surface)',
              }}
              onClick={() => patch({
                preset: p.id, sidebarFrom: p.sidebarFrom, sidebarTo: p.sidebarTo,
                headerFrom: p.headerFrom, headerTo: p.headerTo, accent: p.accent,
              })}>
              <span className="block h-12 rounded-xl" style={{
                background: `linear-gradient(160deg,${p.sidebarFrom},${p.sidebarTo})`,
              }}>
                <span className="block h-3.5 rounded-t-xl" style={{
                  background: `linear-gradient(90deg,${p.headerFrom},${p.headerTo})`,
                }} />
                <span className="block w-8 h-2 rounded-full mt-2.5 ml-2" style={{ background: p.accent }} />
              </span>
              <span className="block text-[13px] font-bold mt-2">{p.label}</span>
              {draft.preset === p.id && <span className="text-[12px] font-bold" style={{ color: 'var(--primary)' }}>Selected</span>}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Custom colours">
        <h3 className="font-extrabold mb-3">Your colours</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <ColourField label="Sidebar colour — top" value={draft.sidebarFrom} disabled={readOnly}
            onChange={(v) => patch({ sidebarFrom: v, preset: 'custom' })} />
          <ColourField label="Sidebar colour — bottom" value={draft.sidebarTo} disabled={readOnly}
            onChange={(v) => patch({ sidebarTo: v, preset: 'custom' })} />
          <ColourField label="Header colour — left" value={draft.headerFrom} disabled={readOnly}
            onChange={(v) => patch({ headerFrom: v, preset: 'custom' })} />
          <ColourField label="Header colour — right" value={draft.headerTo} disabled={readOnly}
            onChange={(v) => patch({ headerTo: v, preset: 'custom' })} />
          <ColourField label="Accent (active menu, highlights)" value={draft.accent} disabled={readOnly}
            onChange={(v) => patch({ accent: v, preset: 'custom' })} />
        </div>
        {(sidebarContrast < 3 || headerContrast < 3) && (
          <p className="text-sm font-semibold mt-3 rounded-xl px-3.5 py-2.5" role="alert"
            style={{ background: '#fef3c7', color: '#92400e' }}>
            Contrast warning: white text on {sidebarContrast < 3 ? 'the sidebar' : 'the header'} is
            {' '}{Math.min(sidebarContrast, headerContrast).toFixed(1)}:1 — hard to read, especially
            outdoors or for low vision. Text colour auto-adjusts, but a darker colour reads better.
          </p>
        )}
        <div className="rounded-2xl mt-4 overflow-hidden border" style={{ borderColor: 'var(--border)' }} aria-label="Appearance preview">
          <div className="flex">
            <div className="w-40 shrink-0 p-3 space-y-1.5 text-[12px] font-bold"
              style={{ background: `linear-gradient(175deg,${draft.sidebarFrom},${draft.sidebarTo})`, color: '#fff' }}>
              <div className="flex items-center gap-2">
                <OrgLogo orgName={orgName} appearance={draft} size={30} />
                <span className="truncate">{orgName}</span>
              </div>
              {groups.slice(0, 4).map((g) => (
                <div key={g} className="flex items-center gap-1.5 rounded-lg px-2 py-1"
                  style={g === groups[1] ? { background: draft.accent, color: '#0f172a' } : undefined}>
                  <GroupIcon symbol={groupIconFor(draft, g)} size={13} />
                  <span className="truncate uppercase tracking-wide text-[10px]">{g}</span>
                </div>
              ))}
            </div>
            <div className="flex-1 min-w-0">
              <div className="px-4 py-3 text-white font-extrabold text-sm truncate"
                style={{ background: `linear-gradient(90deg,${draft.headerFrom},${draft.headerTo})` }}>
                {orgName} · header preview
              </div>
              <div className="p-4 text-sm" style={muted}>
                This is how the sidebar, header, active menu item and logo will look for
                everyone in {orgName}. The real sidebar is previewing live too.
              </div>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Section symbols">
        <h3 className="font-extrabold mb-1.5">Section symbols</h3>
        <p className="text-sm mb-3" style={muted}>
          Every menu section has a symbol. Pick a section, then choose an icon or emoji for it.
          Page icons inside sections stay as designed.
        </p>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Menu sections">
          {groups.map((g) => (
            <button key={g} type="button" role="tab" aria-selected={iconGroup === g}
              className={`pill inline-flex items-center gap-1.5 ${iconGroup === g ? 'pill-active' : ''}`}
              onClick={() => setIconGroup(g)}>
              <GroupIcon symbol={groupIconFor(draft, g)} size={14} /> {g}
            </button>
          ))}
        </div>
        <div className="mt-4">
          <div className="text-[13px] font-bold mb-2">
            Symbol for “{iconGroup}”{' '}
            <span style={muted}>(current: {groupIconFor(draft, iconGroup).replace('emoji:', '')})</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {GROUP_ICON_CHOICES.map((name) => (
              <button key={name} type="button" disabled={readOnly} title={name} aria-label={`${name} icon for ${iconGroup}`}
                aria-pressed={groupIconFor(draft, iconGroup) === name}
                className="w-10 h-10 rounded-xl border flex items-center justify-center"
                style={{
                  borderColor: groupIconFor(draft, iconGroup) === name ? 'var(--primary)' : 'var(--border)',
                  borderWidth: groupIconFor(draft, iconGroup) === name ? 2 : 1,
                  background: 'var(--surface)', color: 'var(--text)',
                }}
                onClick={() => patch({ groupIcons: { ...draft.groupIcons, [iconGroup]: name } })}>
                <GroupIcon symbol={name} size={18} />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {GROUP_SYMBOL_CHOICES.map((emoji) => (
              <button key={emoji} type="button" disabled={readOnly} aria-label={`${emoji} symbol for ${iconGroup}`}
                aria-pressed={groupIconFor(draft, iconGroup) === `emoji:${emoji}`}
                className="w-10 h-10 rounded-xl border flex items-center justify-center text-lg"
                style={{
                  borderColor: groupIconFor(draft, iconGroup) === `emoji:${emoji}` ? 'var(--primary)' : 'var(--border)',
                  borderWidth: groupIconFor(draft, iconGroup) === `emoji:${emoji}` ? 2 : 1,
                  background: 'var(--surface)',
                }}
                onClick={() => patch({ groupIcons: { ...draft.groupIcons, [iconGroup]: `emoji:${emoji}` } })}>
                {emoji}
              </button>
            ))}
          </div>
          {draft.groupIcons[iconGroup] && !readOnly && (
            <button type="button" className="btn-ghost !py-2 mt-3"
              onClick={() => {
                const next = { ...draft.groupIcons }; delete next[iconGroup]
                patch({ groupIcons: next })
              }}>
              <RotateCcw size={14} /> Reset {iconGroup} symbol to default
            </button>
          )}
        </div>
      </section>

      <section aria-label="Organisation logo">
        <h3 className="font-extrabold mb-3">Organisation logo</h3>
        <ImageUploadField
          label={`${orgName} logo`}
          hint={draft.logoUrl
            ? `Logo set${draft.logoSource === 'storage' ? ' — stored in the org-branding bucket' : draft.logoSource === 'data' ? ' — stored as a compressed image in settings' : ''}. It shows in the sidebar, header and organisation cards.`
            : 'No logo yet — initials show instead. Upload your logo and it appears in the sidebar, header and organisation cards for this organisation only.'}
          currentUrl={draft.logoUrl}
          preview={<OrgLogo orgName={orgName} appearance={draft} size={64} />}
          maxDim={512} format="png" disabled={readOnly}
          onImage={(img) => { setLogoBlob(img.blob); patch({ logoUrl: img.dataUrl, logoSource: 'data' }) }}
          onRemove={() => { setLogoBlob(null); patch({ logoUrl: '', logoSource: '' }) }} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          <Field label="Logo shape">
            <select className="input" disabled={readOnly} value={draft.logoShape}
              onChange={(e) => patch({ logoShape: e.target.value as LogoShape })}>
              <option value="rounded">Rounded</option>
              <option value="square">Square</option>
              <option value="circle">Circle</option>
            </select>
          </Field>
          <Field label={`Logo size — ${draft.logoSize}px`}>
            <input type="range" min={32} max={64} step={2} disabled={readOnly}
              className="w-full mt-3" value={draft.logoSize} aria-label="Logo size"
              onChange={(e) => patch({ logoSize: Number(e.target.value) })} />
          </Field>
          <Field label={`Logo padding — ${draft.logoPadding}px`}>
            <input type="range" min={0} max={12} step={1} disabled={readOnly}
              className="w-full mt-3" value={draft.logoPadding} aria-label="Logo padding"
              onChange={(e) => patch({ logoPadding: Number(e.target.value) })} />
          </Field>
          <Field label="Logo background">
            <span className="flex gap-2">
              <input type="color" className="w-12 h-11 rounded-lg border shrink-0"
                style={{ borderColor: 'var(--border)' }} disabled={readOnly}
                value={isHexColour(draft.logoBg) ? draft.logoBg : '#ffffff'}
                aria-label="Logo background colour"
                onChange={(e) => patch({ logoBg: e.target.value })} />
              <button type="button" className="btn-ghost flex-1 !py-2" disabled={readOnly || !draft.logoBg}
                onClick={() => patch({ logoBg: '' })}>Transparent</button>
            </span>
          </Field>
        </div>
        <p className="text-[12px] mt-3" style={muted}>
          Logos are public-facing branding: saved to the org-branding storage bucket
          (path <code>{'{organisation-id}'}/logo.png</code>) when available, otherwise as a
          compressed image in this organisation&apos;s settings. Never upload participant or
          staff photos as a logo — those belong on their records.
        </p>
      </section>

      {error && <p className="text-sm font-semibold text-red-600" role="alert">{error}</p>}
      {savedNote && (
        <p className="text-sm font-semibold flex items-center gap-1.5" role="status">
          <Check size={15} color="#16a34a" /> {savedNote}
        </p>
      )}
      <div className="flex flex-wrap gap-2 items-center">
        {!readOnly && (
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            {saving ? 'Saving…' : `Save appearance for ${orgName}`}
          </button>
        )}
        {!readOnly && JSON.stringify(draft) !== JSON.stringify(appearance) && (
          <Badge text="Unsaved appearance changes — Save to keep them" tone="amber" />
        )}
        {!readOnly && (
          <button type="button" className="btn-ghost" disabled={saving}
            onClick={() => { setDraft({ ...defaultAppearance(), logoUrl: draft.logoUrl, logoSource: draft.logoSource }); setSavedNote('Reset to ForgeSync defaults as a draft — Save to apply. Logo kept; remove it above if wanted.') }}>
            <RotateCcw size={15} /> Reset colours &amp; symbols
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={exportBundle}>
          <Download size={15} /> Export appearance
        </button>
        {!readOnly && (
          <button type="button" className="btn-ghost" onClick={() => importRef.current?.click()}>
            <Upload size={15} /> Import appearance
          </button>
        )}
        <input ref={importRef} type="file" accept="application/json" className="hidden"
          aria-label="Import appearance JSON"
          onChange={(e) => { void importBundle(e.target.files?.[0]); e.target.value = '' }} />
        {draft.logoUrl && <Badge text={draft.logoSource === 'storage' ? 'Logo: storage bucket' : 'Logo: settings image'} tone="blue" />}
      </div>
    </div>
  )
}

/** Personal colour override — device-local, this user + organisation only. */
export function PersonalColoursPanel({ orgName, orgAppearance, personal, onSavePersonal }: {
  orgName: string; orgAppearance: OrgAppearance
  personal: OrgAppearance | null
  onSavePersonal: (a: OrgAppearance | null) => void
}) {
  const [draft, setDraft] = useState<OrgAppearance>(personal ?? orgAppearance)
  useEffect(() => { setDraft(personal ?? orgAppearance) }, [personal, orgAppearance])
  const patch = (p: Partial<OrgAppearance>) => setDraft((d) => ({ ...d, ...p }))
  return (
    <div className="card p-5 space-y-4">
      <div>
        <h2 className="font-extrabold text-lg flex items-center gap-2">
          <Palette size={19} /> My colours for {orgName}
        </h2>
        <p className="text-sm mt-1" style={muted}>
          Optional personal override on this device only — it changes your sidebar and header,
          nobody else&apos;s. The organisation look set by your Org Admin stays the default.
          {personal ? ' Your personal colours are currently on.' : ''}
        </p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {APPEARANCE_PRESETS.map((p) => (
          <button key={p.id} type="button" aria-pressed={draft.preset === p.id}
            className="rounded-2xl border p-2.5 text-left"
            style={{
              borderColor: draft.preset === p.id ? 'var(--primary)' : 'var(--border)',
              borderWidth: draft.preset === p.id ? 2 : 1, background: 'var(--surface)',
            }}
            onClick={() => patch({
              preset: p.id, sidebarFrom: p.sidebarFrom, sidebarTo: p.sidebarTo,
              headerFrom: p.headerFrom, headerTo: p.headerTo, accent: p.accent,
            })}>
            <span className="block h-10 rounded-xl" style={{
              background: `linear-gradient(160deg,${p.sidebarFrom},${p.sidebarTo})`,
            }} />
            <span className="block text-[13px] font-bold mt-2">{p.label}</span>
          </button>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <ColourField label="My sidebar — top" value={draft.sidebarFrom}
          onChange={(v) => patch({ sidebarFrom: v, preset: 'custom' })} />
        <ColourField label="My sidebar — bottom" value={draft.sidebarTo}
          onChange={(v) => patch({ sidebarTo: v, preset: 'custom' })} />
        <ColourField label="My accent" value={draft.accent}
          onChange={(v) => patch({ accent: v, preset: 'custom' })} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary"
          disabled={![draft.sidebarFrom, draft.sidebarTo, draft.accent].every(isHexColour)}
          onClick={() => onSavePersonal({ ...orgAppearance, ...draft, groupIcons: orgAppearance.groupIcons, logoUrl: orgAppearance.logoUrl, logoSource: orgAppearance.logoSource })}>
          Use my colours on this device
        </button>
        {personal && (
          <button type="button" className="btn-ghost" onClick={() => onSavePersonal(null)}>
            <RotateCcw size={15} /> Back to {orgName} colours
          </button>
        )}
      </div>
    </div>
  )
}

/** Own profile picture upload (Account & Security). */
export function ProfilePhotoPanel({ name, photoUrl, demo, onSave }: {
  name: string; photoUrl: string; demo: boolean
  onSave: (dataUrl: string | null) => Promise<void>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const shown = draft ?? photoUrl
  async function save(value: string | null) {
    setError(''); setSaving(true)
    try { await onSave(value); setDraft(null) }
    catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setSaving(false) }
  }
  return (
    <div className="card p-5 space-y-4">
      <div>
        <h2 className="font-extrabold text-lg">My profile picture</h2>
        <p className="text-sm mt-1" style={muted}>
          Shows beside your name in the header and team lists.
          {demo ? ' Demo mode: saved on this device.' : ' Saved to your own profile only.'}
        </p>
      </div>
      <ImageUploadField
        label="Profile picture"
        hint={shown ? 'Looking good. Replace it any time, or remove it to go back to initials.' : 'No picture yet — your initials show instead.'}
        currentUrl={shown}
        preview={<Avatar name={name} photoUrl={shown} size={72} shape="circle" />}
        maxDim={384} format="jpeg"
        onImage={(img) => setDraft(img.dataUrl)}
        onRemove={() => void save(null)} />
      {error && <p className="text-sm font-semibold text-red-600" role="alert">{error}</p>}
      {draft && (
        <div className="flex gap-2">
          <button type="button" className="btn-primary" disabled={saving} onClick={() => void save(draft)}>
            {saving ? 'Saving…' : 'Save profile picture'}
          </button>
          <button type="button" className="btn-ghost" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
        </div>
      )}
    </div>
  )
}
