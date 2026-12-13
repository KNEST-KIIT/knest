import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import { revokeInvite } from '@/server/members/invites'
import { limitByUser } from '@/server/security/route-limits'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  const { id } = await params
  const body = await readJsonCapped(request)
  try {
    const result = await revokeInvite(id, body?.reason)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
