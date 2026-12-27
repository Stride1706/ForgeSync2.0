// ForgeSync logo — the one place the product logo is rendered.
//
// ════════════════════════════════════════════════════════════════════
//  LOGO SLOT: the deployed default ForgeSync logo loads from Michael's
//  Base44 storage URL (FORGESYNC_LOGO_URL below) because the GitHub
//  snapshot push rejects binary PNGs. The master copy stays in the repo
//  at `public/forgesync-logo.png` for VS Code/local use. If the remote
//  asset ever moves, onError falls back to `/icon.svg` (flame), then to
//  an initials tile — the shell never shows a broken image. An
//  organisation's own logo always overrides the default wherever one
//  is set (orgLogoUrl / orgLogoUrlDark).
// ════════════════════════════════════════════════════════════════════
import { useState } from 'react'

/** LOGO SLOT — default product logo, Michael's Base44 asset (see banner). */
export const FORGESYNC_LOGO_URL =
  'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/698d38df04fe7972e8dde764/e16e90c46_Designer.png'
/** Fallback if the remote logo cannot load. */
export const LOGO_FALLBACK_SRC = '/icon.svg'
export const DEFAULT_LOGO_SRC = FORGESYNC_LOGO_URL

const initialsOf = (n: string) =>
  n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'FS'

export interface ForgeSyncLogoProps {
  /** Logo tile size in px. Default 40. */
  size?: number
  /** Organisation logo — overrides the default ForgeSync logo. */
  orgLogoUrl?: string
  /** Organisation logo variant for dark surfaces (used when dark). */
  orgLogoUrlDark?: string
  /** Organisation name, for alt text and the initials fallback. */
  orgName?: string
  /** Wordmark text shown beside the logo. Omit/'' = logo only. */
  wordmark?: string
  /** Wordmark colour; ''/omitted inherits (white on dark surfaces). */
  wordmarkColour?: string
  /** Wordmark font-family stack; omitted inherits. */
  wordmarkFont?: string
  /** True when sitting on a dark surface (sidebar/header/dark mode):
   *  picks the dark logo variant and a white wordmark by default. */
  dark?: boolean
  className?: string
}

/** Product/organisation logo with optional wordmark. Falls back to an
 *  initials tile if the image cannot load, so the shell never shows a
 *  broken-image icon. */
export function ForgeSyncLogo({
  size = 40, orgLogoUrl, orgLogoUrlDark, orgName, wordmark,
  wordmarkColour, wordmarkFont, dark = false, className,
}: ForgeSyncLogoProps) {
  const src = (dark && orgLogoUrlDark) || orgLogoUrl || DEFAULT_LOGO_SRC
  const isOrgLogo = src !== DEFAULT_LOGO_SRC
  const [failedSrc, setFailedSrc] = useState('')
  const displaySrc = failedSrc === src ? LOGO_FALLBACK_SRC : src
  const label = isOrgLogo && orgName ? `${orgName} logo` : 'ForgeSync logo'

  const tile = failedSrc === LOGO_FALLBACK_SRC ? (
    <span
      className="inline-flex items-center justify-center shrink-0 text-white font-extrabold"
      style={{
        width: size, height: size, borderRadius: Math.round(size * 0.32),
        background: 'linear-gradient(135deg,#1d4ed8,#06b6d4)',
        fontSize: Math.max(11, size * 0.34),
      }}
      role="img" aria-label={label}>
      {initialsOf(orgName || 'ForgeSync')}
    </span>
  ) : (
    <img
      // LOGO SLOT: org logo when set, otherwise DEFAULT_LOGO_SRC above.
      src={displaySrc} alt={label} width={size} height={size} draggable={false}
      className="rounded-2xl shrink-0 object-contain bg-white"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.32) }}
      onError={() => setFailedSrc(displaySrc)} />
  )

  if (!wordmark) return <span className={className}>{tile}</span>
  return (
    <span className={`inline-flex items-center gap-2.5 min-w-0 ${className ?? ''}`}>
      {tile}
      <span
        className="font-extrabold truncate"
        style={{
          fontSize: Math.max(14, size * 0.42),
          lineHeight: 1.15,
          color: wordmarkColour || (dark ? '#ffffff' : 'inherit'),
          fontFamily: wordmarkFont || undefined,
        }}>
        {wordmark}
      </span>
    </span>
  )
}

/** Quiet product attribution: organisation branding leads, ForgeSync supports. */
export function PoweredByForgeSync({ dark = false, compact = false, className }: {
  dark?: boolean; compact?: boolean; className?: string
}) {
  const [src, setSrc] = useState(FORGESYNC_LOGO_URL)
  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className ?? ''}`}
      aria-label="Powered by ForgeSync" title="Powered by ForgeSync">
      <img src={src} alt="" aria-hidden width={compact ? 16 : 18} height={compact ? 16 : 18}
        onError={() => { if (src !== LOGO_FALLBACK_SRC) setSrc(LOGO_FALLBACK_SRC) }}
        className="rounded-[5px] shrink-0 object-cover bg-white"
        style={{ width: compact ? 16 : 18, height: compact ? 16 : 18 }} />
      <span className="truncate" style={{ fontSize: compact ? 10.5 : 11.5, lineHeight: 1.1,
        fontWeight: 700, letterSpacing: '.04em', opacity: dark ? .82 : .72 }}>
        Powered by <span style={{ fontWeight: 900 }}>ForgeSync</span>
      </span>
    </span>
  )
}

export default ForgeSyncLogo
