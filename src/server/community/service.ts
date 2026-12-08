import { and, asc, desc, eq, inArray, isNull, ne, or, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { db } from '@/db/client'
import {
  communityBlocks,
  communityChannels,
  communityConnections,
  communityMemberState,
  communityMessages,
  communityPosts,
  communityReactions,
  communityReports,
  notifications,
  users,
} from '@/db/schema'
import { requireUserOrThrow } from '@/server/auth/guards'
import { writeNotification } from '@/server/notifications/send'
import { checkRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'
import {
  checkPostText,
  decodeCursor,
  duplicateKey,
  encodeCursor,
  LIMITS,
  normaliseText,
  oneLine,
  REACTION_KINDS,
  REPORT_REASONS,
  showsNewBadge,
  withinEditWindow,
  writeStanding,
  isNewMember,
  type ReactionKind,
  type ReportReason,
} from '@/lib/community/rules'

/**
 * The Community's server module. Every function takes the caller's identity from the SESSION (never from the
 * request), checks that they have joined and are not suspended, and then checks the specific row they are
 * touching: a post id, a user id or a report id in a URL is a claim, not permission.
 */

export type Code = 'closed' | 'forbidden' | 'invalid' | 'not-found' | 'state' | 'rate-limited' | 'not-joined' | 'suspended' | 'muted'
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; code: Code }
export const fail = (error: string, code: Code): { ok: false; error: string; code: Code } => ({ ok: false, error, code })

export const FORMER_MEMBER_NAME = 'Former member'
const NOT_FOUND_POST = 'That post doesn’t exist, or you can’t see it.'

// ----------------------------------------------------------------------------------------------- access

export type MemberState = typeof communityMemberState.$inferSelect

/**
 * The signed-in member and their community standing. `write` also refuses a muted member. A suspended member
 * is refused for reading as well. Anyone who has not joined (and confirmed 18+) gets `not-joined`.
 */
export async function member(access: 'read' | 'write', now = new Date()): Promise<Result<{ userId: string; state: MemberState }>> {
  const user = await requireUserOrThrow()
  const state = await db.query.communityMemberState.findFirst({ where: eq(communityMemberState.userId, user.id) })
  if (!state) return fail('Join the community first. It takes a minute.', 'not-joined')
  const standing = writeStanding(state, now)
  if (!standing.ok && (standing.code === 'suspended' || access === 'write')) return fail(standing.error, standing.code)
  return { ok: true, userId: user.id, state }
}

/** True when either member has blocked the other. */
export async function blockedEitherWay(a: string, b: string): Promise<boolean> {
  const rows = await db
    .select({ one: sql<number>`1` })
    .from(communityBlocks)
    .where(sql`(${communityBlocks.blockerId} = ${a} and ${communityBlocks.blockedId} = ${b}) or (${communityBlocks.blockerId} = ${b} and ${communityBlocks.blockedId} = ${a})`)
    .limit(1)
  return rows.length > 0
}

/** SQL: the author column is not in a block with the viewer, in either direction. A null author (a former member) passes. */
export function notBlocked(viewerId: string, authorColumn: SQL | AnyColumn): SQL {
  return sql`not exists (select 1 from ${communityBlocks} b where (b.blocker_id = ${viewerId} and b.blocked_id = ${authorColumn}) or (b.blocked_id = ${viewerId} and b.blocker_id = ${authorColumn}))`
}

const visible = and(eq(communityPosts.status, 'visible'), isNull(communityPosts.deletedAt))

export async function tooMany(key: string, name: keyof typeof RATE_LIMITS): Promise<boolean> {
  return !(await checkRateLimit(key, RATE_LIMITS[name]))
}

export const SLOW_DOWN = 'You are posting quickly. Wait a few minutes and try again.'

// ------------------------------------------------------------------------------------------------ joining

export async function getMyState(userId: string) {
  return (await db.query.communityMemberState.findFirst({ where: eq(communityMemberState.userId, userId) })) ?? null
}

/** Joins the community. The 18+ confirmation is required; the card consent is separate and optional. Safe to repeat. */
export async function joinCommunity(input: unknown, now = new Date()): Promise<Result<{ joined: true; alreadyJoined: boolean }>> {
  const user = await requireUserOrThrow()
  const body = (input && typeof input === 'object' ? input : {}) as { confirm18?: unknown; cardConsent?: unknown }
  if (body.confirm18 !== true) return fail('Confirm that you are 18 or older to join. The community is closed to anyone younger.', 'invalid')
  if (await tooMany(`communityAction:${user.id}`, 'communityManage')) return fail('Too many attempts. Wait a moment and try again.', 'rate-limited')
  const inserted = await db
    .insert(communityMemberState)
    .values({ userId: user.id, joinedAt: now, confirmed18At: now, consentAt: body.cardConsent === true ? now : null })
    .onConflictDoNothing()
    .returning({ userId: communityMemberState.userId })
  return { ok: true, joined: true, alreadyJoined: inserted.length === 0 }
}

/**
 * Withdrawing the card consent ends direct messages (spec section 8; launch checklist decision 6). In one transaction:
 * every accepted conversation the member is in is closed with the reason `consent_withdrawn` (read only for both
 * sides, nothing is deleted here; the retention job removes old messages), and every intro still waiting, sent or
 * received, is withdrawn. Safe to repeat: rows already closed or answered are not touched.
 */
export async function endConversationsOnWithdrawal(userId: string, now: Date): Promise<{ closed: number; withdrawn: number }> {
  return db.transaction(async (tx) => {
    const mine = or(eq(communityConnections.requesterId, userId), eq(communityConnections.recipientId, userId))
    const closed = await tx
      .update(communityConnections)
      .set({ closedAt: now, closedReason: 'consent_withdrawn' })
      .where(and(eq(communityConnections.status, 'accepted'), isNull(communityConnections.closedAt), mine))
      .returning({ id: communityConnections.id })
    const withdrawn = await tx
      .update(communityConnections)
      .set({ status: 'withdrawn', respondedAt: now })
      .where(and(eq(communityConnections.status, 'requested'), mine))
      .returning({ id: communityConnections.id })
    return { closed: closed.length, withdrawn: withdrawn.length }
  })
}

/** Shows or hides the member's card in the directory. Withdrawing hides it at once and ends their conversations. */
export async function setCardConsent(on: unknown, now = new Date()): Promise<Result<{ cardConsent: boolean }>> {
  if (typeof on !== 'boolean') return fail('Choose whether to show your card.', 'invalid')
  const m = await member('read', now)
  if (!m.ok) return m
  if (await tooMany(`communityAction:${m.userId}`, 'communityManage')) return fail('Too many attempts. Wait a moment and try again.', 'rate-limited')
  await db.update(communityMemberState).set({ consentAt: on ? now : null }).where(eq(communityMemberState.userId, m.userId))
  if (!on) await endConversationsOnWithdrawal(m.userId, now)
  return { ok: true, cardConsent: on }
}

// ------------------------------------------------------------------------------------------------ channels

export type ChannelSummary = {
  id: string
  slug: string
  name: string
  description: string
  postCount: number
  lastActivityAt: Date | null
}

export async function listChannels(): Promise<Result<{ channels: ChannelSummary[] }>> {
  const m = await member('read')
  if (!m.ok) return m
  const channels = await db
    .select({
      id: communityChannels.id,
      slug: communityChannels.slug,
      name: communityChannels.name,
      description: communityChannels.description,
      postCount: sql<number>`(select count(*)::int from ${communityPosts} p where p.channel_id = ${communityChannels.id} and p.parent_id is null and p.status = 'visible' and p.deleted_at is null)`,
      lastActivityAt: sql<Date | null>`(select max(p.created_at) from ${communityPosts} p where p.channel_id = ${communityChannels.id} and p.status = 'visible' and p.deleted_at is null)`,
    })
    .from(communityChannels)
    .where(eq(communityChannels.isArchived, false))
    .orderBy(asc(communityChannels.position), asc(communityChannels.name))
  return { ok: true, channels: channels.map((c) => ({ ...c, lastActivityAt: c.lastActivityAt ? new Date(c.lastActivityAt) : null })) }
}

// --------------------------------------------------------------------------------------------------- posts

export type ReactionSummary = Record<ReactionKind, { count: number; mine: boolean }>

export type PostView = {
  id: string
  channelSlug: string
  channelName: string
  title: string | null
  body: string
  parentId: string | null
  rootId: string | null
  createdAt: Date
  editedAt: Date | null
  pinned: boolean
  authorId: string | null
  authorName: string
  authorSchool: string | null
  newHere: boolean
  mine: boolean
  canEdit: boolean
  replyCount: number
  reactions: ReactionSummary
}

function emptyReactions(): ReactionSummary {
  return Object.fromEntries(REACTION_KINDS.map((k) => [k, { count: 0, mine: false }])) as ReactionSummary
}

const postColumns = {
  id: communityPosts.id,
  channelSlug: communityChannels.slug,
  channelName: communityChannels.name,
  title: communityPosts.title,
  body: communityPosts.body,
  parentId: communityPosts.parentId,
  rootId: communityPosts.rootId,
  createdAt: communityPosts.createdAt,
  editedAt: communityPosts.editedAt,
  pinnedAt: communityPosts.pinnedAt,
  authorId: communityPosts.authorId,
  authorName: users.name,
  authorSchool: users.school,
  authorJoinedAt: communityMemberState.joinedAt,
}

function postQuery() {
  return db
    .select(postColumns)
    .from(communityPosts)
    .innerJoin(communityChannels, eq(communityChannels.id, communityPosts.channelId))
    .leftJoin(users, eq(users.id, communityPosts.authorId))
    .leftJoin(communityMemberState, eq(communityMemberState.userId, communityPosts.authorId))
}

type PostRow = Awaited<ReturnType<typeof postQuery>>[number]

/** Adds reply counts and reaction totals to rows, in two queries however many rows there are. */
async function decorate(rows: PostRow[], viewerId: string, now: Date): Promise<PostView[]> {
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const [replyRows, reactionRows] = await Promise.all([
    db
      .select({ rootId: communityPosts.rootId, n: sql<number>`count(*)::int` })
      .from(communityPosts)
      .where(and(inArray(communityPosts.rootId, ids), visible, notBlocked(viewerId, communityPosts.authorId)))
      .groupBy(communityPosts.rootId),
    db
      .select({
        postId: communityReactions.postId,
        kind: communityReactions.kind,
        n: sql<number>`count(*)::int`,
        mine: sql<boolean>`coalesce(bool_or(${communityReactions.userId} = ${viewerId}), false)`,
      })
      .from(communityReactions)
      .where(inArray(communityReactions.postId, ids))
      .groupBy(communityReactions.postId, communityReactions.kind),
  ])
  const replies = new Map(replyRows.map((r) => [r.rootId, r.n]))
  const reactions = new Map<string, ReactionSummary>()
  for (const r of reactionRows) {
    const summary = reactions.get(r.postId) ?? emptyReactions()
    summary[r.kind] = { count: r.n, mine: r.mine }
    reactions.set(r.postId, summary)
  }
  return rows.map((r) => ({
    id: r.id,
    channelSlug: r.channelSlug,
    channelName: r.channelName,
    title: r.title,
    body: r.body,
    parentId: r.parentId,
    rootId: r.rootId,
    createdAt: r.createdAt,
    editedAt: r.editedAt,
    pinned: r.pinnedAt !== null,
    authorId: r.authorId,
    authorName: r.authorId ? (r.authorName ?? 'Member') : FORMER_MEMBER_NAME,
    authorSchool: r.authorId ? r.authorSchool : null,
    newHere: r.authorJoinedAt ? showsNewBadge(r.authorJoinedAt, now) : false,
    mine: r.authorId === viewerId,
    canEdit: r.authorId === viewerId && withinEditWindow(r.createdAt, now),
    replyCount: replies.get(r.id) ?? 0,
    reactions: reactions.get(r.id) ?? emptyReactions(),
  }))
}

/** Root posts in a channel, newest first, a page at a time. `before` is the cursor from the previous page. */
export async function listPosts(slug: string, before: string | null, now = new Date()): Promise<Result<{ channel: { slug: string; name: string; description: string; archived: boolean }; posts: PostView[]; nextCursor: string | null }>> {
  const m = await member('read', now)
  if (!m.ok) return m
  const channel = await db.query.communityChannels.findFirst({ where: eq(communityChannels.slug, slug) })
  if (!channel) return fail('That channel doesn’t exist.', 'not-found')
  const cursor = decodeCursor(before)
  if (before && !cursor) return fail('That page link is not valid. Go back to the first page.', 'invalid')

  const where = and(
    eq(communityPosts.channelId, channel.id),
    isNull(communityPosts.parentId),
    visible,
    notBlocked(m.userId, communityPosts.authorId),
    cursor ? sql`(${communityPosts.createdAt}, ${communityPosts.id}) < (${cursor.at.toISOString()}::timestamptz, ${cursor.id})` : undefined,
  )
  const rows = await postQuery()
    .where(where)
    .orderBy(desc(communityPosts.createdAt), desc(communityPosts.id))
    .limit(LIMITS.pageSize + 1)
  const page = rows.slice(0, LIMITS.pageSize)
  const last = page[page.length - 1]
  return {
    ok: true,
    channel: { slug: channel.slug, name: channel.name, description: channel.description, archived: channel.isArchived },
    posts: await decorate(page, m.userId, now),
    nextCursor: rows.length > LIMITS.pageSize && last ? encodeCursor(last.createdAt, last.id) : null,
  }
}

/** One root post and its replies (oldest first, a page at a time). A reply's id is not a thread. */
export async function getThread(postId: string, after: string | null, now = new Date()): Promise<Result<{ post: PostView; replies: PostView[]; nextCursor: string | null; channelArchived: boolean }>> {
  const m = await member('read', now)
  if (!m.ok) return m
  const [root] = await postQuery()
    .where(and(eq(communityPosts.id, postId), isNull(communityPosts.parentId), visible, notBlocked(m.userId, communityPosts.authorId)))
    .limit(1)
  if (!root) return fail(NOT_FOUND_POST, 'not-found')
  const cursor = decodeCursor(after)
  if (after && !cursor) return fail('That page link is not valid. Go back to the first page.', 'invalid')

  const rows = await postQuery()
    .where(
      and(
        eq(communityPosts.rootId, root.id),
        visible,
        notBlocked(m.userId, communityPosts.authorId),
        cursor ? sql`(${communityPosts.createdAt}, ${communityPosts.id}) > (${cursor.at.toISOString()}::timestamptz, ${cursor.id})` : undefined,
      ),
    )
    .orderBy(asc(communityPosts.createdAt), asc(communityPosts.id))
    .limit(LIMITS.replyPageSize + 1)
  const page = rows.slice(0, LIMITS.replyPageSize)
  const last = page[page.length - 1]
  const channel = await db.query.communityChannels.findFirst({ where: eq(communityChannels.slug, root.channelSlug), columns: { isArchived: true } })
  const [post] = await decorate([root], m.userId, now)
  return {
    ok: true,
    post: post!,
    replies: await decorate(page, m.userId, now),
    nextCursor: rows.length > LIMITS.replyPageSize && last ? encodeCursor(last.createdAt, last.id) : null,
    channelArchived: channel?.isArchived ?? false,
  }
}

async function lastBodies(userId: string, now: Date): Promise<string[]> {
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const rows = await db
    .select({ body: communityPosts.body })
    .from(communityPosts)
    .where(and(eq(communityPosts.authorId, userId), sql`${communityPosts.createdAt} > ${since.toISOString()}::timestamptz`))
    .orderBy(desc(communityPosts.createdAt))
    .limit(10)
  return rows.map((r) => duplicateKey(r.body))
}

/** Starts a thread in a channel. */
export async function createPost(slug: string, input: unknown, now = new Date()): Promise<Result<{ id: string }>> {
  const m = await member('write', now)
  if (!m.ok) return m
  const channel = await db.query.communityChannels.findFirst({ where: eq(communityChannels.slug, slug) })
  if (!channel) return fail('That channel doesn’t exist.', 'not-found')
  if (channel.isArchived) return fail('This channel is closed to new posts.', 'state')

  const body = (input && typeof input === 'object' ? input : {}) as { title?: unknown; body?: unknown }
  const checked = checkPostText(body, 'post', m.state.joinedAt, now)
  if (!checked.ok) return fail(checked.error, 'invalid')
  if ((await lastBodies(m.userId, now)).includes(duplicateKey(checked.body))) return fail('You already posted this. Edit your earlier post, or write something new.', 'invalid')

  if (await tooMany('communityPostAll:site', 'communityPostAll')) return fail('The community is busy. Try again in a few minutes.', 'rate-limited')
  const bucket = isNewMember(m.state.joinedAt, now) ? 'communityPostNewMember' : 'communityPost'
  if (await tooMany(`${bucket}:${m.userId}`, bucket)) return fail(SLOW_DOWN, 'rate-limited')

  const [row] = await db
    .insert(communityPosts)
    .values({ channelId: channel.id, authorId: m.userId, title: checked.title, body: checked.body, createdAt: now })
    .returning({ id: communityPosts.id })
  return { ok: true, id: row!.id }
}

/** Replies to a root post. Replies go one level deep only. */
export async function createReply(postId: string, input: unknown, now = new Date()): Promise<Result<{ id: string }>> {
  const m = await member('write', now)
  if (!m.ok) return m
  const root = await db.query.communityPosts.findFirst({ where: and(eq(communityPosts.id, postId), visible) })
  if (!root) return fail(NOT_FOUND_POST, 'not-found')
  if (root.parentId !== null) return fail('Reply to the post itself. Replies go one level deep.', 'invalid')
  if (root.authorId && (await blockedEitherWay(m.userId, root.authorId))) return fail(NOT_FOUND_POST, 'not-found')
  const channel = await db.query.communityChannels.findFirst({ where: eq(communityChannels.id, root.channelId) })
  if (channel?.isArchived) return fail('This channel is closed to new posts.', 'state')

  const body = (input && typeof input === 'object' ? input : {}) as { body?: unknown }
  const checked = checkPostText({ body: body.body }, 'reply', m.state.joinedAt, now)
  if (!checked.ok) return fail(checked.error, 'invalid')
  if ((await lastBodies(m.userId, now)).includes(duplicateKey(checked.body))) return fail('You already posted this. Write something new.', 'invalid')
  if (await tooMany(`communityReply:${m.userId}`, 'communityReply')) return fail(SLOW_DOWN, 'rate-limited')

  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(communityPosts)
      .values({ channelId: root.channelId, authorId: m.userId, body: checked.body, parentId: root.id, rootId: root.id, createdAt: now })
      .returning({ id: communityPosts.id })
    if (root.authorId && root.authorId !== m.userId) {
      const href = `/dashboard/community/p/${root.id}`
      // One unread notice per thread: a burst of replies is one line in the list, not ten.
      const pending = await tx.query.notifications.findFirst({
        where: and(eq(notifications.userId, root.authorId), eq(notifications.type, 'community_reply'), eq(notifications.href, href), isNull(notifications.readAt)),
        columns: { id: true },
      })
      if (!pending) {
        const who = await tx.query.users.findFirst({ where: eq(users.id, m.userId), columns: { name: true } })
        await writeNotification(tx, {
          userId: root.authorId,
          type: 'community_reply',
          title: 'New reply to your post',
          body: `${who?.name ?? 'A member'} replied: ${oneLine(checked.body, 100)}`,
          href,
          email: { subject: '', text: '' },
        })
      }
    }
    return row!.id
  })
  return { ok: true, id }
}

