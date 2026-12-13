import { readJsonCapped } from '@/server/http/request-guards'
import { unexpectedError } from '@/server/http/errors'
import { NextResponse } from 'next/server'
import { UnauthorizedError, requireStaffOrThrow } from '@/server/auth/guards'
import { limitByUser } from '@/server/security/route-limits'
import { changeApplicationStatus } from '@/server/applications/review'
import { staffStatusChangeSchema } from '@/server/applications/validation'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  const { id } = await params

  try {
    // Authorise before looking at the body: a session that may not act here (no staff role, or a staff session that
    // has not passed its second factor) is told so with 403, and learns nothing about what the route validates.
    await requireStaffOrThrow('applications')

    const rawBody = await readJsonCapped(request)
    const parsed = staffStatusChangeSchema.safeParse(rawBody)
    if (!parsed.success) {
      const error = parsed.error.issues[0]?.message ?? 'Invalid status change request.'
      return NextResponse.json({ error }, { status: 400 })
    }
    const { status, note, message } = parsed.data

    const result = await changeApplicationStatus(id, status, note ?? undefined, message ?? undefined)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.code === 'conflict' ? 409 : 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    }
    return unexpectedError(error)
  }
}
