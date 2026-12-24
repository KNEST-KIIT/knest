import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { requestPasswordReset } from '@/server/auth/actions'
import { unexpectedError } from '@/server/http/errors'
import { checkRateLimit, clientIp, RATE_LIMITS } from '@/server/security/rate-limit'
import { captchaFailure } from '@/server/security/captcha'
import { safeNext } from '@/lib/safe-next'

export async function POST(request: Request) {
  try {
    const allowed = await checkRateLimit(`password-reset:${clientIp(request)}`, RATE_LIMITS.passwordResetRequest)
    if (!allowed) return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })

    const body = await request.json().catch(() => null)
    const captcha = await captchaFailure(request, body, 'password-reset')
    if (captcha) return captcha
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : ''
    if (email) {
      const mailboxKey = `passwordResetAddress:${createHash('sha256').update(email).digest('hex')}`
      if (!(await checkRateLimit(mailboxKey, RATE_LIMITS.verifySendAddress))) {
        return NextResponse.json({ error: 'Too many requests. Wait a moment and try again.' }, { status: 429 })
      }
    }
    const result = await requestPasswordReset(body?.email, safeNext(body?.next))
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return unexpectedError(error)
  }
}
