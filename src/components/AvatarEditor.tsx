// ForgeSync AvatarEditor — upload, frame and style a person's profile
// picture. Used for the signed-in user, support workers and participants;
// the parent decides whose record the result is saved to.
//
// Wiring (parent integration):
//   <AvatarEditor
//     key={person.id}                 // remount per person so drafts never cross records
//     name={person.display_name}
//     photoUrl={person.photo_url}     // current photo URL/data URL, or null
//     initialStyle={person.avatar_style}  // saved style object/JSON string, or null
//     subjectLabel="Participant"      // optional heading wording
//     onSave={async (dataUrl, style) => { ...persist both... }}
//     onCancel={() => closeDialog()}
//   />
//
// onSave contract:
//   - dataUrl is the resized source picture (max 512px longest side,
//     JPEG/PNG, EXIF stripped), the unchanged existing photoUrl when only
//     the style changed, or null when the picture was removed (initials
//     fallback). Framing and filter are NOT baked into the image.
//   - style is the complete AvatarStyle to store beside the photo
//     (serialiseAvatarStyle from lib/avatar.ts for text storage, or store
//     the object as jsonb). Avatar.tsx applies it at render time.
//   - Return a promise to keep the editor in its saving state; throw an
//     Error with a plain-English message to show it in the editor.
//
// Layout: normal document flow only — no fixed positioning — so it drops
// into a full-screen dialog, a drawer or a settings card. The parent
// provides outer padding/scrolling. Phone-first: large touch targets,
// drag/pinch on the crop stage, and sliders for everything.
import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import {
  Camera, Check, Crop, ImagePlus, Move, Palette, RotateCcw, Sparkles,
  Trash2, Upload, X, ZoomIn,
} from 'lucide-react'
import {
  AVATAR_ACCEPT_ATTRIBUTE, AVATAR_FILTER_PRESETS, AVATAR_PALETTE, AVATAR_SHAPES,
  avatarFilterPreset, avatarImageStyle, avatarShapeRadius, clampAvatarOffsets,
  colourFromName, defaultAvatarStyle, isAvatarHexColour, normaliseHexColour,
  parseAvatarStyle, processAvatarImage, serialiseAvatarStyle,
  type AvatarFilterId, type AvatarShape, type AvatarStyle, type AvatarStyleInput,
  type ProcessedAvatarImage,
} from '../lib/avatar'
import { Avatar } from './Avatar'
import { Field } from './ui'

export type { AvatarStyle } from '../lib/avatar'

/** Called with the picture to store (null = removed) and the full style. */
export type AvatarEditorSaveHandler = (
  dataUrl: string | null,
  style: AvatarStyle,
) => void | Promise<void>

export interface AvatarEditorProps {
  /** Person's display name — initials, auto colour and preview labels. */
  name: string
  /** Current photo URL/data URL, or null/empty for initials only. */
  photoUrl?: string | null
  /** Saved style (object, partial or JSON string), or null for defaults. */
  initialStyle?: AvatarStyleInput
  /** Heading wording, e.g. "Participant", "Worker", "Your". Default "Profile". */
  subjectLabel?: string
  onSave: AvatarEditorSaveHandler
  onCancel?: () => void
  /** Disable every control (e.g. read-only role). */
  disabled?: boolean
  className?: string
}

const muted = { color: 'var(--muted)' } as const

function Section({ icon, title, blurb, children }: {
  icon: ReactNode; title: string; blurb?: string; children: ReactNode
}) {
  return (
    <section
      className="rounded-2xl border p-4 sm:p-5"
      style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
      aria-label={title}
    >
      <h3 className="font-extrabold flex items-center gap-2">{icon}{title}</h3>
      {blurb && <p className="text-sm mt-1 mb-3" style={muted}>{blurb}</p>}
      <div className={blurb ? '' : 'mt-3'}>{children}</div>
    </section>
  )
}

