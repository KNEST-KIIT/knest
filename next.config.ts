import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'

const isVercel = Boolean(process.env.VERCEL)

/**
 * The Content-Security-Policy is set in src/proxy.ts, not here: pages need a
 * per-request nonce and a static headers() export cannot mint one
 * (src/server/security/csp.ts, SECURITY-REVIEW.md S-01).
 */

/**
 * Responses that depend on who is signed in, or that carry private data, must
 * never be stored by a shared cache (CloudFront, a corporate proxy). The CDN is
 * also configured not to cache these paths; this is the origin saying so itself.
 */
const PRIVATE_PATHS = [
  '/api/:path*',
  '/dashboard/:path*',
  '/admin/:path*',
  '/apply/:path*',
  '/onboarding/:path*',
  '/login',
  '/signup',
  '/verify/:path*',
  '/reset/:path*',
  '/auth/:path*',
]
const noStore = PRIVATE_PATHS.map((source) => ({
  source,
  headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
}))

const nextConfig: NextConfig = {
  // OAuth requires byte-for-byte redirect matching. NextRequest otherwise
  // changes 127.0.0.1 to localhost between authorization and token exchange.
  skipProxyUrlNormalize: true,
  output: isVercel ? undefined : 'standalone',
  reactStrictMode: true,
  experimental: {
    // Keep the framework's production gate on the minimum patched release.
    agentUpgrade: 'security',
    // The public site and Payload each own their document; unmatched URLs need a shared 404.
    globalNotFound: true,
    // With a proxy (src/proxy.ts) Next buffers each request body and silently truncates it at
    // this size (default 10 MB). Uploads may be exactly 10 MB plus multipart framing, so the
    // buffer must be larger, or a file at the limit arrives cut off and fails to parse.
    proxyClientMaxBodySize: '12mb',
  },
  poweredByHeader: false,
  async headers() {
    return [
      ...noStore,
      // The service worker must revalidate on every load so a fix reaches installed copies.
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // camera is for the lab check-in QR scanner, on this origin only.
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
    ]
  },
}

export default withPayload(nextConfig)
