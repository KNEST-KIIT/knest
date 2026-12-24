import { readJsonCapped } from '@/server/http/request-guards'
import { unexpectedError } from '@/server/http/errors'
import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { saveAnswer } from '@/server/applications/actions'
import { limitByUser } from '@/server/security/route-limits'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const limited = await limitByUser('answerSave')
  if (limited) return limited
  const body = await readJsonCapped(request, 256 * 1024)
  const questionId = typeof body?.questionId === 'string' ? body.questionId : undefined
  if (!questionId) return NextResponse.json({ error: 'Missing question.' }, { status: 400 })

  try {
    const result = await saveAnswer(id, questionId, body?.value)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Sign in to continue.' }, { status: error.status })
    }
    return unexpectedError(error)
  }
}
