import { and, count, desc, eq, gte, lt, type SQL } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, users } from '@/db/schema'
import { requireAdminArea, requireStaffOrThrow } from '@/server/auth/guards'
import { auditRange } from './range'

export { auditRange, parseDateOnly } from './range'

export const AUDIT_PAGE_SIZE = 50
export const AUDIT_EXPORT_LIMIT = 10_000

export type AuditFilters = { action?: string; entityType?: string; actorId?: string; from?: string; to?: string }

function whereFor(filters: AuditFilters): SQL | undefined {
  const conditions: SQL[] = []
  if (filters.action) conditions.push(eq(auditLogs.action, filters.action))
  if (filters.entityType) conditions.push(eq(auditLogs.entityType, filters.entityType))
  if (filters.actorId) conditions.push(eq(auditLogs.actorUserId, filters.actorId))
  const range = auditRange(filters.from, filters.to)
  if (range?.start) conditions.push(gte(auditLogs.createdAt, range.start))
  if (range?.end) conditions.push(lt(auditLogs.createdAt, range.end))
  return conditions.length ? and(...conditions) : undefined
}

const columns = {
  id: auditLogs.id,
  createdAt: auditLogs.createdAt,
  action: auditLogs.action,
  entityType: auditLogs.entityType,
  entityId: auditLogs.entityId,
  before: auditLogs.before,
  after: auditLogs.after,
  actorEmail: users.email,
  actorName: users.name,
}

/**
 * The staff audit trail, newest first, for the audit viewer (super admin only). Every privileged
 * action writes a row in the same transaction as the change, so what is listed here is what
 * happened, not what someone remembered to record.
 */
export async function listAuditLogs(filters: AuditFilters & { page?: number }) {
  await requireAdminArea('audit')
  const where = whereFor(filters)
  const page = Math.max(1, filters.page ?? 1)

  const [total] = await db.select({ value: count() }).from(auditLogs).where(where)
  const rows = await db
    .select(columns)
    .from(auditLogs)
    .innerJoin(users, eq(users.id, auditLogs.actorUserId))
    .where(where)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(AUDIT_PAGE_SIZE)
    .offset((page - 1) * AUDIT_PAGE_SIZE)

  return { rows, total: total?.value ?? 0, page }
}

/** The audit trail under the same filters as a flat list, for the spreadsheet. The export is itself recorded. */
export async function exportAuditLogs(filters: AuditFilters) {
  const staff = await requireStaffOrThrow('audit')
  const rows = await db
    .select(columns)
    .from(auditLogs)
    .innerJoin(users, eq(users.id, auditLogs.actorUserId))
    .where(whereFor(filters))
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(AUDIT_EXPORT_LIMIT)
  await db.insert(auditLogs).values({
    actorUserId: staff.id,
    action: 'audit_exported',
    entityType: 'audit',
    entityId: 'trail',
    before: null,
    after: { rows: rows.length, ...JSON.parse(JSON.stringify(filters)) },
  })
  return rows
}

/** The distinct actions, record types and actors on record, for the filter lists. */
export async function listAuditFacets() {
  await requireAdminArea('audit')
  const [actions, entityTypes, actors] = await Promise.all([
    db.selectDistinct({ value: auditLogs.action }).from(auditLogs).orderBy(auditLogs.action),
    db.selectDistinct({ value: auditLogs.entityType }).from(auditLogs).orderBy(auditLogs.entityType),
    db
      .selectDistinct({ id: users.id, email: users.email, name: users.name })
      .from(auditLogs)
      .innerJoin(users, eq(users.id, auditLogs.actorUserId))
      .orderBy(users.email),
  ])
  return { actions: actions.map((a) => a.value), entityTypes: entityTypes.map((e) => e.value), actors }
}
