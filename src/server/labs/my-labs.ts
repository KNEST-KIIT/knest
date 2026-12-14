import 'server-only'

import { asc, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { labStaff, labs } from '@/db/schema'
import { isLabBookingEnabled } from '@/server/features'

export type MyLab = { slug: string; name: string; role: 'head' | 'assistant'; waiting: number; openTasks: number }

/**
 * The labs a person runs, with what is waiting on them: booking requests to decide (heads) and open tasks.
 * Their own labs only, so no staff guard. Empty when lab booking is switched off.
 */
export async function listMyLabs(userId: string): Promise<MyLab[]> {
  if (!isLabBookingEnabled()) return []
  return db
    .select({
      slug: labs.slug,
      name: labs.name,
      role: labStaff.role,
      waiting: sql<number>`(select count(*)::int from app.lab_bookings b where b.lab_id = ${labs.id} and b.status = 'requested')`,
      openTasks: sql<number>`(select count(*)::int from app.lab_tasks t where t.lab_id = ${labs.id} and t.done_at is null)`,
    })
    .from(labStaff)
    .innerJoin(labs, eq(labs.id, labStaff.labId))
    .where(eq(labStaff.userId, userId))
    .orderBy(asc(labs.name))
}
