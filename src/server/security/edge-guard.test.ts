import { describe, expect, it } from 'vitest'
import { allowedOrigins, anonymousQueryTooLarge, guardRequest } from './edge-guard'

describe('anonymousQueryTooLarge (the route handler applies it when the session is not real)', () => {
  const q = (params: Record<string, string>) => anonymousQueryTooLarge((name) => params[name] ?? null, Object.keys(params))
  it('flags everything the edge pre-filter flags, so a forged cookie gains nothing', () => {
    expect(q({ limit: '0' })).toBe(true)
    expect(q({ limit: '101' })).toBe(true)
    expect(q({ pagination: 'false' })).toBe(true)
    expect(q({ depth: '3' })).toBe(true)
    const wide = Object.fromEntries(Array.from({ length: 9 }, (_, n) => [`where[and][${n}][a][equals]`, 'a']))
    expect(q(wide)).toBe(true)
  })
  it('lets ordinary reads through', () => {
    expect(q({})).toBe(false)
    expect(q({ limit: '100', depth: '2', 'where[a][equals]': 'x' })).toBe(false)
  })
})

const headers = (h: Record<string, string>) => (name: string) => h[name.toLowerCase()] ?? null
const SECRET = 's'.repeat(40)
const env = { ORIGIN_VERIFY_SECRET: SECRET, SITE_URL: 'https://kiitnest.com' }

describe('origin verification (production sits behind CloudFront)', () => {
  it('refuses a request that did not come through the distribution', () => {
    const d = guardRequest({ method: 'GET', pathname: '/', header: headers({}) }, env)
    expect(d).toEqual({ allow: false, status: 403, reason: 'origin-verify' })
  })

  it('refuses a wrong secret, including one of the right length', () => {
    expect(guardRequest({ method: 'GET', pathname: '/', header: headers({ 'x-origin-verify': 'x'.repeat(40) }) }, env).allow).toBe(false)
    expect(guardRequest({ method: 'GET', pathname: '/', header: headers({ 'x-origin-verify': 'short' }) }, env).allow).toBe(false)
  })

  it('accepts the right secret', () => {
    expect(guardRequest({ method: 'GET', pathname: '/dashboard', header: headers({ 'x-origin-verify': SECRET }) }, env)).toEqual({ allow: true })
  })

  it('leaves only the health check open, which does not pass through CloudFront', () => {
    expect(guardRequest({ method: 'GET', pathname: '/api/health', header: headers({}) }, env)).toEqual({ allow: true })
    expect(guardRequest({ method: 'GET', pathname: '/api/live', header: headers({}) }, env)).toEqual({ allow: true })
    expect(guardRequest({ method: 'GET', pathname: '/api/healthz', header: headers({}) }, env).allow).toBe(false)
  })

  it('is off when no secret is configured (development, tests)', () => {
    expect(guardRequest({ method: 'GET', pathname: '/', header: headers({}) }, { SITE_URL: 'http://localhost:3000' })).toEqual({ allow: true })
  })
})

