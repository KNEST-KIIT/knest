import { describe, expect, it } from 'vitest'
import { declaredBodyLength, parseIntegerId, refuseUnboundedBody } from './request-guards'

describe('declared body length (BE-02)', () => {
  it('accepts a length within the limit', () => {
    expect(declaredBodyLength('1024', 2048)).toBe('ok')
    expect(declaredBodyLength('2048', 2048)).toBe('ok')
  })

  it('refuses a missing or unusable length, which is what a chunked upload looks like', () => {
    expect(declaredBodyLength(null, 2048)).toBe('missing')
    expect(declaredBodyLength('', 2048)).toBe('missing')
    expect(declaredBodyLength('abc', 2048)).toBe('missing')
    expect(declaredBodyLength('-5', 2048)).toBe('missing')
    expect(declaredBodyLength('1e9', 2048)).toBe('missing')
  })

  it('refuses a length over the limit', () => {
    expect(declaredBodyLength('2049', 2048)).toBe('too-large')
  })

  it('answers 411 for a chunked request and 413 for an oversized one', async () => {
    const chunked = refuseUnboundedBody(new Request('http://x.test/', { method: 'POST' }), 100, 'big')
    expect(chunked?.status).toBe(411)
    const big = refuseUnboundedBody(new Request('http://x.test/', { method: 'POST', headers: { 'content-length': '101' } }), 100, 'big')
    expect(big?.status).toBe(413)
    expect(await big?.json()).toEqual({ error: 'big' })
    expect(refuseUnboundedBody(new Request('http://x.test/', { method: 'POST', headers: { 'content-length': '100' } }), 100, 'big')).toBeNull()
  })
})

describe('integer id parsing (BE-18)', () => {
  it('accepts ordinary ids', () => {
    expect(parseIntegerId('1')).toBe(1)
    expect(parseIntegerId('2147483647')).toBe(2147483647)
  })

  it('refuses zero, negatives, fractions, exponents, padding tricks and out-of-range values', () => {
    for (const bad of ['0', '-1', '1.5', '1e3', '2147483648', '10000000000', '99999999999999999999', '', ' 1', '0x10', 'abc']) {
      expect(parseIntegerId(bad), bad).toBeNull()
    }
  })
})

describe('readJsonCapped (SEC-11)', () => {
  const post = (body: string) => new Request('http://x.test/', { method: 'POST', body })
  it('parses a small body and answers null for malformed, empty or oversized ones', async () => {
    const { readJsonCapped } = await import('./request-guards')
    expect(await readJsonCapped(post('{"a":1}'))).toEqual({ a: 1 })
    expect(await readJsonCapped(post('not json'))).toBeNull()
    expect(await readJsonCapped(post(''))).toBeNull()
    expect(await readJsonCapped(post(JSON.stringify({ a: 'x'.repeat(200) })), 100)).toBeNull()
  })
})
