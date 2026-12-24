import { createHash, createHmac, hkdfSync, randomInt, timingSafeEqual } from 'node:crypto'
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, sessions, staffMfa, staffRecoveryCodes, users } from '@/db/schema'
import { decryptSecret, encryptSecret } from '@/server/security/secret-box'
import type { StaffRole } from '../roles'
import { generateTotpSecret, otpauthUri, verifyTotp } from './totp'

/**
 * Second factor for staff accounts (S-03).
 *
 *   not-staff     no staff role, nothing to enforce
 *   ok            this session may use staff features
 *   needs-verify  the account has a factor and this session has not passed it (a Google sign-in,
 *                 an e-mail verification or a reset link created the session, not the password form)
 *   needs-enrol   staff access is refused until a factor is set up (only when STAFF_MFA_REQUIRED=true)
 *
 * An account that has enrolled is always challenged. Enrolment is mandatory only once the owner sets
 * STAFF_MFA_REQUIRED=true, so turning this on cannot lock the whole staff out before anyone has had a
 * chance to enrol: everyone can still reach /dashboard/account/security to do it.
 */
export type MfaState = 'not-staff' | 'ok' | 'needs-verify' | 'needs-enrol'

const SECRET_PURPOSE = 'staff-mfa'
const RECOVERY_CODE_COUNT = 10
const RECOVERY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const CHALLENGE_TTL_MS = 5 * 60 * 1000
/** Staff sessions are shorter than member sessions: a stolen cookie is worth less (S-03). */
export const STAFF_SESSION_MAX_AGE_SECONDS = 12 * 60 * 60

function isHostedProductionEnv(env: Record<string, string | undefined>): boolean {
  const site = env.SITE_URL || env.NEXT_PUBLIC_SITE_URL
  if (!site) return false
  try {
    const host = new URL(site).hostname
    return Boolean(host) && host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]'
  } catch {
    return false
  }
}

export function staffMfaRequired(env: Record<string, string | undefined> = process.env): boolean {
  if (env.STAFF_MFA_REQUIRED === 'true') return true
  // Hosted production must fail closed: require TOTP enrolment unless explicitly disabled (which checkProductionEnv refuses).
  return env.STAFF_MFA_REQUIRED !== 'false' && isHostedProductionEnv(env)
}

export async function hasConfirmedFactor(userId: string): Promise<boolean> {
  const row = await db.query.staffMfa.findFirst({ where: eq(staffMfa.userId, userId), columns: { confirmedAt: true } })
  return row?.confirmedAt != null
}

export async function mfaStateFor(userId: string, staffRole: StaffRole | null, sessionToken?: string | null): Promise<MfaState> {
  if (!staffRole) return 'not-staff'
  if (!(await hasConfirmedFactor(userId))) return staffMfaRequired() ? 'needs-enrol' : 'ok'
  if (!sessionToken) return 'needs-verify'
  const session = await db.query.sessions.findFirst({ where: eq(sessions.sessionToken, sessionToken), columns: { mfaVerifiedAt: true } })
  return session?.mfaVerifiedAt ? 'ok' : 'needs-verify'
}

export async function markSessionVerified(sessionToken: string): Promise<void> {
  await db.update(sessions).set({ mfaVerifiedAt: new Date() }).where(eq(sessions.sessionToken, sessionToken))
}

// --- sign-in challenge: a signed, short-lived proof that the password step passed -----------------

function challengeKey(env: Record<string, string | undefined>): Buffer {
  const secret = env.AUTH_SECRET
  if (!secret || secret.length < 16) throw new Error('AUTH_SECRET is required')
  return Buffer.from(hkdfSync('sha256', secret, 'knest-secret-box', 'mfa-challenge', 32))
}

export function signChallenge(userId: string, now = Date.now(), env: Record<string, string | undefined> = process.env): string {
  const body = `${Buffer.from(userId).toString('base64url')}.${now + CHALLENGE_TTL_MS}`
  const sig = createHmac('sha256', challengeKey(env)).update(body).digest('base64url')
  return `${body}.${sig}`
}

