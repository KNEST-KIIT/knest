import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { getSessionUser } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import { acceptInvite } from '@/server/members/invites'
import { limitByUser } from '@/server/security/route-limits'

/** Accepts a staff invitation for the signed-in person. The address on the account must match the invitation. */
export async function POST(request: Request) {
  const session = await getSessionUser()
  if (!session) return NextResponse.json({ error: 'Sign in to accept this invitation.' }, { status: 401 })
  const limited = await limitByUser('inviteAccept')
  if (limited) return limited
  const body = await readJsonCapped(request)
  const token = typeof body?.token === 'string' ? body.token : ''
  try {
    const result = await acceptInvite(token, session.id)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true, role: result.role })
  } catch (error) {
    return unexpectedError(error)
  }
}
