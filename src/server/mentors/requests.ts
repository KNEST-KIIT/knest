import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { enquiries, mentorRequests, users } from '@/db/schema'
import { requireUserOrThrow } from '@/server/auth/guards'
import { getMentorBySlug } from '@/server/content/mentors'
import { sendEmail } from '@/server/email/send'
import { sendNotificationEmail, writeNotification } from '@/server/notifications/send'
import { mentorRequestAnsweredTemplate, mentorRequestReceivedTemplate, staffMentorAlertTemplate } from '@/server/notifications/templates'
import { checkRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'
import {
  checkRequestMessage,
  checkResponseNote,
  expiryFor,
  MENTOR_REQUEST_ACTIONS,
  MENTOR_REQUEST_LIMITS,
  requestTransition,
  type MentorRequestAction,
  type MentorRequestStatus,
} from '@/lib/mentors/requests'
import { EXPERTISE_OPTIONS } from '@/payload/fields/taxonomy'
import { getMentorStanding } from './standing'
import { describeError } from '@/server/email/describe-error'

/**
 * Mentor introduction requests (PM-04). A member asks one vetted mentor for an introduction; the mentor accepts or
 * declines; KNEST staff see every request and every acceptance in the enquiries inbox, so nobody has to ask the
 * mentor whether anything happened. The caller is always the session user: a request id in a URL is a claim.
 */

export type Code = 'forbidden' | 'invalid' | 'not-found' | 'state' | 'rate-limited'
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; code: Code }
const fail = (error: string, code: Code): { ok: false; error: string; code: Code } => ({ ok: false, error, code })

const NOT_FOUND_MENTOR = 'That mentor can’t take requests right now. Ask the KNEST team and we will introduce you.'
const NOT_FOUND_REQUEST = 'That request doesn’t exist, or you can’t see it.'
const noEmail = { subject: '', text: '' }

const needLabel = (value: string) => EXPERTISE_OPTIONS.find((o) => o.value === value)?.label ?? value
const KNOWN_NEEDS = new Set<string>(EXPERTISE_OPTIONS.map((o) => o.value))

export type MentorTarget = { userId: string | null | undefined; slug: string; name: string; availability?: string | null }

/** The enquiries inbox is the team's single list of people waiting on us; a request or acceptance lands there. */
async function tellStaff(tx: Pick<typeof db, 'insert'>, input: { name: string; email: string; userId: string; message: string }) {
  const [row] = await tx.insert(enquiries).values({ name: input.name, email: input.email, topic: 'mentor', message: input.message, userId: input.userId }).returning({ id: enquiries.id })
  return row?.id ?? null
}

/** Lapses every open request past its window and tells the requester. Safe to call often and from a scheduled job. */
export async function expireStaleRequests(now = new Date()): Promise<number> {
  const rows = await db
    .update(mentorRequests)
    .set({ status: 'expired', respondedAt: now })
    .where(and(eq(mentorRequests.status, 'requested'), lte(mentorRequests.expiresAt, now)))
    .returning({ id: mentorRequests.id, requesterId: mentorRequests.requesterId, mentorSlug: mentorRequests.mentorSlug })
  for (const row of rows) {
    await writeNotification(db, {
      userId: row.requesterId,
      type: 'mentor_request_decided',
      title: 'Your mentor request had no answer',
      body: 'The mentor did not answer within 14 days. You can ask another mentor, or ask the KNEST team to introduce you.',
      href: '/dashboard/mentor-requests',
      email: noEmail,
    })
  }
  return rows.length
}

