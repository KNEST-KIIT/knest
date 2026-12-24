import { and, asc, count, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { communityConnections, communityMemberState, communityMessages, notifications, users } from '@/db/schema'
import { requireUserOrThrow } from '@/server/auth/guards'
import { writeNotification } from '@/server/notifications/send'
import {
  checkIntroNote,
  checkMessageText,
  INTRO_ACTIONS,
  introTransition,
  MESSAGE_LIMITS,
  type IntroAction,
  type IntroStatus,
} from '@/lib/community/cofounder'
import { decodeCursor, encodeCursor, oneLine } from '@/lib/community/rules'
import { ELIGIBLE } from './directory'
import { blockedEitherWay, fail, member, notBlocked, tooMany, type Result } from './service'

/**
 * Intros and messages. An intro is one short note from a member to another; the recipient accepts or declines. Only
 * an ACCEPTED pair can message, and either member blocking the other or reporting a message closes the thread. Every
 * function takes the caller from the session and checks that they are one of the two people on the row: a
 * connection or message id in a URL is a claim, not permission.
 */

const noEmail = { subject: '', text: '' }
const NOT_FOUND_INTRO = 'That intro doesn’t exist, or you can’t see it.'
const NOT_FOUND_THREAD = 'That conversation doesn’t exist, or you can’t see it.'
const CLOSED = 'This conversation is closed. Neither of you can send more messages.'
const TOO_MANY = 'Too many attempts. Wait a moment and try again.'

export type PersonRef = { id: string; name: string; school: string | null }

const otherId = (c: { requesterId: string; recipientId: string }, me: string) => (c.requesterId === me ? c.recipientId : c.requesterId)

async function personRef(id: string): Promise<PersonRef> {
  const u = await db.query.users.findFirst({ where: eq(users.id, id), columns: { id: true, name: true, school: true } })
  return { id, name: u?.name ?? 'Member', school: u?.school ?? null }
}

/** The one connection between two members, whoever asked first. */
async function pairConnection(a: string, b: string) {
  const [row] = await db
    .select()
    .from(communityConnections)
    .where(or(and(eq(communityConnections.requesterId, a), eq(communityConnections.recipientId, b)), and(eq(communityConnections.requesterId, b), eq(communityConnections.recipientId, a))))
    .limit(1)
  return row ?? null
}

// ------------------------------------------------------------------------------------------------------ intros

export async function sendIntro(input: unknown, now = new Date()): Promise<Result<{ id: string }>> {
  const m = await member('write', now)
  if (!m.ok) return m
  const body = (input && typeof input === 'object' ? input : {}) as { recipientId?: unknown; note?: unknown }
  if (typeof body.recipientId !== 'string' || body.recipientId.length === 0 || body.recipientId.length > 64) return fail('Choose who to introduce yourself to.', 'invalid')
  if (body.recipientId === m.userId) return fail('You can’t send an intro to yourself.', 'invalid')
  const note = checkIntroNote(body.note)
  if (!note.ok) return fail(note.error, 'invalid')
  const recipientId = body.recipientId

  const [target] = await db
    .select({ id: users.id })
    .from(communityMemberState)
    .innerJoin(users, eq(users.id, communityMemberState.userId))
    .where(and(eq(users.id, recipientId), ...ELIGIBLE(m.userId, now)))
    .limit(1)
  if (!target) return fail('That member isn’t taking intros, or you can’t see them.', 'not-found')

  const existing = await pairConnection(m.userId, recipientId)
  if (existing) {
    if (existing.status === 'requested') return fail(existing.requesterId === m.userId ? 'You already sent this member an intro. Wait for their reply.' : 'This member already sent you an intro. Answer it in your intros.', 'state')
    if (existing.status === 'accepted') return fail('You are already connected. Send a message instead.', 'state')
    if (existing.status === 'declined') return fail('That intro was declined, so you can’t send another.', 'state')
  }
  if (await tooMany(`communityIntro:${m.userId}`, 'communityIntro')) return fail('You have sent several intros today. Wait for replies, then try again tomorrow.', 'rate-limited')

  const id = await db.transaction(async (tx): Promise<string | null> => {
    let connectionId: string
    if (existing) {
      // A withdrawn intro can be asked again, by either person; the row is reused so a pair stays one row.
      const [row] = await tx
        .update(communityConnections)
        .set({ requesterId: m.userId, recipientId, status: 'requested', note: note.text, createdAt: now, respondedAt: null })
        .where(and(eq(communityConnections.id, existing.id), eq(communityConnections.status, 'withdrawn')))
        .returning({ id: communityConnections.id })
      if (!row) return null
      connectionId = row.id
    } else {
      const [row] = await tx
        .insert(communityConnections)
        .values({ requesterId: m.userId, recipientId, note: note.text, createdAt: now })
        .onConflictDoNothing()
        .returning({ id: communityConnections.id })
      if (!row) return null
      connectionId = row.id
    }
    const who = await tx.query.users.findFirst({ where: eq(users.id, m.userId), columns: { name: true } })
    await writeNotification(tx, {
      userId: recipientId,
      type: 'community_intro',
      title: 'New intro from a member',
      body: `${who?.name ?? 'A member'} would like to connect: ${oneLine(note.text, 100)}`,
      href: '/dashboard/community/intros',
      email: noEmail,
    })
    return connectionId
  })
  if (!id) return fail('There is already an intro between you two. Check your intros.', 'state')
  return { ok: true, id }
}

/** Accept or decline an intro you received, or withdraw one you sent. */
export async function answerIntro(connectionId: string, actionInput: unknown, now = new Date()): Promise<Result<{ status: IntroStatus }>> {
  const m = await member('read', now)
  if (!m.ok) return m
  const action = INTRO_ACTIONS.find((a): a is IntroAction => a === actionInput)
  if (!action) return fail('Choose accept, decline or withdraw.', 'invalid')
  const conn = await db.query.communityConnections.findFirst({ where: eq(communityConnections.id, connectionId) })
  if (!conn || (conn.requesterId !== m.userId && conn.recipientId !== m.userId)) return fail(NOT_FOUND_INTRO, 'not-found')
  if (await blockedEitherWay(conn.requesterId, conn.recipientId)) return fail(NOT_FOUND_INTRO, 'not-found')
  const role = conn.requesterId === m.userId ? 'requester' : 'recipient'
  const step = introTransition(conn.status, action, role)
  if (!step.ok) return fail(step.error, 'state')
  if (await tooMany(`communityAction:${m.userId}`, 'communityManage')) return fail(TOO_MANY, 'rate-limited')

  return db.transaction(async (tx): Promise<Result<{ status: IntroStatus }>> => {
    const [row] = await tx
      .update(communityConnections)
      .set({ status: step.next, respondedAt: now })
      .where(and(eq(communityConnections.id, conn.id), eq(communityConnections.status, 'requested')))
      .returning({ id: communityConnections.id })
    if (!row) return fail('That intro has already been answered.', 'state')
    if (step.next === 'accepted') {
      const who = await tx.query.users.findFirst({ where: eq(users.id, m.userId), columns: { name: true } })
      await writeNotification(tx, {
        userId: conn.requesterId,
        type: 'community_intro_accepted',
        title: 'Your intro was accepted',
        body: `${who?.name ?? 'A member'} accepted your intro. You can message each other now.`,
        href: `/dashboard/community/messages/${conn.id}`,
        email: noEmail,
      })
    }
    return { ok: true, status: step.next }
  })
}

export type IntroView = { id: string; status: IntroStatus; note: string; createdAt: Date; other: PersonRef & { building: string } }

/** The caller's intro inbox (waiting for an answer) and the intros they sent that are still open or were declined. */
export async function listIntros(): Promise<Result<{ incoming: IntroView[]; sent: IntroView[] }>> {
  const m = await member('read')
  if (!m.ok) return m
  const build = async (side: 'incoming' | 'sent'): Promise<IntroView[]> => {
    const mine = side === 'incoming' ? communityConnections.recipientId : communityConnections.requesterId
    const theirs = side === 'incoming' ? communityConnections.requesterId : communityConnections.recipientId
    const rows = await db
      .select({
        id: communityConnections.id,
        status: communityConnections.status,
        note: communityConnections.note,
        createdAt: communityConnections.createdAt,
        otherId: users.id,
        otherName: users.name,
        otherSchool: users.school,
        building: communityMemberState.building,
        bio: users.bio,
      })
      .from(communityConnections)
      .innerJoin(users, eq(users.id, theirs))
      .leftJoin(communityMemberState, eq(communityMemberState.userId, users.id))
      .where(and(eq(mine, m.userId), side === 'incoming' ? eq(communityConnections.status, 'requested') : sql`${communityConnections.status} in ('requested', 'declined')`, notBlocked(m.userId, users.id)))
      .orderBy(desc(communityConnections.createdAt))
      .limit(50)
    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      note: r.note,
      createdAt: r.createdAt,
      other: { id: r.otherId, name: r.otherName ?? 'Member', school: r.otherSchool, building: r.building || oneLine(r.bio) },
    }))
  }
  const [incoming, sent] = await Promise.all([build('incoming'), build('sent')])
  return { ok: true, incoming, sent }
}

