import { relations, sql } from 'drizzle-orm'
import { index, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { appSchema } from './enums'
import { users } from './users'

/**
 * requested  waiting for the mentor
 * accepted   the mentor said yes; KNEST passes the introduction on
 * declined   the mentor said no (a short reason may be attached)
 * withdrawn  the requester took it back
 * expired    nobody answered within the window (src/lib/mentors/requests.ts)
 */
export const mentorRequestStatus = appSchema.enum('mentor_request_status', ['requested', 'accepted', 'declined', 'withdrawn', 'expired'])

/**
 * A member asking one vetted mentor for an introduction (PM-04). The mentor is identified by their account
 * (`mentorUserId`, the Mentors CMS document's `userId`) and by the public slug the request was made from, so the
 * team can see which profile produced it. One open request per pair is enforced by the partial unique index.
 */
export const mentorRequests = appSchema.table(
  'mentor_requests',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    requesterId: text('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mentorUserId: text('mentor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mentorSlug: text('mentor_slug').notNull(),
    /** An expertise value from the shared taxonomy, or empty when the requester did not pick one. */
    need: text('need').notNull().default(''),
    message: text('message').notNull(),
    status: mentorRequestStatus('status').notNull().default('requested'),
    /** The mentor's optional note with an answer. */
    response: text('response'),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp('responded_at', { mode: 'date', withTimezone: true }),
    expiresAt: timestamp('expires_at', { mode: 'date', withTimezone: true }).notNull(),
  },
  (table) => [
    index('mentor_requests_mentor_idx').on(table.mentorUserId, table.status),
    index('mentor_requests_requester_idx').on(table.requesterId, table.status),
    uniqueIndex('mentor_requests_open_pair_idx')
      .on(table.requesterId, table.mentorUserId)
      .where(sql`status = 'requested'`),
  ],
)

export const mentorRequestsRelations = relations(mentorRequests, ({ one }) => ({
  requester: one(users, { fields: [mentorRequests.requesterId], references: [users.id], relationName: 'mentor_request_requester' }),
  mentor: one(users, { fields: [mentorRequests.mentorUserId], references: [users.id], relationName: 'mentor_request_mentor' }),
}))
