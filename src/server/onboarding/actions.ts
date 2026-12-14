import 'server-only'

import { and, eq, isNull } from 'drizzle-orm'
import { db } from '@/db/client'
import { enquiries, users } from '@/db/schema'
import { requireUserOrThrow } from '@/server/auth/guards'
import { syncAffiliation } from '@/server/members/affiliation'
import { track } from '@/server/analytics/track'
import {
  stepGoalsSchema,
  stepInterestsSchema,
  stepMentorProfileSchema,
  stepProfileSchema,
  stepRoleSchema,
  stepStageSchema,
} from './validation'

export type StepResult = { ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }

/**
 * One function per step. Each writes immediately and independently — closing
 * the tab mid-flow loses at most the step in progress, never anything already
 * answered (spec §09). Every function starts with requireUserOrThrow():
 * these are called from a JSON API route (src/app/api/onboarding/step), not
 * rendered as a page, so an expired session must produce a 401 the client can
 * react to — not requireUserOrThrow()'s redirect(), which a fetch() call follows
 * silently and then fails to parse as JSON, turning a session expiry into a
 * generic "something went wrong" instead of a trip back to /login.
 */

export async function saveRoleStep(input: unknown): Promise<StepResult> {
  const user = await requireUserOrThrow()
  const parsed = stepRoleSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Pick one.' }

  await db
    .update(users)
    .set({ platformRole: parsed.data.platformRole, updatedAt: new Date() })
    .where(eq(users.id, user.id))

  return { ok: true }
}

export async function saveGoalsStep(input: unknown): Promise<StepResult> {
  const user = await requireUserOrThrow()
  const parsed = stepGoalsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Pick at least one.' }

  await db.update(users).set({ goals: parsed.data.goals, updatedAt: new Date() }).where(eq(users.id, user.id))
  return { ok: true }
}

export async function saveStageStep(input: unknown): Promise<StepResult> {
  const user = await requireUserOrThrow()
  const parsed = stepStageSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Pick one.' }

  await db
    .update(users)
    .set({ journeyStage: parsed.data.journeyStage, updatedAt: new Date() })
    .where(eq(users.id, user.id))

  return { ok: true }
}

export async function saveInterestsStep(input: unknown): Promise<StepResult> {
  const user = await requireUserOrThrow()
  const parsed = stepInterestsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Something went wrong.' }

  await db
    .update(users)
    .set({ interests: parsed.data.interests, updatedAt: new Date() })
    .where(eq(users.id, user.id))

  return { ok: true }
}

export async function saveProfileStep(input: unknown): Promise<StepResult> {
  const user = await requireUserOrThrow()
  const parsed = stepProfileSchema.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if (typeof field === 'string' && !fieldErrors[field]) {
        fieldErrors[field] = issue.message
      }
    }
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check your details.', fieldErrors }
  }

  await db
    .update(users)
    .set({
      name: parsed.data.name,
      school: parsed.data.school || null,
      ...(parsed.data.graduationYear !== undefined ? { graduationYear: parsed.data.graduationYear } : {}),
      linkedinUrl: parsed.data.linkedinUrl || null,
      bio: parsed.data.bio || null,
      ...(parsed.data.skills !== undefined ? { skills: parsed.data.skills } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id))

  return { ok: true }
}

/** The mentor-branch variant of step 5 (USER_JOURNEYS.md Journey 4). */
export async function saveMentorProfileStep(input: unknown): Promise<StepResult> {
  const user = await requireUserOrThrow()
  const parsed = stepMentorProfileSchema.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if (typeof field === 'string' && !fieldErrors[field]) {
        fieldErrors[field] = issue.message
      }
    }
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check your details.', fieldErrors }
  }

  await db
    .update(users)
    .set({
      name: parsed.data.name,
      organization: parsed.data.organization || null,
      expertiseAreas: parsed.data.expertiseAreas,
      ...(parsed.data.yearsOfExperience !== undefined ? { yearsOfExperience: parsed.data.yearsOfExperience } : {}),
      mentorAvailability: parsed.data.mentorAvailability,
      linkedinUrl: parsed.data.linkedinUrl || null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id))

  return { ok: true }
}

/**
 * Marks onboarding complete. Distinct from "answered every step": a mentor's
 * flow has fewer steps than a student's, and this is the one signal every
 * flow converges on regardless of shape.
 */
export async function completeOnboarding(): Promise<StepResult> {
  const user = await requireUserOrThrow()
  // Idempotent (BE-21): the first completion stamps the time and counts in the funnel; pressing it again, or
  // replaying the action, changes nothing and is not counted a second time.
  const stamped = await db
    .update(users)
    .set({ onboardingCompletedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(users.id, user.id), isNull(users.onboardingCompletedAt)))
    .returning({ id: users.id })

  // A mentor's profile now waits for the team. Mark it pending and put one line in the enquiries inbox so the team
  // sees it without database access (PM-03). Only the first completion does this; repeating onboarding does not.
  const me = await db.query.users.findFirst({ where: eq(users.id, user.id), columns: { platformRole: true, mentorReviewStatus: true, name: true, email: true, organization: true } })
  if (me?.platformRole === 'mentor' && me.mentorReviewStatus === null) {
    const marked = await db.update(users).set({ mentorReviewStatus: 'pending' }).where(eq(users.id, user.id)).returning({ id: users.id })
    if (marked.length > 0) {
      await db
        .insert(enquiries)
        .values({ name: me.name ?? 'New mentor', email: me.email, topic: 'mentor', message: `New mentor profile waiting for review: ${me.name ?? me.email}${me.organization ? ` (${me.organization})` : ''}. Their answers are on their member record.`, userId: user.id })
        .catch((error) => console.error('Failed to record mentor review request:', error))
    }
  }
  await syncAffiliation(user.id).catch((error) => console.error('affiliation sync failed', error))

  if (stamped.length > 0) await track('onboarding_completed')

  return { ok: true }
}
