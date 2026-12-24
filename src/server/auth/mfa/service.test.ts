import { describe, expect, it, vi } from 'vitest'

vi.mock('@/db/client', () => ({ db: {} }))

import { generateRecoveryCodes, hashRecoveryCode, normaliseRecoveryCode, readChallenge, signChallenge, staffMfaRequired } from './service'

const env = { AUTH_SECRET: 's'.repeat(40) }

describe('sign-in challenge', () => {
  it('round-trips the user id and expires after five minutes', () => {
    const now = 1_700_000_000_000
    const token = signChallenge('user-123', now, env)
    expect(readChallenge(token, now + 60_000, env)).toBe('user-123')
    expect(readChallenge(token, now + 5 * 60_000 + 1, env)).toBeNull()
  })

  it('refuses a forged, altered or foreign-key challenge', () => {
    const now = 1_700_000_000_000
    const token = signChallenge('user-123', now, env)
    const [id, exp, sig] = token.split('.')
    const other = Buffer.from('user-999').toString('base64url')
    expect(readChallenge(`${other}.${exp}.${sig}`, now, env)).toBeNull()
    expect(readChallenge(`${id}.${Number(exp) + 100000}.${sig}`, now, env)).toBeNull()
    expect(readChallenge(token, now, { AUTH_SECRET: 'x'.repeat(40) })).toBeNull()
    expect(readChallenge('garbage', now, env)).toBeNull()
    expect(readChallenge(undefined, now, env)).toBeNull()
    expect(readChallenge(42, now, env)).toBeNull()
  })
})

describe('recovery codes', () => {
  it('are ten distinct codes of the form xxxxx-xxxxx', () => {
    const codes = generateRecoveryCodes()
    expect(codes).toHaveLength(10)
    expect(new Set(codes).size).toBe(10)
    for (const code of codes) expect(code).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/)
  })

  it('hash the same however they are typed, and never store the code', () => {
    expect(normaliseRecoveryCode(' ABCDE-fghjk ')).toBe('abcdefghjk')
    expect(hashRecoveryCode('abcde-fghjk')).toBe(hashRecoveryCode('ABCDE FGHJK'))
    expect(hashRecoveryCode('abcde-fghjk')).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('enforcement switch', () => {
  it('is off unless STAFF_MFA_REQUIRED is exactly true', () => {
    expect(staffMfaRequired({})).toBe(false)
    expect(staffMfaRequired({ STAFF_MFA_REQUIRED: 'yes' })).toBe(false)
    expect(staffMfaRequired({ STAFF_MFA_REQUIRED: 'true' })).toBe(true)
  })
})
