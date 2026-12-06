import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDb, createUser, db as pg } from '../support/helpers'

/**
 * PM-10 (KIIT affiliation) and PM-08 (faculty as a stored role with a referral path). Migration 0019 must also have
 * applied cleanly from zero, which this file would not start without.
 */

vi.mock('server-only', () => ({}))

type Caller = { id: string; staffRole: string | null } | null
let current: Caller = null
vi.mock('@/server/auth/guards', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/server/auth/guards')>()
  const roles = await import('@/server/auth/roles')
  return {
    ...real,
    getSessionUser: async () => current,
    requireUserOrThrow: async () => {
      if (!current) throw new real.UnauthorizedError(401)
      return current
    },
    requireSelf: async (userId: string) => {
      if (!current) throw new real.UnauthorizedError(401)
      if (current.id !== userId) throw new real.UnauthorizedError(403)
      return current
    },
    requireStaffOrThrow: async (area?: string) => {
      if (!current) throw new real.UnauthorizedError(401)
      if (!current.staffRole) throw new real.UnauthorizedError(403)
      if (area && !roles.canAccessArea(current.staffRole as never, area as never)) throw new real.UnauthorizedError(403)
      return current
    },
  }
})

const stamp = Date.now()
const ids: Record<string, string> = {}
const as = (tag: string | null, staffRole: string | null = null) => {
  current = tag ? { id: ids[tag]!, staffRole } : null
}
const rows = async (sql: string, values: unknown[] = []) => (await pg().query(sql, values)).rows

beforeAll(async () => {
  ids.kiit = await createUser({ email: `s${stamp}@kiit.ac.in`, cost: 4 })
  ids.sub = await createUser({ email: `s${stamp}@mail.kiit.ac.in`, cost: 4 })
  ids.lookalike = await createUser({ email: `s${stamp}@kiit.ac.in.evil.test`, cost: 4 })
  ids.outsider = await createUser({ email: `o${stamp}@gmail.test`, cost: 4 })
  ids.unverified = await createUser({ email: `u${stamp}@kiit.ac.in`, cost: 4 })
  await pg().query(`update app.users set email_verified = null where id = $1`, [ids.unverified])
  ids.admin = await createUser({ email: `admin${stamp}@affil.test`, staffRole: 'super_admin', cost: 4 })
  ids.reviewer = await createUser({ email: `rev${stamp}@affil.test`, staffRole: 'reviewer', cost: 4 })
  ids.prof = await createUser({ email: `prof${stamp}@affil.test`, cost: 4 })
  ids.other = await createUser({ email: `other${stamp}@affil.test`, cost: 4 })
})

afterAll(async () => {
  await closeDb()
})

describe('KIIT affiliation', () => {
  it('defaults to external', async () => {
    const [row] = await rows(`select affiliation from app.users where id = $1`, [ids.outsider])
    expect(row.affiliation).toBe('external')
  })

  it('upgrades a verified KIIT address, including subdomains, and nothing else', async () => {
    const { syncAffiliation } = await import('@/server/members/affiliation')
    expect(await syncAffiliation(ids.kiit!)).toBe('kiit_verified')
    expect(await syncAffiliation(ids.sub!)).toBe('kiit_verified')
    expect(await syncAffiliation(ids.lookalike!)).toBe('external')
    expect(await syncAffiliation(ids.outsider!)).toBe('external')
    expect(await syncAffiliation(ids.unverified!)).toBe('external')
    const [row] = await rows(`select affiliation, affiliation_updated_at from app.users where id = $1`, [ids.kiit])
    expect(row.affiliation).toBe('kiit_verified')
    expect(row.affiliation_updated_at).not.toBeNull()
  })

  it('lets a member declare KIIT, without upgrading to verified', async () => {
    const { declareKiitAffiliation } = await import('@/server/members/affiliation')
    as('outsider')
    expect(await declareKiitAffiliation()).toEqual({ ok: true, affiliation: 'self_declared' })
    // A verified member who declares stays verified.
    as('kiit')
    expect(await declareKiitAffiliation()).toEqual({ ok: true, affiliation: 'kiit_verified' })
    as(null)
    await expect(declareKiitAffiliation()).rejects.toMatchObject({ status: 401 })
  })

  it('lets only a super admin set it, with an audit row', async () => {
    const { setMemberAffiliation } = await import('@/server/members/affiliation')
    as('reviewer', 'reviewer')
    await expect(setMemberAffiliation(ids.outsider!, 'kiit_verified')).rejects.toMatchObject({ status: 403 })
    as('admin', 'super_admin')
    expect(await setMemberAffiliation(ids.outsider!, 'nonsense')).toMatchObject({ ok: false })
    expect(await setMemberAffiliation('missing-id', 'external')).toMatchObject({ ok: false })
    expect(await setMemberAffiliation(ids.outsider!, 'external')).toEqual({ ok: true })
    expect(await setMemberAffiliation(ids.outsider!, 'external')).toEqual({ ok: true })
    const audit = await rows(`select before, after from app.audit_logs where entity_type = 'user' and entity_id = $1 and action = 'member_affiliation_set'`, [ids.outsider])
    expect(audit).toHaveLength(1)
    expect(audit[0].before).toEqual({ affiliation: 'self_declared' })
    expect(audit[0].after).toEqual({ affiliation: 'external' })
  })
})

describe('faculty', () => {
  it('is a stored platform role', async () => {
    await pg().query(`update app.users set platform_role = 'faculty' where id = $1`, [ids.prof])
    const [row] = await rows(`select platform_role from app.users where id = $1`, [ids.prof])
    expect(row.platform_role).toBe('faculty')
  })

  it('can send a referral that the team receives, and sees only their own sent messages', async () => {
    const { submitEnquiry } = await import('@/server/enquiries/actions')
    const { listMyEnquiries } = await import('@/server/enquiries/mine')
    expect(await submitEnquiry({ name: 'Prof Test', email: `prof${stamp}@affil.test`, topic: 'referral', message: 'A student team in my department is building a soil sensor.' }, { userId: ids.prof })).toEqual({ ok: true })
    expect(await submitEnquiry({ name: 'Someone', email: `other${stamp}@affil.test`, topic: 'general', message: 'A question that is not the professor’s.' }, { userId: ids.other })).toEqual({ ok: true })

    as('prof')
    const mine = await listMyEnquiries(ids.prof!)
    expect(mine).toHaveLength(1)
    expect(mine[0]).toMatchObject({ topic: 'referral', status: 'new' })
    await expect(listMyEnquiries(ids.other!)).rejects.toMatchObject({ status: 403 })
  })
})