/** Core of a request, given an already-resolved mentor. The CMS lookup lives in `createMentorRequest`. */
export async function requestMentorIntroduction(requesterId: string, mentor: MentorTarget, input: unknown, now = new Date()): Promise<Result<{ id: string }>> {
  const body = (input && typeof input === 'object' ? input : {}) as { need?: unknown; message?: unknown }
  const message = checkRequestMessage(body.message)
  if (!message.ok) return fail(message.error, 'invalid')
  const need = typeof body.need === 'string' && KNOWN_NEEDS.has(body.need) ? body.need : ''

  if (!mentor.userId || mentor.availability === 'unavailable') return fail(NOT_FOUND_MENTOR, 'not-found')
  if (mentor.userId === requesterId) return fail('You can’t ask yourself for an introduction.', 'invalid')

  const [mentorUser, requester] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, mentor.userId), columns: { id: true, isActive: true } }),
    db.query.users.findFirst({ where: eq(users.id, requesterId), columns: { id: true, name: true, email: true, isActive: true } }),
  ])
  if (!mentorUser?.isActive || !requester?.isActive) return fail(NOT_FOUND_MENTOR, 'not-found')
  if (!(await getMentorStanding(mentorUser.id)).vetted) return fail(NOT_FOUND_MENTOR, 'not-found')

  await expireStaleRequests(now)
  const [mine] = await db.select({ n: sql<number>`count(*)::int` }).from(mentorRequests).where(and(eq(mentorRequests.requesterId, requesterId), eq(mentorRequests.status, 'requested')))
  if ((mine?.n ?? 0) >= MENTOR_REQUEST_LIMITS.maxOpenPerMember) return fail(`You already have ${MENTOR_REQUEST_LIMITS.maxOpenPerMember} requests waiting for an answer. Wait for a reply or withdraw one first.`, 'state')
  const [theirs] = await db.select({ n: sql<number>`count(*)::int` }).from(mentorRequests).where(and(eq(mentorRequests.mentorUserId, mentorUser.id), eq(mentorRequests.status, 'requested')))
  if ((theirs?.n ?? 0) >= MENTOR_REQUEST_LIMITS.maxOpenPerMentor) return fail('This mentor has several requests waiting. Try another mentor, or ask the KNEST team and we will find a fit.', 'state')
  if (!(await checkRateLimit(`mentorRequest:${requesterId}`, RATE_LIMITS.mentorRequest))) return fail('You have sent several requests today. Wait for replies, then try again tomorrow.', 'rate-limited')

  const created = await db.transaction(async (tx): Promise<string | null> => {
    const [row] = await tx
      .insert(mentorRequests)
      .values({ requesterId, mentorUserId: mentorUser.id, mentorSlug: mentor.slug, need, message: message.text, createdAt: now, expiresAt: expiryFor(now) })
      .onConflictDoNothing()
      .returning({ id: mentorRequests.id })
    if (!row) return null
    await writeNotification(tx, {
      userId: mentorUser.id,
      type: 'mentor_request_received',
      title: 'A member asked you for an introduction',
      body: `${requester.name ?? 'A member'} would like your help${need ? ` with ${needLabel(need).toLowerCase()}` : ''}. Answer within ${MENTOR_REQUEST_LIMITS.expiryDays} days.`,
      href: '/dashboard/mentor-requests',
      email: noEmail,
    })
    await tellStaff(tx, {
      name: requester.name ?? 'KNEST member',
      email: requester.email,
      userId: requesterId,
      message: `Mentor request (reference ${row.id}). ${requester.name ?? 'A member'} asked ${mentor.name} (${mentor.slug}) for an introduction${need ? ` about ${needLabel(need)}` : ''}. Waiting for the mentor; nothing for you to do unless it lapses.\n\n${message.text}`,
    })
    return row.id
  })
  if (!created) return fail('You already have a request waiting with this mentor.', 'state')

  await sendNotificationEmail(
    mentorUser.id,
    mentorRequestReceivedTemplate({ member: requester.name ?? 'A KNEST member', need: need ? needLabel(need) : null, message: message.text, expiryDays: MENTOR_REQUEST_LIMITS.expiryDays }),
  )
  const notifyTo = process.env.ENQUIRY_NOTIFY_EMAIL
  if (notifyTo) {
    const alert = staffMentorAlertTemplate({ member: requester.name ?? 'A member', memberEmail: requester.email, mentor: mentor.name, reference: created, accepted: false })
    await sendEmail({ to: notifyTo, ...alert }).catch((error) => console.error('Failed to send mentor request notification:', describeError(error)))
  }
  return { ok: true, id: created }
}