function SliderRow({ label, value, display, min, max, step = 1, disabled, hint, onChange }: {
  label: string; value: number; display: string
  min: number; max: number; step?: number; disabled?: boolean; hint?: string
  onChange: (v: number) => void
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] font-semibold" style={muted}>{label}</span>
        <span className="text-[13px] font-bold tabular-nums">{display}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value} disabled={disabled}
        aria-label={label}
        className="w-full h-11 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
        style={{ accentColor: 'var(--primary)' }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <p className="text-[12px] -mt-1.5" style={muted}>{hint}</p>}
    </div>
  )
}

function ColourField({ label, value, fallback, allowEmpty, emptyLabel, onChange }: {
  label: string; value: string; fallback: string
  allowEmpty?: boolean; emptyLabel?: string
  onChange: (v: string) => void
}) {
  const invalid = value !== '' && !isAvatarHexColour(value)
  const missing = !allowEmpty && value === ''
  return (
    <Field
      label={label}
      error={invalid ? 'Use a hex colour like #2563eb.' : missing ? 'Pick a colour or type a hex value.' : undefined}
    >
      <span className="flex gap-2">
        <input
          type="color"
          className="w-12 h-11 rounded-lg border shrink-0 cursor-pointer"
          style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
          value={normaliseHexColour(value) || fallback}
          aria-label={`${label} picker`}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          className="input min-w-0" value={value} spellCheck={false}
          placeholder={allowEmpty ? (emptyLabel ?? 'Auto') : '#2563eb'}
          aria-label={`${label} hex`}
          aria-invalid={invalid || missing || undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {allowEmpty && value !== '' && (
          <button type="button" className="btn-ghost !px-3 shrink-0" aria-label={`Clear ${label}`}
            onClick={() => onChange('')}>
            <X size={15} />
          </button>
        )}
      </span>
    </Field>
  )
}

export function AvatarEditor({
  name, photoUrl, initialStyle, subjectLabel = 'Profile', onSave, onCancel, disabled, className,
}: AvatarEditorProps) {
  const [draft, setDraft] = useState<AvatarStyle>(() => parseAvatarStyle(initialStyle))
  const [photo, setPhoto] = useState<string | null>(photoUrl || null)
  const [meta, setMeta] = useState<ProcessedAvatarImage | null>(null)
  const [aspect, setAspect] = useState<number | null>(null)
  const [outputFormat, setOutputFormat] = useState<'auto' | 'jpeg' | 'png'>('auto')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draggingFile, setDraggingFile] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const lastFileRef = useRef<File | null>(null)
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null)
  const initialSnapshotRef = useRef(
    JSON.stringify({ photo: photoUrl || null, style: serialiseAvatarStyle(initialStyle) }),
  )

  const preview = parseAvatarStyle(draft)
  const dirty = JSON.stringify({ photo, style: serialiseAvatarStyle(draft) }) !== initialSnapshotRef.current
  const auto = colourFromName(name)
  const maxOffsetX = aspect ? clampAvatarOffsets({ ...preview, offsetX: 50 }, aspect).offsetX : 50
  const maxOffsetY = aspect ? clampAvatarOffsets({ ...preview, offsetY: 50 }, aspect).offsetY : 50
  const filterAdjusted = preview.brightness !== avatarFilterPreset(preview.filter).brightness
    || preview.contrast !== avatarFilterPreset(preview.filter).contrast
    || preview.saturation !== avatarFilterPreset(preview.filter).saturation

  function patch(partial: Partial<AvatarStyle>) {
    setDraft((d) => {
      const next = { ...d, ...partial }
      return aspect ? clampAvatarOffsets(next, aspect) : next
    })
  }

  async function handleFile(file: File | undefined, format = outputFormat) {
    if (!file || disabled || busy) return
    setError(''); setNotice(''); setBusy(true)
    try {
      const processed = await processAvatarImage(file, { format })
      lastFileRef.current = file
      setMeta(processed)
      setPhoto(processed.dataUrl)
      setAspect(processed.width / processed.height)
      // A new picture starts centred; shape/ring/colours/filter are kept.
      setDraft((d) => ({ ...d, zoom: 1, offsetX: 0, offsetY: 0 }))
      const notes: string[] = []
      if (processed.wasGif) notes.push('That was an animated GIF — only the first frame is used for a profile picture.')
      if (Math.min(processed.width, processed.height) < 128) {
        notes.push('That picture is quite small, so it may look blurry at large sizes.')
      }
      setNotice(notes.join(' '))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That picture could not be used. Try a different one.')
    } finally { setBusy(false) }
  }

  function removePhoto() {
    setPhoto(null); setMeta(null); setAspect(null); lastFileRef.current = null
    setError(''); setNotice('Picture removed — initials will show instead. Save to keep this change.')
    setDraft((d) => ({ ...d, zoom: 1, offsetX: 0, offsetY: 0 }))
  }

  async function save() {
    const colourFields: [string, string][] = [
      ['Ring colour', draft.ringColour], ['Background colour', draft.bgColour],
      ['Gradient colour', draft.bgGradient], ['Initials colour', draft.initialsColour],
    ]
    const bad = colourFields.find(([, v]) => v !== '' && !isAvatarHexColour(v))
    if (bad) { setError(`${bad[0]} is not a valid hex colour. Use a value like #2563eb, or clear it.`); return }
    if (!draft.initialsColour) { setError('Initials colour needs a hex colour like #ffffff.'); return }
    setError(''); setSaving(true)
    try {
      const finalStyle = aspect ? clampAvatarOffsets(preview, aspect) : preview
      await onSave(photo, finalStyle)
      initialSnapshotRef.current = JSON.stringify({ photo, style: serialiseAvatarStyle(finalStyle) })
      setDraft(finalStyle)
      setNotice('Saved.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Saving failed. Please try again.')
    } finally { setSaving(false) }
  }

  // ── Crop stage: drag to move, pinch to zoom, arrows/+/- on keyboard ──────
  function stagePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (!photo || disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()]
      pinchRef.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: preview.zoom }
    }
  }
  function stagePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const last = pointersRef.current.get(e.pointerId)
    if (!last || !photo || disabled) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [a, b] = [...pointersRef.current.values()]
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinchRef.current.distance > 0) {
        patch({ zoom: Math.min(3, Math.max(1, pinchRef.current.zoom * (distance / pinchRef.current.distance))) })
      }
      return
    }
    const box = stageRef.current?.clientWidth ?? 280
    // Convert finger movement to offset points so the photo tracks the drag
    // (object-position moves it by the overflow amount), with a floor so a
    // barely-zoomed photo does not jump.
    const ratioX = preview.zoom * Math.max(1, aspect ?? 1)
    const ratioY = preview.zoom * Math.max(1, 1 / (aspect ?? 1))
    const denomX = Math.max((ratioX - 1) * box, box * 0.5)
    const denomY = Math.max((ratioY - 1) * box, box * 0.5)
    patch({
      offsetX: preview.offsetX + ((e.clientX - last.x) / denomX) * 100,
      offsetY: preview.offsetY + ((e.clientY - last.y) / denomY) * 100,
    })
  }
  function stagePointerEnd(e: ReactPointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size < 2) pinchRef.current = null
  }

  return (
    <div
      className={`w-full max-w-2xl mx-auto ${className ?? ''}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
      onPaste={(e) => {
        const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'))
        if (file) { e.preventDefault(); void handleFile(file) }
      }}
    >
      <fieldset disabled={disabled || saving} className="min-w-0 border-0 p-0 m-0 space-y-4">
        <div>
          <h2 className="font-extrabold text-lg flex items-center gap-2">
            <Camera size={19} /> {subjectLabel} picture — {name}
          </h2>
          <p className="text-sm mt-1" style={muted}>
            Upload a photo, frame it, and style how it appears beside {name}&apos;s name
            everywhere in ForgeSync. Without a photo, initials show instead.
          </p>
        </div>

        <Section icon={<ImagePlus size={17} />} title="Photo"
          blurb="PNG, JPEG, WebP, GIF or clean SVG, up to 10 MB. The picture is resized to at most 512px in your browser and location data (EXIF) is removed before saving.">
          <div
            className="rounded-2xl border-2 border-dashed p-4 flex flex-wrap items-center gap-4"
            style={{
              borderColor: draggingFile ? 'var(--primary)' : 'var(--border)',
              background: draggingFile ? 'var(--surface)' : 'transparent',
            }}
            onDragOver={(e) => { e.preventDefault(); setDraggingFile(true) }}
            onDragLeave={() => setDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault(); e.stopPropagation(); setDraggingFile(false)
              void handleFile(e.dataTransfer.files?.[0])
            }}
          >
            <Avatar name={name} photoUrl={photo} size={72} style={preview} decorative />
            <div className="min-w-[220px] flex-1">
              <p className="text-sm" style={muted}>
                {busy ? 'Processing picture…'
                  : meta ? `${meta.sourceName} · ${meta.width}×${meta.height}px · ${meta.format.toUpperCase()} · ${Math.max(1, Math.round(meta.blob.size / 1024))} KB`
                    : photo ? 'Current picture on record. Replace it, restyle it below, or remove it.'
                      : 'No picture yet — initials show instead. Drag a picture here, paste one, or choose a file.'}
              </p>
              <div className="flex flex-wrap gap-2 mt-2.5">
                <button type="button" className="btn-ghost min-h-11" disabled={busy}
                  onClick={() => inputRef.current?.click()}>
                  <Upload size={15} /> {busy ? 'Processing…' : photo ? 'Replace picture' : 'Upload picture'}
                </button>
                {photo && (
                  <button type="button" className="btn-ghost min-h-11" disabled={busy} onClick={removePhoto}>
                    <Trash2 size={15} /> Remove picture
                  </button>
                )}
              </div>
            </div>
            <input
              ref={inputRef} type="file" accept={AVATAR_ACCEPT_ATTRIBUTE} className="hidden"
              aria-label={`${subjectLabel} picture file`}
              onChange={(e) => { void handleFile(e.target.files?.[0]); e.target.value = '' }}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4 mt-4">
            <Field label="Saved format">
              <select
                className="input min-h-11" value={outputFormat} aria-label="Saved picture format"
                onChange={(e) => {
                  const format = e.target.value as typeof outputFormat
                  setOutputFormat(format)
                  if (lastFileRef.current) void handleFile(lastFileRef.current, format)
                }}
              >
                <option value="auto">Auto (recommended)</option>
                <option value="jpeg">JPEG — smaller, for photos</option>
                <option value="png">PNG — keeps transparency</option>
              </select>
            </Field>
            <p className="text-[13px] self-end pb-1" style={muted}>
              Auto keeps PNG for logos/transparency and JPEG for photos. Changing this
              re-processes the picture you just chose.
            </p>
          </div>
        </Section>

        <Section icon={<Crop size={17} />} title="Position and zoom"
          blurb={photo
            ? 'Drag the photo to move it, pinch or use the slider to zoom. The dashed outline is the shape it will be shown in.'
            : 'Add a photo above to frame it. These settings are kept for when one is added.'}>
          <div
            ref={stageRef}
            role="group"
            tabIndex={photo && !disabled ? 0 : -1}
            aria-label={photo
              ? `Frame ${name}'s photo. Drag to move, pinch to zoom, or use arrow keys to move and plus and minus to zoom.`
              : 'Photo framing preview'}
            className={`relative mx-auto w-full max-w-[320px] aspect-square overflow-hidden rounded-2xl border outline-none focus-visible:ring-2 ${photo ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
            style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
            onPointerDown={stagePointerDown}
            onPointerMove={stagePointerMove}
            onPointerUp={stagePointerEnd}
            onPointerCancel={stagePointerEnd}
            onKeyDown={(e) => {
              if (!photo || disabled) return
              const step = e.shiftKey ? 10 : 2
              const moves: Record<string, Partial<AvatarStyle>> = {
                ArrowLeft: { offsetX: preview.offsetX - step },
                ArrowRight: { offsetX: preview.offsetX + step },
                ArrowUp: { offsetY: preview.offsetY - step },
                ArrowDown: { offsetY: preview.offsetY + step },
                '+': { zoom: Math.min(3, preview.zoom + 0.1) },
                '=': { zoom: Math.min(3, preview.zoom + 0.1) },
                '-': { zoom: Math.max(1, preview.zoom - 0.1) },
                '0': { zoom: 1, offsetX: 0, offsetY: 0 },
              }
              const move = moves[e.key]
              if (move) { e.preventDefault(); patch(move) }
            }}
          >
            {photo ? (
              <>
                <img
                  src={photo} alt="" draggable={false}
                  className="absolute inset-0 h-full w-full object-cover"
                  style={avatarImageStyle(preview)}
                  onLoad={(e) => {
                    const { naturalWidth, naturalHeight } = e.currentTarget
                    if (naturalWidth && naturalHeight) {
                      const nextAspect = naturalWidth / naturalHeight
                      setAspect(nextAspect)
                      setDraft((d) => clampAvatarOffsets(d, nextAspect))
                    }
                  }}
                />
                <div aria-hidden className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, transparent calc(33.33% - 1px), rgba(255,255,255,.45) 33.33%, transparent calc(33.33% + 1px)),'
                      + 'linear-gradient(to right, transparent calc(66.66% - 1px), rgba(255,255,255,.45) 66.66%, transparent calc(66.66% + 1px)),'
                      + 'linear-gradient(to bottom, transparent calc(33.33% - 1px), rgba(255,255,255,.45) 33.33%, transparent calc(33.33% + 1px)),'
                      + 'linear-gradient(to bottom, transparent calc(66.66% - 1px), rgba(255,255,255,.45) 66.66%, transparent calc(66.66% + 1px))',
                  }} />
                <div aria-hidden className="absolute inset-1 pointer-events-none border-2 border-dashed"
                  style={{
                    borderColor: 'rgba(255,255,255,.85)',
                    borderRadius: avatarShapeRadius(preview.shape, 312),
                    boxShadow: '0 0 0 1px rgba(15,23,42,.35)',
                  }} />
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <Avatar name={name} photoUrl={null} size={128} style={preview} decorative />
                <p className="text-sm" style={muted}>Initials preview — upload a photo to frame it here.</p>
              </div>
            )}
          </div>
          <div className="grid sm:grid-cols-3 gap-x-5 gap-y-1 mt-3">
            <SliderRow label="Zoom" value={preview.zoom} display={`${Math.round(preview.zoom * 100)}%`}
              min={1} max={3} step={0.01} disabled={!photo}
              onChange={(v) => patch({ zoom: v })} />
            <SliderRow label="Move left / right" value={preview.offsetX}
              display={preview.offsetX === 0 ? 'Centred' : `${Math.round(preview.offsetX)}`}
              min={-Math.max(1, Math.round(maxOffsetX))} max={Math.max(1, Math.round(maxOffsetX))}
              disabled={!photo || maxOffsetX < 1}
              hint={!photo ? undefined : maxOffsetX < 1 ? 'Zoom in to move sideways.' : undefined}
              onChange={(v) => patch({ offsetX: v })} />
            <SliderRow label="Move up / down" value={preview.offsetY}
              display={preview.offsetY === 0 ? 'Centred' : `${Math.round(preview.offsetY)}`}
              min={-Math.max(1, Math.round(maxOffsetY))} max={Math.max(1, Math.round(maxOffsetY))}
              disabled={!photo || maxOffsetY < 1}
              hint={!photo ? undefined : maxOffsetY < 1 ? 'Zoom in to move up or down.' : undefined}
              onChange={(v) => patch({ offsetY: v })} />
          </div>
          <button type="button" className="btn-ghost min-h-11 mt-1" disabled={!photo}
            onClick={() => patch({ zoom: 1, offsetX: 0, offsetY: 0 })}>
            <Move size={15} /> Centre photo
          </button>
        </Section>

        <Section icon={<Palette size={17} />} title="Shape, ring and colours"
          blurb="Shape and ring apply to the photo and the initials fallback. Background and initials colours show when there is no photo.">
          <div className="text-[13px] font-semibold mb-2" style={muted}>Shape</div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Avatar shape">
            {AVATAR_SHAPES.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={preview.shape === id}
                className={`pill min-h-11 inline-flex items-center gap-2 ${preview.shape === id ? 'pill-active' : ''}`}
                onClick={() => patch({ shape: id as AvatarShape })}>
                <span aria-hidden className="inline-block w-5 h-5"
                  style={{
                    borderRadius: avatarShapeRadius(id, 20),
                    background: `linear-gradient(135deg, ${auto.bgColour}, ${auto.bgGradient})`,
                  }} />
                {label}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mt-5">
            <ColourField label="Ring colour" value={draft.ringColour} fallback="#2563eb"
              allowEmpty emptyLabel="No ring"
              onChange={(v) => patch({
                ringColour: v,
                ringWidth: v && preview.ringWidth === 0 ? 3 : preview.ringWidth,
              })} />
            <SliderRow label="Ring thickness" value={preview.ringWidth}
              display={preview.ringWidth === 0 ? 'Off' : `${preview.ringWidth}px`}
              min={0} max={8} step={0.5}
              hint="0 turns the ring off."
              onChange={(v) => patch({
                ringWidth: v,
                ringColour: v > 0 && !draft.ringColour ? '#2563eb' : draft.ringColour,
              })} />
            <ColourField label="Background colour" value={draft.bgColour} fallback={auto.bgColour}
              allowEmpty emptyLabel="Auto from name"
              onChange={(v) => patch({ bgColour: v })} />
            <div>
              <ColourField label="Gradient colour" value={draft.bgGradient} fallback={auto.bgGradient}
                allowEmpty emptyLabel="Solid background"
                onChange={(v) => patch({ bgGradient: v })} />
              <label className="flex items-center gap-2.5 mt-2 min-h-11 cursor-pointer text-sm font-semibold">
                <input type="checkbox" className="w-5 h-5" style={{ accentColor: 'var(--primary)' }}
                  checked={draft.bgGradient !== ''}
                  onChange={(e) => patch({
                    bgGradient: e.target.checked
                      ? (AVATAR_PALETTE.find((p) => p.bgColour === normaliseHexColour(draft.bgColour))?.bgGradient ?? auto.bgGradient)
                      : '',
                  })} />
                Use a gradient background
              </label>
            </div>
            <ColourField label="Initials colour" value={draft.initialsColour} fallback="#ffffff"
              onChange={(v) => patch({ initialsColour: v })} />
            <div className="flex items-end">
              <button type="button" className="btn-ghost min-h-11 w-full sm:w-auto"
                onClick={() => patch({ bgColour: '', bgGradient: '', initialsColour: '#ffffff' })}>
                <RotateCcw size={15} /> Auto colours from name
              </button>
            </div>
          </div>

          <div className="text-[13px] font-semibold mt-5 mb-2" style={muted}>Colour pairs</div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Background colour pairs">
            {AVATAR_PALETTE.map((pair) => {
              const selected = preview.bgColour === pair.bgColour && preview.bgGradient === pair.bgGradient
              return (
                <button key={pair.label} type="button" title={pair.label}
                  aria-label={`${pair.label} background`} aria-pressed={selected}
                  className="w-11 h-11 rounded-full border-2"
                  style={{
                    background: `linear-gradient(135deg, ${pair.bgColour}, ${pair.bgGradient})`,
                    borderColor: selected ? 'var(--primary)' : 'var(--border)',
                  }}
                  onClick={() => patch({
                    bgColour: pair.bgColour, bgGradient: pair.bgGradient, initialsColour: '#ffffff',
                  })} />
              )
            })}
          </div>
        </Section>

        <Section icon={<Sparkles size={17} />} title="Filter"
          blurb={photo
            ? 'Pick a look, then fine-tune it. The filter is saved with the style, so the original photo is never altered.'
            : 'Filters apply to the photo. Add a photo above to see them.'}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter presets">
            {AVATAR_FILTER_PRESETS.map((preset) => (
              <button key={preset.id} type="button" aria-pressed={preview.filter === preset.id}
                className="rounded-2xl border p-2 flex flex-col items-center gap-1.5 min-w-[72px] min-h-11"
                style={{
                  borderColor: preview.filter === preset.id ? 'var(--primary)' : 'var(--border)',
                  borderWidth: preview.filter === preset.id ? 2 : 1,
                  background: 'var(--surface)',
                }}
                onClick={() => patch({
                  filter: preset.id as AvatarFilterId,
                  brightness: preset.brightness,
                  contrast: preset.contrast,
                  saturation: preset.saturation,
                })}>
                <Avatar name={name} photoUrl={photo} size={44} decorative
                  style={{ ...preview, filter: preset.id, brightness: preset.brightness, contrast: preset.contrast, saturation: preset.saturation }} />
                <span className="text-[12px] font-bold">{preset.label}</span>
              </button>
            ))}
          </div>
          {filterAdjusted && (
            <p className="text-[13px] mt-2" style={muted}>
              {avatarFilterPreset(preview.filter).label} filter, adjusted with the sliders below.
            </p>
          )}
          <div className="grid sm:grid-cols-3 gap-x-5 gap-y-1 mt-3">
            <SliderRow label="Brightness" value={preview.brightness} display={`${Math.round(preview.brightness)}%`}
              min={40} max={160} onChange={(v) => patch({ brightness: v })} />
            <SliderRow label="Contrast" value={preview.contrast} display={`${Math.round(preview.contrast)}%`}
              min={40} max={160} onChange={(v) => patch({ contrast: v })} />
            <SliderRow label="Colour intensity" value={preview.saturation} display={`${Math.round(preview.saturation)}%`}
              min={0} max={200} disabled={preview.filter === 'mono'}
              hint={preview.filter === 'mono' ? 'Not used with the Mono filter.' : undefined}
              onChange={(v) => patch({ saturation: v })} />
          </div>
          <button type="button" className="btn-ghost min-h-11 mt-1"
            disabled={preview.filter === 'none' && !filterAdjusted}
            onClick={() => patch({ filter: 'none', brightness: 100, contrast: 100, saturation: 100 })}>
            <RotateCcw size={15} /> Reset filter
          </button>
        </Section>

        <Section icon={<ZoomIn size={17} />} title="Preview at real sizes"
          blurb="How it will look around ForgeSync, from a profile header down to a small list row.">
          <div className="flex flex-wrap items-end gap-6">
            {([
              [96, 'Profile'], [64, 'Card'], [40, 'Header / list'], [28, 'Small'],
            ] as const).map(([size, label]) => (
              <figure key={size} className="flex flex-col items-center gap-1.5 m-0">
                <Avatar name={name} photoUrl={photo} size={size} style={preview} decorative />
                <figcaption className="text-[12px] font-semibold" style={muted}>{label} · {size}px</figcaption>
              </figure>
            ))}
            <div className="flex items-center gap-2.5 min-w-[180px]">
              <Avatar name={name} photoUrl={photo} size={40} style={preview} decorative />
              <span className="min-w-0">
                <span className="block font-bold truncate">{name}</span>
                <span className="block text-[13px]" style={muted}>Beside the name, as in team lists</span>
              </span>
            </div>
          </div>
        </Section>

        {error && <p className="text-sm font-semibold text-red-600" role="alert">{error}</p>}
        {notice && !error && (
          <p className="text-sm font-semibold flex items-center gap-1.5" role="status">
            <Check size={15} color="#16a34a" /> {notice}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pb-1">
          <button type="button" className="btn-primary min-h-11" disabled={busy} onClick={() => void save()}>
            <Check size={16} /> {saving ? 'Saving…' : `Save ${subjectLabel.toLowerCase()} picture`}
          </button>
          {onCancel && (
            <button type="button" className="btn-ghost min-h-11" onClick={onCancel}>
              <X size={15} /> Cancel
            </button>
          )}
          <button type="button" className="btn-ghost min-h-11"
            onClick={() => { setDraft(defaultAvatarStyle()); setError(''); setNotice('Style reset to defaults — Save to keep it. The photo itself is unchanged.') }}>
            <RotateCcw size={15} /> Reset all styling
          </button>
          {dirty && !saving && (
            <span className="text-[13px] font-semibold" style={muted}>Unsaved changes</span>
          )}
        </div>
      </fieldset>
    </div>
  )
}

export default AvatarEditor
