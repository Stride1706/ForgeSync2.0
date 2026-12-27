// ForgeSync logo — the one place the product logo is rendered.
//
// ════════════════════════════════════════════════════════════════════
//  LOGO SLOT: the deployed default ForgeSync logo loads from Michael's
//  Base44 storage URL (FORGESYNC_LOGO_URL below) because the GitHub
//  snapshot push rejects binary PNGs. The master copy stays in the repo
//  at `public/forgesync-logo.png` for VS Code/local use. If the remote
//  asset ever moves, onError falls back small -> original -> `/icon.svg`
//  (flame), then to an initials tile — the shell never shows a broken
//  image. Display uses the 128px Supabase render transform
//  (FORGESYNC_LOGO_SMALL_URL, ~10 KB vs ~443 KB original); only
//  hero-sized tiles (>80px) load the original. An
//  organisation's own logo always overrides the default wherever one
//  is set (orgLogoUrl / orgLogoUrlDark).
// ════════════════════════════════════════════════════════════════════
import { useState } from 'react'

/** LOGO SLOT — default product logo, Michael's Base44 asset (see banner). */
export const FORGESYNC_LOGO_URL =
  'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/698d38df04fe7972e8dde764/e16e90c46_Designer.png'
/** 128px render transform of the same asset (~10 KB vs ~443 KB) —
 *  the default for every normal-sized display. */
export const FORGESYNC_LOGO_SMALL_URL =
  'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/render/image/public/base44-prod/public/698d38df04fe7972e8dde764/e16e90c46_Designer.png?width=128&height=128&resize=contain'
/** Fallback if the remote logo cannot load. */
export const LOGO_FALLBACK_SRC = '/icon.svg'
export const DEFAULT_LOGO_SRC = FORGESYNC_LOGO_SMALL_URL
/** Pick by display size: hero tiles (>80px) get the original. */
export const logoSrcForSize = (size: number) =>
  size > 80 ? FORGESYNC_LOGO_URL : FORGESYNC_LOGO_SMALL_URL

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
  const orgSrc = (dark && orgLogoUrlDark) || orgLogoUrl || ''
  const src = orgSrc || logoSrcForSize(size)
  const isOrgLogo = !!orgSrc
  // Fallback chain: small -> original -> /icon.svg -> initials tile.
  const [failed, setFailed] = useState<string[]>([])
  const chain = isOrgLogo ? [src, LOGO_FALLBACK_SRC]
    : [src, FORGESYNC_LOGO_URL, LOGO_FALLBACK_SRC].filter((s, i, a) => a.indexOf(s) === i)
  const displaySrc = chain.find((s) => !failed.includes(s)) ?? LOGO_FALLBACK_SRC
  const label = isOrgLogo && orgName ? `${orgName} logo` : 'ForgeSync logo'

  const tile = failed.includes(LOGO_FALLBACK_SRC) ? (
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
      onError={() => setFailed((f) => [...f, displaySrc])} />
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
  const [failed, setFailed] = useState<string[]>([])
  const src = [FORGESYNC_LOGO_SMALL_URL, FORGESYNC_LOGO_URL, LOGO_FALLBACK_SRC]
    .find((s) => !failed.includes(s)) ?? LOGO_FALLBACK_SRC
  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className ?? ''}`}
      aria-label="Powered by ForgeSync" title="Powered by ForgeSync">
      <img src={src} alt="" aria-hidden width={compact ? 16 : 18} height={compact ? 16 : 18}
        onError={() => setFailed((f) => [...f, src])}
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
