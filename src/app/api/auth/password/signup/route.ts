import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { unexpectedError } from '@/server/http/errors'
import { signUpWithPassword } from '@/server/auth/actions'
import { checkRateLimit, clientIp, RATE_LIMITS } from '@/server/security/rate-limit'
import { captchaFailure } from '@/server/security/captcha'

export async function POST(request: Request) {
  try {
    const allowed = await checkRateLimit(`signup:${clientIp(request)}`, RATE_LIMITS.signup)
    if (!allowed) return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })

    const body = await request.json().catch(() => null)
    const captcha = await captchaFailure(request, body, 'signup')
    if (captcha) return captcha
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : ''
    if (email) {
      const mailboxKey = `signupAddress:${createHash('sha256').update(email).digest('hex')}`
      if (!(await checkRateLimit(mailboxKey, RATE_LIMITS.verifySendAddress))) {
        return NextResponse.json({ error: 'Too many requests. Wait a moment and try again.' }, { status: 429 })
      }
    }
    const result = await signUpWithPassword(body)

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }
    // 202, identical for new and existing addresses (KN-22b).
    return NextResponse.json({ ok: true }, { status: 202 })
  } catch (error) {
    return unexpectedError(error)
  }
}
