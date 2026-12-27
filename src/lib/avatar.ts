// ForgeSync avatar (profile picture) style model + image processing.
//
// One shared model for every person's picture — signed-in user, support
// worker and participant — so a photo looks the same in the header, team
// lists, participant cards and anywhere else Avatar.tsx is used.
//
// Storage contract (important for whoever wires this up):
//   - `photoUrl` / the editor's saved data URL is the *source* picture,
//     resized to at most 512px on its longest side and re-encoded in the
//     browser (which also strips EXIF/location metadata). It is NOT
//     pre-cropped and the filter is NOT baked in.
//   - `AvatarStyle` carries the framing (zoom/offset), shape, ring,
//     background/initials colours and filter. Avatar.tsx applies all of it
//     at render time, so re-opening the editor with the saved photo + style
//     restores the exact framing and nothing is double-cropped.
//   - Store the style beside the photo (e.g. a jsonb column or a
//     preferences key). `serialiseAvatarStyle` gives a JSON string for text
//     storage; `parseAvatarStyle` accepts that string, a plain object from
//     jsonb, a partial object, or null/undefined/garbage (defaults win).
//
// This file deliberately does not import App.tsx or appearance.tsx; the
// upload validation mirrors `processImage` in components/appearance.tsx
// (PNG/JPEG/WebP/GIF/SVG, 10 MB, script-bearing SVG rejected, EXIF
// orientation honoured, canvas resize/compress).

export type AvatarShape = 'circle' | 'rounded' | 'square'
export type AvatarFilterId = 'none' | 'vivid' | 'warm' | 'cool' | 'mono' | 'bright'

export interface AvatarStyle {
  /** Outline shape of the picture. */
  shape: AvatarShape
  /** Ring (border) colour as #rrggbb, or '' for no ring colour chosen. */
  ringColour: string
  /** Ring thickness in px at a 64px avatar; scaled with size. 0 = no ring. */
  ringWidth: number
  /** Initials-fallback background colour #rrggbb, or '' = auto from name. */
  bgColour: string
  /** Second gradient stop #rrggbb, or '' = solid bgColour (or auto pair). */
  bgGradient: string
  /** Initials text colour #rrggbb. */
  initialsColour: string
  /** Filter preset id; brightness/contrast/saturation below are the live values. */
  filter: AvatarFilterId
  /** Percent, 100 = unchanged. */
  brightness: number
  /** Percent, 100 = unchanged. */
  contrast: number
  /** Percent, 100 = unchanged, 0 = greyscale. */
  saturation: number
  /** 1 = photo fills the square (cover), up to 3 = zoomed right in. */
  zoom: number
  /**
   * Horizontal framing, -50..50. 0 = centred; positive shifts the photo to
   * the right (showing more of its left side), matching drag direction.
   */
  offsetX: number
  /** Vertical framing, -50..50. Positive shifts the photo down. */
  offsetY: number
}

/** Anything a caller might hand us: full/partial style, JSON string, or nothing. */
export type AvatarStyleInput = Partial<AvatarStyle> | string | null | undefined

export const AVATAR_SHAPES: { id: AvatarShape; label: string }[] = [
  { id: 'circle', label: 'Circle' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'square', label: 'Square' },
]

export interface AvatarFilterPreset {
  id: AvatarFilterId
  label: string
  brightness: number
  contrast: number
  saturation: number
  /** Extra CSS filter functions the sliders cannot express (sepia etc.). */
  extra: string
}

export const AVATAR_FILTER_PRESETS: AvatarFilterPreset[] = [
  { id: 'none', label: 'None', brightness: 100, contrast: 100, saturation: 100, extra: '' },
  { id: 'vivid', label: 'Vivid', brightness: 105, contrast: 110, saturation: 145, extra: '' },
  { id: 'warm', label: 'Warm', brightness: 106, contrast: 104, saturation: 118, extra: 'sepia(0.28)' },
  { id: 'cool', label: 'Cool', brightness: 102, contrast: 106, saturation: 88, extra: 'hue-rotate(-10deg)' },
  { id: 'mono', label: 'Mono', brightness: 102, contrast: 108, saturation: 100, extra: 'grayscale(1)' },
  { id: 'bright', label: 'Bright', brightness: 118, contrast: 94, saturation: 108, extra: '' },
]