// -------------------------------------------------------------------------------------------------- messages

export type ConversationView = {
  id: string
  other: PersonRef
  lastMessage: { preview: string; mine: boolean; at: Date } | null
  unread: number
  closed: boolean
  activityAt: Date
}

const myReadColumn = (me: string) => sql`case when ${communityConnections.requesterId} = ${me} then ${communityConnections.requesterReadAt} else ${communityConnections.recipientReadAt} end`

/** Accepted pairs the caller is in, most recent activity first, with unread counts. A pair that blocked each other is not listed. */
export async function listConversations(): Promise<Result<{ conversations: ConversationView[]; unreadTotal: number }>> {
  const m = await member('read')
  if (!m.ok) return m
  const other = sql`case when ${communityConnections.requesterId} = ${m.userId} then ${communityConnections.recipientId} else ${communityConnections.requesterId} end`
  const rows = await db
    .select({
      id: communityConnections.id,
      otherId: users.id,
      otherName: users.name,
      otherSchool: users.school,
      closedAt: communityConnections.closedAt,
      respondedAt: communityConnections.respondedAt,
      lastMessageAt: communityConnections.lastMessageAt,
    })
    .from(communityConnections)
    .innerJoin(users, eq(users.id, other))
    .where(and(eq(communityConnections.status, 'accepted'), or(eq(communityConnections.requesterId, m.userId), eq(communityConnections.recipientId, m.userId)), notBlocked(m.userId, users.id)))
    .orderBy(desc(sql`coalesce(${communityConnections.lastMessageAt}, ${communityConnections.respondedAt})`))
    .limit(100)

  if (rows.length === 0) return { ok: true, conversations: [], unreadTotal: 0 }

  const connIds = rows.map((r) => r.id)
  const [unreadRows, latestResult] = await Promise.all([
    db
      .select({ connectionId: communityMessages.connectionId, unread: count() })
      .from(communityMessages)
      .innerJoin(communityConnections, eq(communityConnections.id, communityMessages.connectionId))
      .where(
        and(
          inArray(communityMessages.connectionId, connIds),
          sql`${communityMessages.senderId} is distinct from ${m.userId}`,
          sql`(${myReadColumn(m.userId)} is null or ${communityMessages.createdAt} > ${myReadColumn(m.userId)})`,
        ),
      )
      .groupBy(communityMessages.connectionId),
    db.execute<{ connection_id: string; body: string; sender_id: string | null }>(sql`
      select distinct on (connection_id) connection_id, body, sender_id
      from app.community_messages
      where connection_id in (${sql.join(connIds.map((id) => sql`${id}`), sql`, `)})
      order by connection_id, created_at desc, id desc
    `),
  ])

  const unreadByConn = new Map(unreadRows.map((u) => [u.connectionId, u.unread]))
  const latestByConn = new Map(latestResult.rows.map((l) => [l.connection_id, { body: l.body, senderId: l.sender_id }]))

  const conversations = rows.map((r) => {
    const at = r.lastMessageAt ?? r.respondedAt ?? new Date(0)
    const latest = latestByConn.get(r.id)
    return {
      id: r.id,
      other: { id: r.otherId, name: r.otherName ?? 'Member', school: r.otherSchool },
      lastMessage: latest && r.lastMessageAt ? { preview: oneLine(latest.body, 90), mine: latest.senderId === m.userId, at: new Date(r.lastMessageAt) } : null,
      unread: unreadByConn.get(r.id) ?? 0,
      closed: r.closedAt !== null,
      activityAt: new Date(at),
    }
  })
  return { ok: true, conversations, unreadTotal: conversations.reduce((n, c) => n + c.unread, 0) }
}

