import 'server-only'

import { and, desc, eq, inArray } from 'drizzle-orm'
import { db } from '@/db/client'
import { hackathonEvents, hackathonRegistrations, hackathonSubmissions, hackathonTeamMembers, hackathonTeams } from '@/db/schema'

export type MyHackathon = {
  slug: string
  title: string
  status: 'open' | 'building' | 'judging' | 'completed'
  teamName: string | null
  submission: 'none' | 'draft' | 'submitted' | 'disqualified'
  submissionsCloseAt: Date | null
}

/**
 * The live hackathons a person has registered for, with their team and where their project stands, so the
 * member area shows them without a trip to the public page. Drafts and archived hackathons are left out.
 */
export async function listMyHackathons(userId: string): Promise<MyHackathon[]> {
  const rows = await db
    .select({
      slug: hackathonEvents.slug,
      title: hackathonEvents.title,
      status: hackathonEvents.status,
      submissionsCloseAt: hackathonEvents.submissionsCloseAt,
      teamName: hackathonTeams.name,
      submission: hackathonSubmissions.status,
    })
    .from(hackathonRegistrations)
    .innerJoin(hackathonEvents, eq(hackathonEvents.id, hackathonRegistrations.hackathonId))
    .leftJoin(hackathonTeamMembers, and(eq(hackathonTeamMembers.hackathonId, hackathonEvents.id), eq(hackathonTeamMembers.userId, userId)))
    .leftJoin(hackathonTeams, eq(hackathonTeams.id, hackathonTeamMembers.teamId))
    .leftJoin(hackathonSubmissions, eq(hackathonSubmissions.teamId, hackathonTeams.id))
    .where(and(eq(hackathonRegistrations.userId, userId), inArray(hackathonEvents.status, ['open', 'building', 'judging', 'completed'])))
    .orderBy(desc(hackathonEvents.submissionsCloseAt))
  return rows.map((r) => ({
    slug: r.slug,
    title: r.title,
    status: r.status as MyHackathon['status'],
    teamName: r.teamName,
    submission: (r.submission ?? 'none') as MyHackathon['submission'],
    submissionsCloseAt: r.submissionsCloseAt,
  }))
}
