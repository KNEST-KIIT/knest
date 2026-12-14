import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, communityMemberState, communityPosts, communityReports, users } from '@/db/schema'
import { requireStaffOrThrow } from '@/server/auth/guards'
import { writeNotification } from '@/server/notifications/send'
import {
  AUTO_RESTRICT_AT_STRIKES,
  AUTO_RESTRICT_DAYS,
  checkModeration,
  countsAsStrike,
  decodeCursor,
  encodeCursor,
  laterOf,
  reportStatusFor,
  sanctionEnd,
  type ModerationAction,
} from '@/lib/community/rules'
import { fail, type Result } from './service'

/**
 * Staff moderation. Reached only through the `moderation` admin area. Every decision writes one audit row that
 * carries the reason the moderator typed, and the report moves from open to actioned or dismissed in the same
 * transaction, so a report can be handled once and the trail never disagrees with the queue.
 */

export const REPORTS_PAGE_SIZE = 25
type ReportStatus = 'open' | 'actioned' | 'dismissed'
const STATUSES: readonly ReportStatus[] = ['open', 'actioned', 'dismissed']
const noEmail = { subject: '', text: '' }

export function parseReportStatus(value: unknown): ReportStatus | null {
  return STATUSES.find((s) => s === value) ?? null
}

/** The figure on the admin overview. Call it only after the caller's access to the moderation area is checked. */
export async function countOpenReports(): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(communityReports).where(eq(communityReports.status, 'open'))
  return row?.n ?? 0
}

export async function reportCounts() {
  await requireStaffOrThrow('moderation')
  const rows = await db.select({ status: communityReports.status, n: sql<number>`count(*)::int` }).from(communityReports).groupBy(communityReports.status)
  const counts: Record<ReportStatus, number> = { open: 0, actioned: 0, dismissed: 0 }
  for (const r of rows) counts[r.status] = r.n
  return counts
}

export async function listReports(status: ReportStatus, before: string | null) {
  await requireStaffOrThrow('moderation')
  const cursor = decodeCursor(before)
  // The open queue is oldest first (the longest wait is seen first); the history is newest first.
  const oldestFirst = status === 'open'
  const rows = await db
    .select({
      id: communityReports.id,
      targetType: communityReports.targetType,
      reason: communityReports.reason,
      snapshot: communityReports.snapshot,
      status: communityReports.status,
      resolution: communityReports.resolution,
      createdAt: communityReports.createdAt,
      handledAt: communityReports.handledAt,
      reporterName: users.name,
    })
    .from(communityReports)
    .leftJoin(users, eq(users.id, communityReports.reporterId))
    .where(
      and(
        eq(communityReports.status, status),
        cursor ? (oldestFirst ? sql`(${communityReports.createdAt}, ${communityReports.id}) > (${cursor.at.toISOString()}::timestamptz, ${cursor.id})` : sql`(${communityReports.createdAt}, ${communityReports.id}) < (${cursor.at.toISOString()}::timestamptz, ${cursor.id})`) : undefined,
      ),
    )
    .orderBy(...(oldestFirst ? [asc(communityReports.createdAt), asc(communityReports.id)] : [desc(communityReports.createdAt), desc(communityReports.id)]))
    .limit(REPORTS_PAGE_SIZE + 1)
  const page = rows.slice(0, REPORTS_PAGE_SIZE)
  const last = page[page.length - 1]
  return { rows: page, nextCursor: rows.length > REPORTS_PAGE_SIZE && last ? encodeCursor(last.createdAt, last.id) : null }
}

