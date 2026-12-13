import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { UnauthorizedError, requireStaffOrThrow } from '@/server/auth/guards'
import { resetStaffMfa } from '@/server/auth/mfa/service'
import { limitByUser } from '@/server/security/route-limits'
import { unexpectedError } from '@/server/http/errors'

/** A super admin clears another staff member's second factor. Audited; their sessions end. */
export async function POST(request: Request) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  try {
    const actor = await requireStaffOrThrow('users') // 'users' is super_admin only
    const body = await readJsonCapped(request)
    const email = typeof body?.email === 'string' ? body.email.slice(0, 254) : ''
    if (!email) return NextResponse.json({ error: 'Enter the person’s email address.' }, { status: 400 })
    const result = await resetStaffMfa(actor.id, email)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
