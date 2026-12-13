import { and, asc, count, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { platformRole } from '@/db/schema'
import { db } from '@/db/client'
import { accessLevels, applications, auditLogs, emailOutbox, eventRegistrations, hackathonEvents, hackathonRegistrations, noticeRecipients, notices, notifications, studentAccess, users } from '@/db/schema'
import { requireAdminArea, requireStaffOrThrow } from '@/server/auth/guards'
import { noticeEmailTemplate } from '@/server/notifications/templates'
import { listEvents } from '@/server/content/events'
import { sendEmail } from '@/server/email/send'
import { listPrograms } from '@/server/content/programs'

export type NoticeResult<T = object> = ({ ok: true } & T) | { ok: false; error: string }
export type Audience = 'all_students' | 'everyone' | 'roles' | 'room' | 'selected' | 'event' | 'hackathon' | 'program_applicants'

export const AUDIENCES: Audience[] = ['all_students', 'everyone', 'roles', 'room', 'selected', 'event', 'hackathon', 'program_applicants']
/**
 * Audiences wide enough that a slip would reach a large part of the platform. They may exceed the usual cap, but the
 * sender has to type the exact number they reviewed, and the server refuses the send if the audience has changed since.
 */
export const BROAD_AUDIENCES: Audience[] = ['everyone', 'roles']
export const MAX_BROAD_RECIPIENTS = 20000
const ROLE_VALUES = platformRole.enumValues as readonly string[]
export const MAX_TITLE = 120
export const MAX_BODY = 5000
/** The most people one notice may reach. A larger send is split by room or event, so a slip cannot mail the whole campus by accident. */
export const MAX_RECIPIENTS = 2000
const MAX_PICKED = 500
const CHUNK = 500
const EMAIL_TTL_MS = 72 * 60 * 60 * 1000

type Recipient = { id: string; email: string; name: string | null }
export type AudienceInput = { audience: unknown; audienceRef?: unknown; audienceEmails?: unknown }

const emailSchema = z.string().trim().toLowerCase().email().max(254)

/** Addresses from a pasted list: separated by commas, spaces or new lines, lower-cased, de-duplicated. */
export function parseEmails(value: unknown): { emails: string[]; invalid: string[] } {
  const raw = Array.isArray(value) ? value.map(String) : typeof value === 'string' ? value.split(/[\s,;]+/) : []
  const emails: string[] = []
  const invalid: string[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    const text = item.trim()
    if (!text) continue
    const parsed = emailSchema.safeParse(text)
    if (!parsed.success) invalid.push(text)
    else if (!seen.has(parsed.data)) {
      seen.add(parsed.data)
      emails.push(parsed.data)
    }
  }
  return { emails, invalid }
}

/** Only people who can actually be reached: an active account with a verified address. */
const reachable = and(eq(users.isActive, true), isNotNull(users.emailVerified))

type Resolved = { ok: true; recipients: Recipient[]; unmatched: string[]; label: string; broad: boolean } | { ok: false; error: string }

/** Turns an audience into the people it reaches right now. The same function backs the preview and the send, so they cannot disagree. */
async function resolveAudience(input: AudienceInput, tx: Pick<typeof db, 'select' | 'query'> = db): Promise<Resolved> {
  const audience = input.audience
  if (typeof audience !== 'string' || !(AUDIENCES as string[]).includes(audience)) return { ok: false, error: 'Choose who this notice is for.' }
  const ref = typeof input.audienceRef === 'string' ? input.audienceRef : ''

  let rows: Recipient[] = []
  let unmatched: string[] = []
  let label = ''
  const broad = BROAD_AUDIENCES.includes(audience as Audience)
  const cap = broad ? MAX_BROAD_RECIPIENTS : MAX_RECIPIENTS

  if (audience === 'everyone') {
    rows = await tx.select({ id: users.id, email: users.email, name: users.name }).from(users).where(reachable).limit(cap + 1)
    label = 'Everyone on KNEST with a verified account'
  } else if (audience === 'roles') {
    const picked = [...new Set(ref.split(',').map((r) => r.trim()).filter(Boolean))]
    if (picked.length === 0) return { ok: false, error: 'Choose at least one kind of member.' }
    if (picked.some((r) => !ROLE_VALUES.includes(r))) return { ok: false, error: 'One of those kinds of member is not recognised.' }
    rows = await tx
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(and(inArray(users.platformRole, picked as (typeof platformRole.enumValues)[number][]), reachable))
      .limit(cap + 1)
    label = `Members who are ${picked.join(', ')}`
  } else if (audience === 'program_applicants') {
    const programId = Number(ref)
    if (!Number.isInteger(programId) || programId <= 0) return { ok: false, error: 'Choose a program.' }
    const program = (await listPrograms()).find((p) => p.id === programId)
    if (!program) return { ok: false, error: 'We could not find that program.' }
    // Drafts are not applicants yet: only people who have actually submitted.
    rows = await tx
      .select({ id: users.id, email: users.email, name: users.name })
      .from(applications)
      .innerJoin(users, eq(users.id, applications.userId))
      .where(and(eq(applications.programId, programId), sql`${applications.status} <> 'draft'`, reachable))
      .limit(cap + 1)
    label = `Applicants to ${program.title}`
  } else if (audience === 'all_students') {
    rows = await tx.select({ id: users.id, email: users.email, name: users.name }).from(users).where(and(eq(users.platformRole, 'student'), reachable)).limit(MAX_RECIPIENTS + 1)
    label = 'All students'
  } else if (audience === 'room') {
    const room = ref ? await tx.query.accessLevels.findFirst({ where: eq(accessLevels.id, ref), columns: { name: true } }) : null
    if (!room) return { ok: false, error: 'Choose an incubation room.' }
    rows = await tx
      .select({ id: users.id, email: users.email, name: users.name })
      .from(studentAccess)
      .innerJoin(users, eq(users.id, studentAccess.userId))
      .where(and(eq(studentAccess.levelId, ref), reachable))
      .limit(MAX_RECIPIENTS + 1)
    label = `Students in ${room.name}`
  } else if (audience === 'selected') {
    const { emails, invalid } = parseEmails(input.audienceEmails)
    if (invalid.length) return { ok: false, error: `These are not email addresses: ${invalid.slice(0, 3).join(', ')}${invalid.length > 3 ? ' and more' : ''}.` }
    if (emails.length === 0) return { ok: false, error: 'Enter at least one email address.' }
    if (emails.length > MAX_PICKED) return { ok: false, error: `Pick at most ${MAX_PICKED} people. Use an audience for larger groups.` }
    rows = await tx.select({ id: users.id, email: users.email, name: users.name }).from(users).where(and(inArray(users.email, emails), reachable))
    const found = new Set(rows.map((r) => r.email.toLowerCase()))
    unmatched = emails.filter((e) => !found.has(e))
    label = `${emails.length} chosen ${emails.length === 1 ? 'person' : 'people'}`
  } else if (audience === 'event') {
    const eventId = Number(ref)
    if (!Number.isInteger(eventId) || eventId <= 0) return { ok: false, error: 'Choose an event.' }
    rows = await tx
      .select({ id: users.id, email: users.email, name: users.name })
      .from(eventRegistrations)
      .innerJoin(users, eq(users.id, eventRegistrations.userId))
      .where(and(eq(eventRegistrations.eventId, eventId), reachable))
      .limit(MAX_RECIPIENTS + 1)
    label = 'People registered for the event'
  } else {
    const hackathon = ref ? await tx.query.hackathonEvents.findFirst({ where: eq(hackathonEvents.id, ref), columns: { title: true } }) : null
    if (!hackathon) return { ok: false, error: 'Choose a hackathon.' }
    rows = await tx
      .select({ id: users.id, email: users.email, name: users.name })
      .from(hackathonRegistrations)
      .innerJoin(users, eq(users.id, hackathonRegistrations.userId))
      .where(and(eq(hackathonRegistrations.hackathonId, ref), reachable))
      .limit(MAX_RECIPIENTS + 1)
    label = `Participants of ${hackathon.title}`
  }

  if (rows.length > cap) return { ok: false, error: `That reaches more than ${cap} people. ${broad ? 'Narrow it by kind of member.' : 'Send it to one room or event at a time.'}` }
  return { ok: true, recipients: rows, unmatched, label, broad }
}

/** How many people an audience reaches, who the first few are, and which typed addresses matched nobody. */
export async function previewAudience(input: AudienceInput): Promise<NoticeResult<{ count: number; sample: string[]; unmatched: string[]; label: string; broad: boolean }>> {
  await requireStaffOrThrow('notices')
  const resolved = await resolveAudience(input)
  if (!resolved.ok) return resolved
  return { ok: true, count: resolved.recipients.length, sample: resolved.recipients.slice(0, 5).map((r) => r.name?.trim() || r.email), unmatched: resolved.unmatched, label: resolved.label, broad: resolved.broad }
}

function cleanTitle(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const title = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  if (title.length < 3) return { ok: false, error: 'Give the notice a title of at least 3 characters.' }
  if (title.length > MAX_TITLE) return { ok: false, error: `Keep the title under ${MAX_TITLE} characters.` }
  return { ok: true, value: title }
}

function cleanBody(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const body = typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : ''
  if (body.length < 1) return { ok: false, error: 'Write the message.' }
  if (body.length > MAX_BODY) return { ok: false, error: `Keep the message under ${MAX_BODY} characters.` }
  return { ok: true, value: body }
}

/** Saves a draft. Nothing is sent. The audience is checked now, so a draft always points at something real. */
export async function createNoticeDraft(input: { title: unknown; body: unknown; sendEmail?: unknown } & AudienceInput): Promise<NoticeResult<{ id: string }>> {
  const actor = await requireStaffOrThrow('notices')
  const title = cleanTitle(input.title)
  if (!title.ok) return title
  const body = cleanBody(input.body)
  if (!body.ok) return body
  const resolved = await resolveAudience(input)
  if (!resolved.ok) return resolved
  const picked = input.audience === 'selected' ? parseEmails(input.audienceEmails).emails : []

  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(notices)
      .values({
        title: title.value,
        body: body.value,
        audience: input.audience as Audience,
        audienceRef: typeof input.audienceRef === 'string' && input.audienceRef ? input.audienceRef : null,
        audienceEmails: picked,
        sendEmail: input.sendEmail !== false,
        createdBy: actor.id,
      })
      .returning({ id: notices.id })
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'notice_drafted', entityType: 'notice', entityId: row!.id, before: null, after: { title: title.value, audience: input.audience } })
    return { ok: true as const, id: row!.id }
  })
}