/** One report with the reported content as it was, as it is now, and every decision already made on it. */
export async function getReport(id: string) {
  await requireStaffOrThrow('moderation')
  const report = await db.query.communityReports.findFirst({ where: eq(communityReports.id, id) })
  if (!report) return null
  const [reporter, handler, post, author, history, others] = await Promise.all([
    report.reporterId ? db.query.users.findFirst({ where: eq(users.id, report.reporterId), columns: { name: true } }) : null,
    report.handledBy ? db.query.users.findFirst({ where: eq(users.id, report.handledBy), columns: { name: true } }) : null,
    report.targetType === 'post' ? db.query.communityPosts.findFirst({ where: eq(communityPosts.id, report.targetId), columns: { status: true, deletedAt: true, body: true, editedAt: true } }) : null,
    report.targetUserId
      ? db
          .select({ name: users.name, staffRole: users.staffRole, strikeCount: communityMemberState.strikeCount, mutedUntil: communityMemberState.mutedUntil, suspendedUntil: communityMemberState.suspendedUntil })
          .from(users)
          .leftJoin(communityMemberState, eq(communityMemberState.userId, users.id))
          .where(eq(users.id, report.targetUserId))
          .then((r) => r[0] ?? null)
      : null,
    db
      .select({ id: auditLogs.id, action: auditLogs.action, after: auditLogs.after, createdAt: auditLogs.createdAt, actorName: users.name })
      .from(auditLogs)
      .innerJoin(users, eq(users.id, auditLogs.actorUserId))
      .where(and(eq(auditLogs.entityType, 'community_report'), eq(auditLogs.entityId, id)))
      .orderBy(asc(auditLogs.createdAt)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(communityReports)
      .where(and(eq(communityReports.targetType, report.targetType), eq(communityReports.targetId, report.targetId))),
  ])
  return { report, reporterName: reporter?.name ?? null, handlerName: handler?.name ?? null, currentPost: post ?? null, author, history, reportsOnTarget: others[0]?.n ?? 1 }
}

/**
 * Applies one moderator decision to an open report. `reason` is required and is stored in the audit trail.
 * Staff accounts cannot be sanctioned here (they are managed under Members), and nobody can sanction themselves.
 */
export async function moderateReport(reportId: string, input: unknown, now = new Date()): Promise<Result<{ status: 'actioned' | 'dismissed' }>> {
  const actor = await requireStaffOrThrow('moderation')
  const existing = await db.query.communityReports.findFirst({ where: eq(communityReports.id, reportId), columns: { id: true, targetType: true } })
  if (!existing) return fail('That report doesn’t exist.', 'not-found')
  const checked = checkModeration((input && typeof input === 'object' ? input : {}) as Record<string, unknown>, existing.targetType)
  if (!checked.ok) return fail(checked.error, 'invalid')
  const { action, reason, duration } = checked

  return db.transaction(async (tx): Promise<Result<{ status: 'actioned' | 'dismissed' }>> => {
    // Lock the row: two moderators pressing a button on the same report is one decision, not two.
    const locked = await tx.execute<{ id: string }>(sql`select id from ${communityReports} where id = ${reportId} and status = 'open' for update`)
    if (locked.rows.length === 0) return fail('Someone has already handled this report.', 'state')
    const report = await tx.query.communityReports.findFirst({ where: eq(communityReports.id, reportId) })
    if (!report) return fail('That report doesn’t exist.', 'not-found')

    const needsMember = action === 'warn' || action === 'mute' || action === 'suspend'
    let targetState: typeof communityMemberState.$inferSelect | undefined
    if (report.targetUserId && (needsMember || countsAsStrike(action))) {
      const target = await tx.query.users.findFirst({ where: eq(users.id, report.targetUserId), columns: { id: true, staffRole: true } })
      if (needsMember && target?.staffRole) return fail('That is a staff account. Staff are managed under Members.', 'forbidden')
      if (needsMember && target?.id === actor.id) return fail('You can’t sanction yourself.', 'forbidden')
      // Lock the member's row first, so two moderators acting on two reports about one member each see the other's
      // strike instead of both writing count + 1 (BE-12).
      await tx.execute(sql`select 1 from ${communityMemberState} where ${communityMemberState.userId} = ${report.targetUserId} for update`)
      targetState = await tx.query.communityMemberState.findFirst({ where: eq(communityMemberState.userId, report.targetUserId) })
    }
    if (needsMember && !targetState) return fail('That member is no longer in the community, so there is no one to act on.', 'state')

    const before: Record<string, unknown> = { status: 'open', targetType: report.targetType, targetId: report.targetId }
    const after: Record<string, unknown> = { status: reportStatusFor(action), action, reason, targetUserId: report.targetUserId }

    if ((action === 'hide' || action === 'remove') && report.targetType === 'post') {
      const post = await tx.query.communityPosts.findFirst({ where: eq(communityPosts.id, report.targetId), columns: { id: true, status: true } })
      if (!post) return fail('That post no longer exists, so there is nothing to hide or remove.', 'state')
      before.postStatus = post.status
      after.postStatus = action === 'hide' ? 'hidden' : 'removed'
      await tx.update(communityPosts).set({ status: action === 'hide' ? 'hidden' : 'removed' }).where(eq(communityPosts.id, post.id))
    }

    if (targetState && report.targetUserId) {
      const patch: Partial<typeof communityMemberState.$inferInsert> = {}
      if (action === 'mute' && duration) {
        patch.mutedUntil = laterOf(targetState.mutedUntil, sanctionEnd(duration, now))
        after.mutedUntil = patch.mutedUntil.toISOString()
      }
      if (action === 'suspend' && duration) {
        patch.suspendedUntil = laterOf(targetState.suspendedUntil, sanctionEnd(duration, now))
        after.suspendedUntil = patch.suspendedUntil.toISOString()
      }
      let autoRestricted = false
      if (countsAsStrike(action)) {
        patch.strikeCount = targetState.strikeCount + 1
        after.strikeCount = patch.strikeCount
        if (patch.strikeCount % AUTO_RESTRICT_AT_STRIKES === 0) {
          const until = laterOf(patch.suspendedUntil ?? targetState.suspendedUntil, new Date(now.getTime() + AUTO_RESTRICT_DAYS * 24 * 60 * 60 * 1000))
          patch.suspendedUntil = until
          after.suspendedUntil = until.toISOString()
          autoRestricted = true
        }
      }
      if (Object.keys(patch).length > 0) await tx.update(communityMemberState).set(patch).where(eq(communityMemberState.userId, report.targetUserId))

      if (action === 'warn' || action === 'mute' || action === 'suspend' || autoRestricted) {
        const lead =
          action === 'warn'
            ? 'A moderator reviewed something you posted and asks you to follow the community rules.'
            : action === 'mute'
              ? 'A moderator has paused your posting for a while. You can still read the community.'
              : action === 'suspend'
                ? 'A moderator has paused your access to the community for a while.'
                : 'Your community access is paused for a week while we review several reports.'
        await writeNotification(tx, {
          userId: report.targetUserId,
          type: 'community_warning',
          title: 'A note from the community moderators',
          body: action === 'warn' || action === 'mute' || action === 'suspend' ? `${lead} Reason: ${reason}` : lead,
          href: '/dashboard/community',
          email: noEmail,
        })
      }
      if (autoRestricted) {
        await tx.insert(auditLogs).values({
          actorUserId: actor.id,
          action: 'community_auto_restricted',
          entityType: 'user',
          entityId: report.targetUserId,
          before: { strikeCount: targetState.strikeCount },
          after: { strikeCount: patch.strikeCount, suspendedUntil: patch.suspendedUntil?.toISOString(), triggeredByReport: reportId },
        })
      }
    }

    const status = reportStatusFor(action)
    await tx
      .update(communityReports)
      .set({ status, resolution: action, handledBy: actor.id, handledAt: now })
      .where(eq(communityReports.id, reportId))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: `community_report_${action satisfies ModerationAction}`, entityType: 'community_report', entityId: reportId, before, after: { ...after, duration } })

    if (report.reporterId) {
      await writeNotification(tx, {
        userId: report.reporterId,
        type: 'community_report_outcome',
        title: 'We looked at your report',
        body: status === 'actioned' ? 'Thank you. A moderator reviewed it and took action.' : 'Thank you. A moderator reviewed it and decided no action was needed.',
        href: '/dashboard/community',
        email: noEmail,
      })
    }
    return { ok: true, status }
  })
}