export const avatarFilterPreset = (id: AvatarFilterId): AvatarFilterPreset =>
  AVATAR_FILTER_PRESETS.find((p) => p.id === id) ?? AVATAR_FILTER_PRESETS[0]

export const DEFAULT_AVATAR_STYLE: AvatarStyle = {
  shape: 'circle',
  ringColour: '',
  ringWidth: 0,
  bgColour: '',
  bgGradient: '',
  initialsColour: '#ffffff',
  filter: 'none',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
}

export const defaultAvatarStyle = (): AvatarStyle => ({ ...DEFAULT_AVATAR_STYLE })

// ── Colours ─────────────────────────────────────────────────────────────────

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
export const isAvatarHexColour = (v: unknown): v is string =>
  typeof v === 'string' && HEX.test(v.trim())

/** Normalise #rgb / #RRGGBB to lowercase #rrggbb; '' when not a hex colour. */
export function normaliseHexColour(v: unknown): string {
  if (!isAvatarHexColour(v)) return ''
  const hex = (v as string).trim().toLowerCase()
  return hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex
}

/** Background pairs for the initials fallback (same family as widgets Avatar). */
export const AVATAR_PALETTE: { bgColour: string; bgGradient: string; label: string }[] = [
  { bgColour: '#2563eb', bgGradient: '#06b6d4', label: 'Blue' },
  { bgColour: '#0891b2', bgGradient: '#22d3ee', label: 'Cyan' },
  { bgColour: '#16a34a', bgGradient: '#34d399', label: 'Green' },
  { bgColour: '#f59e0b', bgGradient: '#f97316', label: 'Amber' },
  { bgColour: '#dc2626', bgGradient: '#f97316', label: 'Red' },
  { bgColour: '#7c3aed', bgGradient: '#2563eb', label: 'Purple' },
  { bgColour: '#db2777', bgGradient: '#f472b6', label: 'Pink' },
  { bgColour: '#0f766e', bgGradient: '#2dd4bf', label: 'Teal' },
  { bgColour: '#475569', bgGradient: '#94a3b8', label: 'Slate' },
  { bgColour: '#b45309', bgGradient: '#f59e0b', label: 'Bronze' },
]

/** Stable colour pair for a name, so the same person is always the same colour. */
export function colourFromName(name: string): { bgColour: string; bgGradient: string; initialsColour: string } {
  const key = (name || '').trim().toLowerCase()
  let hash = 0
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  const pair = AVATAR_PALETTE[key ? hash % AVATAR_PALETTE.length : 0]
  return { bgColour: pair.bgColour, bgGradient: pair.bgGradient, initialsColour: '#ffffff' }
}

/**
 * Initials for the fallback: first + last name initial ("Mary Jane Watson"
 * → "MW"), first two letters of a single name ("Madonna" → "MA"), and "FS"
 * when there is no usable name (matching the existing app fallback).
 */
export function initialsForName(name: string): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'FS'
  const first = [...words[0]][0] ?? ''
  if (words.length === 1) {
    const second = [...words[0]][1] ?? ''
    return (first + second).toUpperCase() || 'FS'
  }
  const last = [...words[words.length - 1]][0] ?? ''
  return (first + last).toUpperCase() || 'FS'
}

// ── Parse / serialise ───────────────────────────────────────────────────────

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(n) ? clamp(n, min, max) : fallback
}

