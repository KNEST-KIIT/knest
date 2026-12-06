import { NextResponse } from 'next/server'
import { completeMfaLogin } from '@/server/auth/actions'
import { readChallenge } from '@/server/auth/mfa/service'
import { checkRateLimit, clientIp, hasRateLimitCapacity, RATE_LIMITS } from '@/server/security/rate-limit'

/**
 * Second step of a staff sign-in (S-03). The body carries the signed challenge from the password step and a
 * six-digit code or a recovery code. Failures spend the account's and the address's attempt budgets, because
 * six digits are guessable without a ceiling.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const ipKey = `mfaIp:${clientIp(request)}`
  const userId = readChallenge(body?.challenge)
  const accountKey = userId ? `mfa:${userId}` : null
  if (!(await hasRateLimitCapacity(ipKey, RATE_LIMITS.mfaAttemptIp)) || (accountKey && !(await hasRateLimitCapacity(accountKey, RATE_LIMITS.mfaAttempt)))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  }
  const result = await completeMfaLogin(body?.challenge, body?.code)
  if (!result.ok) {
    await checkRateLimit(ipKey, RATE_LIMITS.mfaAttemptIp)
    if (accountKey) await checkRateLimit(accountKey, RATE_LIMITS.mfaAttempt)
    return NextResponse.json({ error: result.error }, { status: 401 })
  }
  return NextResponse.json({ ok: true })
}