export type MessageView = { id: string; mine: boolean; senderName: string; body: string; createdAt: Date }
export type ThreadView = { id: string; other: PersonRef; closed: boolean; introNote: string; introFromMe: boolean }

/** An accepted connection the caller is part of, not blocked; otherwise "not found" with no hint it exists. */
async function myAcceptedConnection(userId: string, id: string) {
  const conn = await db.query.communityConnections.findFirst({ where: eq(communityConnections.id, id) })
  if (!conn || conn.status !== 'accepted' || (conn.requesterId !== userId && conn.recipientId !== userId)) return null
  if (await blockedEitherWay(conn.requesterId, conn.recipientId)) return null
  return conn
}

/**
 * A thread, oldest message first. With no cursor: the latest page. With `after` (the cursor from the previous call):
 * only newer messages, which is what polling asks for. Opening a thread marks the other side's messages as read.
 */
export async function getThread(connectionId: string, after: string | null, now = new Date()): Promise<Result<{ thread: ThreadView; messages: MessageView[]; cursor: string | null }>> {
  const m = await member('read', now)
  if (!m.ok) return m
  const conn = await myAcceptedConnection(m.userId, connectionId)
  if (!conn) return fail(NOT_FOUND_THREAD, 'not-found')
  const cursor = decodeCursor(after)
  if (after && !cursor) return fail('That page link is not valid. Reload the conversation.', 'invalid')

  const base = db
    .select({ id: communityMessages.id, senderId: communityMessages.senderId, senderName: users.name, body: communityMessages.body, createdAt: communityMessages.createdAt })
    .from(communityMessages)
    .leftJoin(users, eq(users.id, communityMessages.senderId))
  const rows = cursor
    ? await base
        .where(and(eq(communityMessages.connectionId, conn.id), sql`(${communityMessages.createdAt}, ${communityMessages.id}) > (${cursor.at.toISOString()}::timestamptz, ${cursor.id})`))
        .orderBy(asc(communityMessages.createdAt), asc(communityMessages.id))
        .limit(MESSAGE_LIMITS.pageSize)
    : (await base.where(eq(communityMessages.connectionId, conn.id)).orderBy(desc(communityMessages.createdAt), desc(communityMessages.id)).limit(MESSAGE_LIMITS.pageSize)).reverse()

  // Mark read only when something is waiting, so a poll that finds nothing writes nothing.
  const mine = conn.requesterId === m.userId ? communityConnections.requesterReadAt : communityConnections.recipientReadAt
  if (rows.some((r) => r.senderId !== m.userId) || !cursor) {
    await db
      .update(communityConnections)
      .set(conn.requesterId === m.userId ? { requesterReadAt: now } : { recipientReadAt: now })
      .where(and(eq(communityConnections.id, conn.id), or(isNull(mine), sql`${mine} < ${now.toISOString()}::timestamptz`)))
  }

  const last = rows[rows.length - 1]
  return {
    ok: true,
    thread: { id: conn.id, other: await personRef(otherId(conn, m.userId)), closed: conn.closedAt !== null, introNote: conn.note, introFromMe: conn.requesterId === m.userId },
    messages: rows.map((r) => ({ id: r.id, mine: r.senderId === m.userId, senderName: r.senderId ? (r.senderName ?? 'Member') : 'Former member', body: r.body, createdAt: r.createdAt })),
    cursor: last ? encodeCursor(last.createdAt, last.id) : after,
  }
}