/**
 * Parse a stored avatar style from unknown input (jsonb object, JSON string,
 * partial object, null). Every field is validated and clamped; anything
 * unrecognised falls back to the default, so old or hand-edited records can
 * never break rendering. `bgGradient: true` (older boolean shape) means
 * "use the auto gradient partner for the chosen/auto background".
 */
export function parseAvatarStyle(input: unknown): AvatarStyle {
  let raw: Record<string, unknown> = {}
  if (typeof input === 'string') {
    try {
      const parsed: unknown = JSON.parse(input)
      if (parsed && typeof parsed === 'object') raw = parsed as Record<string, unknown>
    } catch { /* not JSON — defaults */ }
  } else if (input && typeof input === 'object') {
    raw = input as Record<string, unknown>
  }
  const d = DEFAULT_AVATAR_STYLE
  const shape = AVATAR_SHAPES.some((s) => s.id === raw.shape) ? (raw.shape as AvatarShape) : d.shape
  const filter = AVATAR_FILTER_PRESETS.some((p) => p.id === raw.filter)
    ? (raw.filter as AvatarFilterId) : d.filter
  const bgColour = normaliseHexColour(raw.bgColour)
  let bgGradient = normaliseHexColour(raw.bgGradient)
  if (raw.bgGradient === true && !bgGradient) {
    // Boolean true from an older shape: pair the chosen bg with the palette
    // partner of the same hue family, or leave '' for the auto pair.
    const pair = AVATAR_PALETTE.find((p) => p.bgColour === bgColour)
    bgGradient = pair ? pair.bgGradient : ''
  }
  return {
    shape,
    ringColour: normaliseHexColour(raw.ringColour),
    ringWidth: num(raw.ringWidth, d.ringWidth, 0, 8),
    bgColour,
    bgGradient,
    initialsColour: normaliseHexColour(raw.initialsColour) || d.initialsColour,
    filter,
    brightness: num(raw.brightness, d.brightness, 40, 160),
    contrast: num(raw.contrast, d.contrast, 40, 160),
    saturation: num(raw.saturation, d.saturation, 0, 200),
    zoom: num(raw.zoom, d.zoom, 1, 3),
    offsetX: num(raw.offsetX, d.offsetX, -50, 50),
    offsetY: num(raw.offsetY, d.offsetY, -50, 50),
  }
}

/** Serialise for text storage. Includes a version marker for future changes. */
export function serialiseAvatarStyle(style: AvatarStyleInput): string {
  return JSON.stringify({ v: 1, ...parseAvatarStyle(style) })
}

/** True when the style is exactly the defaults (nothing worth storing). */
export const isDefaultAvatarStyle = (style: AvatarStyleInput): boolean =>
  serialiseAvatarStyle(style) === serialiseAvatarStyle(DEFAULT_AVATAR_STYLE)

// ── Rendering helpers (shared by Avatar.tsx and the editor preview) ─────────

/** Corner radius in px for a shape at a given avatar size. */
export function avatarShapeRadius(shape: AvatarShape, size: number): number {
  if (shape === 'circle') return 999
  if (shape === 'square') return Math.max(2, Math.round(size * 0.08))
  return Math.round(size * 0.28)
}

/** Effective ring thickness at a given size (ringWidth is quoted at 64px). */
export function avatarRingWidth(style: AvatarStyle, size: number): number {
  if (!style.ringColour || style.ringWidth <= 0) return 0
  return Math.max(1, Math.round((style.ringWidth * size) / 64))
}

/** CSS background for the initials fallback (gradient, solid, or auto pair). */
export function avatarBackground(style: AvatarStyle, name: string): string {
  const auto = colourFromName(name)
  const from = style.bgColour || auto.bgColour
  const to = style.bgGradient || (style.bgColour ? '' : auto.bgGradient)
  return to ? `linear-gradient(135deg, ${from}, ${to})` : from
}

