import { boolean, index, integer, primaryKey, text, timestamp } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { appSchema } from './enums'
import { users } from './users'

/** Who a notice goes to. The rest of the audience is resolved when it is sent, from the live records. */
export const noticeAudience = appSchema.enum('notice_audience', ['all_students', 'room', 'selected', 'event', 'hackathon', 'everyone', 'roles', 'program_applicants'])
export const noticeStatus = appSchema.enum('notice_status', ['draft', 'sent'])

/**
 * A message from the team to students: an in-app notice, and by default an email. It is written as a draft,
 * reviewed (the screen shows exactly how many people it will reach), and sent once. After that it is a record:
 * what was said, who it was for, when, and by whom. `audienceRef` is the room, event or hackathon id the
 * audience points at; `audienceEmails` holds the addresses for a hand-picked audience.
 */
export const notices = appSchema.table(
  'notices',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    title: text('title').notNull(),
    body: text('body').notNull(),
    audience: noticeAudience('audience').notNull(),
    audienceRef: text('audience_ref'),
    audienceEmails: text('audience_emails').array().notNull().default(sql`'{}'::text[]`),
    sendEmail: boolean('send_email').notNull().default(true),
    status: noticeStatus('status').notNull().default('draft'),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { mode: 'date', withTimezone: true }),
    sentBy: text('sent_by').references(() => users.id, { onDelete: 'set null' }),
    recipientCount: integer('recipient_count').notNull().default(0),
    /** Addresses named for a hand-picked audience that matched no active, verified account. */
    skippedCount: integer('skipped_count').notNull().default(0),
  },
  (table) => [index('notices_status_created_idx').on(table.status, table.createdAt)],
)

/** Who a sent notice reached. Written at send time, so the record stays true even if accounts change later. */
export const noticeRecipients = appSchema.table(
  'notice_recipients',
  {
    noticeId: text('notice_id')
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.noticeId, table.userId] }), index('notice_recipients_user_idx').on(table.userId)],
)
