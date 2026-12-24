import { index, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { appSchema, staffRole } from './enums'
import { users } from './users'

/**
 * An invitation to hold a staff role. A super admin enters an address and a role; the person opens the
 * one-time link, signs in or signs up with that same address, and the role is granted then. Only a SHA-256
 * digest of the token is stored, so a copy of this table cannot be used to accept an invitation.
 *
 * At most one live invitation (neither accepted nor revoked) exists per address, so there is never a
 * second link that could grant a different role. An expired invitation stays as a record and is replaced
 * by resending.
 */
export const staffInvites = appSchema.table(
  'staff_invites',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    /** Lower-cased. */
    email: text('email').notNull(),
    staffRole: staffRole('staff_role').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    /** An optional line from the inviter, shown on the invitation page and in the mail. */
    note: text('note'),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { mode: 'date', withTimezone: true }).notNull(),
    lastSentAt: timestamp('last_sent_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp('accepted_at', { mode: 'date', withTimezone: true }),
    acceptedBy: text('accepted_by').references(() => users.id, { onDelete: 'set null' }),
    revokedAt: timestamp('revoked_at', { mode: 'date', withTimezone: true }),
  },
  (table) => [
    uniqueIndex('staff_invites_one_live_per_email')
      .on(table.email)
      .where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
    index('staff_invites_created_idx').on(table.createdAt),
  ],
)
