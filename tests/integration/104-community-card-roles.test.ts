import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDb, createUser, db as pg } from '../support/helpers'

/** PM-17 in the Community: a self-declared mentor is a plain "Member" on a directory card until the team approves them. */

vi.mock('server-only', () => ({}))

type Caller = { id: string; staffRole: string | null } | null
let current: Caller = null
vi.mock('@/server/auth/guards', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/server/auth/guards')>()
  return {
    ...real,
    getSessionUser: async () => current,
    requireUserOrThrow: async () => {
      if (!current) throw new real.UnauthorizedError(401)
      return current
    },
  }
})

const stamp = Date.now()
const TAG = `mc${stamp}`
const ids: Record<string, string> = {}

beforeAll(async () => {
  for (const [tag, role] of [['viewer', 'student'], ['pending', 'mentor'], ['approved', 'mentor'], ['founder', 'founder']] as const) {
    ids[tag] = await createUser({ email: `${tag}-${stamp}@cardroles.test`, platformRole: role, cost: 4 })
    await pg().query(`insert into app.community_member_state (user_id, confirmed_18_at, consent_at, joined_at) values ($1, now(), now(), now() - interval '30 days')`, [ids[tag]])
    await pg().query(`update app.users set skills = $2 where id = $1`, [ids[tag], [TAG]])
  }
  await pg().query(`update app.users set mentor_review_status = 'approved' where id = $1`, [ids.approved])
})

afterAll(async () => {
  await closeDb()
})

describe('directory card roles', () => {
  it('labels only approved mentors as mentors', async () => {
    const { listMembers } = await import('@/server/community/directory')
    const { parseDirectoryFilters } = await import('@/lib/community/cofounder')
    current = { id: ids.viewer!, staffRole: null }
    const res = await listMembers(parseDirectoryFilters({ skill: TAG }), null)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const role = (tag: string) => res.members.find((m) => m.id === ids[tag])?.role
    expect(role('pending')).toBe('other')
    expect(role('approved')).toBe('mentor')
    expect(role('founder')).toBe('founder')
  })
})
