// Platform owner recognition (frontend mirror of migration 0014).
//
// The platform owner controls ForgeSync itself: creating organisations
// directly and approving organisation requests. That is separate from an
// organisation role — Michael is Org Admin of BroCare, not 'developer', so
// role-only checks locked him out of creating organisations.
//
// Configure extra owners with VITE_PLATFORM_OWNER_EMAILS (comma-separated).
// NOTE: this list only drives the UI. The database enforces the same rule in
// public.is_platform_owner() (migration 0014) — keep the two in sync.
const DEFAULT_PLATFORM_OWNER_EMAILS = ['aylett1706@gmail.com']

export const PLATFORM_OWNER_EMAILS: string[] = Array.from(new Set([
  ...DEFAULT_PLATFORM_OWNER_EMAILS,
  ...((import.meta.env.VITE_PLATFORM_OWNER_EMAILS as string | undefined) ?? '')
    .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
]))

export function isPlatformOwnerEmail(email?: string | null): boolean {
  return !!email && PLATFORM_OWNER_EMAILS.includes(email.trim().toLowerCase())
}
