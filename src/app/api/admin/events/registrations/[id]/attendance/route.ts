import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { setAttendance } from '@/server/events/roster'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'

/** Marks one registrant as attended or not. Staff with access to events; recorded in the audit trail. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  const { id } = await params
  const body = await readJsonCapped(request)
  if (typeof body?.attended !== 'boolean') return NextResponse.json({ error: 'Say whether they attended (true or false).' }, { status: 400 })
  try {
    const result = await setAttendance(id, body.attended)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
