import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, captcha, closeDb, createUser, get, login, uniqueIp, type Session } from '../support/helpers'

/**
 * Closing evidence for the application half of the edge design: what the origin
 * says about caching, the health endpoint, and refusal of cross-origin writes.
 * (The CloudFront and WAF half is verified against the real distribution.)
 */

const stamp = Date.now()
let member: Session
let staff: Session

beforeAll(async () => {
  await createUser({ email: `member-${stamp}@edge.test`, platformRole: 'student' })
  await createUser({ email: `staff-${stamp}@edge.test`, platformRole: 'other', staffRole: 'program_manager' })
  member = (await login(`member-${stamp}@edge.test`))!
  staff = (await login(`staff-${stamp}@edge.test`))!
})
afterAll(closeDb)

describe('private responses are never cacheable by a shared cache', () => {
  const cases: [string, () => Session | null][] = [
    ['/login', () => null],
    ['/signup', () => null],
    ['/verify', () => null],
    ['/auth/complete', () => null],
    ['/dashboard', () => null], // redirect to login
    ['/dashboard/applications', () => member],
    ['/dashboard/account', () => member],
    ['/apply/anything', () => member],
    ['/admin', () => staff],
    ['/admin/applications', () => staff],
    ['/api/auth/session', () => member],
    ['/api/staff?limit=0', () => null],
    ['/api/health', () => null],
  ]
  it.each(cases)('%s', async (path, who) => {
    const res = await get(path, who())
    const cacheControl = (res.headers.get('cache-control') ?? '').toLowerCase()
    expect(cacheControl, `${path} -> ${res.status}`).toContain('no-store')
    expect(cacheControl).not.toMatch(/public|s-maxage/)
  })
})

describe('health endpoint', () => {
  it('reports ok with no detail, without a session', async () => {
    const res = await get('/api/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: 'ok' })
  })
})

describe('cross-origin writes are refused before any route code runs', () => {
  const login = (origin: string | null) =>
    fetch(`${BASE()}/api/auth/password/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), ...(origin ? { origin } : {}) },
      body: JSON.stringify({ email: 'nobody@edge.test', password: 'wrong-password-123', ...captcha('login') }),
    })

  it.each(['https://evil.example', 'null', 'http://127.0.0.1:1'])('Origin %s -> 403', async (origin) => {
    const res = await login(origin)
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('Forbidden')
  })

  it('the site’s own origin, and no Origin at all, reach the route', async () => {
    const own = await login(new URL(BASE()).origin)
    const none = await login(null)
    expect(own.status).not.toBe(403)
    expect(none.status).not.toBe(403)
  })

  it('a cross-site write that carries no Origin header is refused as well', async () => {
    const res = await fetch(`${BASE()}/api/auth/password/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), 'sec-fetch-site': 'cross-site' },
      body: JSON.stringify({ email: 'nobody@edge.test', password: 'wrong-password-123', ...captcha('login') }),
    })
    expect(res.status).toBe(403)
  })
})

describe('browser hardening headers', () => {
  it('sends the baseline set on a public page', async () => {
    const res = await get('/about')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('x-frame-options')).toBe('DENY')
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
    expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin')
    expect(res.headers.get('x-powered-by')).toBeNull()
    const permissions = res.headers.get('permissions-policy') ?? ''
    expect(permissions).toContain('camera=(self)')
    expect(permissions).toContain('microphone=()')
    expect(permissions).toContain('geolocation=()')
    const csp = res.headers.get('content-security-policy') ?? ''
    for (const directive of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'"]) {
      expect(csp, directive).toContain(directive)
    }
    expect(csp).not.toContain('unsafe-eval')
  })

  const scriptSrc = (csp: string) => csp.split('; ').find((d) => d.startsWith('script-src')) ?? ''

  it('uses a per-request nonce, not unsafe-inline, for scripts on our own pages (S-01)', async () => {
    const first = await get('/about')
    const second = await get('/about')
    const a = scriptSrc(first.headers.get('content-security-policy') ?? '')
    const b = scriptSrc(second.headers.get('content-security-policy') ?? '')
    expect(a).toMatch(/'nonce-[A-Za-z0-9+/=]+'/)
    expect(a).not.toContain('unsafe-inline')
    expect(a).not.toBe(b)
    // The nonce in the header is the one Next stamped on the page's own scripts.
    const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(a)![1]
    expect(await first.text()).toContain(`nonce="${nonce}"`)
  })

  it('limits anonymous reads of the CMS REST API per address, and not signed-in staff (S-08)', async () => {
    const ip = uniqueIp()
    let limitedAt = 0
    for (let i = 1; i <= 130 && !limitedAt; i++) {
      const res = await get('/api/events?limit=1', null, { 'x-forwarded-for': ip })
      if (res.status === 429) limitedAt = i
    }
    expect(limitedAt, 'an anonymous address is limited within 130 reads').toBeGreaterThan(0)
    expect(limitedAt).toBeGreaterThan(100)
    // The same address with a session cookie is not counted against the anonymous bucket.
    const staffRead = await get('/api/events?limit=1', staff, { 'x-forwarded-for': ip })
    expect(staffRead.status).not.toBe(429)
  })

  it('keeps the static policy on the API', async () => {
    const res = await get('/api/health')
    expect(scriptSrc(res.headers.get('content-security-policy') ?? '')).toContain("'unsafe-inline'")
  })
})
