import { NextResponse } from 'next/server'
import { completeMfaLogin } from '@/server/auth/actions'
import { readChallenge } from '@/server/auth/mfa/service'
import { unexpectedError } from '@/server/http/errors'
import { checkRateLimit, clientIp, RATE_LIMITS } from '@/server/security/rate-limit'

/**
 * Second step of a staff sign-in (S-03). Atomically spends the attempt budget before
 * verifying the challenge/TOTP code so parallel requests cannot race the counter.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    const ipKey = `mfaIp:${clientIp(request)}`
    if (!(await checkRateLimit(ipKey, RATE_LIMITS.mfaAttemptIp))) {
      return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
    }
    const userId = readChallenge(body?.challenge)
    if (userId && !(await checkRateLimit(`mfa:${userId}`, RATE_LIMITS.mfaAttempt))) {
      return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
    }
    const result = await completeMfaLogin(body?.challenge, body?.code)
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 401 })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    return unexpectedError(error)
  }
}
