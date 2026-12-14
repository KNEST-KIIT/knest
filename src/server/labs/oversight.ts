import { and, asc, count, desc, eq, isNotNull, isNull, lt, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db/client'
import { auditLogs, emailOutbox, labMessages, labStaff, labStaffInvites, labTasks, labs, notifications, users } from '@/db/schema'
import { absoluteUrl } from '@/lib/site-url'
import { requireStaffOrThrow } from '@/server/auth/guards'
import { labMessageTemplate } from '@/server/email/templates'
import { actorFor, canManage, requireStaffOfLab } from './access'
import { isValidDateString, istParts } from './rules'
import type { Result } from './service'

const fail = (error: string, code: 'invalid' | 'not-found' | 'forbidden' | 'state' = 'invalid') => ({ ok: false as const, error, code })
const EMAIL_TTL_MS = 72 * 60 * 60 * 1000
export const MAX_TASK_TITLE = 120
export const MAX_TASK_DETAILS = 1000
export const MAX_MESSAGE = 1000

/** Today in India, as a calendar date: the day a task counts as overdue against. */
const today = () => istParts(new Date()).date

export type TaskRow = {
  id: string
  title: string
  details: string | null
  dueOn: string | null
  assignedTo: string | null
  assigneeName: string | null
  doneAt: Date | null
  doneByName: string | null
  overdue: boolean
}

const taskSchema = z.object({
  title: z.string().trim().min(3, 'Give the task a title of at least 3 characters.').max(MAX_TASK_TITLE, `Keep the title under ${MAX_TASK_TITLE} characters.`),
  details: z.string().trim().max(MAX_TASK_DETAILS, `Keep the details under ${MAX_TASK_DETAILS} characters.`).nullish(),
  dueOn: z.string().nullish(),
  assignedTo: z.string().min(1).nullish(),
})

/** Administrators set tasks. A lab's staff (and administrators) see them and mark them done. */
export async function addLabTask(labId: string, input: unknown): Promise<Result<{ id: string }>> {
  const actor = await actorFor(labId)
  if (!actor.isAdmin) return fail('Only a lab administrator can set tasks.', 'forbidden')
  const parsed = taskSchema.safeParse(input)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Check the task.')
  const dueOn = parsed.data.dueOn ? parsed.data.dueOn : null
  if (dueOn && !isValidDateString(dueOn)) return fail('Enter the due date as a real date.')
  const lab = await db.query.labs.findFirst({ where: eq(labs.id, labId), columns: { id: true } })
  if (!lab) return fail('That lab doesn’t exist.', 'not-found')
  if (parsed.data.assignedTo) {
    const onStaff = await db.query.labStaff.findFirst({ where: and(eq(labStaff.labId, labId), eq(labStaff.userId, parsed.data.assignedTo)), columns: { id: true } })
    if (!onStaff) return fail('Choose someone who is on this lab’s staff.')
  }
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(labTasks)
      .values({ labId, title: parsed.data.title, details: parsed.data.details?.trim() || null, dueOn, assignedTo: parsed.data.assignedTo ?? null, createdBy: actor.id })
      .returning({ id: labTasks.id })
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'lab_task_added', entityType: 'lab', entityId: labId, before: null, after: { taskId: row!.id, title: parsed.data.title, dueOn, assignedTo: parsed.data.assignedTo ?? null } })
    return { ok: true as const, id: row!.id }
  })
}

/**
 * Marks a task done, or reopens it. A head or administrator may do either for any task; an assistant only for
 * a task that is theirs or that is for the whole lab. The record keeps who finished it and when.
 */