/** CSS `filter` value for a style, or 'none' when nothing is adjusted. */
export function avatarFilterCss(style: AvatarStyle): string {
  const parts: string[] = []
  if (style.brightness !== 100) parts.push(`brightness(${(style.brightness / 100).toFixed(3)})`)
  if (style.contrast !== 100) parts.push(`contrast(${(style.contrast / 100).toFixed(3)})`)
  if (style.saturation !== 100) parts.push(`saturate(${(style.saturation / 100).toFixed(3)})`)
  const extra = avatarFilterPreset(style.filter).extra
  if (extra) parts.push(extra)
  return parts.length ? parts.join(' ') : 'none'
}

/**
 * CSS framing for the photo inside its square box. object-position moves the
 * cover-crop window (never leaving a gap, whatever the photo's aspect), and
 * the scale zooms about that same point so the visible centre stays put.
 */
export function avatarImageStyle(style: AvatarStyle): {
  objectPosition: string; transform: string; transformOrigin: string; filter: string
} {
  const posX = 50 - style.offsetX
  const posY = 50 - style.offsetY
  return {
    objectPosition: `${posX}% ${posY}%`,
    transform: style.zoom > 1 ? `scale(${style.zoom})` : 'none',
    transformOrigin: `${posX}% ${posY}%`,
    filter: avatarFilterCss(style),
  }
}

/**
 * Clamp offsets so the photo always covers the square, given its aspect
 * ratio (width / height). At zoom 1 a square photo cannot move at all; a
 * wide photo can slide sideways within its overflow, and zooming frees up
 * movement on both axes. The editor uses this; Avatar.tsx trusts the stored
 * values (already clamped here) so previews match exactly.
 */
export function clampAvatarOffsets(style: AvatarStyle, aspect: number): AvatarStyle {
  if (!Number.isFinite(aspect) || aspect <= 0) return style
  const ratioX = style.zoom * Math.max(1, aspect)
  const ratioY = style.zoom * Math.max(1, 1 / aspect)
  const maxX = Math.min(50, ((ratioX - 1) / 2) * 100)
  const maxY = Math.min(50, ((ratioY - 1) / 2) * 100)
  return {
    ...style,
    offsetX: clamp(style.offsetX, -maxX, maxX),
    offsetY: clamp(style.offsetY, -maxY, maxY),
  }
}

// ── Upload validation + processing (mirrors appearance.tsx processImage) ────

export const AVATAR_MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const AVATAR_MAX_DIMENSION = 512
export const AVATAR_ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']
export const AVATAR_ACCEPT_ATTRIBUTE = AVATAR_ACCEPTED_TYPES.join(',')

export interface ProcessedAvatarImage {
  dataUrl: string
  blob: Blob
  width: number
  height: number
  format: 'jpeg' | 'png'
  /** Original file name, for display. */
  sourceName: string
  /** True when the source was an animated GIF (only the first frame is kept). */
  wasGif: boolean
}

/**
 * Validate an uploaded picture file. Throws an Error with a plain-English
 * message suitable for showing to the user as-is. Same rules as the logo
 * upload: PNG/JPEG/WebP/GIF/SVG only, max 10 MB, and an SVG containing
 * script, event handlers, javascript: links or foreignObject is rejected
 * outright (clean SVG is rasterised, never stored as markup).
 */
