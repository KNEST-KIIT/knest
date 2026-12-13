import { readJsonCapped } from '@/server/http/request-guards'
import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { loginWithPassword } from '@/server/auth/actions'
import { checkRateLimit, clientIp, refundRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'
import { captchaFailure } from '@/server/security/captcha'
import { passwordGateFull } from '@/server/auth/password-work'

export async function POST(request: Request) {
  // The token is spent BEFORE the attempt (one atomic statement), so a concurrent burst cannot all pass a
  // check and be charged afterwards. Only failed attempts keep their token: a lecture hall of students on one
  // campus address signing in successfully must not lock itself out, so success, "busy" and the second-factor
  // step refund it.
  const ipKey = `login:${clientIp(request)}`
  if (!(await checkRateLimit(ipKey, RATE_LIMITS.login))) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  }

  // Busy is answered before the human check runs: a Turnstile token can be used once, and a person told to
  // retry must be able to retry with the same one.
  if (passwordGateFull()) {
    await refundRateLimit(ipKey, RATE_LIMITS.login)
    return NextResponse.json({ error: 'Sign-in is busy right now. Try again in a moment.' }, { status: 503, headers: { 'retry-after': '5' } })
  }

  const body = await readJsonCapped(request)
  const captcha = await captchaFailure(request, body, 'login')
  if (captcha) return captcha // keeps the token spent above

  // Per-account throttle on FAILED attempts only, keyed on a hash of the e-mail whether or not the
  // account exists, so it cannot reveal which addresses are registered and a successful sign-in
  // never counts against the account.
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const accountKey = email ? `loginAccount:${createHash('sha256').update(email).digest('hex')}` : null
  if (accountKey && !(await checkRateLimit(accountKey, RATE_LIMITS.loginAccount))) {
    await refundRateLimit(ipKey, RATE_LIMITS.login) // the address is not the one being guessed at
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  }

  const refundCharges = async () => {
    await refundRateLimit(ipKey, RATE_LIMITS.login)
    if (accountKey) await refundRateLimit(accountKey, RATE_LIMITS.loginAccount)
  }

  const result = await loginWithPassword(body)

  // Right password, second factor still owed (S-03): not a failure, so nobody is charged for it.
  if (!result.ok && result.mfaChallenge) {
    await refundCharges()
    return NextResponse.json({ mfaRequired: true, challenge: result.mfaChallenge })
  }

  if (!result.ok) {
    // "Busy" is the server's problem, not a wrong password: tell the browser to retry and charge nobody.
    if (result.serverError) {
      await refundCharges()
      return NextResponse.json({ error: result.error }, { status: 503, headers: { 'retry-after': '5' } })
    }
    return NextResponse.json({ error: result.error }, { status: 401 })
  }
  await refundCharges()
  return NextResponse.json({ ok: true })
}
