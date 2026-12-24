import { readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildNonceCsp, buildStaticCsp, createNonce, usesNoncePolicy } from './csp'

describe('usesNoncePolicy', () => {
  it('covers pages KNEST renders itself, including every (staff)/admin section', () => {
    const staffDirs = readdirSync(path.join(process.cwd(), 'src/app/(staff)/admin'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `/admin/${entry.name}`)
    expect(staffDirs.length).toBeGreaterThanOrEqual(17)
    for (const path of ['/', '/about', '/programs/launchpad', '/dashboard', '/apply/launchpad', '/login', '/admin/overview', '/admin/applications/123', '/admin/audit', ...staffDirs]) {
      expect(usesNoncePolicy(path), path).toBe(true)
    }
  })

  it('leaves the Payload admin UI, the API and framework assets on the static policy', () => {
    for (const path of ['/admin', '/admin/collections/events', '/admin/globals/homepage', '/admin/login', '/api/health', '/api', '/_next/static/chunk.js']) {
      expect(usesNoncePolicy(path), path).toBe(false)
    }
  })
})

describe('policies', () => {
  it('nonce policy refuses inline script without the nonce', () => {
    const csp = buildNonceCsp('abc123', false)
    expect(csp).toContain(`script-src 'self' 'nonce-abc123' https://challenges.cloudflare.com`)
    const scriptSrc = csp.split('; ').find((d) => d.startsWith('script-src')) ?? ''
    expect(scriptSrc).not.toContain('unsafe-inline')
    expect(scriptSrc).not.toContain('unsafe-eval')
  })

  it('keeps the fixed hardening directives in both policies', () => {
    for (const csp of [buildNonceCsp('n', false), buildStaticCsp(false)]) {
      for (const directive of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'", 'upgrade-insecure-requests']) {
        expect(csp, directive).toContain(directive)
      }
    }
  })

  it('allows unsafe-eval only in development', () => {
    expect(buildNonceCsp('n', true)).toContain(`'unsafe-eval'`)
    expect(buildNonceCsp('n', false)).not.toContain('unsafe-eval')
    expect(buildStaticCsp(false)).not.toContain('unsafe-eval')
  })

  it('the static policy still allows inline script for the Payload admin', () => {
    expect(buildStaticCsp(false)).toContain(`script-src 'self' 'unsafe-inline'`)
  })
})

describe('frames', () => {
  it('allow the Turnstile challenge and the two video players, and nothing else', () => {
    for (const csp of [buildNonceCsp('n', false), buildStaticCsp(false)]) {
      const frameSrc = csp.split('; ').find((d) => d.startsWith('frame-src')) ?? ''
      expect(frameSrc).toBe('frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com https://player.vimeo.com')
    }
  })
})

describe('createNonce', () => {
  it('is unique per call and safe inside a header value', () => {
    const a = createNonce()
    const b = createNonce()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9+/=]+$/)
  })
})
