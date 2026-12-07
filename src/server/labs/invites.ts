import { createHash, randomBytes } from 'node:crypto'
import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, labStaff, labStaffInvites, labs, users } from '@/db/schema'
import { absoluteUrl } from '@/lib/site-url'
import { sendEmail } from '@/server/email/send'
import { labStaffInviteTemplate } from '@/server/email/templates'
import { actorFor, requireManager, type LabActor, type LabRole } from './access'
import type { Result } from './service'

export const LAB_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000

const fail = (error: string, code: 'invalid' | 'not-found' | 'forbidden' | 'state' = 'invalid') => ({ ok: false as const, error, code })
const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const newToken = () => randomBytes(32).toString('base64url')
const linkFor = (token: string) => absoluteUrl(`/invite/lab/${token}`)
export const labRoleLabel = (role: string) => (role === 'head' ? 'the head' : 'an assistant')

export type LabInviteState = 'pending' | 'expired' | 'accepted' | 'revoked'

function stateOf(row: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date }): LabInviteState {
  if (row.acceptedAt) return 'accepted'
  if (row.revokedAt) return 'revoked'
  return row.expiresAt.getTime() <= Date.now() ? 'expired' : 'pending'
}

async function deliver(input: { to: string; labName: string; role: string; inviterName: string; token: string }) {
  const { subject, text } = labStaffInviteTemplate(linkFor(input.token), input.labName, labRoleLabel(input.role), input.inviterName)
  // The invitation is stored first; a slow or failed mail never loses it, and the inviter can resend.
  await sendEmail({ to: input.to, subject, text }, { ttlMs: LAB_INVITE_TTL_MS }).catch((error) => console.error('lab_invite_mail_failed', error instanceof Error ? error.message : error))
}

const inviterName = (actor: LabActor, name: string | null | undefined, email: string | null | undefined) => name?.trim() || email || (actor.isAdmin ? 'A KNEST administrator' : 'A lab head')

/** Invites someone with no usable account to run a lab. Called by `addLabStaff` after it has checked who may appoint whom. */
export async function createLabInvite(
  lab: { id: string; name: string },
  actor: LabActor & { name?: string | null; email?: string | null },
  input: { email: string; role: LabRole },
): Promise<Result<{ invited: true; link: string }>> {
  const token = newToken()
  const outcome = await db.transaction(async (tx): Promise<Result> => {
    const open = await tx.query.labStaffInvites.findFirst({
      where: and(eq(labStaffInvites.labId, lab.id), eq(labStaffInvites.email, input.email), isNull(labStaffInvites.acceptedAt), isNull(labStaffInvites.revokedAt)),
      columns: { id: true },
    })
    if (open) return fail('There is already an open invitation for that address. Resend or cancel it below.', 'state')
    const [row] = await tx
      .insert(labStaffInvites)
      .values({ labId: lab.id, email: input.email, role: input.role, tokenHash: hash(token), invitedBy: actor.id, expiresAt: new Date(Date.now() + LAB_INVITE_TTL_MS) })
      .returning({ id: labStaffInvites.id })
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'lab_staff_invited', entityType: 'lab', entityId: lab.id, before: null, after: { inviteId: row!.id, email: input.email, role: input.role } })
    return { ok: true }
  })
  if (!outcome.ok) return outcome
  await deliver({ to: input.email, labName: lab.name, role: input.role, inviterName: inviterName(actor, actor.name, actor.email), token })
  // The link goes back to the inviter too, to pass on by hand if the email is slow or filtered.
  return { ok: true, invited: true, link: linkFor(token) }
}

export type LabInviteRow = { id: string; email: string; role: LabRole; state: LabInviteState; expiresAt: Date; lastSentAt: Date }

/** The invitations still open on a lab (waiting or expired), for the lab console. A head or admin only. */
export async function listLabInvites(labId: string): Promise<LabInviteRow[]> {
  const actor = await actorFor(labId)
  requireManager(actor)
  const rows = await db
    .select()
    .from(labStaffInvites)
    .where(and(eq(labStaffInvites.labId, labId), isNull(labStaffInvites.acceptedAt), isNull(labStaffInvites.revokedAt)))
    .orderBy(asc(labStaffInvites.createdAt))
  return rows.map((r) => ({ id: r.id, email: r.email, role: r.role, state: stateOf(r), expiresAt: r.expiresAt, lastSentAt: r.lastSentAt }))
}

async function ownInvite(labId: string, inviteId: string, actor: LabActor) {
  const row = await db.query.labStaffInvites.findFirst({ where: and(eq(labStaffInvites.id, inviteId), eq(labStaffInvites.labId, labId)) })
  if (!row) return { error: fail('We couldn’t find that invitation.', 'not-found') }
  if (row.acceptedAt || row.revokedAt) return { error: fail('That invitation is already closed.', 'state') }
  if (row.role === 'head' && !actor.isAdmin) return { error: fail('Only a lab administrator can manage a head’s invitation.', 'forbidden') }
  return { row }
}