export async function validateAvatarFile(file: File): Promise<void> {
  if (!AVATAR_ACCEPTED_TYPES.includes(file.type)) {
    throw new Error(`"${file.name}" is not a supported picture. Use a PNG, JPEG, WebP, GIF or SVG image.`)
  }
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty. Choose a different picture.`)
  }
  if (file.size > AVATAR_MAX_UPLOAD_BYTES) {
    throw new Error(
      `"${file.name}" is ${(file.size / 1048576).toFixed(1)} MB — the limit is 10 MB. ` +
      'It is compressed after upload, but the original must be under 10 MB.',
    )
  }
  if (file.type === 'image/svg+xml') {
    const text = await file.text()
    if (/<\s*script|on\w+\s*=|javascript:|<\s*foreignObject/i.test(text)) {
      throw new Error('That SVG contains script or event handlers and was rejected for safety. Export it as a PNG instead.')
    }
  }
}

/**
 * Validate, decode (honouring EXIF orientation), resize to at most 512px on
 * the longest side and re-encode. Re-encoding strips EXIF/location metadata.
 * Format 'auto' keeps PNG for PNG/SVG sources (transparency) and uses JPEG
 * for photos; a PNG that comes out very large falls back to JPEG unless the
 * picture actually uses transparency. Framing/filter are NOT baked in —
 * they live in AvatarStyle (see the storage contract at the top).
 */
export async function processAvatarImage(
  file: File,
  opts: { format?: 'auto' | 'jpeg' | 'png'; quality?: number; maxDim?: number } = {},
): Promise<ProcessedAvatarImage> {
  await validateAvatarFile(file)
  const maxDim = opts.maxDim ?? AVATAR_MAX_DIMENSION
  const url = URL.createObjectURL(file)
  let bitmap: ImageBitmap | null = null
  try {
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    } catch { bitmap = null }
    const img = bitmap ?? await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('That picture could not be read — it may be corrupt. Try a different one.'))
      el.src = url
    })
    const srcW = bitmap ? bitmap.width : (img as HTMLImageElement).naturalWidth
    const srcH = bitmap ? bitmap.height : (img as HTMLImageElement).naturalHeight
    if (!srcW || !srcH) throw new Error('That picture has no readable size. Try a different one.')
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH))
    const width = Math.max(1, Math.round(srcW * scale))
    const height = Math.max(1, Math.round(srcH * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Picture processing is not available in this browser.')

    const wantsPng = opts.format === 'png'
      || (opts.format !== 'jpeg' && (file.type === 'image/png' || file.type === 'image/svg+xml'))
    if (!wantsPng) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, height) }
    ctx.drawImage(img as CanvasImageSource, 0, 0, width, height)

    const encode = (format: 'jpeg' | 'png', quality: number) => new Promise<{ dataUrl: string; blob: Blob }>(
      (resolve, reject) => {
        const mime = format === 'png' ? 'image/png' : 'image/jpeg'
        canvas.toBlob(
          (b) => (b
            ? resolve({ dataUrl: canvas.toDataURL(mime, quality), blob: b })
            : reject(new Error('Picture compression failed. Try a different picture.'))),
          mime, quality,
        )
      },
    )

    let format: 'jpeg' | 'png' = wantsPng ? 'png' : 'jpeg'
    let quality = opts.quality ?? 0.85
    let out = await encode(format, quality)
    // Keep the stored data URL modest (it may live in a database row):
    // step JPEG quality down, and swap an oversized opaque PNG to JPEG.
    const MAX_BYTES = 350 * 1024
    if (format === 'png' && out.blob.size > MAX_BYTES && !canvasHasTransparency(ctx, width, height)) {
      // Re-draw on white so transparent edges do not turn black in JPEG.
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'source-over'
      format = 'jpeg'
      out = await encode(format, quality)
    }
    while (format === 'jpeg' && out.blob.size > MAX_BYTES && quality > 0.45) {
      quality = Math.max(0.45, quality - 0.12)
      out = await encode(format, quality)
    }
    return {
      dataUrl: out.dataUrl, blob: out.blob, width, height, format,
      sourceName: file.name, wasGif: file.type === 'image/gif',
    }
  } finally {
    bitmap?.close()
    URL.revokeObjectURL(url)
  }
}

/** Sample the canvas alpha channel (coarse grid) to detect real transparency. */
function canvasHasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const step = Math.max(1, Math.floor(Math.min(width, height) / 32))
    const data = ctx.getImageData(0, 0, width, height).data
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        if (data[(y * width + x) * 4 + 3] < 250) return true
      }
    }
  } catch { /* tainted or unreadable — assume opaque */ }
  return false
}
