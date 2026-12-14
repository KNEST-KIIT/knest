import { describe, expect, it } from 'vitest'
import { decryptSecret, encryptSecret, isEncryptedSecret, readStoredSecret } from './secret-box'

const env = { AUTH_SECRET: 'a'.repeat(40) }

describe('secret box', () => {
  it('round-trips and never stores the plaintext', () => {
    const sealed = encryptSecret('JBSWY3DPEHPK3PXP', 'staff-mfa', env)
    expect(sealed).not.toContain('JBSWY3DPEHPK3PXP')
    expect(isEncryptedSecret(sealed)).toBe(true)
    expect(decryptSecret(sealed, 'staff-mfa', env)).toBe('JBSWY3DPEHPK3PXP')
  })

  it('uses a fresh IV each time', () => {
    expect(encryptSecret('x', 'p', env)).not.toBe(encryptSecret('x', 'p', env))
  })

  it('refuses another purpose, another key, and tampering', () => {
    const sealed = encryptSecret('secret', 'staff-mfa', env)
    expect(() => decryptSecret(sealed, 'telegram', env)).toThrow()
    expect(() => decryptSecret(sealed, 'staff-mfa', { AUTH_SECRET: 'b'.repeat(40) })).toThrow()
    const parts = sealed.split('.')
    parts[3] = Buffer.from('tampered').toString('base64url')
    expect(() => decryptSecret(parts.join('.'), 'staff-mfa', env)).toThrow()
  })

  it('reads legacy plaintext unchanged and null as null', () => {
    expect(readStoredSecret('123456:ABC', 'telegram', env)).toBe('123456:ABC')
    expect(readStoredSecret(null, 'telegram', env)).toBeNull()
    expect(readStoredSecret(encryptSecret('123456:ABC', 'telegram', env), 'telegram', env)).toBe('123456:ABC')
  })

  it('needs a secret to be configured', () => {
    expect(() => encryptSecret('x', 'p', {})).toThrow(/AUTH_SECRET/)
  })
})
