#!/usr/bin/env node
// ForgeSync Worker pure-function tests (Task B: push + calendar + AI quotas).
// Extracts the PURE-START..PURE-END block from public/_worker.js and tests
// the shipped code directly: push payload shaping/de-identification, VAPID
// JWT structure + signature (generated test keys), RFC 8291 encryption
// round-trip (decrypted independently as the receiving user agent), ICS
// generation, calendar token mint/verify, quota decision + usage aggregation.
// Run from the repo root: node scripts/test-worker-pure.mjs
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const worker = readFileSync(join(root, 'public/_worker.js'), 'utf8')
const start = worker.indexOf('// PURE-START')
const end = worker.indexOf('// PURE-END')
if (start === -1 || end === -1) { console.error('FAIL  pure block markers missing'); process.exit(1) }
const pure = worker.slice(start, end)
// eslint-disable-next-line no-new-func
const api = new Function(`${pure}
return { b64urlEncode, b64urlDecode, concatBytes, shapePushPayload, vapidClaims,
  signVapidJwt, encryptPushPayload, icsEscape, buildIcsCalendar,
  mintCalendarToken, verifyCalendarToken, estimateTokens, aggregateAiUsage,
  quotaDecision, DEFAULT_AI_QUOTA }`)()

let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}
const enc = new TextEncoder()
const dec = new TextDecoder()

// ── Push payload shaping / de-identification ────────────────────────────────
{
  const shaped = api.shapePushPayload({
    title: 'Shift reminder', body: 'Your shift starts in 60 minutes.',
    url: '/my-shifts', tag: 'shift-1', urgency: 'high',
    participant_name: 'Jane Citizen', participant_id: 'p1', notes: 'secret',
  })
  check('push payload allowlist strips participant fields',
    shaped.ok && Object.keys(shaped.payload).sort().join(',') === 'body,tag,title,urgency,url'
    && !JSON.stringify(shaped.payload).includes('Jane'))
  const redacted = api.shapePushPayload(
    { title: 'Jane Citizen shift changed', body: 'Jane needs cover; ask Citizen family.' },
    ['Jane Citizen'])
  check('push payload redacts participant full + part names',
    redacted.ok && !/jane|citizen/i.test(redacted.payload.title + redacted.payload.body),
    redacted.ok ? redacted.payload.title : redacted.error)
  check('push payload rejects open-redirect url',
    !api.shapePushPayload({ title: 'x', url: '//evil.example' }).ok)
  check('push payload rejects missing/oversized title',
    !api.shapePushPayload({ title: '' }).ok
    && !api.shapePushPayload({ title: 'x'.repeat(121) }).ok)
  check('push payload defaults url/tag/urgency safely', (() => {
    const s = api.shapePushPayload({ title: 'Hi', urgency: 'bogus' })
    return s.ok && s.payload.url === '/' && s.payload.tag === 'forgesync' && s.payload.urgency === 'normal'
  })())
}

// ── VAPID JWT (generated test keys) ─────────────────────────────────────────
const vapidKeys = await crypto.subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const vapidPubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', vapidKeys.publicKey))
const vapidJwk = await crypto.subtle.exportKey('jwk', vapidKeys.privateKey)
const vapidPublic = api.b64urlEncode(vapidPubRaw)
const vapidPrivate = vapidJwk.d
{
  const nowSec = 1_800_000_000
  const jwt = await api.signVapidJwt({
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
    subject: 'mailto:ops@example.com',
    publicKey: vapidPublic, privateKey: vapidPrivate, nowSec,
  })
  const [head, claims, sig] = jwt.split('.')
  const header = JSON.parse(dec.decode(api.b64urlDecode(head)))
  const payload = JSON.parse(dec.decode(api.b64urlDecode(claims)))
  check('VAPID JWT header is ES256', header.alg === 'ES256' && header.typ === 'JWT')
  check('VAPID JWT claims: aud=push origin, sub, exp within 24h',
    payload.aud === 'https://fcm.googleapis.com'
    && payload.sub === 'mailto:ops@example.com'
    && payload.exp > nowSec && payload.exp <= nowSec + 24 * 3600)
  const verified = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' }, vapidKeys.publicKey,
    api.b64urlDecode(sig), enc.encode(`${head}.${claims}`))
  check('VAPID JWT signature verifies with the public key', verified)
  check('VAPID signature is raw r||s (64 bytes)', api.b64urlDecode(sig).length === 64)
}

