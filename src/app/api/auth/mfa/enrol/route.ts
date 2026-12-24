import { NextResponse } from 'next/server'
import { UnauthorizedError, requireStaffIdentityOrThrow } from '@/server/auth/guards'
import { beginEnrolment } from '@/server/auth/mfa/service'
import { unexpectedError } from '@/server/http/errors'

/** Starts setting up an authenticator app. Returns the secret and the otpauth link to the signed-in staff member. */
export async function POST() {
  try {
    const user = await requireStaffIdentityOrThrow()
    const result = await beginEnrolment(user.id, user.email ?? '')
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 })
    return NextResponse.json({ secret: result.secret, uri: result.uri }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