export async function sendMessage(connectionId: string, input: unknown, now = new Date()): Promise<Result<{ message: MessageView }>> {
  const m = await member('write', now)
  if (!m.ok) return m
  const conn = await myAcceptedConnection(m.userId, connectionId)
  if (!conn) return fail(NOT_FOUND_THREAD, 'not-found')
  if (conn.closedAt) return fail(CLOSED, 'state')
  const body = (input && typeof input === 'object' ? input : {}) as { body?: unknown }
  const text = checkMessageText(body.body, m.state.joinedAt, now)
  if (!text.ok) return fail(text.error, 'invalid')
  if (await tooMany(`communityMessage:${m.userId}`, 'communityMessage')) return fail('You are sending messages quickly. Wait a few minutes and try again.', 'rate-limited')

  const recipient = otherId(conn, m.userId)
  const href = `/dashboard/community/messages/${conn.id}`
  const row = await db.transaction(async (tx) => {
    // Re-check inside the transaction: a block or report that landed a moment ago must win over this send.
    const [live] = await tx.select({ closedAt: communityConnections.closedAt }).from(communityConnections).where(eq(communityConnections.id, conn.id)).for('update')
    if (!live || live.closedAt) return null
    const [inserted] = await tx.insert(communityMessages).values({ connectionId: conn.id, senderId: m.userId, body: text.text, createdAt: now }).returning({ id: communityMessages.id, createdAt: communityMessages.createdAt })
    await tx
      .update(communityConnections)
      .set({ lastMessageAt: now, ...(conn.requesterId === m.userId ? { requesterReadAt: now } : { recipientReadAt: now }) })
      .where(eq(communityConnections.id, conn.id))
    // One unread notice per conversation: the first message tells them, a burst is not ten lines in the bell.
    const pending = await tx.query.notifications.findFirst({
      where: and(eq(notifications.userId, recipient), eq(notifications.type, 'community_message'), eq(notifications.href, href), isNull(notifications.readAt)),
      columns: { id: true },
    })
    if (!pending) {
      const who = await tx.query.users.findFirst({ where: eq(users.id, m.userId), columns: { name: true } })
      await writeNotification(tx, {
        userId: recipient,
        type: 'community_message',
        title: 'New message',
        body: `${who?.name ?? 'A member'} sent you a message.`,
        href,
        email: noEmail,
      })
    }
    return inserted!
  })
  if (!row) return fail(CLOSED, 'state')
  const me = await db.query.users.findFirst({ where: eq(users.id, m.userId), columns: { name: true } })
  return { ok: true, message: { id: row.id, mine: true, senderName: me?.name ?? 'Member', body: text.text, createdAt: row.createdAt } }
}