/** Loads a post the caller wrote, still visible. Anyone else's post is "not found": no hint that it exists. */
async function ownPost(userId: string, postId: string) {
  const post = await db.query.communityPosts.findFirst({ where: and(eq(communityPosts.id, postId), eq(communityPosts.authorId, userId), visible) })
  return post ?? null
}

/** Edits the caller's own post within fifteen minutes of writing it. */
export async function editPost(postId: string, input: unknown, now = new Date()): Promise<Result<{ id: string }>> {
  const m = await member('write', now)
  if (!m.ok) return m
  const post = await ownPost(m.userId, postId)
  if (!post) return fail(NOT_FOUND_POST, 'not-found')
  if (!withinEditWindow(post.createdAt, now)) return fail('Posts can be edited for 15 minutes. After that, add a reply instead.', 'state')
  const body = (input && typeof input === 'object' ? input : {}) as { title?: unknown; body?: unknown }
  const checked = checkPostText(post.parentId ? { body: body.body } : body, post.parentId ? 'reply' : 'post', m.state.joinedAt, now)
  if (!checked.ok) return fail(checked.error, 'invalid')
  if (await tooMany(`communityAction:${m.userId}`, 'communityManage')) return fail('Too many attempts. Wait a moment and try again.', 'rate-limited')
  await db
    .update(communityPosts)
    .set({ body: checked.body, title: post.parentId ? null : checked.title, editedAt: now })
    .where(and(eq(communityPosts.id, post.id), eq(communityPosts.authorId, m.userId)))
  return { ok: true, id: post.id }
}

