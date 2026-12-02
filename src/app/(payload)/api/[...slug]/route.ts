import config from '@payload-config'
import {
  REST_DELETE,
  REST_GET,
  REST_OPTIONS,
  REST_PATCH,
  REST_POST,
  REST_PUT,
} from '@payloadcms/next/routes'
import { limitByIp } from '@/server/security/route-limits'

const restGet = REST_GET(config)

// Anonymous callers share one bucket per address (S-08). A request carrying a session
// cookie is the staff console or a signed-in member; Payload's own access control decides
// what it may read, and the staff UI makes many reads per page, so it is not counted.
const hasSessionCookie = (request: Request) => /(?:^|;\s*)(?:__Secure-)?authjs\.session-token=/.test(request.headers.get('cookie') ?? '')

export const GET: typeof restGet = async (request, context) => {
  if (!hasSessionCookie(request)) {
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
