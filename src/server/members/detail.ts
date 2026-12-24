import { and, count, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { applications, auditLogs, sessions, staffMfa, users } from '@/db/schema'
import { requireAdminArea } from '@/server/auth/guards'

const SESSION_DAYS = 30
const HISTORY_LIMIT = 20

/**
 * One account for the staff detail screen. Like the list, it carries what a staff member needs to act on the
 * account and nothing of the profile text: no bio, skills, goals or links.
 */
export async function getMemberDetail(id: string) {
  await requireAdminArea('users')
  const row = await db.query.users.findFirst({
    where: eq(users.id, id),
    columns: {
      id: true,
      email: true,
      name: true,
      emailVerified: true,
      platformRole: true,
      staffRole: true,
      journeyStage: true,
      school: true,
      graduationYear: true,
      affiliation: true,
      isActive: true,
      createdAt: true,
      onboardingCompletedAt: true,
    },
  })
  if (!row) return null

  const [lastSeen, activeSessions, mfa, apps, history] = await Promise.all([
    db
      .select({ at: sql<Date | null>`max(${sessions.expires}) - make_interval(days => ${SESSION_DAYS})`.mapWith((v) => (v ? new Date(v as string) : null)) })
      .from(sessions)
      .where(eq(sessions.userId, id)),
    db.select({ value: count() }).from(sessions).where(and(eq(sessions.userId, id), sql`${sessions.expires} > now()`)),
    db.select({ confirmedAt: staffMfa.confirmedAt }).from(staffMfa).where(eq(staffMfa.userId, id)),
    db
      .select({ id: applications.id, programId: applications.programId, status: applications.status, submittedAt: applications.submittedAt, updatedAt: applications.updatedAt })
      .from(applications)
      .where(eq(applications.userId, id))
      .orderBy(desc(applications.updatedAt))
      .limit(20),
    db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        createdAt: auditLogs.createdAt,
        after: auditLogs.after,
        actorEmail: sql<string>`(select u.email from app.users u where u.id = ${auditLogs.actorUserId})`,
      })
      .from(auditLogs)
      .where(and(eq(auditLogs.entityType, 'user'), eq(auditLogs.entityId, id)))
      .orderBy(desc(auditLogs.createdAt))
      .limit(HISTORY_LIMIT),
  ])

  return {
    ...row,
    lastActiveAt: lastSeen[0]?.at ?? null,
    activeSessions: activeSessions[0]?.value ?? 0,
    mfaOn: Boolean(mfa[0]?.confirmedAt),
    applications: apps,
    history,
  }
}
