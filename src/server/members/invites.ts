import { createHash, randomBytes } from 'node:crypto'
import { and, desc, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db/client'
import { auditLogs, sessions, staffInvites, staffRole as staffRoleEnum, users } from '@/db/schema'
import { requireStaffOrThrow } from '@/server/auth/guards'
import type { StaffRole } from '@/server/auth/roles'
import { sendEmail } from '@/server/email/send'
import { staffInviteTemplate } from '@/server/email/templates'
import { absoluteUrl } from '@/lib/site-url'
import { cleanReason } from './reason'
import { roleLabel } from './role-catalogue'

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_NOTE = 200

export type InviteState = 'pending' | 'expired' | 'accepted' | 'revoked'

export type InviteRow = {
  id: string
  email: string
  staffRole: StaffRole
  state: InviteState
  invitedByEmail: string
  note: string | null
  createdAt: Date
  expiresAt: Date
  lastSentAt: Date
  acceptedAt: Date | null
}

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }

const hash = (token: string) => createHash('sha256').update(token).digest('hex')
const newToken = () => randomBytes(32).toString('base64url')
const linkFor = (token: string) => absoluteUrl(`/invite/${token}`)

const emailSchema = z.string().trim().toLowerCase().email().max(254)

export function inviteState(row: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date }): InviteState {
  if (row.acceptedAt) return 'accepted'
  if (row.revokedAt) return 'revoked'
  return row.expiresAt.getTime() <= Date.now() ? 'expired' : 'pending'
}

/** The same guard every access change uses: a live super admin, read again under the staff-membership lock. */
async function requireLiveSuperAdmin(tx: Pick<typeof db, 'query'>, actorId: string): Promise<boolean> {
  const actor = await tx.query.users.findFirst({ where: eq(users.id, actorId), columns: { isActive: true, staffRole: true } })
  return Boolean(actor?.isActive && actor.staffRole === 'super_admin')
}

async function deliver(input: { to: string; role: StaffRole; inviterName: string; note: string | null; token: string }): Promise<void> {
  const { subject, text, html } = staffInviteTemplate(linkFor(input.token), roleLabel(input.role), input.inviterName, input.note, input.to)
  // Sending never fails the invitation: the row is stored, and the inviter is also shown the link to pass on by hand.
  await sendEmail({ to: input.to, subject, text, html }, { ttlMs: INVITE_TTL_MS }).catch((error) =>
    console.error('staff_invite_mail_failed', error instanceof Error ? error.message : error),
  )
}

