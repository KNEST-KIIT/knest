import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { unexpectedError } from '@/server/http/errors'
import { signUpWithPassword } from '@/server/auth/actions'
import { checkRateLimit, clientIp, RATE_LIMITS } from '@/server/security/rate-limit'
import { captchaFailure } from '@/server/security/captcha'

export async function POST(request: Request) {
  const allowed = await checkRateLimit(`signup:${clientIp(request)}`, RATE_LIMITS.signup)
  if (!allowed) return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })

  const body = await readJsonCapped(request)
  const captcha = await captchaFailure(request, body, 'signup')
  if (captcha) return captcha
  let result: Awaited<ReturnType<typeof signUpWithPassword>>
  try {
    result = await signUpWithPassword(body)
  } catch (error) {
    return unexpectedError(error)
  }

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  // 202, identical for new and existing addresses (KN-22b).
  return NextResponse.json({ ok: true }, { status: 202 })
}
