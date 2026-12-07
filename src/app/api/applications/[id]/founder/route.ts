import { NextResponse } from 'next/server'
import { switchToFounderView } from '@/server/applications/actions'
import { UnauthorizedError } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'

/** The applicant, on their own accepted application, chooses the founder view for their dashboard. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await limitByUser('answerSave')
  if (limited) return limited
  const { id } = await params
  try {
    const result = await switchToFounderView(id)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: error.status })
    return unexpectedError(error)
  }
}
