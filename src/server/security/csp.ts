import { VIDEO_EMBED_ORIGINS } from '@/lib/video-embed'

/**
 * Content Security Policy for the KNEST site (SECURITY-REVIEW.md S-01).
 *
 * Two policies, chosen by path:
 *  - Pages we render ourselves (public site, member area, staff console) get a
 *    per-request nonce on script-src and no 'unsafe-inline' for scripts. The
 *    proxy mints the nonce and Next applies it to its own scripts.
 *  - The Payload admin UI and the API keep the static policy from
 *    next.config.ts, because Payload ships its own inline hydration scripts.
 *
 * 'strict-dynamic' is left out on purpose: the host allowlist ('self' and the
 * Turnstile origin) keeps chunk loading and the Turnstile widget working, and
 * the policy still refuses any inline script without the nonce.
 * style-src keeps 'unsafe-inline' because React style attributes need it; that
 * is the smaller risk named in the review.
 */

/** Staff console routes that KNEST renders itself. Everything else under /admin belongs to Payload. */
const STAFF_ADMIN_SEGMENTS = new Set([
  'access',
  'analytics',
  'applications',
  'audit',
  'documents',
  'enquiries',
  'events',
  'hackathons',
  'interest',
  'labs',
  'mail',
  'members',
  'moderation',
  'notices',
  'overview',
  'settings',
  'ventures',
])

/** True when the nonce policy applies: not the API, not Payload's own admin UI, not a framework asset. */
export function usesNoncePolicy(pathname: string): boolean {
  if (pathname === '/api' || pathname.startsWith('/api/')) return false
  if (pathname.startsWith('/_next/')) return false
  if (pathname === '/admin') return false
  if (pathname.startsWith('/admin/')) {
    const segment = pathname.slice('/admin/'.length).split('/')[0] ?? ''
    return STAFF_ADMIN_SEGMENTS.has(segment)
  }
  return true
}

/** The directives every policy shares. Order is stable so the header is easy to assert on. */
function baseDirectives(scriptSrc: string): string[] {
  return [
    `default-src 'self'`,
    scriptSrc,
    // Cloudflare Turnstile renders its challenge in a frame. The library embeds YouTube (privacy-enhanced domain)
    // and Vimeo players, and nothing else (src/lib/video-embed.ts).
    `frame-src https://challenges.cloudflare.com ${VIDEO_EMBED_ORIGINS.join(' ')}`,
    `style-src 'self' 'unsafe-inline'`,
    // gravatar.com: the Payload admin UI's own account-menu avatar.
    `img-src 'self' blob: data: https://www.gravatar.com`,
    `font-src 'self' data:`,
    `connect-src 'self'`,
    // Lab check-in PWA: service worker at /sw.js and the web app manifest, both same-origin.
    `worker-src 'self'`,
    `manifest-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    // The Google POST button follows a 303 to Google's authorization page.
    `form-action 'self' https://accounts.google.com`,
    `frame-ancestors 'none'`,
    `upgrade-insecure-requests`,
  ]
}

const devEval = (isDev: boolean) => (isDev ? ` 'unsafe-eval'` : '')

/** Static policy for the Payload admin and the API (needs 'unsafe-inline'). */
export function buildStaticCsp(isDev: boolean): string {
  return baseDirectives(`script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${devEval(isDev)}`).join('; ')
}

/** Per-request policy: inline scripts run only when they carry this request's nonce. */
export function buildNonceCsp(nonce: string, isDev: boolean): string {
  return baseDirectives(`script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com${devEval(isDev)}`).join('; ')
}

/** A fresh, unguessable nonce for one request. Base64 of a random UUID, as the Next.js guide shows. */
export function createNonce(): string {
  return btoa(crypto.randomUUID())
}
