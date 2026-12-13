import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import { createInvite } from '@/server/members/invites'
import { limitByUser } from '@/server/security/route-limits'

export async function POST(request: Request) {
  const limited = (await limitByUser('staffInvite')) ?? (await limitByUser('staffAction'))
  if (limited) return limited
  const body = await readJsonCapped(request)
  try {
    const result = await createInvite({ email: body?.email, role: body?.staffRole, note: body?.note })
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true, id: result.id, link: result.link }, { status: 201 })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