/** Sends a draft, once. It writes who it reached, the in-app notices and the queued emails in one transaction, so it is all or nothing. */
export async function sendNotice(id: string, confirmedCount?: unknown): Promise<NoticeResult<{ recipients: number; skipped: number }>> {
  const actor = await requireStaffOrThrow('notices')
  return db.transaction(async (tx): Promise<NoticeResult<{ recipients: number; skipped: number }>> => {
    const locked = await tx.execute(sql`select id from app.notices where id = ${id} and status = 'draft' for update`)
    if (locked.rows.length === 0) return { ok: false, error: 'That notice has already been sent, or no longer exists.' }
    const notice = await tx.query.notices.findFirst({ where: eq(notices.id, id) })
    if (!notice) return { ok: false, error: 'We couldn’t find that notice.' }

    const resolved = await resolveAudience({ audience: notice.audience, audienceRef: notice.audienceRef, audienceEmails: notice.audienceEmails }, tx)
    if (!resolved.ok) return resolved
    if (resolved.recipients.length === 0) return { ok: false, error: 'This notice would reach nobody right now. Check the audience.' }
    // A wide audience is sent only against the exact number the sender reviewed. If people have joined or left since,
    // the number differs and they look again, rather than mailing a group they have not seen.
    if (resolved.broad && confirmedCount !== resolved.recipients.length) {
      return { ok: false, error: `This audience now reaches ${resolved.recipients.length} people, not the number you reviewed. Review it again before sending.` }
    }

    const preview = notice.body.length > 280 ? `${notice.body.slice(0, 277)}...` : notice.body
    const subject = notice.title.replace(/[\r\n]+/g, ' ')
    // The notice is the content of the email; it names who sent it and why this reader received it.
    const mail = noticeEmailTemplate({ title: subject, body: notice.body, sender: actor.name?.trim() || null, audience: resolved.label })
    const expiresAt = new Date(Date.now() + EMAIL_TTL_MS)

    for (let i = 0; i < resolved.recipients.length; i += CHUNK) {
      const chunk = resolved.recipients.slice(i, i + CHUNK)
      await tx.insert(noticeRecipients).values(chunk.map((r) => ({ noticeId: id, userId: r.id })))
      await tx.insert(notifications).values(chunk.map((r) => ({ userId: r.id, type: 'notice' as const, title: notice.title, body: preview, href: '/dashboard' })))
      // Queue only: the outbox worker sends these with retries and its own pacing, so the staff member is never kept waiting on a mail server.
      if (notice.sendEmail) await tx.insert(emailOutbox).values(chunk.map((r) => ({ toAddress: r.email, subject: mail.subject, body: mail.text, html: mail.html, expiresAt, noticeId: id })))
    }

    await tx.update(notices).set({ status: 'sent', sentAt: new Date(), sentBy: actor.id, recipientCount: resolved.recipients.length, skippedCount: resolved.unmatched.length }).where(eq(notices.id, id))
    await tx.insert(auditLogs).values({
      actorUserId: actor.id,
      action: 'notice_sent',
      entityType: 'notice',
      entityId: id,
      before: null,
      after: { title: notice.title, audience: notice.audience, recipients: resolved.recipients.length, email: notice.sendEmail },
    })
    return { ok: true, recipients: resolved.recipients.length, skipped: resolved.unmatched.length }
  })
}