// ── RFC 8291 encryption round-trip (receiver-side decrypt, independent) ────
{
  const uaKeys = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', uaKeys.publicKey))
  const authSecret = crypto.getRandomValues(new Uint8Array(16))
  const message = JSON.stringify({ title: 'Shift reminder', body: 'Starts in 60 minutes.', url: '/', tag: 'x', urgency: 'normal' })
  const body = await api.encryptPushPayload({
    p256dh: api.b64urlEncode(uaPublic), auth: api.b64urlEncode(authSecret), payload: message,
  })
  // Parse aes128gcm header: salt(16) || rs(4) || idlen(1) || keyid || ciphertext
  const salt = body.slice(0, 16)
  const rs = new DataView(body.buffer, body.byteOffset).getUint32(16)
  const idlen = body[20]
  const asPublic = body.slice(21, 21 + idlen)
  const ciphertext = body.slice(21 + idlen)
  check('aes128gcm header: rs=4096, 65-byte ephemeral key', rs === 4096 && idlen === 65 && asPublic[0] === 0x04)
  const asKey = await crypto.subtle.importKey('raw', asPublic,
    { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: asKey }, uaKeys.privateKey, 256)
  const hkdf = async (ikm, saltArg, info, bits) => {
    const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
    return new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: saltArg, info }, k, bits))
  }
  const ikm = await hkdf(shared, authSecret,
    api.concatBytes([enc.encode('WebPush: info\0'), uaPublic, asPublic]), 256)
  const cek = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 128)
  const nonce = await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 96)
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt'])
  const plain = new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce }, aesKey, ciphertext))
  check('RFC 8291 payload decrypts to message + 0x02 delimiter',
    dec.decode(plain.slice(0, -1)) === message && plain[plain.length - 1] === 2)
  let tamperRejected = false
  try {
    const bad = new Uint8Array(ciphertext); bad[0] ^= 1
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aesKey, bad)
  } catch { tamperRejected = true }
  check('tampered push ciphertext is rejected (GCM auth)', tamperRejected)
}

// ── ICS generation ──────────────────────────────────────────────────────────
{
  const shifts = [
    { id: 's1', participant_id: 'p1', starts_at: '2027-01-05T22:00:00.000Z', ends_at: '2027-01-06T01:00:00.000Z', status: 'confirmed', location: '12 Example St, Devonport' },
    { id: 's2', participant_id: 'p2', starts_at: '2027-01-07T22:00:00.000Z', ends_at: '2027-01-08T01:00:00.000Z', status: 'cancelled', location: 'Hub' },
    { id: 'bad', starts_at: 'not-a-date', ends_at: '2027-01-08T01:00:00.000Z', status: 'confirmed' },
  ]
  const names = { p1: 'Jane Citizen', p2: 'John Example' }
  const ics = api.buildIcsCalendar({ shifts, participantNames: names, now: new Date('2027-01-01T00:00:00Z') })
  check('ICS is a valid VCALENDAR envelope with CRLF',
    ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.includes('END:VCALENDAR\r\n'))
  check('ICS de-identified by default (no names, no location)',
    ics.includes('SUMMARY:Support shift') && !ics.includes('Jane') && !ics.includes('Example St'))
  check('ICS stable UIDs, UTC times, cancelled status, bad rows skipped',
    ics.includes('UID:shift-s1@forgesync') && ics.includes('DTSTART:20270105T220000Z')
    && ics.includes('STATUS:CANCELLED') && !ics.includes('shift-bad'))
  const detailed = api.buildIcsCalendar({ shifts, participantNames: names, includeDetails: true, now: new Date('2027-01-01T00:00:00Z') })
  check('ICS detailed mode includes name + escaped location',
    detailed.includes('Support shift — Jane Citizen')
    && detailed.includes('LOCATION:12 Example St\\, Devonport'))
  check('ICS lines folded to <=75 octets',
    detailed.split('\r\n').every((l) => enc.encode(l).length <= 75))
  check('empty ICS still valid', api.buildIcsCalendar({ shifts: [] }).includes('BEGIN:VCALENDAR'))
}

