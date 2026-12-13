import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { UnauthorizedError, requireStaffIdentityOrThrow } from '@/server/auth/guards'
import { confirmEnrolment } from '@/server/auth/mfa/service'
import { currentSessionToken } from '@/server/auth/session'
import { checkRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'
import { unexpectedError } from '@/server/http/errors'

/** Finishes enrolment with a first code, and returns the recovery codes. They are shown once. */
export async function POST(request: Request) {
  try {
    const user = await requireStaffIdentityOrThrow()
    if (!(await checkRateLimit(`mfa:${user.id}`, RATE_LIMITS.mfaAttempt))) {
      return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
    }
    const body = await readJsonCapped(request)
    const code = typeof body?.code === 'string' ? body.code : ''
    const result = await confirmEnrolment(user.id, code, await currentSessionToken())
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true, recoveryCodes: result.recoveryCodes }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