/** Deletes a draft. A sent notice is a record and stays. */
export async function deleteNoticeDraft(id: string): Promise<NoticeResult> {
  const actor = await requireStaffOrThrow('notices')
  return db.transaction(async (tx): Promise<NoticeResult> => {
    const removed = await tx.delete(notices).where(and(eq(notices.id, id), eq(notices.status, 'draft'))).returning({ id: notices.id, title: notices.title })
    if (removed.length === 0) return { ok: false, error: 'Only a draft can be deleted. A sent notice stays on record.' }
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'notice_draft_deleted', entityType: 'notice', entityId: id, before: { title: removed[0]!.title }, after: null })
    return { ok: true }
  })
}

export const NOTICES_PAGE_SIZE = 25

export async function listNotices(page = 1) {
  await requireAdminArea('notices')
  const p = Math.max(1, page)
  const [total] = await db.select({ value: count() }).from(notices)
  const rows = await db
    .select({
      id: notices.id,
      title: notices.title,
      audience: notices.audience,
      status: notices.status,
      sendEmail: notices.sendEmail,
      createdAt: notices.createdAt,
      sentAt: notices.sentAt,
      recipientCount: notices.recipientCount,
      createdByEmail: sql<string | null>`(select u.email from app.users u where u.id = ${notices.createdBy})`,
    })
    .from(notices)
    .orderBy(desc(notices.createdAt))
    .limit(NOTICES_PAGE_SIZE)
    .offset((p - 1) * NOTICES_PAGE_SIZE)
  return { rows, total: total?.value ?? 0, page: p }
}

