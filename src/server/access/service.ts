import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/db/client'
import { accessLevelRooms, accessLevels, accessRooms, auditLogs, studentAccess, users } from '@/db/schema'
import { likePattern } from '@/lib/pagination'
import { requireAdminArea, requireStaffOrThrow } from '@/server/auth/guards'
import { cleanReason } from '@/server/members/reason'

export type AccessResult<T = object> = ({ ok: true } & T) | { ok: false; error: string }

export const MAX_NAME = 60
export const MAX_TEXT = 300
export const STUDENTS_PAGE_SIZE = 25
const MAX_ROOMS_PER_TYPE = 100

function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string })?.code ?? (error as { cause?: { code?: string } })?.cause?.code
  return code === '23505'
}

/** A trimmed name of 2 to 60 characters, or an error in the staff member's words. */
function cleanName(value: unknown, what: string): { ok: true; value: string } | { ok: false; error: string } {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  if (name.length < 2) return { ok: false, error: `Give the ${what} a name of at least 2 characters.` }
  if (name.length > MAX_NAME) return { ok: false, error: `Keep the ${what} name under ${MAX_NAME} characters.` }
  return { ok: true, value: name }
}

function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text ? text.slice(0, MAX_TEXT) : null
}

export const MAX_PERKS = 20
export const MAX_PERK = 120

/** The perks of an incubation room, from a list or from one per line. Trimmed, de-duplicated, empty lines dropped, capped. */
export function cleanPerks(value: unknown): string[] {
  const lines = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\r?\n/) : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of lines) {
    if (typeof line !== 'string') continue
    const perk = line.trim().replace(/\s+/g, ' ').slice(0, MAX_PERK)
    const key = perk.toLowerCase()
    if (!perk || seen.has(key)) continue
    seen.add(key)
    out.push(perk)
    if (out.length >= MAX_PERKS) break
  }
  return out
}

export type RoomRow = { id: string; name: string; description: string | null; isActive: boolean; typeCount: number }
export type LevelRow = {
  id: string
  name: string
  summary: string | null
  perks: string[]
  isActive: boolean
  rooms: { id: string; name: string; isActive: boolean }[]
  studentCount: number
}
export type StudentRow = { id: string; name: string | null; email: string; school: string | null; graduationYear: number | null; levelId: string | null; levelName: string | null; assignedAt: Date | null }

// ---- Reads ---------------------------------------------------------------------------------------------------

export async function listRooms(): Promise<RoomRow[]> {
  await requireAdminArea('access')
  const rows = await db
    .select({
      id: accessRooms.id,
      name: accessRooms.name,
      description: accessRooms.description,
      isActive: accessRooms.isActive,
      typeCount: sql<number>`(select count(*)::int from app.access_level_rooms lr where lr.room_id = ${accessRooms.id})`,
    })
    .from(accessRooms)
    .orderBy(desc(accessRooms.isActive), asc(sql`lower(${accessRooms.name})`))
  return rows
}

export async function listLevels(): Promise<LevelRow[]> {
  await requireAdminArea('access')
  const [levels, links, counts] = await Promise.all([
    db.select().from(accessLevels).orderBy(desc(accessLevels.isActive), asc(accessLevels.sortOrder), asc(sql`lower(${accessLevels.name})`)),
    db
      .select({ levelId: accessLevelRooms.levelId, roomId: accessRooms.id, name: accessRooms.name, isActive: accessRooms.isActive })
      .from(accessLevelRooms)
      .innerJoin(accessRooms, eq(accessRooms.id, accessLevelRooms.roomId))
      .orderBy(asc(sql`lower(${accessRooms.name})`)),
    db.select({ levelId: studentAccess.levelId, value: count() }).from(studentAccess).groupBy(studentAccess.levelId),
  ])
  const students = new Map(counts.map((c) => [c.levelId, c.value]))
  return levels.map((level) => ({
    id: level.id,
    name: level.name,
    summary: level.summary,
    perks: level.perks,
    isActive: level.isActive,
    rooms: links.filter((l) => l.levelId === level.id).map((l) => ({ id: l.roomId, name: l.name, isActive: l.isActive })),
    studentCount: students.get(level.id) ?? 0,
  }))
}

export type StudentFilters = { q?: string; level?: string; page?: number }