// ── Calendar token mint/verify ──────────────────────────────────────────────
{
  const secret = 'test-secret-at-least-32-characters-long'
  const org = '11111111-1111-4111-8111-111111111111'
  const user = '22222222-2222-4222-8222-222222222222'
  const nowSec = 1_800_000_000
  const token = await api.mintCalendarToken(secret,
    { org, user, exp: nowSec + 86400, scope: 'my_shifts', details: false })
  const payload = await api.verifyCalendarToken(secret, token, nowSec)
  check('calendar token verifies with org/user/scope',
    payload?.org === org && payload?.user === user && payload?.scope === 'my_shifts' && payload?.details === false)
  check('calendar token rejects wrong secret',
    await api.verifyCalendarToken('other-secret-at-least-32-characters!!', token, nowSec) === null)
  check('calendar token rejects tampered payload (scope escalation)',
    await api.verifyCalendarToken(secret,
      token.replace(/v2\.[^.]+\./, `v2.${api.b64urlEncode(enc.encode(JSON.stringify({ org, user, exp: nowSec + 86400, scope: 'org', details: true })))}.`),
      nowSec) === null)
  check('calendar token rejects expiry',
    await api.verifyCalendarToken(secret, token, nowSec + 90000) === null)
  check('calendar token rejects garbage',
    await api.verifyCalendarToken(secret, 'not-a-token', nowSec) === null)
}

// ── AI quota decision + aggregation ─────────────────────────────────────────
{
  const quota = { enabled: true, daily_request_limit: 2, monthly_request_limit: 5, monthly_token_limit: 1000 }
  check('quota allows within limits',
    api.quotaDecision(quota, { dailyRequests: 1, monthlyRequests: 4, monthlyTokens: 900 }, 50).allowed)
  check('quota blocks at daily limit',
    api.quotaDecision(quota, { dailyRequests: 2, monthlyRequests: 2, monthlyTokens: 0 }, 1).reason === 'daily-request-limit')
  check('quota blocks at monthly request limit',
    api.quotaDecision(quota, { dailyRequests: 0, monthlyRequests: 5, monthlyTokens: 0 }, 1).reason === 'monthly-request-limit')
  check('quota blocks when tokens would exceed',
    api.quotaDecision(quota, { dailyRequests: 0, monthlyRequests: 0, monthlyTokens: 999 }, 2).reason === 'monthly-token-limit')
  check('quota row missing -> schema defaults enforced',
    api.quotaDecision(null, { dailyRequests: 200, monthlyRequests: 200, monthlyTokens: 0 }, 1).allowed === false
    && api.DEFAULT_AI_QUOTA.daily_request_limit === 200)
  check('quota enabled=false -> enforcement off for that org',
    api.quotaDecision({ ...quota, enabled: false },
      { dailyRequests: 999, monthlyRequests: 999, monthlyTokens: 999999 }, 1).enforced === false)
  // Sydney boundaries: 2027-01-01T14:30Z is 2027-01-02 01:30 in Sydney (AEDT).
  const now = new Date('2027-01-01T14:30:00Z')
  const usage = api.aggregateAiUsage([
    { status: 'ok', estimated_tokens: 100, created_at: '2027-01-01T14:00:00Z' }, // Sydney Jan 2
    { status: 'ok', estimated_tokens: 50, created_at: '2027-01-01T10:00:00Z' }, // Sydney Jan 1
    { status: 'quota_exceeded', estimated_tokens: 999, created_at: '2027-01-01T14:10:00Z' },
    { status: 'error', estimated_tokens: 10, created_at: '2026-12-31T14:00:00Z' }, // Sydney Jan 1
    { status: 'ok', estimated_tokens: 777, created_at: '2026-12-15T00:00:00Z' }, // last month
  ], now)
  check('usage aggregation: Sydney day/month, quota_exceeded excluded',
    usage.dailyRequests === 1 && usage.monthlyRequests === 3 && usage.monthlyTokens === 150,
    JSON.stringify(usage))
  check('token estimate is chars/4 rounded up', api.estimateTokens(101) === 26)
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL CHECKS PASSED')
process.exit(failures ? 1 : 0)
