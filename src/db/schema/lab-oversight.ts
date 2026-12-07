import { date, index, integer, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { appSchema } from './enums'
import { labStaffRole, labs } from './labs'
import { users } from './users'

/**
 * An invitation to run a lab, for someone who has no account yet (or has not verified it). A lab's head or an
 * administrator enters an email and a role; the person gets a one-time link, signs in or signs up with that
 * address, and is added to the lab then. Only a digest of the token is stored. At most one open invitation exists
 * per lab and address, so there is never a second link that could grant a different role.
 */
export const labStaffInvites = appSchema.table(
  'lab_staff_invites',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    labId: text('lab_id')
      .notNull()
      .references(() => labs.id, { onDelete: 'cascade' }),
    /** Lower-cased. */
    email: text('email').notNull(),
    role: labStaffRole('role').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: text('invited_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { mode: 'date', withTimezone: true }).notNull(),
    lastSentAt: timestamp('last_sent_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp('accepted_at', { mode: 'date', withTimezone: true }),
    acceptedBy: text('accepted_by').references(() => users.id, { onDelete: 'set null' }),
    revokedAt: timestamp('revoked_at', { mode: 'date', withTimezone: true }),
  },
  (table) => [
    uniqueIndex('lab_staff_invites_one_open_idx')
      .on(table.labId, table.email)
      .where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
    index('lab_staff_invites_lab_idx').on(table.labId),
  ],
)

/**
 * A job for a lab: set by an administrator, done by its staff. It has an optional due date and an optional
 * person it is for. "Done" records who finished it and when, so completion is a fact on the record, not a claim.
 */
export const labTasks = appSchema.table(
  'lab_tasks',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    labId: text('lab_id')
      .notNull()
      .references(() => labs.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    details: text('details'),
    /** A calendar date in India time. */
    dueOn: date('due_on', { mode: 'string' }),
    assignedTo: text('assigned_to').references(() => users.id, { onDelete: 'set null' }),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    doneAt: timestamp('done_at', { mode: 'date', withTimezone: true }),
    doneBy: text('done_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (table) => [index('lab_tasks_lab_open_idx').on(table.labId, table.doneAt)],
)

export const labMessageKind = appSchema.enum('lab_message_kind', ['reminder', 'warning'])

/** A reminder or a warning from an administrator to a lab's staff. Kept, so the lab's history shows what was said and when. */
export const labMessages = appSchema.table(
  'lab_messages',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    labId: text('lab_id')
      .notNull()
      .references(() => labs.id, { onDelete: 'cascade' }),
    kind: labMessageKind('kind').notNull(),
    message: text('message').notNull(),
    sentBy: text('sent_by').references(() => users.id, { onDelete: 'set null' }),
    sentAt: timestamp('sent_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    recipientCount: integer('recipient_count').notNull().default(0),
  },
  (table) => [index('lab_messages_lab_idx').on(table.labId, table.sentAt)],
)