/** Students (accounts whose member type is student) with the access type each holds, newest accounts first. */
export async function listStudents(filters: StudentFilters) {
  await requireAdminArea('access')
  const conditions: SQL[] = [eq(users.platformRole, 'student'), eq(users.isActive, true)]
  const q = filters.q?.trim().slice(0, 100)
  if (q) {
    const pattern = likePattern(q)
    const match = or(ilike(users.email, pattern), ilike(users.name, pattern))
    if (match) conditions.push(match)
  }
  if (filters.level === 'none') conditions.push(isNull(studentAccess.levelId))
  else if (filters.level) conditions.push(eq(studentAccess.levelId, filters.level))
  const where = and(...conditions)
  const page = Math.max(1, filters.page ?? 1)

  const base = db.select({ value: count() }).from(users).leftJoin(studentAccess, eq(studentAccess.userId, users.id)).where(where)
  const [total] = await base
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      school: users.school,
      graduationYear: users.graduationYear,
      levelId: studentAccess.levelId,
      levelName: accessLevels.name,
      assignedAt: studentAccess.assignedAt,
    })
    .from(users)
    .leftJoin(studentAccess, eq(studentAccess.userId, users.id))
    .leftJoin(accessLevels, eq(accessLevels.id, studentAccess.levelId))
    .where(where)
    .orderBy(desc(users.createdAt), asc(users.id))
    .limit(STUDENTS_PAGE_SIZE)
    .offset((page - 1) * STUDENTS_PAGE_SIZE)
  return { rows: rows as StudentRow[], total: total?.value ?? 0, page }
}

/** One account's access type and the rooms it opens, for the account detail screen. */
export async function getStudentAccess(userId: string): Promise<{ levelId: string; levelName: string; isActive: boolean; rooms: string[] } | null> {
  await requireAdminArea('access')
  const row = await db
    .select({ levelId: accessLevels.id, levelName: accessLevels.name, isActive: accessLevels.isActive })
    .from(studentAccess)
    .innerJoin(accessLevels, eq(accessLevels.id, studentAccess.levelId))
    .where(eq(studentAccess.userId, userId))
    .limit(1)
  if (!row[0]) return null
  const rooms = await db
    .select({ name: accessRooms.name })
    .from(accessLevelRooms)
    .innerJoin(accessRooms, eq(accessRooms.id, accessLevelRooms.roomId))
    .where(and(eq(accessLevelRooms.levelId, row[0].levelId), eq(accessRooms.isActive, true)))
    .orderBy(asc(sql`lower(${accessRooms.name})`))
  return { ...row[0], rooms: rooms.map((r) => r.name) }
}

// ---- Rooms ---------------------------------------------------------------------------------------------------

export async function createRoom(input: { name: unknown; description?: unknown }): Promise<AccessResult<{ id: string }>> {
  const actor = await requireStaffOrThrow('access')
  const name = cleanName(input.name, 'room')
  if (!name.ok) return name
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.insert(accessRooms).values({ name: name.value, description: cleanText(input.description), createdBy: actor.id }).returning({ id: accessRooms.id })
      await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'access_room_created', entityType: 'access_room', entityId: row!.id, before: null, after: { name: name.value } })
      return { ok: true as const, id: row!.id }
    })
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'A room with that name already exists.' }
    throw error
  }
}

export async function updateRoom(id: string, input: { name?: unknown; description?: unknown; isActive?: unknown }): Promise<AccessResult> {
  const actor = await requireStaffOrThrow('access')
  const patch: Partial<typeof accessRooms.$inferInsert> = { updatedAt: new Date() }
  if (input.name !== undefined) {
    const name = cleanName(input.name, 'room')
    if (!name.ok) return name
    patch.name = name.value
  }
  if (input.description !== undefined) patch.description = cleanText(input.description)
  if (input.isActive !== undefined) {
    if (typeof input.isActive !== 'boolean') return { ok: false, error: 'That is not a valid status.' }
    patch.isActive = input.isActive
  }
  try {
    return await db.transaction(async (tx) => {
      const before = await tx.query.accessRooms.findFirst({ where: eq(accessRooms.id, id) })
      if (!before) return { ok: false as const, error: 'We couldn’t find that room.' }
      await tx.update(accessRooms).set(patch).where(eq(accessRooms.id, id))
      await tx.insert(auditLogs).values({
        actorUserId: actor.id,
        action: patch.isActive !== undefined && patch.isActive !== before.isActive ? (patch.isActive ? 'access_room_reactivated' : 'access_room_deactivated') : 'access_room_updated',
        entityType: 'access_room',
        entityId: id,
        before: { name: before.name, description: before.description, isActive: before.isActive },
        after: { name: patch.name ?? before.name, description: patch.description !== undefined ? patch.description : before.description, isActive: patch.isActive ?? before.isActive },
      })
      return { ok: true as const }
    })
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'A room with that name already exists.' }
    throw error
  }
}

