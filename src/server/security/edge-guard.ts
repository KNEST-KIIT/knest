import { timingSafeEqual } from 'node:crypto'

/**
 * Two checks that run before any route code, from src/proxy.ts. Kept free of
 * Next.js types so they can be unit-tested directly.
 *
 * 1. Origin verification. In production the app sits behind CloudFront, and its
 *    security group admits CloudFront's address range, which is shared by every
 *    CloudFront customer. A secret header that only our distribution adds closes
 *    that gap: a request that reaches the origin without it is refused.
 * 2. Same-origin writes. A state-changing request that carries an Origin header
 *    from somewhere else is refused. SameSite=Lax cookies already stop browsers
 *    attaching the session to such a request; this is the second line.
 */

export type GuardEnv = {
  // process.env is an open record; the named keys below are the ones read here.
  [name: string]: string | undefined
  ORIGIN_VERIFY_SECRET?: string
  SITE_URL?: string
  NEXT_PUBLIC_SITE_URL?: string
  ALLOWED_ORIGINS?: string
}

export type GuardDecision =
  | { allow: true }
  | { allow: false; status: 403; reason: 'origin-verify' | 'origin-mismatch' }
  | { allow: false; status: 400; reason: 'query-too-large' }

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/** Local container health checks and static assets bypass origin-verify. */
const HEALTH_PATH = '/api/health'
// Process liveness: answers without touching the database, so a load balancer or container check can tell a wedged
// process from a database outage. Same exemption as the readiness check, same bare answer.
const LIVE_PATH = '/api/live'

function isPublicAsset(pathname: string): boolean {
  return (
    pathname === HEALTH_PATH ||
    pathname === LIVE_PATH ||
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/images/') ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml'
  )
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

function toOrigin(value: string): string | null {
  try {
    return new URL(value).origin
  } catch {
    return null
  }
}

export function allowedOrigins(env: GuardEnv): Set<string> {
  const origins = new Set<string>()
  const site = env.SITE_URL || env.NEXT_PUBLIC_SITE_URL
  const own = site ? toOrigin(site) : null
  if (own) origins.add(own)
  for (const extra of (env.ALLOWED_ORIGINS ?? '').split(',')) {
    const origin = extra.trim() ? toOrigin(extra.trim()) : null
    if (origin) origins.add(origin)
  }
  return origins
}

export function guardRequest(
  input: { method: string; pathname: string; header: (name: string) => string | null; query?: (name: string) => string | null; queryNames?: () => string[] },
  env: GuardEnv,
): GuardDecision {
  const secret = env.ORIGIN_VERIFY_SECRET
  const site = env.SITE_URL || env.NEXT_PUBLIC_SITE_URL
  const local = site ? /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/.test(site) : false
  if (env.NODE_ENV === 'production' && !local && !secret && !isPublicAsset(input.pathname)) {
    return { allow: false, status: 403, reason: 'origin-verify' }
  }
  if (secret && !isPublicAsset(input.pathname)) {
    const presented = input.header('x-origin-verify')
    if (!presented || !safeEqual(presented, secret)) return { allow: false, status: 403, reason: 'origin-verify' }
  }

  if (UNSAFE_METHODS.has(input.method.toUpperCase())) {
    const origin = input.header('origin')
    const allowed = allowedOrigins(env)
    // Missing configuration must not disable the browser origin check.
    // Non-browser clients may omit Origin; authentication remains mandatory.
    if (origin !== null && !allowed.has(origin)) {
      return { allow: false, status: 403, reason: 'origin-mismatch' }
    }
    // A browser that omits Origin on a write (some legacy and privacy modes) still states the
    // request's provenance in Sec-Fetch-Site. A cross-site write with no Origin is refused.
    // Safe methods are never checked, so cross-site top-level navigations (OAuth callbacks,
    // links in e-mail) are unaffected, and non-browser clients send neither header.
    if (origin === null && input.header('sec-fetch-site')?.toLowerCase() === 'cross-site') {
      return { allow: false, status: 403, reason: 'origin-mismatch' }
    }
  }

  // The CMS REST API answers anonymous readers with whatever page size they ask for, and limit=0 means
  // everything. One request must not be able to read a whole collection at depth. Signed-in staff are not capped.
  // This is only a cheap pre-filter: the edge cannot reach the database, so a cookie of the right NAME is all it
  // can see and anyone can forge one. The authoritative check is in the Payload route handler, which validates the
  // session for real and applies the same caps (anonymousQueryTooLarge) whenever it does not find one.
  if (input.pathname.startsWith('/api/') && !hasSessionCookie(input.header('cookie'))) {
    if (anonymousQueryTooLarge(input.query ?? (() => null), input.queryNames?.() ?? [])) {
      return { allow: false, status: 400, reason: 'query-too-large' }
    }
  }

  return { allow: true }
}

export const MAX_ANONYMOUS_API_LIMIT = 100
export const MAX_ANONYMOUS_API_DEPTH = 2
export const MAX_ANONYMOUS_WHERE_CLAUSES = 8

/**
 * True when a CMS read asks for more than an anonymous caller may have: a page larger than the cap (or
 * limit=0, which means everything), pagination=false (every row), a deep depth (every relation) or an
 * arbitrarily wide where clause (S-07). Shared by the edge pre-filter and the route handler.
 */
export function anonymousQueryTooLarge(query: (name: string) => string | null, queryNames: string[]): boolean {
  const raw = query('limit')
  if (raw !== null && raw !== undefined) {
    const limit = Number(raw)
    if (!Number.isFinite(limit) || limit <= 0 || limit > MAX_ANONYMOUS_API_LIMIT) return true
  }
  if (query('pagination')?.toLowerCase() === 'false') return true
  const depth = query('depth')
  if (depth !== null && depth !== undefined && (!/^\d+$/.test(depth) || Number(depth) > MAX_ANONYMOUS_API_DEPTH)) return true
  return queryNames.filter((name) => name.startsWith('where')).length > MAX_ANONYMOUS_WHERE_CLAUSES
}

export function hasSessionCookie(cookie: string | null): boolean {
  return cookie !== null && /(?:^|;\s*)(?:__Secure-)?authjs\.session-token=/.test(cookie)
}
