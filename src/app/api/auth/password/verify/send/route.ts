import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { sendVerificationEmail } from '@/server/auth/actions'
import { unexpectedError } from '@/server/http/errors'
import { limitByIp } from '@/server/security/route-limits'
import { captchaFailure } from '@/server/security/captcha'
import { checkRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'
import { safeNext } from '@/lib/safe-next'

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : ''
    // Per connection first, so a flood from one address is turned away before it costs a human check.
    const limited = await limitByIp(request, 'verifySend')
    if (limited) return limited
    // Anyone can ask for a link for any address, so it needs the same human check as the other public forms (S-05).
    const captcha = await captchaFailure(request, body, 'verify-send')
    if (captcha) return captcha
    // Per mailbox, whatever connection the requests come from: many addresses cannot each send a victim five a hour.
    if (email) {
      const key = `verifySendAddress:${createHash('sha256').update(email).digest('hex')}`
      if (!(await checkRateLimit(key, RATE_LIMITS.verifySendAddress))) {
        return NextResponse.json({ error: 'Too many requests. Wait a moment and try again.' }, { status: 429 })
      }
    }
    const result = await sendVerificationEmail(body?.email, safeNext(body?.next))
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return unexpectedError(error)
  }
}
