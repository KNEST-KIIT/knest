import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { requestPasswordReset } from '@/server/auth/actions'
import { checkRateLimit, clientIp, RATE_LIMITS } from '@/server/security/rate-limit'
import { captchaFailure } from '@/server/security/captcha'
import { safeNext } from '@/lib/safe-next'

export async function POST(request: Request) {
  const allowed = await checkRateLimit(`password-reset:${clientIp(request)}`, RATE_LIMITS.passwordResetRequest)
  if (!allowed) return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })

  const body = await readJsonCapped(request)
  const captcha = await captchaFailure(request, body, 'password-reset')
  if (captcha) return captcha
  const result = await requestPasswordReset(body?.email, safeNext(body?.next))
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ ok: true })
}