/** A signed-in member asks the mentor behind a public profile. */
export async function createMentorRequest(slug: unknown, input: unknown, now = new Date()): Promise<Result<{ id: string }>> {
  const user = await requireUserOrThrow()
  if (typeof slug !== 'string' || slug.length === 0 || slug.length > 120) return fail(NOT_FOUND_MENTOR, 'not-found')
  const mentor = await getMentorBySlug(slug)
  if (!mentor) return fail(NOT_FOUND_MENTOR, 'not-found')
  return requestMentorIntroduction(user.id, { userId: mentor.userId, slug: mentor.slug, name: mentor.name, availability: mentor.availability }, input, now)
}

/** The mentor accepts or declines; the requester withdraws. Either side may only act on their own row. */
export async function answerMentorRequest(requestId: string, actionInput: unknown, noteInput?: unknown, now = new Date()): Promise<Result<{ status: MentorRequestStatus }>> {
  const user = await requireUserOrThrow()
  const action = MENTOR_REQUEST_ACTIONS.find((a): a is MentorRequestAction => a === actionInput)
  if (!action) return fail('Choose accept, decline or withdraw.', 'invalid')
  const note = checkResponseNote(noteInput)
  if (!note.ok) return fail(note.error, 'invalid')
  if (typeof requestId !== 'string' || requestId.length === 0 || requestId.length > 64) return fail(NOT_FOUND_REQUEST, 'not-found')

  const request = await db.query.mentorRequests.findFirst({ where: eq(mentorRequests.id, requestId) })
  if (!request || (request.requesterId !== user.id && request.mentorUserId !== user.id)) return fail(NOT_FOUND_REQUEST, 'not-found')
  const role = request.mentorUserId === user.id ? 'mentor' : 'requester'
  if (request.status === 'requested' && request.expiresAt.getTime() <= now.getTime()) {
    await expireStaleRequests(now)
    return fail('That request has expired. Ask again, or ask the KNEST team to introduce you.', 'state')
  }
  const step = requestTransition(request.status, action, role)
  if (!step.ok) return fail(step.error, 'state')
  if (!(await checkRateLimit(`memberAction:${user.id}`, RATE_LIMITS.memberAction))) return fail('Too many attempts. Wait a moment and try again.', 'rate-limited')

  const [mentorRow, requesterRow] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, request.mentorUserId), columns: { name: true } }),
    db.query.users.findFirst({ where: eq(users.id, request.requesterId), columns: { name: true, email: true } }),
  ])
  const done = await db.transaction(async (tx): Promise<boolean> => {
    const [row] = await tx
      .update(mentorRequests)
      .set({ status: step.next, respondedAt: now, response: role === 'mentor' ? note.text : null })
      .where(and(eq(mentorRequests.id, request.id), eq(mentorRequests.status, 'requested')))
      .returning({ id: mentorRequests.id })
    if (!row) return false
    const mentorName = mentorRow?.name ?? 'The mentor'
    if (role === 'mentor') {
      await writeNotification(tx, {
        userId: request.requesterId,
        type: 'mentor_request_decided',
        title: step.next === 'accepted' ? `${mentorName} accepted your request` : `${mentorName} can’t take your request`,
        body:
          step.next === 'accepted'
            ? `The KNEST team will email you both to arrange the introduction.${note.text ? ` Their note: ${note.text}` : ''}`
            : `You can ask another mentor, or ask the KNEST team to introduce you.${note.text ? ` Their note: ${note.text}` : ''}`,
        href: '/dashboard/mentor-requests',
        email: noEmail,
      })
      if (step.next === 'accepted') {
        await tellStaff(tx, {
          name: requesterRow?.name ?? 'KNEST member',
          email: requesterRow?.email ?? 'unknown@invalid',
          userId: request.requesterId,
          message: `Mentor request accepted (reference ${request.id}). ${mentorName} said yes to ${requesterRow?.name ?? 'a member'}. Please email both of them to arrange the introduction.`,
        })
      }
    }
    return true
  })
  if (!done) return fail('That request has already been answered.', 'state')
  if (role === 'mentor') {
    const mentorName = mentorRow?.name ?? 'Your mentor'
    await sendNotificationEmail(request.requesterId, mentorRequestAnsweredTemplate({ mentor: mentorName, accepted: step.next === 'accepted', note: note.text || null }))
    // An accepted request is the moment the team has work to do: the introduction. Say so by email, not only in the inbox.
    const notifyTo = process.env.ENQUIRY_NOTIFY_EMAIL
    if (notifyTo && step.next === 'accepted') {
      const alert = staffMentorAlertTemplate({ member: requesterRow?.name ?? 'A member', memberEmail: requesterRow?.email ?? 'unknown', mentor: mentorName, reference: request.id, accepted: true })
      await sendEmail({ to: notifyTo, ...alert }).catch((error) => console.error('Failed to send mentor acceptance notification:', describeError(error)))
    }
  }
  return { ok: true, status: step.next }
}

