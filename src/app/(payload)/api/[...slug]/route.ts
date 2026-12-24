import config from '@payload-config'
import {
  REST_DELETE,
  REST_GET,
  REST_OPTIONS,
  REST_PATCH,
  REST_POST,
  REST_PUT,
} from '@payloadcms/next/routes'
import { NextResponse } from 'next/server'
import { getSessionUser } from '@/server/auth/guards'
import { anonymousQueryTooLarge, hasSessionCookie } from '@/server/security/edge-guard'
import { limitByIp } from '@/server/security/route-limits'

const restGet = REST_GET(config)

// Anonymous callers share one bucket per address (S-08) and get the capped query shapes (S-07).
// A request that carries a REAL session is the staff console or a signed-in member; Payload's
// own access control decides what it may read, and the staff UI makes many reads per page, so
// it is neither counted nor capped. The cookie's name proves nothing (anyone can send
// `authjs.session-token=x`), so the session is looked up; the lookup only runs when a cookie
// is present, and a failed lookup counts as anonymous.
async function hasValidSession(request: Request): Promise<boolean> {
  if (!hasSessionCookie(request.headers.get('cookie'))) return false
  try {
    return (await getSessionUser()) !== null
  } catch {
    return false
  }
}

export const GET: typeof restGet = async (request, context) => {
  if (!(await hasValidSession(request))) {
    const limited = await limitByIp(request, 'cmsRead')
    if (limited) return limited
    const { searchParams } = new URL(request.url)
    if (anonymousQueryTooLarge((name) => searchParams.get(name), [...searchParams.keys()])) {
      return NextResponse.json({ error: 'That request asks for too much. Ask for a smaller page.' }, { status: 400 })
    }
  }
  return restGet(request, context)
}
export const POST = REST_POST(config)
export const DELETE = REST_DELETE(config)
export const PATCH = REST_PATCH(config)
export const PUT = REST_PUT(config)
export const OPTIONS = REST_OPTIONS(config)
