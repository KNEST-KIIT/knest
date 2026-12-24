import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { completeMfaLogin } from '@/server/auth/actions'
import { readChallenge } from '@/server/auth/mfa/service'
import { checkRateLimit, clientIp, refundRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'

/**
 * Second step of a staff sign-in (S-03). The body carries the signed challenge from the password step and a
 * six-digit code or a recovery code. Failures spend the account's and the address's attempt budgets, because
 * six digits are guessable without a ceiling. Both tokens are spent before the code is checked (a burst of
 * parallel guesses cannot all pass a check-then-charge gap) and given back when the code is right.
 */
export async function POST(request: Request) {
  const body = await readJsonCapped(request)
  const ipKey = `mfaIp:${clientIp(request)}`
  const userId = readChallenge(body?.challenge)
  const accountKey = userId ? `mfa:${userId}` : null
  const ipOk = await checkRateLimit(ipKey, RATE_LIMITS.mfaAttemptIp)
  const accountOk = accountKey ? await checkRateLimit(accountKey, RATE_LIMITS.mfaAttempt) : true
  if (!ipOk || !accountOk) {
    // A refused attempt that had already spent the other bucket's token gives it back.
    if (ipOk) await refundRateLimit(ipKey, RATE_LIMITS.mfaAttemptIp)
    if (accountOk && accountKey) await refundRateLimit(accountKey, RATE_LIMITS.mfaAttempt)
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  }
  const result = await completeMfaLogin(body?.challenge, body?.code)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 401 })
  await refundRateLimit(ipKey, RATE_LIMITS.mfaAttemptIp)
  if (accountKey) await refundRateLimit(accountKey, RATE_LIMITS.mfaAttempt)
  return NextResponse.json({ ok: true })
}
