import { sql } from 'drizzle-orm'
import { boolean, index, integer, jsonb, primaryKey, text, timestamp, uniqueIndex, type AnyPgColumn } from 'drizzle-orm/pg-core'
import { appSchema } from './enums'
import { users } from './users'

/**
 * The members' Community (docs/community/COMMUNITY-SPEC.md, phases P0 and P1). Durable threaded posts in a few
 * channels; no live chat and no direct messages yet. Everything here is behind FEATURE_COMMUNITY.
 */

export const communityPostStatus = appSchema.enum('community_post_status', ['visible', 'hidden', 'removed'])
export const communityReactionKind = appSchema.enum('community_reaction_kind', ['helpful', 'inspiring', 'same', 'congrats'])
export const communityReportTarget = appSchema.enum('community_report_target', ['post', 'user', 'message'])
export const communityCommitment = appSchema.enum('community_commitment', ['full_time', 'part_time', 'exploring'])
export const communityConnectionStatus = appSchema.enum('community_connection_status', ['requested', 'accepted', 'declined', 'withdrawn'])
export const communityConnectionClosedReason = appSchema.enum('community_connection_closed_reason', ['blocked', 'reported', 'consent_withdrawn'])
export const communityReportReason = appSchema.enum('community_report_reason', ['spam', 'harassment', 'unsafe', 'impersonation', 'other'])
export const communityReportStatus = appSchema.enum('community_report_status', ['open', 'actioned', 'dismissed'])

export const communityChannels = appSchema.table('community_channels', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  position: integer('position').notNull().default(0),
  isArchived: boolean('is_archived').notNull().default(false),
  createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
})

/**
 * A root post (parentId null) or a reply one level below it. `rootId` is the root's id on a reply, so a thread is one
 * indexed read. `authorId` is set to null when the member is anonymised or deleted ("Former member").
 */
export const communityPosts = appSchema.table(
  'community_posts',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    channelId: text('channel_id')
      .notNull()
      .references(() => communityChannels.id, { onDelete: 'restrict' }),
    authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
    title: text('title'),
    body: text('body').notNull(),
    parentId: text('parent_id').references((): AnyPgColumn => communityPosts.id, { onDelete: 'cascade' }),
    rootId: text('root_id').references((): AnyPgColumn => communityPosts.id, { onDelete: 'cascade' }),
    status: communityPostStatus('status').notNull().default('visible'),
    /** A staff-pinned prompt (the weekly prompt). The newest pinned root leads the home screen. */
    pinnedAt: timestamp('pinned_at', { mode: 'date', withTimezone: true }),
    editedAt: timestamp('edited_at', { mode: 'date', withTimezone: true }),
    deletedAt: timestamp('deleted_at', { mode: 'date', withTimezone: true }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('community_posts_channel_created_idx').on(table.channelId, table.createdAt.desc()),
    index('community_posts_root_created_idx').on(table.rootId, table.createdAt),
    index('community_posts_author_created_idx').on(table.authorId, table.createdAt.desc()),
  ],
)

export const communityReactions = appSchema.table(
  'community_reactions',
  {
    postId: text('post_id')
      .notNull()
      .references(() => communityPosts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: communityReactionKind('kind').notNull(),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.postId, table.userId, table.kind] })],
)

