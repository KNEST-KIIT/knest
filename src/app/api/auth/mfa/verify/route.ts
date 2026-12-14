import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { UnauthorizedError, requireStaffIdentityOrThrow } from '@/server/auth/guards'
import { markSessionVerified, verifySecondFactor } from '@/server/auth/mfa/service'
import { currentSessionToken } from '@/server/auth/session'
import { checkRateLimit, refundRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'
import { unexpectedError } from '@/server/http/errors'

/**
 * Step-up for a staff session that did not come from the password form (Google, e-mail link) or that
 * has lost its verification. A correct code marks this one session as verified.
 */
export async function POST(request: Request) {
  try {
    const user = await requireStaffIdentityOrThrow()
    const key = `mfa:${user.id}`
    // Spent before the code is checked so parallel guesses cannot all pass a check-then-charge gap; a right code refunds it.
    if (!(await checkRateLimit(key, RATE_LIMITS.mfaAttempt))) {
      return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
    }
    const body = await readJsonCapped(request)
    const code = typeof body?.code === 'string' && body.code.length <= 32 ? body.code : ''
    const token = await currentSessionToken()
    if (!token || !(await verifySecondFactor(user.id, code))) {
      return NextResponse.json({ error: 'That code is not right. Check your authenticator app and try the new code.' }, { status: 401 })
    }
    await markSessionVerified(token)
    await refundRateLimit(key, RATE_LIMITS.mfaAttempt)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