export type RequestRow = {
  id: string
  status: MentorRequestStatus
  need: string
  needLabel: string
  message: string
  response: string | null
  createdAt: Date
  respondedAt: Date | null
  expiresAt: Date
  mentorSlug: string
  otherName: string
}

const columns = {
  id: mentorRequests.id,
  status: mentorRequests.status,
  need: mentorRequests.need,
  message: mentorRequests.message,
  response: mentorRequests.response,
  createdAt: mentorRequests.createdAt,
  respondedAt: mentorRequests.respondedAt,
  expiresAt: mentorRequests.expiresAt,
  mentorSlug: mentorRequests.mentorSlug,
}

/** Requests the signed-in member sent, newest first. */
export async function listSentRequests(userId: string, now = new Date()): Promise<RequestRow[]> {
  await expireStaleRequests(now)
  const rows = await db
    .select({ ...columns, otherName: users.name })
    .from(mentorRequests)
    .innerJoin(users, eq(users.id, mentorRequests.mentorUserId))
    .where(eq(mentorRequests.requesterId, userId))
    .orderBy(desc(mentorRequests.createdAt))
    .limit(50)
  return rows.map((r) => ({ ...r, needLabel: r.need ? needLabel(r.need) : '', otherName: r.otherName ?? 'Mentor' }))
}

/** Requests sent to the signed-in mentor, open ones first. */
export async function listReceivedRequests(userId: string, now = new Date()): Promise<RequestRow[]> {
  await expireStaleRequests(now)
  const rows = await db
    .select({ ...columns, otherName: users.name })
    .from(mentorRequests)
    .innerJoin(users, eq(users.id, mentorRequests.requesterId))
    .where(eq(mentorRequests.mentorUserId, userId))
    .orderBy(sql`(${mentorRequests.status} = 'requested') desc`, desc(mentorRequests.createdAt))
    .limit(50)
  return rows.map((r) => ({ ...r, needLabel: r.need ? needLabel(r.need) : '', otherName: r.otherName ?? 'Member' }))
}

/** How many requests wait on this mentor (dashboard badge). */
export async function countOpenReceived(userId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(mentorRequests)
    .where(and(eq(mentorRequests.mentorUserId, userId), eq(mentorRequests.status, 'requested'), sql`${mentorRequests.expiresAt} > now()`))
  return row?.n ?? 0
}

/** The person's own open or recent requests for a set of mentors (profile page: "you already asked"). */
export async function openRequestSlugs(userId: string): Promise<string[]> {
  const rows = await db.select({ slug: mentorRequests.mentorSlug }).from(mentorRequests).where(and(eq(mentorRequests.requesterId, userId), inArray(mentorRequests.status, ['requested'])))
  return rows.map((r) => r.slug)
}
