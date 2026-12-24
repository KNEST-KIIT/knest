import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { guardRequest } from '@/server/security/edge-guard'
import { buildNonceCsp, buildStaticCsp, createNonce, usesNoncePolicy } from '@/server/security/csp'

const isDev = process.env.NODE_ENV === 'development'

export function proxy(request: NextRequest) {
  const decision = guardRequest(
    { method: request.method, pathname: request.nextUrl.pathname, header: (name) => request.headers.get(name), query: (name) => request.nextUrl.searchParams.get(name), queryNames: () => [...request.nextUrl.searchParams.keys()] },
    process.env,
  )
  if (!decision.allow) {
    const body = decision.status === 400 ? 'Bad request' : 'Forbidden'
    return new NextResponse(body, { status: decision.status, headers: { 'cache-control': 'no-store' } })
  }

  // Pages KNEST renders get a per-request nonce, passed on the request so Next
  // can stamp its own scripts. The Payload admin and the API keep the static
  // policy. This is the only place the Content-Security-Policy is set.
  let response: NextResponse
  let csp: string
  if (usesNoncePolicy(request.nextUrl.pathname)) {
    const nonce = createNonce()
    csp = buildNonceCsp(nonce, isDev)
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-nonce', nonce)
    // Lets a layout choose its chrome by path (signed-in members get the product shell on member-useful public pages).
    requestHeaders.set('x-pathname', request.nextUrl.pathname)
    requestHeaders.set('Content-Security-Policy', csp)
    response = NextResponse.next({ request: { headers: requestHeaders } })
  } else {
    csp = buildStaticCsp(isDev)
    response = NextResponse.next()
  }
  response.headers.set('Content-Security-Policy', csp)

  // Never allow indexing when SITE_INDEXING is off, on private/auth/API routes, or on raw CloudFront hostnames.
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(':')[0]?.toLowerCase() ?? ''
  const isPrivatePath = /^\/(api|admin|dashboard|apply|onboarding|login|signup|verify|reset|auth|invite|lab-device)(\/|$)/.test(request.nextUrl.pathname)
  if (process.env.SITE_INDEXING !== 'on' || isPrivatePath || host.endsWith('.cloudfront.net')) {
    response.headers.set('x-robots-tag', 'noindex, nofollow')
  }
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|images/|icons/|favicon\\.ico|sw\\.js).*)'],
}
