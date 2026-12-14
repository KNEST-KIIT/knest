import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

// Mock db and dependencies
vi.mock('@/db', () => ({
  db: {
    transaction: vi.fn(),
    query: {
      users: {
        findFirst: vi.fn(),
      },
    },
  },
}))

vi.mock('./session', () => ({
  createDatabaseSession: vi.fn(),
  destroyDatabaseSession: vi.fn(),
}))

vi.mock('./tokens', () => ({
  issueToken: vi.fn(),
  consumeToken: vi.fn(),
  tokenLooksValid: vi.fn(),
}))

vi.mock('@/server/security/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => true),
  RATE_LIMITS: { verifySendAddress: { capacity: 3, refillIntervalSeconds: 3600 } },
}))

vi.mock('./password-work', () => ({
  hashPassword: vi.fn(async () => 'hash'),
  comparePassword: vi.fn(),
  PasswordBusyError: class extends Error {},
}))

vi.mock('@/server/email', () => ({
  sendEmail: vi.fn(),
}))

vi.mock('@/server/telemetry/events', () => ({
  track: vi.fn(),
}))

import { ActivationError, confirmEmailVerification, resetPassword } from './actions'
import { tokenLooksValid } from './tokens'
import { hashPassword } from './password-work'

describe('confirmEmailVerification (QA-004 unit tests)', () => {
  it('rejects invalid email formats early', async () => {
    const res = await confirmEmailVerification('not-an-email', 'valid-token-12345', 'ValidPassword123!')
    expect(res).toEqual({ ok: false, error: 'That link is invalid.' })
  })

  it('rejects empty tokens early', async () => {
    const res = await confirmEmailVerification('user@example.com', '', 'ValidPassword123!')
    expect(res).toEqual({ ok: false, error: 'That link is invalid.' })
  })

  it('rejects passwords under 12 characters early without touching DB', async () => {
    const res = await confirmEmailVerification('user@example.com', 'valid-token-12345', 'Short1!')
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error).toBe('Use at least 12 characters.')
    }
  })

  it('ActivationError retains custom message and name', () => {
    const err = new ActivationError('Custom activation error')
    expect(err).toBeInstanceOf(Error)
    expect(err.name).toBe('ActivationError')
    expect(err.message).toBe('Custom activation error')
  })
})

describe('bogus links cost no hashing slot (SEC-07)', () => {
  it('resetPassword turns an unknown token away before hashing', async () => {
    vi.mocked(tokenLooksValid).mockResolvedValueOnce(false)
    vi.mocked(hashPassword).mockClear()
    const res = await resetPassword('user@example.com', 'bogus', 'ValidPassword123!')
    expect(res).toEqual({ ok: false, error: 'That link has expired. Request a new one.' })
    expect(hashPassword).not.toHaveBeenCalled()
  })

  it('confirmEmailVerification turns an unknown token away before hashing, with the same message', async () => {
    vi.mocked(tokenLooksValid).mockResolvedValueOnce(false)
    vi.mocked(hashPassword).mockClear()
    const res = await confirmEmailVerification('user@example.com', 'bogus', 'ValidPassword123!')
    expect(res).toEqual({ ok: false, error: 'That link has expired. Request a new one.' })
    expect(hashPassword).not.toHaveBeenCalled()
  })
})
