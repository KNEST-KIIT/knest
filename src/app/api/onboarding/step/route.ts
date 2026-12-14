import { readJsonCapped } from '@/server/http/request-guards'
import { unexpectedError } from '@/server/http/errors'
import { NextResponse } from 'next/server'
import { UnauthorizedError } from '@/server/auth/guards'
import { limitByUser } from '@/server/security/route-limits'
import {
  completeOnboarding,
  saveGoalsStep,
  saveInterestsStep,
  saveMentorProfileStep,
  saveProfileStep,
  saveRoleStep,
  saveStageStep,
} from '@/server/onboarding/actions'

const HANDLERS = {
  role: saveRoleStep,
  goals: saveGoalsStep,
  stage: saveStageStep,
  interests: saveInterestsStep,
  profile: saveProfileStep,
  'mentor-profile': saveMentorProfileStep,
  complete: () => completeOnboarding(),
} as const

export async function POST(request: Request) {
  const limited = await limitByUser('onboardingStep')
  if (limited) return limited
  const body = await readJsonCapped(request)
  const step = body?.step as keyof typeof HANDLERS | undefined
  // Own keys only: 'constructor' or 'toString' must not resolve to an inherited function.
  const handler = typeof step === 'string' && Object.hasOwn(HANDLERS, step) ? HANDLERS[step] : undefined

  if (!handler) return NextResponse.json({ error: 'Unknown step.' }, { status: 400 })

  try {
    const result = await (step === 'complete' ? handler(undefined) : handler(body?.data))
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, fieldErrors: result.fieldErrors },
        { status: 400 }
      )
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: 'Sign in to continue.' }, { status: error.status })
    }
    return unexpectedError(error)
  }
}