// ---------------------------------------------------------------------------------------------------- badges

export type Badges = { newIntros: number; unreadMessages: number }

/**
 * What needs the member's attention, for the dashboard card and the room navigation. The caller passes their own
 * session user id. Null when they have not joined. Blocked pairs are not counted.
 */
export async function getCommunityBadges(userId: string): Promise<Badges | null> {
  const state = await db.query.communityMemberState.findFirst({ where: eq(communityMemberState.userId, userId), columns: { userId: true } })
  if (!state) return null
  const me = userId
  const [intro] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(communityConnections)
    .where(and(eq(communityConnections.recipientId, me), eq(communityConnections.status, 'requested'), notBlocked(me, communityConnections.requesterId)))
  const [unread] = await db
    .select({ n: count() })
    .from(communityMessages)
    .innerJoin(communityConnections, eq(communityConnections.id, communityMessages.connectionId))
    .where(
      and(
        eq(communityConnections.status, 'accepted'),
        or(eq(communityConnections.requesterId, me), eq(communityConnections.recipientId, me)),
        isNull(communityConnections.closedAt),
        sql`${communityMessages.senderId} is distinct from ${me}`,
        sql`(${myReadColumn(me)} is null or ${communityMessages.createdAt} > ${myReadColumn(me)})`,
      ),
    )
  return { newIntros: intro?.n ?? 0, unreadMessages: unread?.n ?? 0 }
}

/** The signed-in member's badges, for pages. */
export async function myBadges(): Promise<Badges | null> {
  const user = await requireUserOrThrow()
  return getCommunityBadges(user.id)
}
