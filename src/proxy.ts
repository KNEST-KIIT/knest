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

  // Until the release manifest turns indexing on, nothing here may appear in a search engine.
  // Signed-in and staff areas and the API are never indexable, even once the launch gate opens; the page metadata
  // says so for most of them, and this header covers the ones whose markup is not ours (the Payload admin, JSON).
  const path = request.nextUrl.pathname
  const privateArea = /^\/(admin|api|dashboard|apply|onboarding|lab-device)(\/|$)/.test(path)
  if (privateArea || process.env.SITE_INDEXING !== 'on') response.headers.set('x-robots-tag', 'noindex, nofollow')
  return response
}

export const config = { matcher: '/:path*' }