/** Deletes the caller's own post (soft: the row stays, the words go). A report already made keeps its own copy. */
export async function deletePost(postId: string, now = new Date()): Promise<Result<{ id: string }>> {
  const m = await member('read', now)
  if (!m.ok) return m
  const post = await ownPost(m.userId, postId)
  if (!post) return fail(NOT_FOUND_POST, 'not-found')
  await db
    .update(communityPosts)
    .set({ deletedAt: now, body: '[deleted]', title: null })
    .where(and(eq(communityPosts.id, post.id), eq(communityPosts.authorId, m.userId)))
  return { ok: true, id: post.id }
}

// ------------------------------------------------------------------------------------------------ reactions

/** Adds or removes one of the caller's reactions on a post they can see, and returns the post's new totals. */
export async function setReaction(postId: string, kind: unknown, on: boolean, now = new Date()): Promise<Result<{ reactions: ReactionSummary }>> {
  const m = await member('write', now)
  if (!m.ok) return m
  const reaction = REACTION_KINDS.find((k) => k === kind)
  if (!reaction) return fail('Choose one of the four reactions.', 'invalid')
  const post = await db.query.communityPosts.findFirst({ where: and(eq(communityPosts.id, postId), visible) })
  if (!post) return fail(NOT_FOUND_POST, 'not-found')
  if (post.authorId && post.authorId !== m.userId && (await blockedEitherWay(m.userId, post.authorId))) return fail(NOT_FOUND_POST, 'not-found')
  if (await tooMany(`communityReaction:${m.userId}`, 'communityReaction')) return fail(SLOW_DOWN, 'rate-limited')

  if (on) {
    await db.insert(communityReactions).values({ postId: post.id, userId: m.userId, kind: reaction, createdAt: now }).onConflictDoNothing()
  } else {
    await db.delete(communityReactions).where(and(eq(communityReactions.postId, post.id), eq(communityReactions.userId, m.userId), eq(communityReactions.kind, reaction)))
  }
  const rows = await db
    .select({ kind: communityReactions.kind, n: sql<number>`count(*)::int`, mine: sql<boolean>`coalesce(bool_or(${communityReactions.userId} = ${m.userId}), false)` })
    .from(communityReactions)
    .where(eq(communityReactions.postId, post.id))
    .groupBy(communityReactions.kind)
  const reactions = emptyReactions()
  for (const r of rows) reactions[r.kind] = { count: r.n, mine: r.mine }
  return { ok: true, reactions }
}

