// ForgeSync integration framework — OAuth-ready, fail-closed (28 Dec 2026).
// Pure logic only: no network calls, no credentials, no token storage.
// A connection is NEVER "connected" from the browser: only a future
// server-side OAuth callback (token into a server vault, token_ref row
// update via service role) may set status='connected'. Until then the
// honest states are not_connected / oauth_requested / CSV export only.

export type IntegrationProvider = 'xero' | 'myob' | 'employment_hero' | 'keypay' | 'ndia_proda'
export type ConnectionStatus = 'not_connected' | 'oauth_requested' | 'connected' | 'error' | 'disabled'

export interface ProviderSpec {
  id: IntegrationProvider
  label: string
  authEndpoint: string | null // null = no public OAuth (PRODA needs NDIA approval)
  scopes: string[]
  entities: string[]
  setupNote: string
}

export const PROVIDERS: ProviderSpec[] = [
  { id: 'xero', label: 'Xero', authEndpoint: 'https://login.xero.com/identity/connect/authorize',
    scopes: ['openid', 'profile', 'email', 'accounting.transactions', 'accounting.contacts', 'offline_access'],
    entities: ['invoices', 'contacts', 'timesheets'],
    setupNote: 'Needs a Xero developer app (client ID/secret in Cloudflare secrets) and organisation admin approval in Xero.' },
  { id: 'myob', label: 'MYOB', authEndpoint: 'https://secure.myob.com/oauth2/account/authorize',
    scopes: ['CompanyFile'],
    entities: ['invoices', 'contacts', 'timesheets'],
    setupNote: 'Needs a MYOB developer app (client ID/secret in Cloudflare secrets) and company-file approval.' },
  { id: 'employment_hero', label: 'Employment Hero', authEndpoint: 'https://oauth.employmenthero.com/oauth2/authorize',
    scopes: ['timesheets', 'employees'],
    entities: ['timesheets', 'employees', 'leave'],
    setupNote: 'Needs Employment Hero partner/API approval per organisation; CSV import works today.' },
  { id: 'keypay', label: 'KeyPay', authEndpoint: null,
    scopes: [], entities: ['timesheets', 'employees'],
    setupNote: 'KeyPay API access is partner-gated; CSV import works today. No OAuth offered until partner approval.' },
  { id: 'ndia_proda', label: 'NDIA PRODA/PACE', authEndpoint: null,
    scopes: [], entities: ['claims'],
    setupNote: 'Direct claiming needs NDIA provider API approval and PRODA credentials held by the provider. Bulk-file upload works today.' },
]

export const providerSpec = (id: string) => PROVIDERS.find((p) => p.id === id)

/** Random OAuth state (CSRF). Browser-generated, single use, never stored with tokens. */
export function oauthState(rand: () => number = Math.random): string {
  return Array.from({ length: 32 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)]).join('')
}

/**
 * Build an authorize URL only when a client ID + https redirect are
 * configured server-side and passed in. Returns null (fail-closed)
 * otherwise — the UI then shows setup steps instead of a fake connect.
 */
export function buildAuthorizeUrl(
  provider: IntegrationProvider,
  opts: { clientId?: string; redirectUri?: string; state?: string },
): string | null {
  const spec = providerSpec(provider)
  if (!spec?.authEndpoint) return null
  if (!opts.clientId?.trim() || !opts.redirectUri?.startsWith('https://')) return null
  const u = new URL(spec.authEndpoint)
  u.searchParams.set('response_type', 'code')
  u.searchParams.set('client_id', opts.clientId.trim())
  u.searchParams.set('redirect_uri', opts.redirectUri)
  u.searchParams.set('scope', spec.scopes.join(' '))
  u.searchParams.set('state', opts.state ?? oauthState())
  return u.toString()
}

export interface MappingIssue { field: string; message: string }

/** Validate account/pay-code mapping before a sync is queued. */
export function validateMapping(provider: IntegrationProvider, mapping: Record<string, unknown>): MappingIssue[] {
  const issues: MappingIssue[] = []
  const code = String(mapping.defaultAccountCode ?? mapping.code ?? '').trim()
  if (!code) issues.push({ field: 'defaultAccountCode', message: 'Set a default account/pay code before syncing.' })
  if (provider === 'xero' && code && !/^[A-Za-z0-9-]{1,10}$/.test(code))
    issues.push({ field: 'defaultAccountCode', message: 'Xero account codes are short alphanumeric codes.' })
  if (mapping.taxType !== undefined && typeof mapping.taxType !== 'string')
    issues.push({ field: 'taxType', message: 'Tax type must be text.' })
  // Secrets must never ride in mapping (it is browser-readable).
  for (const k of Object.keys(mapping))
    if (/token|secret|password|api[_-]?key/i.test(k))
      issues.push({ field: k, message: 'Credentials must never be stored in mapping — server vault only.' })
  return issues
}

/** Exponential backoff minutes for sync retries, capped at 6 hours. */
export function retryDelayMinutes(attempt: number): number {
  return Math.min(360, 5 * 2 ** Math.max(0, attempt))
}

export interface SyncQueueItem {
  provider: IntegrationProvider | 'csv_export'
  direction: 'export' | 'push' | 'pull' | 'webhook'
  entity: string
  status: 'queued'
  records_total: number
  idempotency_key: string
}

/** Deterministic idempotency key so double-taps do not double-sync. */
export function syncQueueItem(
  provider: SyncQueueItem['provider'], entity: string, recordCount: number, day = new Date().toISOString().slice(0, 10),
): SyncQueueItem {
  return {
    provider, direction: provider === 'csv_export' ? 'export' : 'push', entity,
    status: 'queued', records_total: Math.max(0, Math.floor(recordCount)),
    idempotency_key: `${provider}:${entity}:${day}:${Math.max(0, Math.floor(recordCount))}`,
  }
}

export function connectionLabel(status: string | undefined): string {
  switch (status) {
    case 'connected': return 'Connected (server-verified)'
    case 'oauth_requested': return 'OAuth requested — not connected yet'
    case 'error': return 'Connection error — reconnect required'
    case 'disabled': return 'Disabled'
    default: return 'Not connected — CSV export only'
  }
}

/** Straight-line book value today; null when inputs missing. */
export function assetBookValue(cost?: number | null, residual?: number | null, lifeYears?: number | null,
  purchaseDate?: string | null, today = new Date()): number | null {
  if (!cost || !lifeYears || !purchaseDate) return null
  const years = (today.getTime() - new Date(purchaseDate).getTime()) / (365.25 * 864e5)
  if (years < 0) return cost
  const depreciable = cost - (residual ?? 0)
  return Math.max(residual ?? 0, Math.round((cost - depreciable * Math.min(1, years / lifeYears)) * 100) / 100)
}

/** Days until a date (negative = overdue); null when unset/invalid. */
export function daysUntil(date?: string | null, today = new Date()): number | null {
  if (!date) return null
  const t = new Date(date).getTime()
  if (Number.isNaN(t)) return null
  return Math.ceil((t - today.getTime()) / 864e5)
}
