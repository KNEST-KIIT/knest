import 'server-only'

import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { accessLevelRooms, accessLevels, accessRooms, studentAccess } from '@/db/schema'

export type MyIncubationRoom = { name: string; summary: string | null; perks: string[]; spaces: string[]; since: Date }

/**
 * The incubation room a student is in, with what it gives them: its perks and the spaces it opens. A student
 * reads only their own, so there is no staff guard here; the caller passes the signed-in person's id. A room
 * that staff have switched off is not shown, so a student is never told about a benefit that is gone.
 */
export async function getMyIncubationRoom(userId: string): Promise<MyIncubationRoom | null> {
  const row = await db
    .select({ id: accessLevels.id, name: accessLevels.name, summary: accessLevels.summary, perks: accessLevels.perks, since: studentAccess.assignedAt })
    .from(studentAccess)
    .innerJoin(accessLevels, eq(accessLevels.id, studentAccess.levelId))
    .where(and(eq(studentAccess.userId, userId), eq(accessLevels.isActive, true)))
    .limit(1)
  if (!row[0]) return null
  const spaces = await db
    .select({ name: accessRooms.name })
    .from(accessLevelRooms)
    .innerJoin(accessRooms, eq(accessRooms.id, accessLevelRooms.roomId))
    .where(and(eq(accessLevelRooms.levelId, row[0].id), eq(accessRooms.isActive, true)))
    .orderBy(asc(sql`lower(${accessRooms.name})`))
  return { name: row[0].name, summary: row[0].summary, perks: row[0].perks, spaces: spaces.map((s) => s.name), since: row[0].since }
}