// -------------------------------------------------------------------------------------------------- reports

/**
 * Reports a post or a member. The reported content is copied into the report, so staff can still judge it after
 * it has been edited or deleted. Reporting the same thing twice is one report.
 */
export async function createReport(input: unknown, now = new Date()): Promise<Result<{ duplicate: boolean }>> {
  const m = await member('read', now)
  if (!m.ok) return m
  const body = (input && typeof input === 'object' ? input : {}) as { targetType?: unknown; targetId?: unknown; reason?: unknown; note?: unknown }
  const reason = REPORT_REASONS.find((r): r is ReportReason => r === body.reason)
  if (!reason) return fail('Choose a reason for the report.', 'invalid')
  if (typeof body.targetId !== 'string' || body.targetId.length === 0 || body.targetId.length > 64) return fail('Choose what to report.', 'invalid')
  let note: string | null = null
  if (body.note !== undefined && body.note !== null && body.note !== '') {
    if (typeof body.note !== 'string') return fail('Check your note and try again.', 'invalid')
    note = normaliseText(body.note)
    if (note.length > LIMITS.noteMax) return fail(`Keep the note under ${LIMITS.noteMax} characters.`, 'invalid')
    if (note.length === 0) note = null
  }
  if (await tooMany(`communityReport:${m.userId}`, 'communityReport')) return fail('You have sent many reports today. We are reading them. Try again tomorrow.', 'rate-limited')

  let targetType: 'post' | 'user' | 'message'
  let targetUserId: string | null
  let snapshot: Record<string, unknown>
  let closeConnectionId: string | null = null

  if (body.targetType === 'post') {
    targetType = 'post'
    const [post] = await postQuery()
      .where(and(eq(communityPosts.id, body.targetId), visible, notBlocked(m.userId, communityPosts.authorId)))
      .limit(1)
    if (!post) return fail(NOT_FOUND_POST, 'not-found')
    if (post.authorId === m.userId) return fail('You can’t report your own post. Delete it instead.', 'invalid')
    targetUserId = post.authorId
    snapshot = {
      kind: 'post',
      postId: post.id,
      channel: post.channelName,
      title: post.title,
      body: post.body,
      parentId: post.parentId,
      rootId: post.rootId ?? post.id,
      authorId: post.authorId,
      authorName: post.authorName,
      postedAt: post.createdAt.toISOString(),
      editedAt: post.editedAt?.toISOString() ?? null,
    }
  } else if (body.targetType === 'user') {
    targetType = 'user'
    if (body.targetId === m.userId) return fail('You can’t report yourself.', 'invalid')
    const [person] = await db
      .select({ id: users.id, name: users.name, school: users.school, graduationYear: users.graduationYear, bio: users.bio, skills: users.skills })
      .from(users)
      .innerJoin(communityMemberState, eq(communityMemberState.userId, users.id))
      .where(and(eq(users.id, body.targetId), eq(users.isActive, true), notBlocked(m.userId, users.id)))
      .limit(1)
    if (!person) return fail('That member doesn’t exist, or you can’t see them.', 'not-found')
    targetUserId = person.id
    snapshot = { kind: 'user', userId: person.id, name: person.name, school: person.school, graduationYear: person.graduationYear, bio: person.bio, skills: person.skills }
  } else if (body.targetType === 'message') {
    targetType = 'message'
    const [msg] = await db
      .select({
        id: communityMessages.id,
        body: communityMessages.body,
        createdAt: communityMessages.createdAt,
        senderId: communityMessages.senderId,
        senderName: users.name,
        connectionId: communityMessages.connectionId,
        requesterId: communityConnections.requesterId,
        recipientId: communityConnections.recipientId,
      })
      .from(communityMessages)
      .innerJoin(communityConnections, eq(communityConnections.id, communityMessages.connectionId))
      .leftJoin(users, eq(users.id, communityMessages.senderId))
      .where(eq(communityMessages.id, body.targetId))
      .limit(1)
    if (!msg || (msg.requesterId !== m.userId && msg.recipientId !== m.userId)) return fail('That message doesn’t exist, or you can’t see it.', 'not-found')
    if (msg.senderId === m.userId) return fail('You can’t report your own message.', 'invalid')
    // The few messages before it, so a moderator can judge it in context. Both sides' words are copied: the thread may be deleted later.
    const context = await db
      .select({ senderId: communityMessages.senderId, senderName: users.name, body: communityMessages.body, createdAt: communityMessages.createdAt })
      .from(communityMessages)
      .leftJoin(users, eq(users.id, communityMessages.senderId))
      .where(and(eq(communityMessages.connectionId, msg.connectionId), sql`(${communityMessages.createdAt}, ${communityMessages.id}) < (${msg.createdAt.toISOString()}::timestamptz, ${msg.id})`))
      .orderBy(desc(communityMessages.createdAt), desc(communityMessages.id))
      .limit(5)
    targetUserId = msg.senderId
    closeConnectionId = msg.connectionId
    snapshot = {
      kind: 'message',
      messageId: msg.id,
      connectionId: msg.connectionId,
      body: msg.body,
      senderId: msg.senderId,
      senderName: msg.senderName,
      sentAt: msg.createdAt.toISOString(),
      context: context.reverse().map((c) => ({ senderId: c.senderId, senderName: c.senderName, body: c.body, sentAt: c.createdAt.toISOString() })),
    }
  } else {
    return fail('Choose what to report.', 'invalid')
  }

  const inserted = await db.transaction(async (tx) => {
    const rows = await tx
      .insert(communityReports)
      .values({ reporterId: m.userId, targetType, targetId: body.targetId as string, targetUserId, reason, note, snapshot, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: communityReports.id })
    // Reporting a message closes the thread for both sides, whether or not this was the first report of it.
    if (closeConnectionId) {
      await tx
        .update(communityConnections)
        .set({ closedAt: now, closedReason: 'reported' })
        .where(and(eq(communityConnections.id, closeConnectionId), isNull(communityConnections.closedAt)))
    }
    return rows
  })
  return { ok: true, duplicate: inserted.length === 0 }
}