// ---- Access types --------------------------------------------------------------------------------------------

async function validRoomIds(tx: Pick<typeof db, 'select'>, value: unknown): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) return { ok: false, error: 'Choose rooms from the list.' }
  const ids = [...new Set(value as string[])]
  if (ids.length > MAX_ROOMS_PER_TYPE) return { ok: false, error: 'That is too many rooms for one access type.' }
  if (ids.length === 0) return { ok: true, ids }
  const found = await tx.select({ id: accessRooms.id }).from(accessRooms).where(inArray(accessRooms.id, ids))
  if (found.length !== ids.length) return { ok: false, error: 'One of those rooms no longer exists. Reload and try again.' }
  return { ok: true, ids }
}

export async function createLevel(input: { name: unknown; summary?: unknown; perks?: unknown; roomIds?: unknown }): Promise<AccessResult<{ id: string }>> {
  const actor = await requireStaffOrThrow('access')
  const name = cleanName(input.name, 'access type')
  if (!name.ok) return name
  try {
    return await db.transaction(async (tx) => {
      const rooms = await validRoomIds(tx, input.roomIds ?? [])
      if (!rooms.ok) return rooms
      const [last] = await tx.select({ value: sql<number>`coalesce(max(${accessLevels.sortOrder}), 0)::int` }).from(accessLevels)
      const [row] = await tx
        .insert(accessLevels)
        .values({ name: name.value, summary: cleanText(input.summary), perks: cleanPerks(input.perks), sortOrder: (last?.value ?? 0) + 1, createdBy: actor.id })
        .returning({ id: accessLevels.id })
      if (rooms.ids.length) await tx.insert(accessLevelRooms).values(rooms.ids.map((roomId) => ({ levelId: row!.id, roomId })))
      await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'access_type_created', entityType: 'access_level', entityId: row!.id, before: null, after: { name: name.value, perks: cleanPerks(input.perks), roomIds: rooms.ids } })
      return { ok: true as const, id: row!.id }
    })
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'An access type with that name already exists.' }
    throw error
  }
}

export async function updateLevel(id: string, input: { name?: unknown; summary?: unknown; perks?: unknown; isActive?: unknown; roomIds?: unknown }): Promise<AccessResult> {
  const actor = await requireStaffOrThrow('access')
  const patch: Partial<typeof accessLevels.$inferInsert> = { updatedAt: new Date() }
  if (input.name !== undefined) {
    const name = cleanName(input.name, 'access type')
    if (!name.ok) return name
    patch.name = name.value
  }
  if (input.summary !== undefined) patch.summary = cleanText(input.summary)
  if (input.perks !== undefined) patch.perks = cleanPerks(input.perks)
  if (input.isActive !== undefined) {
    if (typeof input.isActive !== 'boolean') return { ok: false, error: 'That is not a valid status.' }
    patch.isActive = input.isActive
  }
  try {
    return await db.transaction(async (tx) => {
      const before = await tx.query.accessLevels.findFirst({ where: eq(accessLevels.id, id) })
      if (!before) return { ok: false as const, error: 'We couldn’t find that access type.' }
      const oldRooms = (await tx.select({ id: accessLevelRooms.roomId }).from(accessLevelRooms).where(eq(accessLevelRooms.levelId, id))).map((r) => r.id)
      let newRooms = oldRooms
      if (input.roomIds !== undefined) {
        const rooms = await validRoomIds(tx, input.roomIds)
        if (!rooms.ok) return rooms
        newRooms = rooms.ids
        await tx.delete(accessLevelRooms).where(eq(accessLevelRooms.levelId, id))
        if (newRooms.length) await tx.insert(accessLevelRooms).values(newRooms.map((roomId) => ({ levelId: id, roomId })))
      }
      await tx.update(accessLevels).set(patch).where(eq(accessLevels.id, id))
      await tx.insert(auditLogs).values({
        actorUserId: actor.id,
        action: patch.isActive !== undefined && patch.isActive !== before.isActive ? (patch.isActive ? 'access_type_reactivated' : 'access_type_deactivated') : 'access_type_updated',
        entityType: 'access_level',
        entityId: id,
        before: { name: before.name, summary: before.summary, perks: before.perks, isActive: before.isActive, roomIds: oldRooms },
        after: { name: patch.name ?? before.name, summary: patch.summary !== undefined ? patch.summary : before.summary, perks: patch.perks ?? before.perks, isActive: patch.isActive ?? before.isActive, roomIds: newRooms },
      })
      return { ok: true as const }
    })
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'An access type with that name already exists.' }
    throw error
  }
}

// ---- Assigning access to a student ---------------------------------------------------------------------------

