import { hash } from 'bcryptjs'
import { readFileSync } from 'node:fs'
import { Pool } from 'pg'

export const BASE = () => {
  const url = process.env.TEST_BASE_URL
  if (!url) throw new Error('TEST_BASE_URL is not set: run `pnpm build` before `pnpm test:integration`.')
  return url
}

let pool: Pool | null = null
export function db(): Pool {
  pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 3 })
  return pool
}
export async function closeDb() {
  await pool?.end()
  pool = null
}

export const PASSWORD = 'correct-horse-battery-staple-9'

/** A route-bound human-check token accepted by the integration Turnstile stub. */
export function captcha(action: 'login' | 'signup' | 'password-reset' | 'contact' | 'application-submit' | 'lab-booking') {
  return { turnstileToken: `valid-token:${action}` }
}

/** Most direct callers exercise application submission; other routes use captcha(action). */
export const CAPTCHA = captcha('application-submit')

type PlatformRole = 'student' | 'founder' | 'mentor' | 'investor' | 'alumni' | 'partner' | 'other'
type StaffRole = 'reviewer' | 'content_admin' | 'program_manager' | 'startup_manager' | 'mentor_manager' | 'lab_admin' | 'super_admin'

/** Inserts a verified user straight into app.users. Returns its id. */
export async function createUser(input: {
  email: string
  platformRole?: PlatformRole
  staffRole?: StaffRole | null
  isActive?: boolean
  /** bcrypt cost; production accounts use 12 */
  cost?: number
}): Promise<string> {
  const passwordHash = await hash(PASSWORD, input.cost ?? 10)
  const res = await db().query(
    `insert into app.users (id, email, name, password_hash, platform_role, staff_role, email_verified, is_active)
     values (gen_random_uuid()::text, $1, $2, $3, $4, $5, now(), $6)
     on conflict (email) do update set password_hash = excluded.password_hash
     returning id`,
    [input.email, input.email.split('@')[0], passwordHash, input.platformRole ?? 'student', input.staffRole ?? null, input.isActive ?? true],
  )
  return res.rows[0].id as string
}

export type Session = { cookie: string }

/** Signs in through the real login route and returns the session cookie. */
export async function login(email: string, password = PASSWORD): Promise<Session | null> {
  // Password checks are queued one at a time, and past the queue the server answers 503 "busy, retry". A client
  // is expected to retry that, so the helper does, which lets a test sign many people in at once.
  let res: Response
  for (let attempt = 0; ; attempt++) {
    res = await fetch(`${BASE()}/api/auth/password/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() },
      body: JSON.stringify({ email, password, ...captcha('login') }),
    })
    if (res.status !== 503 || attempt >= 30) break
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  if (!res.ok) return null
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .filter((c): c is string => Boolean(c))
    .join('; ')
  return cookie ? { cookie } : null
}

// Test files run in separate processes against one server, so a shared sequence
// would hand the same address to several files and trip the per-IP login limit
// (5 per 15 minutes). Each process starts at its own random point in a /16 of
// the TEST-NET-2 documentation range.
let ipCounter = Math.floor(Math.random() * 65_000)
/** The rate limiter keys on the first x-forwarded-for hop; give each call its own. */
export function uniqueIp(): string {
  ipCounter = (ipCounter + 1) % 65_536
  return `198.51.${(ipCounter >> 8) & 255}.${ipCounter & 255}`
}

export async function get(path: string, session?: Session | null, headers: Record<string, string> = {}) {
  return fetch(`${BASE()}${path}`, {
    redirect: 'manual',
    headers: { ...(session ? { cookie: session.cookie } : {}), ...headers },
  })
}

/**
 * Asserts that a response is the not-found page. Under a `loading.tsx` boundary Next starts streaming before the page
 * calls notFound(), so the status line is already 200 and the not-found page arrives in the body; elsewhere it is a
 * plain 404. Either way the person sees the not-found page and nothing of the route behind it.
 */
export async function expectNotFound(res: Response): Promise<void> {
  if (res.status === 404) return
  if (res.status !== 200) throw new Error(`expected the not-found page, got status ${res.status}`)
  const body = await res.text()
  if (!/This page doesn.{1,8}t exist/.test(body)) throw new Error('status 200 but the body is not the not-found page')
}

export type CapturedMail ={ from: string; to: string[]; body: string }

/** Messages the SMTP stub received (global-setup starts it and points the server at it). */
export function readMail(): CapturedMail[] {
  const file = process.env.TEST_SMTP_CAPTURE
  if (!file) return []
  return readFileSync(file, 'utf8')
    .split(String.fromCharCode(10))
    .filter(Boolean)
    .map((line) => JSON.parse(line) as CapturedMail)
}

/** Splits a MIME entity into its headers and body. */
function mimeParts(raw: string): { headers: string; body: string } {
  const crlf2 = String.fromCharCode(13, 10, 13, 10)
  const split = raw.indexOf(crlf2)
  return { headers: split === -1 ? raw : raw.slice(0, split), body: split === -1 ? '' : raw.slice(split + 4) }
}

/** Decodes one part's body by its transfer encoding, as UTF-8. */
function decodePart(headers: string, body: string): string {
  if (/content-transfer-encoding:\s*base64/i.test(headers)) return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8')
  if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) {
    const joined = body.replace(/=\r?\n/g, '')
    const bytes: number[] = []
    for (let i = 0; i < joined.length; i++) {
      const hex = joined[i] === '=' ? joined.slice(i + 1, i + 3) : ''
      if (/^[0-9A-Fa-f]{2}$/.test(hex)) {
        bytes.push(parseInt(hex, 16))
        i += 2
      } else bytes.push(...Buffer.from(joined[i]!, 'utf8'))
    }
    return Buffer.from(bytes).toString('utf8')
  }
  return body
}

/** Finds the part of a captured message with the given content type, looking inside multipart messages. */
function findPart(raw: string, type: 'text/plain' | 'text/html'): string | null {
  const { headers, body } = mimeParts(raw)
  const boundary = headers.match(/boundary="?([^";\r\n]+)"?/i)?.[1]
  if (/content-type:\s*multipart\//i.test(headers) && boundary) {
    for (const part of body.split(`--${boundary}`)) {
      const trimmed = part.replace(/^\r?\n/, '')
      if (!trimmed || trimmed.startsWith('--')) continue
      const found = findPart(trimmed, type)
      if (found !== null) return found
    }
    return null
  }
  const isType = new RegExp(`content-type:\\s*${type.replace('/', '\\/')}`, 'i').test(headers)
  // A single-part message with no content type is plain text.
  if (isType || (type === 'text/plain' && !/content-type:/i.test(headers))) return decodePart(headers, body)
  return null
}

/** Decodes the plain-text part of a captured MIME message (single-part, or the text part of multipart mail). */
export function decodeMailText(raw: string): string {
  return findPart(raw, 'text/plain') ?? mimeParts(raw).body
}

/** Decodes the HTML part of a captured MIME message, or null when it has none. */
export function decodeMailHtml(raw: string): string | null {
  return findPart(raw, 'text/html')
}