// ---------------------------------------------------------------------------------------------------- blocks

/** Blocks a member, both ways. Nothing is announced to them. */
export async function blockMember(targetId: string, now = new Date()): Promise<Result<{ blocked: true }>> {
  const m = await member('read', now)
  if (!m.ok) return m
  if (targetId === m.userId) return fail('You can’t block yourself.', 'invalid')
  const target = await db.query.users.findFirst({ where: eq(users.id, targetId), columns: { id: true } })
  if (!target) return fail('That member doesn’t exist.', 'not-found')
  if (await tooMany(`communityAction:${m.userId}`, 'communityManage')) return fail('Too many attempts. Wait a moment and try again.', 'rate-limited')
  await db.transaction(async (tx) => {
    await tx.insert(communityBlocks).values({ blockerId: m.userId, blockedId: targetId, createdAt: now }).onConflictDoNothing()
    // A block ends the conversation: an accepted thread is closed (read only), a pending intro is withdrawn.
    const pair = sql`((${communityConnections.requesterId} = ${m.userId} and ${communityConnections.recipientId} = ${targetId}) or (${communityConnections.requesterId} = ${targetId} and ${communityConnections.recipientId} = ${m.userId}))`
    await tx
      .update(communityConnections)
      .set({ closedAt: now, closedReason: 'blocked' })
      .where(and(pair, eq(communityConnections.status, 'accepted'), isNull(communityConnections.closedAt)))
    await tx.update(communityConnections).set({ status: 'withdrawn', respondedAt: now }).where(and(pair, eq(communityConnections.status, 'requested')))
  })
  return { ok: true, blocked: true }
}

