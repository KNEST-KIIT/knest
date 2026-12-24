import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { users } from '@/db/schema'
import { requireUser } from '@/server/auth/guards'
import type { JourneyStage } from '@/server/auth/roles'
import { onboardingReturnPath, onboardingUrl } from '@/server/onboarding/destination'
import { getOnboardingPreview } from '@/server/onboarding/preview'
import { JOURNEY_STAGES } from '@/server/onboarding/validation'
import { OnboardingFlow } from './onboarding-flow'

export const metadata: Metadata = { title: 'Your KNEST path' }

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string; next?: string; step?: string }>
}) {
  const { stage, next: rawNext, step } = await searchParams
  // Where the person was heading before being asked to sign up (e.g. an application).
  const next = onboardingReturnPath(rawNext)
  const stagePrefill = JOURNEY_STAGES.includes(stage as JourneyStage) ? (stage as JourneyStage) : null

  // A stage-carrying return path here is what lets the homepage journey
  // selector's choice survive a login detour intact, not just a signup one.
  const sessionUser = await requireUser(onboardingUrl({ stage: stagePrefill, next, step }))

  // Onboarding is re-openable to change answers even after completion — the
  // "Not quite right? Change your answers." link relies on that — so this
  // does not redirect an already-onboarded user away.
  const user = await db.query.users.findFirst({ where: eq(users.id, sessionUser.id) })
  if (!user) redirect('/login')

  // Real programs, events and library items for the last screen. Never blocks onboarding: it falls back to empty.
  const preview = await getOnboardingPreview()

  return (
    <OnboardingFlow
      stagePrefill={stagePrefill}
      next={next}
      initialStep={step}
      preview={preview}
      initial={{
        platformRole: user.platformRole,
        goals: user.goals,
        journeyStage: user.journeyStage ?? stagePrefill,
        interests: user.interests,
        name: user.name ?? '',
        school: user.school ?? '',
        linkedinUrl: user.linkedinUrl ?? '',
        bio: user.bio ?? '',
        organization: user.organization ?? '',
        expertiseAreas: user.expertiseAreas,
        mentorAvailability: user.mentorAvailability,
      }}
    />
  )
}