/** Sets, changes or clears the access type a student holds (null clears it). Audited with the staff member's reason. */
export async function assignAccess(userId: string, levelId: string | null, reason?: unknown): Promise<AccessResult> {
  const actor = await requireStaffOrThrow('access')
  return db.transaction(async (tx): Promise<AccessResult> => {
    const student = await tx.query.users.findFirst({ where: eq(users.id, userId), columns: { id: true, platformRole: true, isActive: true } })
    if (!student) return { ok: false, error: 'We couldn’t find that account.' }
    if (student.platformRole !== 'student') return { ok: false, error: 'Room access is for students. This account is not a student.' }
    if (!student.isActive) return { ok: false, error: 'That account is deactivated.' }

    if (levelId !== null) {
      const level = await tx.query.accessLevels.findFirst({ where: eq(accessLevels.id, levelId), columns: { id: true, isActive: true } })
      if (!level) return { ok: false, error: 'We couldn’t find that access type.' }
      if (!level.isActive) return { ok: false, error: 'That access type is switched off. Turn it on first, or choose another.' }
    }

    const current = await tx.query.studentAccess.findFirst({ where: eq(studentAccess.userId, userId) })
    if ((current?.levelId ?? null) === levelId) return { ok: true }

    if (levelId === null) await tx.delete(studentAccess).where(eq(studentAccess.userId, userId))
    else
      await tx
        .insert(studentAccess)
        .values({ userId, levelId, assignedBy: actor.id })
        .onConflictDoUpdate({ target: studentAccess.userId, set: { levelId, assignedBy: actor.id, assignedAt: new Date() } })

    await tx.insert(auditLogs).values({
      actorUserId: actor.id,
      action: levelId === null ? 'student_access_removed' : 'student_access_set',
      entityType: 'user',
      entityId: userId,
      before: { levelId: current?.levelId ?? null },
      after: { levelId, reason: cleanReason(reason) },
    })
    return { ok: true }
  })
}

export const MAX_BULK = 100

/**
 * Sets or clears the access type for many students at once (null clears). One transaction, one audit row per
 * student who actually changes. Accounts that are not active students are skipped and counted, not failed, so a
 * mixed selection still does the part that is valid.
 */
export async function assignAccessBulk(userIds: unknown, levelId: string | null, reason?: unknown): Promise<AccessResult<{ changed: number; skipped: number }>> {
  const actor = await requireStaffOrThrow('access')
  if (!Array.isArray(userIds) || userIds.some((id) => typeof id !== 'string')) return { ok: false, error: 'Choose the students to change.' }
  const ids = [...new Set(userIds as string[])]
  if (ids.length === 0) return { ok: false, error: 'Choose at least one student.' }
  if (ids.length > MAX_BULK) return { ok: false, error: `Change at most ${MAX_BULK} students at a time.` }
  const note = cleanReason(reason)

  return db.transaction(async (tx): Promise<AccessResult<{ changed: number; skipped: number }>> => {
    if (levelId !== null) {
      const level = await tx.query.accessLevels.findFirst({ where: eq(accessLevels.id, levelId), columns: { isActive: true } })
      if (!level) return { ok: false, error: 'We couldn’t find that access type.' }
      if (!level.isActive) return { ok: false, error: 'That access type is switched off. Turn it on first, or choose another.' }
    }
    const students = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(inArray(users.id, ids), eq(users.platformRole, 'student'), eq(users.isActive, true)))
    const existing = await tx.select({ userId: studentAccess.userId, levelId: studentAccess.levelId }).from(studentAccess).where(inArray(studentAccess.userId, students.map((s) => s.id)))
    const before = new Map(existing.map((e) => [e.userId, e.levelId]))
    const changing = students.filter((s) => (before.get(s.id) ?? null) !== levelId)

    for (const student of changing) {
      if (levelId === null) await tx.delete(studentAccess).where(eq(studentAccess.userId, student.id))
      else
        await tx
          .insert(studentAccess)
          .values({ userId: student.id, levelId, assignedBy: actor.id })
          .onConflictDoUpdate({ target: studentAccess.userId, set: { levelId, assignedBy: actor.id, assignedAt: new Date() } })
      await tx.insert(auditLogs).values({
        actorUserId: actor.id,
        action: levelId === null ? 'student_access_removed' : 'student_access_set',
        entityType: 'user',
        entityId: student.id,
        before: { levelId: before.get(student.id) ?? null },
        after: { levelId, reason: note, bulk: true },
      })
    }
    return { ok: true, changed: changing.length, skipped: ids.length - students.length }
  })
}
