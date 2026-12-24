import { count, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { applications, auditLogs, enquiries, users } from '@/db/schema'
import { canAccessArea, type StaffRole } from '@/server/auth/roles'
import { IN_PROGRESS_STATUSES } from '@/server/applications/review-constants'
import { countOpenReports } from '@/server/community/moderation'
import { isCommunityEnabled } from '@/server/features'

export type Overview = {
  /** Present only for the areas this role may see; the rest are left out, not zeroed. */
  applicationsAwaitingReview?: number
  applicationsInProgress?: number
  newEnquiries?: number
  activeMembers?: number
  inactiveMembers?: number
  /** Present only while the community is on and the role may moderate it. */
  openCommunityReports?: number
  recentActions?: { id: string; action: string; entityType: string; createdAt: Date; actorEmail: string }[]
}

/** What a staff member's landing page shows. Each figure is a real count and appears only if the role may open the screen behind it. */
export async function getOverview(role: StaffRole): Promise<Overview> {
  const out: Overview = {}
  // Each block is independent, so they run together: the page waits for the slowest query, not the sum of all of them.
  const jobs: Promise<void>[] = []

  if (canAccessArea(role, 'applications')) {
    jobs.push(
      db
        .select({ value: count() })
        .from(applications)
        .where(eq(applications.status, 'submitted'))
        .then(([row]) => {
          out.applicationsAwaitingReview = row?.value ?? 0
        }),
      db
        .select({ value: count() })
        .from(applications)
        .where(inArray(applications.status, [...IN_PROGRESS_STATUSES]))
        .then(([row]) => {
          out.applicationsInProgress = row?.value ?? 0
        }),
    )
  }

  if (canAccessArea(role, 'enquiries')) {
    jobs.push(
      db
        .select({ value: count() })
        .from(enquiries)
        .where(eq(enquiries.status, 'new'))
        .then(([row]) => {
          out.newEnquiries = row?.value ?? 0
        }),
    )
  }

  if (canAccessArea(role, 'users')) {
    // One scan for both figures.
    jobs.push(
      db
        .select({
          active: sql<number>`count(*) filter (where ${users.isActive})`.mapWith(Number),
          inactive: sql<number>`count(*) filter (where not ${users.isActive})`.mapWith(Number),
        })
        .from(users)
        .then(([row]) => {
          out.activeMembers = row?.active ?? 0
          out.inactiveMembers = row?.inactive ?? 0
        }),
    )
  }

  if (isCommunityEnabled() && canAccessArea(role, 'moderation')) {
    jobs.push(
      countOpenReports().then((value) => {
        out.openCommunityReports = value
      }),
    )
  }

  if (canAccessArea(role, 'audit')) {
    jobs.push(
      db
        .select({ id: auditLogs.id, action: auditLogs.action, entityType: auditLogs.entityType, createdAt: auditLogs.createdAt, actorEmail: users.email })
        .from(auditLogs)
        .innerJoin(users, eq(users.id, auditLogs.actorUserId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(5)
        .then((rows) => {
          out.recentActions = rows
        }),
    )
  }

  await Promise.all(jobs)
  return out
}