/** Removes the caller's own block. It cannot remove someone else's block against the caller. */
export async function unblockMember(targetId: string, now = new Date()): Promise<Result<{ blocked: false }>> {
  const m = await member('read', now)
  if (!m.ok) return m
  await db.transaction(async (tx) => {
    await tx.delete(communityBlocks).where(and(eq(communityBlocks.blockerId, m.userId), eq(communityBlocks.blockedId, targetId)))
    // A block closed an accepted thread; lifting it must not leave the pair stuck (BE-04). The thread reopens when no
    // block remains in either direction. A thread closed because of a report stays closed: that is staff's call.
    const stillBlocked = await tx.query.communityBlocks.findFirst({
      where: or(
        and(eq(communityBlocks.blockerId, targetId), eq(communityBlocks.blockedId, m.userId)),
        and(eq(communityBlocks.blockerId, m.userId), eq(communityBlocks.blockedId, targetId)),
      ),
      columns: { blockerId: true },
    })
    if (stillBlocked) return
    const pair = sql`((${communityConnections.requesterId} = ${m.userId} and ${communityConnections.recipientId} = ${targetId}) or (${communityConnections.requesterId} = ${targetId} and ${communityConnections.recipientId} = ${m.userId}))`
    await tx
      .update(communityConnections)
      .set({ closedAt: null, closedReason: null })
      .where(and(pair, eq(communityConnections.status, 'accepted'), eq(communityConnections.closedReason, 'blocked')))
  })
  return { ok: true, blocked: false }
}

