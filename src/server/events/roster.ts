import 'server-only'

import { and, asc, count, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, eventRegistrations, users } from '@/db/schema'
import { requireAdminArea, requireStaffOrThrow } from '@/server/auth/guards'

/**
 * Who registered for an event, and who came.
 *
 * Whether a registrant attended is recorded as an audit entry on the registration (`event_attendance_marked` or
 * `event_attendance_cleared`), and the latest entry wins. That keeps the record of who marked whom and when, needs no
 * extra column, and gives the same answer to the roster and to the headcount because both read the same rows.
 */

export const ATTENDANCE_MARKED = 'event_attendance_marked'
export const ATTENDANCE_CLEARED = 'event_attendance_cleared'
const ENTITY = 'event_registration'

/** The latest attendance entry per registration: the registration ids currently marked as attended. */
const attendedRegistrations = sql`(
  select entity_id from (
    select distinct on (entity_id) entity_id, action
    from app.audit_logs
    where entity_type = ${ENTITY}
    order by entity_id, created_at desc, id desc
  ) latest where latest.action = ${ATTENDANCE_MARKED}
)`

/** Registered and attended counts for each event that has at least one registration. */
export async function registrationCountsByEvent(): Promise<Map<number, { registered: number; attended: number }>> {
  await requireAdminArea('events')
  const rows = await db
    .select({
      eventId: eventRegistrations.eventId,
      registered: count(),
      attended: sql<number>`count(*) filter (where ${eventRegistrations.id} in ${attendedRegistrations})`.mapWith(Number),
    })
    .from(eventRegistrations)
    .groupBy(eventRegistrations.eventId)
  return new Map(rows.map((r) => [r.eventId, { registered: r.registered, attended: r.attended }]))
}

export type RosterRow = {
  registrationId: string
  userId: string
  name: string | null
  email: string
  school: string | null
  stage: string | null
  registeredAt: Date
  attended: boolean
}

export async function getRoster(eventId: number): Promise<RosterRow[]> {
  await requireAdminArea('events')
  const attendedForEvent = sql`(
    select entity_id from (
      select distinct on (entity_id) entity_id, action
      from app.audit_logs
      where entity_type = ${ENTITY}
        and entity_id in (select id from app.event_registrations where event_id = ${eventId})
      order by entity_id, created_at desc, id desc
    ) latest where latest.action = ${ATTENDANCE_MARKED}
  )`
  const rows = await db
    .select({
      registrationId: eventRegistrations.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      school: users.school,
      stage: users.journeyStage,
      registeredAt: eventRegistrations.registeredAt,
      attended: sql<boolean>`${eventRegistrations.id} in ${attendedForEvent}`,
    })
    .from(eventRegistrations)
    .innerJoin(users, eq(users.id, eventRegistrations.userId))
    .where(eq(eventRegistrations.eventId, eventId))
    .orderBy(asc(eventRegistrations.registeredAt), asc(eventRegistrations.id))
  return rows
}

/** Marks one registrant as attended or not. Idempotent: setting the state it already has writes nothing. */
export async function setAttendance(registrationId: string, attended: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const staff = await requireStaffOrThrow('events')
  return db.transaction(async (tx) => {
    // The registration's own row is the lock, so two staff toggling at once cannot interleave.
    const [registration] = await tx
      .select({ id: eventRegistrations.id, eventId: eventRegistrations.eventId })
      .from(eventRegistrations)
      .where(eq(eventRegistrations.id, registrationId))
      .for('update')
    if (!registration) return { ok: false as const, error: 'That registration doesn’t exist.' }

    const [current] = await tx
      .select({ action: auditLogs.action })
      .from(auditLogs)
      .where(and(eq(auditLogs.entityType, ENTITY), eq(auditLogs.entityId, registrationId)))
      .orderBy(sql`${auditLogs.createdAt} desc`, sql`${auditLogs.id} desc`)
      .limit(1)
    const isAttended = current?.action === ATTENDANCE_MARKED
    if (isAttended === attended) return { ok: true as const }

    await tx.insert(auditLogs).values({
      actorUserId: staff.id,
      action: attended ? ATTENDANCE_MARKED : ATTENDANCE_CLEARED,
      entityType: ENTITY,
      entityId: registrationId,
      before: { attended: isAttended },
      after: { attended, eventId: registration.eventId },
    })
    return { ok: true as const }
  })
}

/** The roster as spreadsheet rows. Audited: it carries names and e-mail addresses. */
export async function exportRoster(eventId: number): Promise<RosterRow[]> {
  const staff = await requireStaffOrThrow('events')
  const rows = await getRoster(eventId)
  await db.insert(auditLogs).values({
    actorUserId: staff.id,
    action: 'event_roster_exported',
    entityType: 'event',
    entityId: String(eventId),
    before: null,
    after: { rows: rows.length },
  })
  return rows
}