/** The user id the challenge was issued for, or null when it is malformed, forged or expired. */
export function readChallenge(token: unknown, now = Date.now(), env: Record<string, string | undefined> = process.env): string | null {
  if (typeof token !== 'string') return null
  const [id, exp, sig] = token.split('.')
  if (!id || !exp || !sig) return null
  const expected = createHmac('sha256', challengeKey(env)).update(`${id}.${exp}`).digest()
  let given: Buffer
  try {
    given = Buffer.from(sig, 'base64url')
  } catch {
    return null
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  if (!/^\d+$/.test(exp) || Number(exp) < now) return null
  return Buffer.from(id, 'base64url').toString('utf8')
}

// --- verification --------------------------------------------------------------------------------

export function normaliseRecoveryCode(input: string): string {
  return input.toLowerCase().replace(/[\s-]/g, '')
}

export function hashRecoveryCode(input: string): string {
  return createHash('sha256').update(normaliseRecoveryCode(input), 'utf8').digest('hex')
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const chars = Array.from({ length: 10 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join('')
    return `${chars.slice(0, 5)}-${chars.slice(5)}`
  })
}

/** A six-digit authenticator code or a single-use recovery code. Each is accepted once. */
export async function verifySecondFactor(userId: string, input: string): Promise<boolean> {
  const row = await db.query.staffMfa.findFirst({ where: eq(staffMfa.userId, userId) })
  if (!row?.confirmedAt) return false

  const compact = input.replace(/\s/g, '')
  if (/^\d{6}$/.test(compact)) {
    let secret: string
    try {
      secret = decryptSecret(row.secretCiphertext, SECRET_PURPOSE)
    } catch {
      return false
    }
    const step = verifyTotp(secret, compact, Date.now(), row.lastUsedStep)
    if (step === null) return false
    // Claim the step atomically: of two simultaneous requests with the same code, one wins.
    const claimed = await db
      .update(staffMfa)
      .set({ lastUsedStep: step })
      .where(and(eq(staffMfa.userId, userId), or(isNull(staffMfa.lastUsedStep), lt(staffMfa.lastUsedStep, step))))
      .returning({ userId: staffMfa.userId })
    return claimed.length === 1
  }

  if (!/^[a-z0-9]{10}$/.test(normaliseRecoveryCode(input))) return false
  const used = await db
    .update(staffRecoveryCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(staffRecoveryCodes.userId, userId), eq(staffRecoveryCodes.codeHash, hashRecoveryCode(input)), isNull(staffRecoveryCodes.usedAt)))
    .returning({ id: staffRecoveryCodes.id })
  return used.length === 1
}

// --- enrolment -----------------------------------------------------------------------------------

export type EnrolmentStart = { ok: true; secret: string; uri: string } | { ok: false; error: string }

/** Creates (or replaces an unfinished) secret. Refuses when a factor is already confirmed. */
export async function beginEnrolment(userId: string, email: string): Promise<EnrolmentStart> {
  if (await hasConfirmedFactor(userId)) return { ok: false, error: 'Two-step verification is already set up for this account.' }
  const secret = generateTotpSecret()
  await db.transaction(async (tx) => {
    await tx.delete(staffMfa).where(eq(staffMfa.userId, userId))
    await tx.insert(staffMfa).values({ userId, secretCiphertext: encryptSecret(secret, SECRET_PURPOSE) })
  })
  return { ok: true, secret, uri: otpauthUri(secret, email) }
}

export type EnrolmentConfirm = { ok: true; recoveryCodes: string[] } | { ok: false; error: string }

export async function confirmEnrolment(userId: string, code: string, sessionToken?: string | null): Promise<EnrolmentConfirm> {
  const row = await db.query.staffMfa.findFirst({ where: eq(staffMfa.userId, userId) })
  if (!row) return { ok: false, error: 'Start setup first.' }
  if (row.confirmedAt) return { ok: false, error: 'Two-step verification is already set up for this account.' }
  const step = verifyTotp(decryptSecret(row.secretCiphertext, SECRET_PURPOSE), code, Date.now(), null)
  if (step === null) return { ok: false, error: 'That code is not right. Check your authenticator app and try the new code.' }

  const recoveryCodes = generateRecoveryCodes()
  await db.transaction(async (tx) => {
    await tx.update(staffMfa).set({ confirmedAt: new Date(), lastUsedStep: step }).where(eq(staffMfa.userId, userId))
    await tx.delete(staffRecoveryCodes).where(eq(staffRecoveryCodes.userId, userId))
    await tx.insert(staffRecoveryCodes).values(recoveryCodes.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })))
    await tx.insert(auditLogs).values({ actorUserId: userId, action: 'staff_mfa_enrolled', entityType: 'user', entityId: userId })
  })
  if (sessionToken) await markSessionVerified(sessionToken)
  return { ok: true, recoveryCodes }
}

export async function unusedRecoveryCodeCount(userId: string): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(staffRecoveryCodes)
    .where(and(eq(staffRecoveryCodes.userId, userId), isNull(staffRecoveryCodes.usedAt)))
  return rows[0]?.n ?? 0
}

/**
 * A super admin clears another person's second factor (a lost phone). The target's sessions are
 * deleted so the old factor state cannot linger, and the reset is audited. Not available on yourself:
 * a stolen super-admin session must not be able to remove its own second factor.
 */
export async function resetStaffMfa(actorId: string, targetEmail: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const target = await db.query.users.findFirst({ where: eq(users.email, targetEmail.trim().toLowerCase()), columns: { id: true, staffRole: true } })
  if (!target) return { ok: false, error: 'We couldn’t find that account.' }
  if (target.id === actorId) return { ok: false, error: 'Ask another super admin to reset your own two-step verification.' }
  const had = await db.query.staffMfa.findFirst({ where: eq(staffMfa.userId, target.id), columns: { userId: true } })
  if (!had) return { ok: false, error: 'That account has no two-step verification to reset.' }

  await db.transaction(async (tx) => {
    await tx.delete(staffMfa).where(eq(staffMfa.userId, target.id))
    await tx.delete(staffRecoveryCodes).where(eq(staffRecoveryCodes.userId, target.id))
    await tx.delete(sessions).where(eq(sessions.userId, target.id))
    await tx.insert(auditLogs).values({
      actorUserId: actorId,
      action: 'staff_mfa_reset',
      entityType: 'user',
      entityId: target.id,
      before: { enrolled: true },
      after: { enrolled: false },
    })
  })
  return { ok: true }
}