export async function listBlocked(): Promise<Result<{ blocked: { id: string; name: string }[] }>> {
  const m = await member('read')
  if (!m.ok) return m
  const rows = await db
    .select({ id: users.id, name: users.name })
    .from(communityBlocks)
    .innerJoin(users, eq(users.id, communityBlocks.blockedId))
    .where(eq(communityBlocks.blockerId, m.userId))
    .orderBy(asc(users.name))
  return { ok: true, blocked: rows.map((r) => ({ id: r.id, name: r.name ?? 'Member' })) }
}

// ------------------------------------------------------------------------------------------------------ home

export type Home = {
  /** The staff-pinned prompt if there is one, otherwise the newest introduction, otherwise nothing. */
  lead: { kind: 'prompt' | 'intro'; post: PostView } | null
  channels: ChannelSummary[]
  /** Threads with no reply yet, oldest first, so the longest-waiting question is seen first. */
  needsAnswer: PostView[]
  recent: PostView[]
}

export async function getHome(now = new Date()): Promise<Result<Home>> {
  const m = await member('read', now)
  if (!m.ok) return m
  const channels = await listChannels()
  if (!channels.ok) return channels
  const base = and(isNull(communityPosts.parentId), visible, notBlocked(m.userId, communityPosts.authorId))

  const [pinned] = await postQuery().where(and(base, sql`${communityPosts.pinnedAt} is not null`)).orderBy(desc(communityPosts.pinnedAt)).limit(1)
  let lead: Home['lead'] = null
  if (pinned) {
    lead = { kind: 'prompt', post: (await decorate([pinned], m.userId, now))[0]! }
  } else {
    const [intro] = await postQuery().where(and(base, eq(communityChannels.slug, 'introductions'))).orderBy(desc(communityPosts.createdAt), desc(communityPosts.id)).limit(1)
    if (intro) lead = { kind: 'intro', post: (await decorate([intro], m.userId, now))[0]! }
  }

  const recentRows = await postQuery()
    .where(and(base, lead ? ne(communityPosts.id, lead.post.id) : undefined))
    .orderBy(desc(communityPosts.createdAt), desc(communityPosts.id))
    .limit(6)
  const unansweredRows = await postQuery()
    .where(and(base, eq(communityChannels.slug, 'ask-the-community'), sql`not exists (select 1 from ${communityPosts} r where r.root_id = ${communityPosts.id} and r.status = 'visible' and r.deleted_at is null)`))
    .orderBy(asc(communityPosts.createdAt))
    .limit(3)
  return { ok: true, lead, channels: channels.channels, recent: await decorate(recentRows, m.userId, now), needsAnswer: await decorate(unansweredRows, m.userId, now) }
}
