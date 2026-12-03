import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { isCommunityEnabled } from '@/server/features'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'
import type { Code, Result } from './service'

const STATUS_FOR_CODE: Record<Code, number> = {
  closed: 404,
  'not-found': 404,
  forbidden: 403,
  'not-joined': 403,
  suspended: 403,
  muted: 403,
  invalid: 400,
  state: 409,
  'rate-limited': 429,
}

/** Turns a service result into JSON. Failures carry a readable `error` and a stable `code`. */
export function respond<T extends object>(result: Result<T>, successStatus = 200): NextResponse {
  if (result.ok) return NextResponse.json(result, { status: successStatus, headers: { 'cache-control': 'no-store' } })
  const status = STATUS_FOR_CODE[result.code]
  return NextResponse.json({ error: result.error, code: result.code }, { status, headers: status === 429 ? { 'retry-after': '60', 'cache-control': 'no-store' } : { 'cache-control': 'no-store' } })
}

/**
 * Wraps a community route. While the feature is off the routes do not exist as far as a caller can tell (404).
 * Then a per-user rate limit, then the handler; a missing sign-in or permission becomes 401 or 403.
 */
export async function communityRoute(
  handler: () => Promise<NextResponse>,
  limit: 'communityRead' | 'communityManage' | 'communityPoll' | 'staffAction' = 'communityRead',
): Promise<NextResponse> {
  if (!isCommunityEnabled()) return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  try {
    const limited = await limitByUser(limit)
    if (limited) return limited
    return await handler()
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.status === 401 ? 'Sign in to continue.' : 'Not permitted.' }, { status: error.status })
    }
    return unexpectedError(error)
  }
}

export const readJson = (request: Request) => request.json().catch(() => null)

/** A page cursor from the query string, or null. */
export function cursorParam(request: Request, name: string): string | null {
  return new URL(request.url).searchParams.get(name)
}
