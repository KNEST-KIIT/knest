import { count, desc, eq, inArray } from 'drizzle-orm'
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
  const tasks: Promise<void>[] = []

  if (canAccessArea(role, 'applications')) {
    tasks.push(
      Promise.all([
        db.select({ value: count() }).from(applications).where(eq(applications.status, 'submitted')),
        db.select({ value: count() }).from(applications).where(inArray(applications.status, [...IN_PROGRESS_STATUSES])),
      ]).then(([[awaiting], [inProgress]]) => {
        out.applicationsAwaitingReview = awaiting?.value ?? 0
        out.applicationsInProgress = inProgress?.value ?? 0
      }),
    )
  }

  if (canAccessArea(role, 'enquiries')) {
    tasks.push(
      db.select({ value: count() }).from(enquiries).where(eq(enquiries.status, 'new')).then(([open]) => {
        out.newEnquiries = open?.value ?? 0
      }),
    )
  }

  if (canAccessArea(role, 'users')) {
    tasks.push(
      Promise.all([
        db.select({ value: count() }).from(users).where(eq(users.isActive, true)),
        db.select({ value: count() }).from(users).where(eq(users.isActive, false)),
      ]).then(([[active], [inactive]]) => {
        out.activeMembers = active?.value ?? 0
        out.inactiveMembers = inactive?.value ?? 0
      }),
    )
  }

  if (isCommunityEnabled() && canAccessArea(role, 'moderation')) {
    tasks.push(
      countOpenReports().then((countValue) => {
        out.openCommunityReports = countValue
      }),
    )
  }

  if (canAccessArea(role, 'audit')) {
    tasks.push(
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

  await Promise.all(tasks)
  return out
}
