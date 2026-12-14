import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'

type Outcome<T> = ({ ok: true } & T) | { ok: false; error: string }

/**
 * The shared shell of a staff JSON write: rate limit, read the body, run the action, and turn its result into a
 * response. An action that refuses on its own terms answers 400 with a message for the person; a role without
 * access answers with the guard's own status; anything unexpected is logged and answered as a plain 500.
 */
export async function handleStaffWrite<T extends object>(
  request: Request,
  action: (body: Record<string, unknown>) => Promise<Outcome<T>>,
  options: { status?: number; limit?: 'staffAction' | 'staffInvite' | 'memberAction' } = {},
) {
  const limited = await limitByUser(options.limit ?? 'staffAction')
  if (limited) return limited
  const body = await request.json().catch(() => ({}))
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'That request was not understood.' }, { status: 400 })
  try {
    const result = await action(body as Record<string, unknown>)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json(result, { status: options.status ?? 200 })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
