import { desc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { enquiries } from '@/db/schema'
import { requireSelf } from '@/server/auth/guards'

/**
 * The messages a signed-in member sent through the contact form while signed in, newest first. A member sees only
 * their own, and only whether the team has handled each one: the team's internal handling is not shown.
 */
export async function listMyEnquiries(userId: string, limit = 10) {
  await requireSelf(userId)
  return db
    .select({ id: enquiries.id, topic: enquiries.topic, message: enquiries.message, status: enquiries.status, createdAt: enquiries.createdAt, handledAt: enquiries.handledAt })
    .from(enquiries)
    .where(eq(enquiries.userId, userId))
    .orderBy(desc(enquiries.createdAt))
    .limit(limit)
}