/** A block works both ways: neither member sees the other's posts, and neither can reply to or react to the other. */
export const communityBlocks = appSchema.table(
  'community_blocks',
  {
    blockerId: text('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.blockerId, table.blockedId] }), index('community_blocks_blocked_idx').on(table.blockedId)],
)

/** `snapshot` freezes what was reported, so a report survives the author editing or deleting it. */
export const communityReports = appSchema.table(
  'community_reports',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    reporterId: text('reporter_id').references(() => users.id, { onDelete: 'set null' }),
    targetType: communityReportTarget('target_type').notNull(),
    targetId: text('target_id').notNull(),
    /** The member whose content or profile was reported, for sanctions. Null once they are gone. */
    targetUserId: text('target_user_id').references(() => users.id, { onDelete: 'set null' }),
    reason: communityReportReason('reason').notNull(),
    note: text('note'),
    snapshot: jsonb('snapshot').notNull(),
    status: communityReportStatus('status').notNull().default('open'),
    /** What staff did: hide, remove, warn, mute, suspend or dismiss. */
    resolution: text('resolution'),
    handledBy: text('handled_by').references(() => users.id, { onDelete: 'set null' }),
    handledAt: timestamp('handled_at', { mode: 'date', withTimezone: true }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('community_reports_status_created_idx').on(table.status, table.createdAt),
    index('community_reports_target_idx').on(table.targetType, table.targetId),
    // One open report per person per target: pressing the button twice, or ten times, is one report.
    uniqueIndex('community_reports_open_once_idx')
      .on(table.reporterId, table.targetType, table.targetId)
      .where(sql`${table.status} = 'open'`),
  ],
)

export const communityMemberState = appSchema.table('community_member_state', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  joinedAt: timestamp('joined_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  /** When the member confirmed they are 18 or older. The community is closed to anyone who has not. */
  confirmed18At: timestamp('confirmed_18_at', { mode: 'date', withTimezone: true }).notNull(),
  /** Separate opt-in: "let other KNEST members see my card". Null means not shown in the directory. Withdrawable. */
  consentAt: timestamp('consent_at', { mode: 'date', withTimezone: true }),
  /** Cannot post, reply or react until this moment. Can still read. */
  mutedUntil: timestamp('muted_until', { mode: 'date', withTimezone: true }),
  /** No access to the community until this moment. */
  suspendedUntil: timestamp('suspended_until', { mode: 'date', withTimezone: true }),
  strikeCount: integer('strike_count').notNull().default(0),
  lastSeenAt: timestamp('last_seen_at', { mode: 'date', withTimezone: true }),
  /** Co-founder card: what the member is building, who they want beside them, how much time, and their focus tags. */
  building: text('building').notNull().default(''),
  lookingFor: text('looking_for').notNull().default(''),
  commitment: communityCommitment('commitment'),
  areas: text('areas').array().notNull().default([]),
})

/**
 * One introduction between two members, and the message thread that follows once it is accepted. A pair has at most
 * one row (the unique index on the unordered pair), whoever asked first. `requested` -> `accepted` or `declined`
 * (the recipient's decision), or `withdrawn` (the requester took it back, and may ask again). A thread is closed
 * when either member blocks the other or reports a message; a closed thread is read only.
 */
export const communityConnections = appSchema.table(
  'community_connections',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    requesterId: text('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientId: text('recipient_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: communityConnectionStatus('status').notNull().default('requested'),
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp('responded_at', { mode: 'date', withTimezone: true }),
    closedAt: timestamp('closed_at', { mode: 'date', withTimezone: true }),
    closedReason: communityConnectionClosedReason('closed_reason'),
    lastMessageAt: timestamp('last_message_at', { mode: 'date', withTimezone: true }),
    /** When each side last opened the thread: messages from the other side after this are unread. */
    requesterReadAt: timestamp('requester_read_at', { mode: 'date', withTimezone: true }),
    recipientReadAt: timestamp('recipient_read_at', { mode: 'date', withTimezone: true }),
  },
  (table) => [
    uniqueIndex('community_connections_pair_idx').on(sql`least(${table.requesterId}, ${table.recipientId})`, sql`greatest(${table.requesterId}, ${table.recipientId})`),
    index('community_connections_recipient_idx').on(table.recipientId, table.status),
    index('community_connections_requester_idx').on(table.requesterId, table.status),
  ],
)

/** A message in an accepted pair's thread. `senderId` is null once that member is anonymised. */
export const communityMessages = appSchema.table(
  'community_messages',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    connectionId: text('connection_id')
      .notNull()
      .references(() => communityConnections.id, { onDelete: 'cascade' }),
    senderId: text('sender_id').references(() => users.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('community_messages_thread_idx').on(table.connectionId, table.createdAt, table.id)],
)