/** Sends the invitation again with a fresh link and a fresh 7 days. The old link stops working. */
export async function resendLabInvite(labId: string, inviteId: string): Promise<Result<{ link: string }>> {
  const actor = await actorFor(labId)
  requireManager(actor)
  const found = await ownInvite(labId, inviteId, actor)
  if (found.error) return found.error
  const lab = await db.query.labs.findFirst({ where: eq(labs.id, labId), columns: { name: true } })
  const inviter = await db.query.users.findFirst({ where: eq(users.id, actor.id), columns: { name: true, email: true } })
  const token = newToken()
  await db.transaction(async (tx) => {
    await tx.update(labStaffInvites).set({ tokenHash: hash(token), expiresAt: new Date(Date.now() + LAB_INVITE_TTL_MS), lastSentAt: new Date() }).where(eq(labStaffInvites.id, inviteId))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'lab_staff_invite_resent', entityType: 'lab', entityId: labId, before: null, after: { inviteId, email: found.row.email } })
  })
  await deliver({ to: found.row.email, labName: lab?.name ?? 'the lab', role: found.row.role, inviterName: inviterName(actor, inviter?.name, inviter?.email), token })
  return { ok: true, link: linkFor(token) }
}

export async function revokeLabInvite(labId: string, inviteId: string): Promise<Result> {
  const actor = await actorFor(labId)
  requireManager(actor)
  const found = await ownInvite(labId, inviteId, actor)
  if (found.error) return found.error
  await db.transaction(async (tx) => {
    await tx.update(labStaffInvites).set({ revokedAt: new Date() }).where(eq(labStaffInvites.id, inviteId))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'lab_staff_invite_revoked', entityType: 'lab', entityId: labId, before: null, after: { inviteId, email: found.row.email } })
  })
  return { ok: true }
}

export type LabInvitePreview =
  | { state: 'unknown' | 'expired' | 'accepted' | 'revoked' }
  | { state: 'pending'; email: string; role: LabRole; labName: string; invitedBy: string; expiresAt: Date }

/** What the invitation page may say about a link. A dead or made-up link reveals nothing about any lab. */
export async function previewLabInvite(token: string): Promise<LabInvitePreview> {
  if (!token || token.length > 128) return { state: 'unknown' }
  const row = await db.query.labStaffInvites.findFirst({ where: eq(labStaffInvites.tokenHash, hash(token)) })
  if (!row) return { state: 'unknown' }
  const state = stateOf(row)
  if (state !== 'pending') return { state }
  const [lab, inviter] = await Promise.all([
    db.query.labs.findFirst({ where: eq(labs.id, row.labId), columns: { name: true } }),
    db.query.users.findFirst({ where: eq(users.id, row.invitedBy), columns: { name: true, email: true } }),
  ])
  return { state: 'pending', email: row.email, role: row.role, labName: lab?.name ?? 'a lab', invitedBy: inviter?.name?.trim() || inviter?.email || 'A KNEST administrator', expiresAt: row.expiresAt }
}

/**
 * Adds the signed-in person to the lab they were invited to. They must be signed in with exactly the invited
 * address and have verified it, so a forwarded link is no use to anyone else.
 */
export async function acceptLabInvite(token: string, userId: string): Promise<Result<{ slug: string; role: LabRole }>> {
  if (!token || token.length > 128) return fail('That invitation link isn’t valid.')
  return db.transaction(async (tx): Promise<Result<{ slug: string; role: LabRole }>> => {
    await tx.execute(sql`select 1 from app.lab_staff_invites where token_hash = ${hash(token)} for update`)
    const row = await tx.query.labStaffInvites.findFirst({ where: eq(labStaffInvites.tokenHash, hash(token)) })
    if (!row) return fail('That invitation link isn’t valid.')
    const state = stateOf(row)
    if (state === 'accepted') return fail('That invitation has already been used.', 'state')
    if (state === 'revoked') return fail('That invitation was cancelled. Ask whoever invited you for a new one.', 'state')
    if (state === 'expired') return fail('That invitation has expired. Ask whoever invited you for a new one.', 'state')

    const user = await tx.query.users.findFirst({ where: eq(users.id, userId), columns: { id: true, email: true, emailVerified: true, isActive: true } })
    if (!user?.isActive) return fail('This account can’t accept an invitation.', 'forbidden')
    if (user.email.toLowerCase() !== row.email) return fail(`This invitation is for ${row.email}. Sign in with that address.`, 'forbidden')
    if (!user.emailVerified) return fail('Verify your email address first, then open the link again.', 'invalid')
    const lab = await tx.query.labs.findFirst({ where: eq(labs.id, row.labId), columns: { slug: true } })
    if (!lab) return fail('That lab no longer exists.', 'not-found')

    const existing = await tx.query.labStaff.findFirst({ where: and(eq(labStaff.labId, row.labId), eq(labStaff.userId, user.id)) })
    if (existing) await tx.update(labStaff).set({ role: row.role }).where(eq(labStaff.id, existing.id))
    else await tx.insert(labStaff).values({ labId: row.labId, userId: user.id, role: row.role })
    await tx.update(labStaffInvites).set({ acceptedAt: new Date(), acceptedBy: user.id }).where(eq(labStaffInvites.id, row.id))
    await tx.insert(auditLogs).values({ actorUserId: user.id, action: 'lab_staff_added', entityType: 'lab', entityId: row.labId, before: existing ? { role: existing.role } : null, after: { userId: user.id, role: row.role, viaInvite: row.id } })
    return { ok: true, slug: lab.slug, role: row.role }
  })
}