export async function getNotice(id: string) {
  await requireAdminArea('notices')
  const notice = await db.query.notices.findFirst({ where: eq(notices.id, id) })
  if (!notice) return null
  const people = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(noticeRecipients)
    .innerJoin(users, eq(users.id, noticeRecipients.userId))
    .where(eq(noticeRecipients.noticeId, id))
    .orderBy(asc(users.email))
    .limit(200)
  const label = notice.status === 'draft' ? await resolveAudience({ audience: notice.audience, audienceRef: notice.audienceRef, audienceEmails: notice.audienceEmails }) : null
  return { notice, people, preview: label && label.ok ? { count: label.recipients.length, label: label.label, unmatched: label.unmatched, broad: label.broad } : null, previewError: label && !label.ok ? label.error : null }
}

/** What the composer offers to send to: the incubation rooms, upcoming events and hackathons. */
export async function listAudienceChoices() {
  await requireAdminArea('notices')
  const [rooms, hackathons, events, programs] = await Promise.all([
    db.select({ id: accessLevels.id, name: accessLevels.name }).from(accessLevels).where(eq(accessLevels.isActive, true)).orderBy(asc(accessLevels.sortOrder), asc(accessLevels.name)),
    db.select({ id: hackathonEvents.id, name: hackathonEvents.title }).from(hackathonEvents).orderBy(desc(hackathonEvents.createdAt)).limit(100),
    listEvents(),
    listPrograms(),
  ])
  return {
    rooms,
    programs: programs.map((p) => ({ id: String(p.id), name: p.title })),
    hackathons,
    events: [...events].sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime()).slice(0, 100).map((e) => ({ id: String(e.id), name: e.title })),
  }
}

/** How a sent notice's emails are getting on: delivered, still queued (retrying counts as queued), or given up on. */
export async function getNoticeDelivery(id: string): Promise<{ sent: number; waiting: number; failed: number }> {
  await requireAdminArea('notices')
  const rows = await db.select({ status: emailOutbox.status, n: count() }).from(emailOutbox).where(eq(emailOutbox.noticeId, id)).groupBy(emailOutbox.status)
  const by = (...statuses: string[]) => rows.filter((r) => statuses.includes(r.status)).reduce((total, r) => total + r.n, 0)
  return { sent: by('sent'), waiting: by('pending'), failed: by('dead', 'expired') }
}

/**
 * Sends the notice's email to the staff member who asks, and to nobody else, so they can see exactly how it will
 * look in their own inbox before it goes out. Works on a draft; it changes nothing about the notice.
 */
export async function sendNoticeTest(id: string): Promise<NoticeResult<{ to: string }>> {
  const actor = await requireStaffOrThrow('notices')
  const notice = await db.query.notices.findFirst({ where: eq(notices.id, id) })
  if (!notice) return { ok: false, error: 'We couldn’t find that notice.' }
  const to = actor.email
  if (!to) return { ok: false, error: 'Your account has no email address to send the test to.' }
  const mail = noticeEmailTemplate({ title: notice.title.replace(/\s+/g, ' '), body: notice.body, sender: actor.name?.trim() || null, audience: 'a test sent only to you' })
  await sendEmail({ to, subject: `[Test] ${mail.subject}`, text: mail.text, html: mail.html })
  return { ok: true, to }
}
