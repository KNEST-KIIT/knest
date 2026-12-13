import { readJsonCapped } from '@/server/http/request-guards'
import { unexpectedError } from '@/server/http/errors'
import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { limitByUser } from '@/server/security/route-limits'
import { setMemberActive } from '@/server/members/actions'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  const { id } = await params
  const body = await readJsonCapped(request)
  const isActive = body?.isActive

  // Strictly boolean: a truthy string must not silently reactivate an account.
  if (typeof isActive !== 'boolean') {
    return NextResponse.json({ error: 'Say whether the account is active.' }, { status: 400 })
  }

  try {
    const result = await setMemberActive(id, isActive, body?.reason)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    }
    return unexpectedError(error)
  }
}