/** Invites a person to a staff role. Super admin only. The returned link is shown once to the inviter, who may pass it on if mail is slow. */
export async function createInvite(input: { email: unknown; role: unknown; note?: unknown }): Promise<Result<{ id: string; link: string }>> {
  const actor = await requireStaffOrThrow('users')
  const email = emailSchema.safeParse(input.email)
  if (!email.success) return { ok: false, error: 'That doesn’t look like an email address.' }
  const role = typeof input.role === 'string' && (staffRoleEnum.enumValues as readonly string[]).includes(input.role) ? (input.role as StaffRole) : null
  if (!role) return { ok: false, error: 'Choose a role for this person.' }
  const note = typeof input.note === 'string' && input.note.trim() ? input.note.trim().slice(0, MAX_NOTE) : null

  const token = newToken()
  const outcome = await db.transaction(async (tx): Promise<Result<{ id: string }>> => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('knest:staff-membership'))`)
    if (!(await requireLiveSuperAdmin(tx, actor.id))) return { ok: false, error: 'Your staff access changed. Sign in again.' }

    const existing = await tx.query.users.findFirst({ where: eq(users.email, email.data), columns: { staffRole: true, isActive: true } })
    if (existing?.staffRole) return { ok: false, error: `That person already has the ${roleLabel(existing.staffRole)} role. Change it from the directory.` }
    if (existing && !existing.isActive) return { ok: false, error: 'That account is deactivated. Reactivate it first.' }

    const live = await tx.query.staffInvites.findFirst({
      where: and(eq(staffInvites.email, email.data), sql`${staffInvites.acceptedAt} is null and ${staffInvites.revokedAt} is null`),
      columns: { id: true },
    })
    if (live) return { ok: false, error: 'There is already an open invitation for that address. Resend or cancel it below.' }

    const [row] = await tx
      .insert(staffInvites)
      .values({ email: email.data, staffRole: role, tokenHash: hash(token), invitedBy: actor.id, note, expiresAt: new Date(Date.now() + INVITE_TTL_MS) })
      .returning({ id: staffInvites.id })
    await tx.insert(auditLogs).values({
      actorUserId: actor.id,
      action: 'staff_invite_created',
      entityType: 'staff_invite',
      entityId: row!.id,
      before: null,
      after: { email: email.data, staffRole: role },
    })
    return { ok: true, id: row!.id }
  })
  if (!outcome.ok) return outcome

  await deliver({ to: email.data, role, inviterName: actor.name?.trim() || 'A KNEST administrator', note, token })
  return { ok: true, id: outcome.id, link: linkFor(token) }
}

/** Replaces the link with a fresh one and a fresh 7 days, and sends it again. The old link stops working. */
export async function resendInvite(id: string): Promise<Result<{ link: string }>> {
  const actor = await requireStaffOrThrow('users')
  const token = newToken()
  const outcome = await db.transaction(async (tx): Promise<Result<{ email: string; role: StaffRole; note: string | null }>> => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('knest:staff-membership'))`)
    if (!(await requireLiveSuperAdmin(tx, actor.id))) return { ok: false, error: 'Your staff access changed. Sign in again.' }
    const row = await tx.query.staffInvites.findFirst({ where: eq(staffInvites.id, id) })
    if (!row) return { ok: false, error: 'We couldn’t find that invitation.' }
    if (row.acceptedAt || row.revokedAt) return { ok: false, error: 'That invitation is already closed. Send a new one instead.' }
    await tx.update(staffInvites).set({ tokenHash: hash(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS), lastSentAt: new Date() }).where(eq(staffInvites.id, id))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'staff_invite_resent', entityType: 'staff_invite', entityId: id, before: null, after: { email: row.email } })
    return { ok: true, email: row.email, role: row.staffRole, note: row.note }
  })
  if (!outcome.ok) return outcome
  await deliver({ to: outcome.email, role: outcome.role, inviterName: actor.name?.trim() || 'A KNEST administrator', note: outcome.note, token })
  return { ok: true, link: linkFor(token) }
}

