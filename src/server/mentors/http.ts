import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import type { Code, Result } from './requests'

const STATUS_FOR_CODE: Record<Code, number> = { 'not-found': 404, forbidden: 403, invalid: 400, state: 409, 'rate-limited': 429 }

/** Turns a mentor-request result into JSON with a readable `error` and a stable `code`. */
export function respond<T extends object>(result: Result<T>, successStatus = 200): NextResponse {
  if (result.ok) return NextResponse.json(result, { status: successStatus, headers: { 'cache-control': 'no-store' } })
  const status = STATUS_FOR_CODE[result.code]
  return NextResponse.json({ error: result.error, code: result.code }, { status, headers: status === 429 ? { 'retry-after': '60', 'cache-control': 'no-store' } : { 'cache-control': 'no-store' } })
}

/** Wraps a route: sign-in problems become 401 or 403, anything unexpected becomes a JSON 500 or 503. */
export async function memberRoute(handler: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await handler()
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: error.status === 401 ? 'Sign in to continue.' : 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}

export const readJson = (request: Request) => request.json().catch(() => null)
