/**
 * Cloudflare Turnstile, verified on the server (contract module 39: sign-up, sign-in,
 * password reset, application submit, booking request). Only the standalone widget
 * and the siteverify call are used; no Cloudflare DNS or CDN is involved.
 *
 * Fail closed: when a token is missing, rejected, or the verification service cannot be
 * reached, the request is refused. The one exception is a development machine with no
 * secret configured, so local work does not need a Cloudflare account.
 */

export type TurnstileResult =
  | { ok: true }
  | { ok: false; reason: 'missing' | 'rejected' | 'unavailable' | 'not-configured' }

/** Cloudflare's published always-pass secret, used only by the loopback review launcher. */
const TURNSTILE_DUMMY_SECRET = '1x0000000000000000000000000000000AA'
export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export type TurnstileAction =
  | 'login'
  | 'signup'
  | 'password-reset'
  | 'contact'
  | 'application-submit'
  | 'lab-booking'
  | 'verify-send'

type Env = { [name: string]: string | undefined }

/** The public site key, read at request time (never inlined at build, so one image serves any environment). */
export function turnstileSiteKey(env: Env = process.env): string {
  return env.TURNSTILE_SITE_KEY ?? ''
}

export async function verifyTurnstile(
  token: unknown,
  remoteIp: string,
  expectedAction: TurnstileAction,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<TurnstileResult> {
  const secret = env.TURNSTILE_SECRET_KEY
  if (!secret) return env.NODE_ENV === 'production' ? { ok: false, reason: 'not-configured' } : { ok: true }

  const siteUrl = env.SITE_URL || env.NEXT_PUBLIC_SITE_URL || env.AUTH_URL
  let expectedHostname = ''
  try {
    expectedHostname = siteUrl ? new URL(siteUrl).hostname : ''
  } catch {
    return { ok: false, reason: 'not-configured' }
  }
  if (env.NODE_ENV === 'production' && !expectedHostname) return { ok: false, reason: 'not-configured' }

  if (typeof token !== 'string' || token.length === 0 || token.length > 2048) return { ok: false, reason: 'missing' }

  try {
    const body = new URLSearchParams({ secret, response: token })
    if (remoteIp && remoteIp !== 'unknown') body.set('remoteip', remoteIp)
    const response = await fetchImpl(env.TURNSTILE_VERIFY_URL || TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return { ok: false, reason: 'unavailable' }
    const result = (await response.json()) as { success?: boolean; action?: unknown; hostname?: unknown; metadata?: { result_with_testing_key?: unknown } }
    // Cloudflare's dummy secret answers success with neither our action nor our hostname; it marks the result as a testing one.
    if (secret === TURNSTILE_DUMMY_SECRET && result.success === true && result.metadata?.result_with_testing_key === true) return { ok: true }
    const validContext = result.action === expectedAction && (!expectedHostname || result.hostname === expectedHostname)
    return result.success === true && validContext ? { ok: true } : { ok: false, reason: 'rejected' }
  } catch {
    // Neither the token nor the secret is logged.
    return { ok: false, reason: 'unavailable' }
  }
}