export async function setLabTaskDone(labId: string, taskId: string, done: boolean): Promise<Result> {
  const actor = await actorFor(labId)
  requireStaffOfLab(actor)
  const task = await db.query.labTasks.findFirst({ where: and(eq(labTasks.id, taskId), eq(labTasks.labId, labId)) })
  if (!task) return fail('We couldn’t find that task.', 'not-found')
  if (!canManage(actor) && task.assignedTo && task.assignedTo !== actor.id) return fail('That task is for someone else.', 'forbidden')
  if ((task.doneAt !== null) === done) return { ok: true }
  await db.transaction(async (tx) => {
    await tx.update(labTasks).set(done ? { doneAt: new Date(), doneBy: actor.id } : { doneAt: null, doneBy: null }).where(eq(labTasks.id, taskId))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: done ? 'lab_task_done' : 'lab_task_reopened', entityType: 'lab', entityId: labId, before: null, after: { taskId, title: task.title } })
  })
  return { ok: true }
}

export async function deleteLabTask(labId: string, taskId: string): Promise<Result> {
  const actor = await actorFor(labId)
  if (!actor.isAdmin) return fail('Only a lab administrator can remove tasks.', 'forbidden')
  const removed = await db.delete(labTasks).where(and(eq(labTasks.id, taskId), eq(labTasks.labId, labId))).returning({ title: labTasks.title })
  if (removed.length === 0) return fail('We couldn’t find that task.', 'not-found')
  await db.insert(auditLogs).values({ actorUserId: actor.id, action: 'lab_task_removed', entityType: 'lab', entityId: labId, before: { taskId, title: removed[0]!.title }, after: null })
  return { ok: true }
}

/** A lab's tasks: open ones first (soonest due first), then the most recently finished. For the lab's staff and administrators. */
export async function listLabTasks(labId: string): Promise<TaskRow[]> {
  const actor = await actorFor(labId)
  requireStaffOfLab(actor)
  const now = today()
  const rows = await db
    .select({
      id: labTasks.id,
      title: labTasks.title,
      details: labTasks.details,
      dueOn: labTasks.dueOn,
      assignedTo: labTasks.assignedTo,
      assigneeName: sql<string | null>`(select coalesce(u.name, u.email) from app.users u where u.id = ${labTasks.assignedTo})`,
      doneAt: labTasks.doneAt,
      doneByName: sql<string | null>`(select coalesce(u.name, u.email) from app.users u where u.id = ${labTasks.doneBy})`,
    })
    .from(labTasks)
    .where(eq(labTasks.labId, labId))
    .orderBy(sql`${labTasks.doneAt} is not null`, asc(labTasks.dueOn), desc(labTasks.doneAt), asc(labTasks.createdAt))
    .limit(100)
  return rows.map((r) => ({ ...r, overdue: r.doneAt === null && r.dueOn !== null && r.dueOn < now }))
}

const messageSchema = z.object({
  kind: z.enum(['reminder', 'warning'], { error: 'Choose reminder or warning.' }),
  message: z.string().trim().min(3, 'Write the message.').max(MAX_MESSAGE, `Keep the message under ${MAX_MESSAGE} characters.`),
})

/**
 * An administrator sends a reminder or a warning to a lab's staff: an in-app notice and an email each, queued
 * through the outbox, and kept on the lab's record. Only people on the lab's staff with a usable account get it.
 */