describe('same-origin writes', () => {
  const sameSite = { SITE_URL: 'https://kiitnest.com' }
  it('refuses a write that names another origin, or the opaque origin', () => {
    for (const origin of ['https://evil.example', 'null', 'https://kiitnest.com.evil.example', 'http://kiitnest.com']) {
      expect(guardRequest({ method: 'POST', pathname: '/api/x', header: headers({ origin }) }, sameSite).allow, origin).toBe(false)
    }
  })

  it('accepts the site itself and configured extras; reads are never checked', () => {
    expect(guardRequest({ method: 'POST', pathname: '/api/x', header: headers({ origin: 'https://kiitnest.com' }) }, sameSite).allow).toBe(true)
    expect(guardRequest({ method: 'DELETE', pathname: '/api/x', header: headers({ origin: 'https://d1.cloudfront.net' }) }, { ...sameSite, ALLOWED_ORIGINS: 'https://d1.cloudfront.net, not a url' }).allow).toBe(true)
    expect(guardRequest({ method: 'GET', pathname: '/api/x', header: headers({ origin: 'https://evil.example' }) }, sameSite).allow).toBe(true)
  })

  it('allows non-browser requests but fails closed for browser writes without a configured site', () => {
    expect(guardRequest({ method: 'POST', pathname: '/api/x', header: headers({}) }, sameSite).allow).toBe(true)
    expect(guardRequest({ method: 'POST', pathname: '/api/x', header: headers({ origin: 'https://evil.example' }) }, {}).allow).toBe(false)
  })

  it('refuses a cross-site write that carries no Origin, but never blocks reads or same-site writes', () => {
    const post = (h: Record<string, string>) => guardRequest({ method: 'POST', pathname: '/api/x', header: headers(h) }, sameSite).allow
    expect(post({ 'sec-fetch-site': 'cross-site' })).toBe(false)
    expect(post({ 'sec-fetch-site': 'same-origin' })).toBe(true)
    expect(post({ 'sec-fetch-site': 'same-site' })).toBe(true)
    expect(post({ 'sec-fetch-site': 'none' })).toBe(true)
    expect(guardRequest({ method: 'GET', pathname: '/api/auth/callback/google', header: headers({ 'sec-fetch-site': 'cross-site' }) }, sameSite).allow).toBe(true)
  })

  it('requires the origin secret for hosted production, even when configuration is missing', () => {
    for (const site of [undefined, 'https://kiitnest.com', 'https://127.0.0.1.evil.example']) {
      const production = { NODE_ENV: 'production', SITE_URL: site }
      expect(guardRequest({ method: 'GET', pathname: '/', header: headers({}) }, production).allow).toBe(false)
      expect(guardRequest({ method: 'GET', pathname: '/api/health', header: headers({}) }, production).allow).toBe(true)
    }
    expect(guardRequest({ method: 'GET', pathname: '/', header: headers({}) }, { NODE_ENV: 'production', SITE_URL: 'http://127.0.0.1:3000' }).allow).toBe(true)
  })

  it('normalises the configured addresses', () => {
    expect([...allowedOrigins({ SITE_URL: 'https://kiitnest.com/path?x=1', ALLOWED_ORIGINS: 'https://a.example/' })]).toEqual(['https://kiitnest.com', 'https://a.example'])
  })

  it('stops an anonymous reader asking the API for an unbounded or very large page', () => {
    const read = (limit: string | null, cookie?: string) =>
      guardRequest({ method: 'GET', pathname: '/api/startups', header: headers(cookie ? { cookie } : {}), query: (name) => (name === 'limit' ? limit : null) }, sameSite)
    expect(read(null).allow).toBe(true)
    expect(read('20').allow).toBe(true)
    expect(read('100').allow).toBe(true)
    expect(read('0')).toEqual({ allow: false, status: 400, reason: 'query-too-large' })
    expect(read('100000').allow).toBe(false)
    expect(read('abc').allow).toBe(false)
    expect(read('0', 'authjs.session-token=abc').allow).toBe(true)
    expect(read('0', 'a=b; __Secure-authjs.session-token=abc').allow).toBe(true)
    expect(guardRequest({ method: 'GET', pathname: '/programs', header: headers({}), query: () => '0' }, sameSite).allow).toBe(true)
  })

  it('also refuses anonymous pagination=false, deep depth and wide where clauses (S-07)', () => {
    const read = (params: Record<string, string>, cookie?: string) =>
      guardRequest(
        {
          method: 'GET',
          pathname: '/api/startups',
          header: headers(cookie ? { cookie } : {}),
          query: (name) => params[name] ?? null,
          queryNames: () => Object.keys(params),
        },
        sameSite,
      )
    expect(read({ pagination: 'false' })).toEqual({ allow: false, status: 400, reason: 'query-too-large' })
    expect(read({ pagination: 'true', limit: '20' }).allow).toBe(true)
    expect(read({ depth: '2' }).allow).toBe(true)
    expect(read({ depth: '3' }).allow).toBe(false)
    expect(read({ depth: 'x' }).allow).toBe(false)
    const wide = Object.fromEntries(Array.from({ length: 9 }, (_, n) => [`where[and][${n}][title][equals]`, 'a']))
    expect(read(wide).allow).toBe(false)
    expect(read({ 'where[title][equals]': 'a' }).allow).toBe(true)
    // Signed-in staff are not capped.
    expect(read({ pagination: 'false', depth: '5' }, 'authjs.session-token=abc').allow).toBe(true)
  })
})
