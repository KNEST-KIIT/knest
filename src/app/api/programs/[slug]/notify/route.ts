import { readJsonCapped } from '@/server/http/request-guards'
import { NextResponse } from 'next/server'
import { getSessionUser } from '@/server/auth/guards'
import { getApplicationProgramBySlug } from '@/server/applications/program-questions'
import { isValidProgramSlug, notifyRequestSchema, recordProgramInterest } from '@/server/enquiries/notify'
import { unexpectedError } from '@/server/http/errors'
import { captchaFailure } from '@/server/security/captcha'
import { checkRateLimit, clientIp, RATE_LIMITS } from '@/server/security/rate-limit'

/**
 * "Notify me when it opens", for a program that is closed or not yet open. Open to visitors (with the same human
 * check and per-address limit as the contact form); a signed-in member's own name and address are used, not what the
 * request says. Asking twice is the same as asking once.
 */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!isValidProgramSlug(slug)) return NextResponse.json({ error: 'We couldn’t find that program.' }, { status: 404 })

  const allowed = await checkRateLimit(`program-notify:${clientIp(request)}`, RATE_LIMITS.programNotify)
  if (!allowed) return NextResponse.json({ error: 'Too many requests from this connection. Try again later.' }, { status: 429 })

  const body = await readJsonCapped(request)
  const captcha = await captchaFailure(request, body, 'contact')
  if (captcha) return captcha

  try {
    const user = await getSessionUser()
    const parsed = notifyRequestSchema.safeParse(user ? { name: user.name || 'KNEST member', email: user.email } : body)
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Check your details and try again.' }, { status: 400 })

    const program = await getApplicationProgramBySlug(slug)
    if (!program) return NextResponse.json({ error: 'We couldn’t find that program.' }, { status: 404 })

    const outcome = await recordProgramInterest({ slug, title: program.title, ...parsed.data, userId: user?.id ?? null })
    return NextResponse.json({ ok: true, outcome }, { status: outcome === 'recorded' ? 201 : 200 })
  } catch (error) {
    return unexpectedError(error)
  }
}
