// ForgeSync Avatar — the one consistent profile-picture renderer for the
// signed-in user, support workers and participants.
//
// Give it a name, an optional photo and the person's saved AvatarStyle
// (see lib/avatar.ts for the storage contract). With a photo it applies the
// saved framing (zoom/offset), filter, shape and ring; without one — or if
// the photo fails to load — it shows initials on the chosen/auto background.
//
// This is the styled successor to the plain Avatar in widgets.tsx; callers
// can migrate by swapping the import and passing `style` when they have one.
// `shape` is still accepted as a shorthand for callers that only set that.
import { useEffect, useState, type CSSProperties } from 'react'
import {
  avatarBackground, avatarImageStyle, avatarRingWidth, avatarShapeRadius,
  initialsForName, parseAvatarStyle,
  type AvatarShape, type AvatarStyleInput,
} from '../lib/avatar'

export interface AvatarProps {
  /** Person's display name — used for initials, alt text and auto colour. */
  name: string
  /** Photo URL or data URL. Empty/null shows initials. */
  photoUrl?: string | null
  /** Width and height in px. Default 40. */
  size?: number
  /**
   * Saved customisation (full/partial style or its JSON string). Raw values
   * from storage are validated, so it is safe to pass them straight through.
   */
  style?: AvatarStyleInput
  /** Shorthand shape override for callers migrating from widgets Avatar. */
  shape?: AvatarShape
  className?: string
  /**
   * Set when the person's name is already written beside the avatar, so
   * screen readers do not announce it twice.
   */
  decorative?: boolean
}

export function Avatar({ name, photoUrl, size = 40, style, shape, className, decorative }: AvatarProps) {
  const resolved = parseAvatarStyle(style)
  if (shape) resolved.shape = shape
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [photoUrl])

  const radius = avatarShapeRadius(resolved.shape, size)
  const ring = avatarRingWidth(resolved, size)
  const wrapperStyle: CSSProperties = {
    width: size,
    height: size,
    borderRadius: radius,
    boxSizing: 'border-box',
    border: ring > 0 ? `${ring}px solid ${resolved.ringColour}` : undefined,
    background: avatarBackground(resolved, name),
    boxShadow: '0 4px 12px rgba(15,42,90,.18)',
  }
  const label = decorative ? undefined : name
  const showPhoto = Boolean(photoUrl) && !failed

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={label}
      aria-hidden={decorative || undefined}
      title={decorative ? undefined : name}
      className={`relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden ${className ?? ''}`}
      style={wrapperStyle}
    >
      {showPhoto ? (
        <img
          src={photoUrl as string}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
          style={avatarImageStyle(resolved)}
        />
      ) : (
        <span
          aria-hidden
          className="font-extrabold leading-none"
          style={{
            color: resolved.initialsColour,
            fontSize: Math.max(9, Math.round(size * 0.36)),
            letterSpacing: '0.02em',
          }}
        >
          {initialsForName(name)}
        </span>
      )}
    </span>
  )
}

export default Avatar
