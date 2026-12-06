import { describe, expect, it } from 'vitest'
import { clientIpFromHeaders, clientIpSource } from './client-ip'

const headers = (h: Record<string, string>) => (name: string) => h[name.toLowerCase()] ?? null

describe('client address source (KN-22c)', () => {
  it('defaults to CloudFront in production and to X-Forwarded-For elsewhere', () => {
    expect(clientIpSource({ NODE_ENV: 'production' })).toBe('cloudfront')
    expect(clientIpSource({ NODE_ENV: 'development' })).toBe('x-forwarded-for')
    expect(clientIpSource({ NODE_ENV: 'production', CLIENT_IP_SOURCE: 'x-forwarded-for' })).toBe('x-forwarded-for')
  })

  it('in CloudFront mode a spoofed X-Forwarded-For changes nothing', () => {
    const env = { NODE_ENV: 'production' }
    const real = clientIpFromHeaders(headers({ 'cloudfront-viewer-address': '203.0.113.7:51234', 'x-forwarded-for': '1.1.1.1' }), env)
    const spoofed = clientIpFromHeaders(headers({ 'cloudfront-viewer-address': '203.0.113.7:51234', 'x-forwarded-for': '9.9.9.9, 8.8.8.8' }), env)
    expect(real).toBe('203.0.113.7')
    expect(spoofed).toBe('203.0.113.7')
  })

  it('reads IPv6 viewer addresses with the trailing port, bracketed or not', () => {
    const env = { NODE_ENV: 'production' }
    expect(clientIpFromHeaders(headers({ 'cloudfront-viewer-address': '2001:db8::1:46532' }), env)).toBe('2001:db8::1')
    expect(clientIpFromHeaders(headers({ 'cloudfront-viewer-address': '[2001:db8::1]:46532' }), env)).toBe('2001:db8::1')
  })

  it('does not fall back to the spoofable header when CloudFront’s is missing', () => {
    expect(clientIpFromHeaders(headers({ 'x-forwarded-for': '1.1.1.1' }), { NODE_ENV: 'production' })).toBe('unknown')
  })

  it('X-Forwarded-For mode takes the entry the trusted proxy appended, never the caller-written left side', () => {
    const env = { NODE_ENV: 'test' }
    expect(clientIpFromHeaders(headers({ 'x-forwarded-for': '198.51.100.9' }), env)).toBe('198.51.100.9')
    expect(clientIpFromHeaders(headers({ 'x-forwarded-for': '9.9.9.9, 8.8.8.8, 198.51.100.9' }), env)).toBe('198.51.100.9')
    expect(clientIpFromHeaders(headers({}), env)).toBe('unknown')
  })

  it('rotating the caller-written part of X-Forwarded-For cannot change the key (KN-22c)', () => {
    const keys = new Set<string>()
    for (let i = 0; i < 50; i++) {
      keys.add(clientIpFromHeaders(headers({ 'x-forwarded-for': `198.18.0.${i}, 203.0.113.50` }), { NODE_ENV: 'test' }))
    }
    expect([...keys]).toEqual(['203.0.113.50'])
  })

  it('counts several trusted proxies from the right', () => {
    const env = { NODE_ENV: 'test', CLIENT_IP_TRUSTED_HOPS: '2' }
    expect(clientIpFromHeaders(headers({ 'x-forwarded-for': 'spoof, 203.0.113.7, 10.0.0.9' }), env)).toBe('203.0.113.7')
    expect(clientIpFromHeaders(headers({ 'x-forwarded-for': '203.0.113.7' }), env)).toBe('203.0.113.7')
  })

  it('ignores a nonsense hop count', () => {
    expect(clientIpFromHeaders(headers({ 'x-forwarded-for': 'a, b' }), { NODE_ENV: 'test', CLIENT_IP_TRUSTED_HOPS: '0' })).toBe('b')
  })
})
