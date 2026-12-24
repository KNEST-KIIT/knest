import { NextResponse } from 'next/server'
import config from '@payload-config'
import {
  REST_DELETE,
  REST_GET,
  REST_OPTIONS,
  REST_PATCH,
  REST_POST,
  REST_PUT,
} from '@payloadcms/next/routes'
import { auth } from '@/server/auth'
import {
  MAX_ANONYMOUS_API_DEPTH,
  MAX_ANONYMOUS_API_LIMIT,
  MAX_ANONYMOUS_WHERE_CLAUSES,
} from '@/server/security/edge-guard'
import { limitByIp } from '@/server/security/route-limits'

const restGet = REST_GET(config)

// Anonymous callers share one bucket per address (S-08) and are bounded on page size, depth, and where clauses (S-07).
// Verify the actual session via auth() rather than trusting cookie presence alone so a spoofed cookie cannot bypass caps.
const hasSessionCookie = (request: Request) => /(?:^|;\s*)(?:__Secure-)?authjs\.session-token=/.test(request.headers.get('cookie') ?? '')

function exceedsAnonymousBounds(url: URL): boolean {
  const rawLimit = url.searchParams.get('limit')
  if (rawLimit !== null) {
    const limit = Number(rawLimit)
    if (!Number.isFinite(limit) || limit <= 0 || limit > MAX_ANONYMOUS_API_LIMIT) return true
  }
  if (url.searchParams.get('pagination')?.toLowerCase() === 'false') return true
  const depth = url.searchParams.get('depth')
  if (depth !== null && (!/^\d+$/.test(depth) || Number(depth) > MAX_ANONYMOUS_API_DEPTH)) return true
  if ([...url.searchParams.keys()].filter((name) => name.startsWith('where')).length > MAX_ANONYMOUS_WHERE_CLAUSES) {
    return true
  }
  return false
}

export const GET: typeof restGet = async (request, context) => {
  const session = hasSessionCookie(request) ? await auth().catch(() => null) : null
  if (!session?.user) {
    if (exceedsAnonymousBounds(new URL(request.url))) {
      return new NextResponse('Bad request', { status: 400, headers: { 'cache-control': 'no-store' } })
    }
    const limited = await limitByIp(request, 'cmsRead')
    if (limited) return limited
  }
  return restGet(request, context)
}
export const POST = REST_POST(config)
export const DELETE = REST_DELETE(config)
export const PATCH = REST_PATCH(config)
export const PUT = REST_PUT(config)
export const OPTIONS = REST_OPTIONS(config)