export async function sendLabMessage(labId: string, input: unknown): Promise<Result<{ recipients: number }>> {
  const actor = await actorFor(labId)
  if (!actor.isAdmin) return fail('Only a lab administrator can send reminders and warnings.', 'forbidden')
  const parsed = messageSchema.safeParse(input)
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Check the message.')
  const lab = await db.query.labs.findFirst({ where: eq(labs.id, labId), columns: { id: true, name: true, slug: true } })
  if (!lab) return fail('That lab doesn’t exist.', 'not-found')

  return db.transaction(async (tx): Promise<Result<{ recipients: number }>> => {
    const people = await tx
      .select({ id: users.id, email: users.email })
      .from(labStaff)
      .innerJoin(users, eq(users.id, labStaff.userId))
      .where(and(eq(labStaff.labId, labId), eq(users.isActive, true), isNotNull(users.emailVerified)))
    if (people.length === 0) return fail('This lab has no staff to send it to yet. Add a head or an assistant first.', 'state')

    const consoleLink = absoluteUrl(`/dashboard/lab-staff/${lab.slug}`)
    const sender = await tx.query.users.findFirst({ where: eq(users.id, actor.id), columns: { name: true } })
    const mail = labMessageTemplate(parsed.data.kind, lab.name, parsed.data.message, consoleLink, sender?.name?.trim() || null)
    const title = parsed.data.kind === 'warning' ? `Warning for ${lab.name}` : `Reminder for ${lab.name}`
    await tx.insert(notifications).values(people.map((p) => ({ userId: p.id, type: 'notice' as const, title, body: parsed.data.message.slice(0, 280), href: `/dashboard/lab-staff/${lab.slug}` })))
    await tx.insert(emailOutbox).values(people.map((p) => ({ toAddress: p.email, subject: mail.subject, body: mail.text, html: mail.html, expiresAt: new Date(Date.now() + EMAIL_TTL_MS) })))
    await tx.insert(labMessages).values({ labId, kind: parsed.data.kind, message: parsed.data.message, sentBy: actor.id, recipientCount: people.length })
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: parsed.data.kind === 'warning' ? 'lab_warning_sent' : 'lab_reminder_sent', entityType: 'lab', entityId: labId, before: null, after: { recipients: people.length } })
    return { ok: true, recipients: people.length }
  })
}

export type LabMessageRow = { id: string; kind: 'reminder' | 'warning'; message: string; sentAt: Date; recipientCount: number; sentByName: string | null }

export async function listLabMessages(labId: string, limit = 20): Promise<LabMessageRow[]> {
  const actor = await actorFor(labId)
  requireStaffOfLab(actor)
  return db
    .select({
      id: labMessages.id,
      kind: labMessages.kind,
      message: labMessages.message,
      sentAt: labMessages.sentAt,
      recipientCount: labMessages.recipientCount,
      sentByName: sql<string | null>`(select coalesce(u.name, u.email) from app.users u where u.id = ${labMessages.sentBy})`,
    })
    .from(labMessages)
    .where(eq(labMessages.labId, labId))
    .orderBy(desc(labMessages.sentAt))
    .limit(limit)
}

export type LabOversight = { labId: string; openTasks: number; overdueTasks: number; pendingInvites: number; staffCount: number; lastMessageAt: Date | null }

/** One row of oversight per lab for the administrator's list: what is open, what is late, who is still to join. */
export async function listLabOversight(): Promise<Map<string, LabOversight>> {
  await requireStaffOrThrow('infrastructure')
  const now = today()
  const out = new Map<string, LabOversight>()
  const get = (labId: string) => {
    let row = out.get(labId)
    if (!row) out.set(labId, (row = { labId, openTasks: 0, overdueTasks: 0, pendingInvites: 0, staffCount: 0, lastMessageAt: null }))
    return row
  }
  const [open, late, invites, staff, messages] = await Promise.all([
    db.select({ labId: labTasks.labId, n: count() }).from(labTasks).where(isNull(labTasks.doneAt)).groupBy(labTasks.labId),
    db.select({ labId: labTasks.labId, n: count() }).from(labTasks).where(and(isNull(labTasks.doneAt), lt(labTasks.dueOn, now))).groupBy(labTasks.labId),
    db.select({ labId: labStaffInvites.labId, n: count() }).from(labStaffInvites).where(and(isNull(labStaffInvites.acceptedAt), isNull(labStaffInvites.revokedAt))).groupBy(labStaffInvites.labId),
    db.select({ labId: labStaff.labId, n: count() }).from(labStaff).groupBy(labStaff.labId),
    db.select({ labId: labMessages.labId, at: sql<Date>`max(${labMessages.sentAt})`.mapWith((v) => new Date(v as string)) }).from(labMessages).groupBy(labMessages.labId),
  ])
  for (const r of open) get(r.labId).openTasks = r.n
  for (const r of late) get(r.labId).overdueTasks = r.n
  for (const r of invites) get(r.labId).pendingInvites = r.n
  for (const r of staff) get(r.labId).staffCount = r.n
  for (const r of messages) get(r.labId).lastMessageAt = r.at
  return out
}
