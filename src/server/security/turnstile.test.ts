import { describe, expect, it } from 'vitest'
import { TURNSTILE_VERIFY_URL, turnstileSiteKey, verifyTurnstile } from './turnstile'

const prod = { NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'a-secret-key-value', SITE_URL: 'https://kiitnest.com' }
const answer = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status })

describe('verifyTurnstile', () => {
  it('accepts a token the service confirms, sending the secret, the token and the visitor address', async () => {
    let seen: { url: string; form: URLSearchParams } | undefined
    const fetcher = (async (url: string, init: RequestInit) => {
      seen = { url, form: new URLSearchParams(String(init.body)) }
      return new Response(JSON.stringify({ success: true, action: 'login', hostname: 'kiitnest.com' }))
    }) as unknown as typeof fetch
    expect(await verifyTurnstile('tok-123', '203.0.113.7', 'login', prod, fetcher)).toEqual({ ok: true })
    expect(seen?.url).toBe(TURNSTILE_VERIFY_URL)
    expect(seen?.form.get('secret')).toBe('a-secret-key-value')
    expect(seen?.form.get('response')).toBe('tok-123')
    expect(seen?.form.get('remoteip')).toBe('203.0.113.7')
  })

  it('accepts the published dummy secret only when Cloudflare marks the result as a testing one', async () => {
    const dummy = { ...prod, TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA' }
    const marked = answer({ success: true, hostname: 'example.com', metadata: { result_with_testing_key: true } }) as unknown as typeof fetch
    expect(await verifyTurnstile('XXXX.DUMMY.TOKEN.XXXX', '1.1.1.1', 'login', dummy, marked)).toEqual({ ok: true })
    // A real secret never takes this path, even if the answer carries the marker.
    expect(await verifyTurnstile('tok', '1.1.1.1', 'login', prod, marked)).toEqual({ ok: false, reason: 'rejected' })
    // The dummy secret without the marker is held to the normal action and hostname checks.
    expect(await verifyTurnstile('tok', '1.1.1.1', 'login', dummy, answer({ success: true, hostname: 'example.com' }) as unknown as typeof fetch)).toEqual({ ok: false, reason: 'rejected' })
  })

  it('refuses a token the service rejects', async () => {
    expect(await verifyTurnstile('bad', '1.1.1.1', 'login', prod, answer({ success: false }) as unknown as typeof fetch)).toEqual({ ok: false, reason: 'rejected' })
  })

  it('refuses a valid token minted for another action or hostname', async () => {
    expect(await verifyTurnstile('t', '1.1.1.1', 'login', prod, answer({ success: true, action: 'signup', hostname: 'kiitnest.com' }) as unknown as typeof fetch)).toEqual({ ok: false, reason: 'rejected' })
    expect(await verifyTurnstile('t', '1.1.1.1', 'login', prod, answer({ success: true, action: 'login', hostname: 'attacker.example' }) as unknown as typeof fetch)).toEqual({ ok: false, reason: 'rejected' })
  })

  it('refuses a missing, empty, non-string or oversized token without calling the service', async () => {
    let calls = 0
    const fetcher = (async () => {
      calls++
      return new Response('{"success":true}')
    }) as unknown as typeof fetch
    for (const token of [undefined, null, '', 42, {}, 'x'.repeat(2049)]) {
      expect(await verifyTurnstile(token, '1.1.1.1', 'login', prod, fetcher)).toEqual({ ok: false, reason: 'missing' })
    }
    expect(calls).toBe(0)
  })

  it('fails closed when the service errors, is unreachable or answers nonsense', async () => {
    const down = (async () => {
      throw new Error('network down')
    }) as unknown as typeof fetch
    expect(await verifyTurnstile('t', '1.1.1.1', 'login', prod, down)).toEqual({ ok: false, reason: 'unavailable' })
    expect(await verifyTurnstile('t', '1.1.1.1', 'login', prod, answer({}, 500) as unknown as typeof fetch)).toEqual({ ok: false, reason: 'unavailable' })
    const garbage = (async () => new Response('<html>')) as unknown as typeof fetch
    expect(await verifyTurnstile('t', '1.1.1.1', 'login', prod, garbage)).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('honours a different verification address (the test suite points it at a stand-in)', async () => {
    let url = ''
    const fetcher = (async (u: string) => {
      url = u
      return new Response('{"success":true,"action":"login","hostname":"kiitnest.com"}')
    }) as unknown as typeof fetch
    await verifyTurnstile('t', '1.1.1.1', 'login', { ...prod, TURNSTILE_VERIFY_URL: 'http://127.0.0.1:9/siteverify' }, fetcher)
    expect(url).toBe('http://127.0.0.1:9/siteverify')
  })

  it('without a secret: refused in production (fail closed), allowed in development', async () => {
    expect(await verifyTurnstile('t', '1.1.1.1', 'login', { NODE_ENV: 'production' })).toEqual({ ok: false, reason: 'not-configured' })
    expect(await verifyTurnstile(undefined, '1.1.1.1', 'login', { NODE_ENV: 'development' })).toEqual({ ok: true })
  })
})

describe('turnstileSiteKey', () => {
  it('is read from the environment at call time, empty when unset', () => {
    expect(turnstileSiteKey({ TURNSTILE_SITE_KEY: '0x4AAAA-public' })).toBe('0x4AAAA-public')
    expect(turnstileSiteKey({})).toBe('')
  })
})
