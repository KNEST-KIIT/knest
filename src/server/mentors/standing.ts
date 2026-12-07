import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { users } from '@/db/schema'
import { getMentorByUserId } from '@/server/content/mentors'
import { mentorStandingOf, type MentorStanding } from '@/lib/mentors/standing'

/**
 * The server flag for PM-17: is this mentor account vetted? Read it before showing any mentor chrome or letting
 * the account receive a request. `publishedProfile` can be passed by a caller that already fetched it.
 */
export async function getMentorStanding(userId: string, publishedProfile?: unknown | null): Promise<MentorStanding> {
  const [row, profile] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, userId), columns: { mentorReviewStatus: true } }),
    publishedProfile === undefined ? getMentorByUserId(userId) : Promise.resolve(publishedProfile),
  ])
  return mentorStandingOf({ reviewStatus: row?.mentorReviewStatus ?? null, hasPublishedProfile: Boolean(profile) })
}

export async function isVettedMentor(userId: string): Promise<boolean> {
  return (await getMentorStanding(userId)).vetted
}
