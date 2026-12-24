import { describe, expect, it } from 'vitest'
import { base32Decode, base32Encode, generateTotpSecret, hotp, otpauthUri, totpCode, verifyTotp } from './totp'

// RFC 6238 appendix B, SHA-1 secret "12345678901234567890". The RFC lists 8-digit codes; the last
// six digits are what a 6-digit generator produces.
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'))

describe('TOTP (RFC 6238)', () => {
  it('matches the RFC test vectors', () => {
    expect(totpCode(RFC_SECRET, 59_000)).toBe('287082')
    expect(totpCode(RFC_SECRET, 1_111_111_109_000)).toBe('081804')
    expect(totpCode(RFC_SECRET, 1_111_111_111_000)).toBe('050471')
    expect(totpCode(RFC_SECRET, 2_000_000_000_000)).toBe('279037')
  })

  it('matches the RFC 4226 HOTP vectors', () => {
    const secret = Buffer.from('12345678901234567890')
    expect([0, 1, 2].map((n) => hotp(secret, n))).toEqual(['755224', '287082', '359152'])
  })

  it('round-trips base32 and generates 160-bit secrets', () => {
    const secret = generateTotpSecret()
    expect(secret).toMatch(/^[A-Z2-7]{32}$/)
    expect(base32Encode(base32Decode(secret))).toBe(secret)
    expect(() => base32Decode('not*base32')).toThrow()
  })

  it('accepts the current, previous and next step and nothing else', () => {
    const now = 1_700_000_000_000
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, now), now)).not.toBeNull()
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, now - 30_000), now)).not.toBeNull()
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, now + 30_000), now)).not.toBeNull()
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, now - 90_000), now)).toBeNull()
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, now + 90_000), now)).toBeNull()
  })

  it('refuses a step that was already used, and malformed input', () => {
    const now = 1_700_000_000_000
    const code = totpCode(RFC_SECRET, now)
    const step = verifyTotp(RFC_SECRET, code, now)!
    expect(verifyTotp(RFC_SECRET, code, now, step)).toBeNull()
    expect(verifyTotp(RFC_SECRET, '12345', now)).toBeNull()
    expect(verifyTotp(RFC_SECRET, 'abcdef', now)).toBeNull()
    expect(verifyTotp(RFC_SECRET, `${code.slice(0, 3)} ${code.slice(3)}`, now)).not.toBeNull()
  })

  it('builds an otpauth URI with the secret and issuer', () => {
    const uri = otpauthUri('ABCDEF234567', 'a@b.test')
    expect(uri).toMatch(/^otpauth:\/\/totp\/KNEST%3Aa%40b\.test\?/)
    expect(uri).toContain('secret=ABCDEF234567')
    expect(uri).toContain('issuer=KNEST')
  })
})