/** Cancels an open invitation. The link stops working at once. */
export async function revokeInvite(id: string, reason?: unknown): Promise<Result> {
  const actor = await requireStaffOrThrow('users')
  return db.transaction(async (tx): Promise<Result> => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('knest:staff-membership'))`)
    if (!(await requireLiveSuperAdmin(tx, actor.id))) return { ok: false, error: 'Your staff access changed. Sign in again.' }
    const row = await tx.query.staffInvites.findFirst({ where: eq(staffInvites.id, id) })
    if (!row) return { ok: false, error: 'We couldn’t find that invitation.' }
    if (row.acceptedAt || row.revokedAt) return { ok: false, error: 'That invitation is already closed.' }
    await tx.update(staffInvites).set({ revokedAt: new Date() }).where(eq(staffInvites.id, id))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'staff_invite_revoked', entityType: 'staff_invite', entityId: id, before: null, after: { email: row.email, reason: cleanReason(reason) } })
    return { ok: true }
  })
}

export const INVITES_LIST_LIMIT = 100

/** The most recent invitations with their current state. Super admin only. */
export async function listInvites(): Promise<InviteRow[]> {
  await requireStaffOrThrow('users')
  const inviter = sql<string>`(select u.email from app.users u where u.id = ${staffInvites.invitedBy})`
  const rows = await db
    .select({
      id: staffInvites.id,
      email: staffInvites.email,
      staffRole: staffInvites.staffRole,
      invitedByEmail: inviter,
      note: staffInvites.note,
      createdAt: staffInvites.createdAt,
      expiresAt: staffInvites.expiresAt,
      lastSentAt: staffInvites.lastSentAt,
      acceptedAt: staffInvites.acceptedAt,
      revokedAt: staffInvites.revokedAt,
    })
    .from(staffInvites)
    .orderBy(desc(staffInvites.createdAt))
    .limit(INVITES_LIST_LIMIT)
  return rows.map(({ revokedAt, ...row }) => ({ ...row, state: inviteState({ acceptedAt: row.acceptedAt, revokedAt, expiresAt: row.expiresAt }) }))
}

export type InvitePreview =
  | { state: 'unknown' }
  | { state: 'expired' | 'accepted' | 'revoked' }
  | { state: 'pending'; email: string; role: StaffRole; invitedBy: string; note: string | null; expiresAt: Date }

/** What the invitation page may say about a link. A dead link says only that it is dead; details appear only for a live one. */
export async function previewInvite(token: string): Promise<InvitePreview> {
  if (!token || token.length > 128) return { state: 'unknown' }
  const row = await db.query.staffInvites.findFirst({ where: eq(staffInvites.tokenHash, hash(token)) })
  if (!row) return { state: 'unknown' }
  const state = inviteState(row)
  if (state !== 'pending') return { state }
  const inviter = await db.query.users.findFirst({ where: eq(users.id, row.invitedBy), columns: { name: true, email: true } })
  return { state: 'pending', email: row.email, role: row.staffRole, invitedBy: inviter?.name?.trim() || inviter?.email || 'A KNEST admin', note: row.note, expiresAt: row.expiresAt }
}

/**
 * Grants the invited role to the signed-in person. The person must be signed in with the exact address that
 * was invited and must have verified it, so a forwarded link is no use to anyone else. Their sessions end in
 * the same transaction, so the role takes effect on the next sign-in, which also prompts for the second step.
 */
export async function acceptInvite(token: string, userId: string): Promise<Result<{ role: StaffRole }>> {
  if (!token || token.length > 128) return { ok: false, error: 'That invitation link isn’t valid.' }
  return db.transaction(async (tx): Promise<Result<{ role: StaffRole }>> => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('knest:staff-membership'))`)
    const row = await tx.query.staffInvites.findFirst({ where: eq(staffInvites.tokenHash, hash(token)) })
    if (!row) return { ok: false, error: 'That invitation link isn’t valid.' }
    const state = inviteState(row)
    if (state === 'accepted') return { ok: false, error: 'That invitation has already been used.' }
    if (state === 'revoked') return { ok: false, error: 'That invitation was cancelled. Ask the person who invited you for a new one.' }
    if (state === 'expired') return { ok: false, error: 'That invitation has expired. Ask the person who invited you for a new one.' }

    const user = await tx.query.users.findFirst({ where: eq(users.id, userId), columns: { id: true, email: true, emailVerified: true, isActive: true, staffRole: true } })
    if (!user?.isActive) return { ok: false, error: 'This account can’t accept an invitation.' }
    if (user.email.toLowerCase() !== row.email) return { ok: false, error: `This invitation is for ${row.email}. Sign in with that address.` }
    if (!user.emailVerified) return { ok: false, error: 'Verify your email address first, then open the link again.' }
    if (user.staffRole === row.staffRole) return { ok: false, error: `You already have the ${roleLabel(row.staffRole)} role.` }

    await tx.update(users).set({ staffRole: row.staffRole, updatedAt: new Date() }).where(eq(users.id, user.id))
    await tx.delete(sessions).where(eq(sessions.userId, user.id))
    await tx.update(staffInvites).set({ acceptedAt: new Date(), acceptedBy: user.id }).where(eq(staffInvites.id, row.id))
    await tx.insert(auditLogs).values({
      actorUserId: user.id,
      action: 'staff_invite_accepted',
      entityType: 'user',
      entityId: user.id,
      before: { staffRole: user.staffRole },
      after: { staffRole: row.staffRole, inviteId: row.id, invitedBy: row.invitedBy },
    })
    return { ok: true, role: row.staffRole }
  })
}
