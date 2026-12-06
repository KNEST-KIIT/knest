import { and, inArray, isNotNull, lt, ne, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, communityConnections, communityMessages, communityReports } from '@/db/schema'
import { retentionConfig, retentionCutoff, type RetentionConfig } from '@/lib/community/retention'

/**
 * Community retention job. Safe to schedule: it is idempotent (running it twice deletes nothing extra), works in
 * small batches so it never holds a long lock, and `dryRun` only counts. The periods come from configuration
 * (`COMMUNITY_MESSAGE_RETENTION_MONTHS`, `COMMUNITY_REPORT_RETENTION_MONTHS`, see src/lib/community/retention.ts),
 * never from a constant, because counsel has not signed off the numbers.
 *
 * Deletes:
 *   - messages in a conversation whose last message is older than the message period (the conversation row and
 *     the intro note stay, so the pair still sees that they once connected)
 *   - reports that a moderator has handled, longer ago than the report period, with the moderation audit rows
 *     written for them
 * Never deletes: an open report, whatever its age; any account; any post.
 */

export type RetentionResult = {
  dryRun: boolean
  config: RetentionConfig
  messageCutoff: string
  reportCutoff: string
  messages: number
  reports: number
  reportAuditRows: number
}

const BATCH = 500

export async function runCommunityRetention(options: { now?: Date; config?: RetentionConfig; dryRun?: boolean; batchSize?: number } = {}): Promise<RetentionResult> {
  const now = options.now ?? new Date()
  const config = options.config ?? retentionConfig()
  const dryRun = options.dryRun ?? false
  const batch = Math.max(1, Math.min(options.batchSize ?? BATCH, 5000))
  const messageCutoff = retentionCutoff(now, config.messageMonths)
  const reportCutoff = retentionCutoff(now, config.reportMonths)

  const oldConversations = db
    .select({ id: communityConnections.id })
    .from(communityConnections)
    .where(and(isNotNull(communityConnections.lastMessageAt), lt(communityConnections.lastMessageAt, messageCutoff)))
  const handledReports = and(ne(communityReports.status, 'open'), isNotNull(communityReports.handledAt), lt(communityReports.handledAt, reportCutoff))

  let messages = 0
  let reports = 0
  let reportAuditRows = 0

  if (dryRun) {
    const [m] = await db.select({ n: sql<number>`count(*)::int` }).from(communityMessages).where(inArray(communityMessages.connectionId, oldConversations))
    const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(communityReports).where(handledReports)
    return { dryRun, config, messageCutoff: messageCutoff.toISOString(), reportCutoff: reportCutoff.toISOString(), messages: m?.n ?? 0, reports: r?.n ?? 0, reportAuditRows: 0 }
  }

  for (;;) {
    const ids = await db.select({ id: communityMessages.id }).from(communityMessages).where(inArray(communityMessages.connectionId, oldConversations)).limit(batch)
    if (ids.length === 0) break
    const deleted = await db.delete(communityMessages).where(inArray(communityMessages.id, ids.map((row) => row.id))).returning({ id: communityMessages.id })
    messages += deleted.length
    if (ids.length < batch) break
  }

  for (;;) {
    const ids = await db.select({ id: communityReports.id }).from(communityReports).where(handledReports).limit(batch)
    if (ids.length === 0) break
    const list = ids.map((row) => row.id)
    await db.transaction(async (tx) => {
      const audit = await tx.delete(auditLogs).where(and(sql`${auditLogs.entityType} = 'community_report'`, inArray(auditLogs.entityId, list))).returning({ id: auditLogs.id })
      reportAuditRows += audit.length
      const gone = await tx.delete(communityReports).where(inArray(communityReports.id, list)).returning({ id: communityReports.id })
      reports += gone.length
    })
    if (ids.length < batch) break
  }

  return { dryRun, config, messageCutoff: messageCutoff.toISOString(), reportCutoff: reportCutoff.toISOString(), messages, reports, reportAuditRows }
}
