import { and, eq, isNull, or, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, users } from '@/db/schema'
import { requireStaffOrThrow } from '@/server/auth/guards'
import { writeNotification } from '@/server/notifications/send'

/**
 * Staff side of PM-17: the one place that writes a mentor's review status. The staff screen calls `reviewMentor`;
 * the member side only ever reads the result through `getMentorStanding`. Reached only through the `mentors` area
 * (mentor_manager and super_admin), and every decision writes an audit row.
 */

export type ReviewDecision = 'approved' | 'declined'
export type ReviewResult = { ok: true } | { ok: false; error: string }

export async function reviewMentor(userId: string, decision: ReviewDecision, now = new Date()): Promise<ReviewResult> {
  const actor = await requireStaffOrThrow('mentors')
  if (decision !== 'approved' && decision !== 'declined') return { ok: false, error: 'Choose approve or decline.' }
  return db.transaction(async (tx): Promise<ReviewResult> => {
    const target = await tx.query.users.findFirst({ where: eq(users.id, userId), columns: { id: true, platformRole: true, mentorReviewStatus: true } })
    if (!target || target.platformRole !== 'mentor') return { ok: false, error: 'That account is not a mentor.' }
    const before = target.mentorReviewStatus ?? 'pending'
    if (before === decision) return { ok: true }
    await tx.update(users).set({ mentorReviewStatus: decision, mentorReviewedAt: now, mentorReviewedBy: actor.id, updatedAt: now }).where(eq(users.id, userId))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: `mentor_${decision}`, entityType: 'user', entityId: userId, before: { mentorReviewStatus: before }, after: { mentorReviewStatus: decision } })
    await writeNotification(tx, {
      userId,
      type: 'mentor_request_decided',
      title: decision === 'approved' ? 'Your mentor profile was approved' : 'An update on your mentor profile',
      body:
        decision === 'approved'
          ? 'You can now receive introduction requests from founders. Open your mentor requests to see them.'
          : 'The team could not approve your profile for now. Contact the team if you would like to talk it through.',
      href: decision === 'approved' ? '/dashboard/mentor-requests' : '/contact?topic=mentor',
      email: { subject: '', text: '' },
    })
    return { ok: true }
  })
}

/** Mentor accounts waiting for a decision: a null review status counts as pending. Call after the area check. */
export async function countMentorsAwaitingReview(): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.platformRole, 'mentor'), isNull(users.staffRole), or(isNull(users.mentorReviewStatus), eq(users.mentorReviewStatus, 'pending')), sql`${users.onboardingCompletedAt} is not null`))
  return row?.n ?? 0
}
