import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'
import type { AccessResult } from './service'

/**
 * The shared shell of every room-access write: rate limit, read the JSON body, run the action, and turn its
 * result into a response. An action that fails on its own terms answers 400 with a message for the person; a
 * role without access answers with the guard's own status.
 */
export async function handleAccessWrite<T extends object>(request: Request, action: (body: Record<string, unknown>) => Promise<AccessResult<T>>, status = 200) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'That request was not understood.' }, { status: 400 })
  try {
    const result = await action(body as Record<string, unknown>)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json(result, { status })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
