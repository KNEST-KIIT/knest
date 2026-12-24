import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, users } from '@/db/schema'
import { requireStaffOrThrow, requireUserOrThrow } from '@/server/auth/guards'
import { deriveAffiliation, isAffiliation, type Affiliation } from '@/lib/affiliation'

/**
 * KIIT affiliation (PM-10). Never a wall: nothing here blocks sign-up or any page. It records what we know, so staff
 * and Community eligibility can use it, and so the institution can report on KIIT members only.
 */

/** Brings the stored value in line with the e-mail evidence. A verified kiit.ac.in address upgrades; nothing lowers. */
export async function syncAffiliation(userId: string, now = new Date()): Promise<Affiliation> {
  const row = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { email: true, emailVerified: true, affiliation: true } })
  if (!row) return 'external'
  const next = deriveAffiliation({ email: row.email, emailVerified: row.emailVerified, current: row.affiliation })
  if (next !== row.affiliation) await db.update(users).set({ affiliation: next, affiliationUpdatedAt: now }).where(eq(users.id, userId))
  return next
}

/** The signed-in member says they study or work at KIIT. Only an external account changes; a verified one is already better. */
export async function declareKiitAffiliation(now = new Date()): Promise<{ ok: true; affiliation: Affiliation }> {
  const user = await requireUserOrThrow()
  const current = await syncAffiliation(user.id, now)
  if (current !== 'external') return { ok: true, affiliation: current }
  await db.update(users).set({ affiliation: 'self_declared', affiliationUpdatedAt: now }).where(eq(users.id, user.id))
  return { ok: true, affiliation: 'self_declared' }
}

/** Staff confirm or correct someone's affiliation. Super admin only (the `users` area); one audit row per change. */
export async function setMemberAffiliation(userId: string, value: unknown, now = new Date()): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireStaffOrThrow('users')
  if (!isAffiliation(value)) return { ok: false, error: 'Choose KIIT (verified), KIIT (self-declared) or outside KIIT.' }
  return db.transaction(async (tx) => {
    const row = await tx.query.users.findFirst({ where: eq(users.id, userId), columns: { affiliation: true } })
    if (!row) return { ok: false as const, error: 'That member doesn’t exist.' }
    if (row.affiliation === value) return { ok: true as const }
    await tx.update(users).set({ affiliation: value, affiliationUpdatedAt: now }).where(eq(users.id, userId))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'member_affiliation_set', entityType: 'user', entityId: userId, before: { affiliation: row.affiliation }, after: { affiliation: value } })
    return { ok: true as const }
  })
}
