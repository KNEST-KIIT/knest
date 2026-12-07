import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDb, createUser, db as pg } from '../support/helpers'

/**
 * PM-03 and PM-17: finishing mentor onboarding puts the profile in front of the team, a mentor is not "vetted"
 * until staff approve (or a published profile is linked), and only the mentors area may decide.
 */

vi.mock('server-only', () => ({}))
let published: unknown = null
vi.mock('@/server/content/mentors', () => ({ getMentorByUserId: async () => published, getMentorBySlug: async () => null }))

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
  ids.mentor = await createUser({ email: `mentor-${stamp}@vetting.test`, platformRole: 'mentor', cost: 4 })
  ids.student = await createUser({ email: `student-${stamp}@vetting.test`, platformRole: 'student', cost: 4 })
  ids.manager = await createUser({ email: `manager-${stamp}@vetting.test`, platformRole: 'student', staffRole: 'mentor_manager', cost: 4 })
  ids.reviewer = await createUser({ email: `reviewer-${stamp}@vetting.test`, platformRole: 'student', staffRole: 'reviewer', cost: 4 })
  await pg().query(`update app.users set organization = 'Acme Ventures' where id = $1`, [ids.mentor])
})

afterAll(async () => {
  await closeDb()
})

describe('finishing mentor onboarding', () => {
  it('marks the profile pending and tells the team, once', async () => {
    const { completeOnboarding } = await import('@/server/onboarding/actions')
    as('mentor')
    expect(await completeOnboarding()).toEqual({ ok: true })
    expect(await completeOnboarding()).toEqual({ ok: true })
    const [row] = await rows(`select mentor_review_status from app.users where id = $1`, [ids.mentor])
    expect(row.mentor_review_status).toBe('pending')
    const inbox = await rows(`select topic, message from app.enquiries where user_id = $1`, [ids.mentor])
    expect(inbox).toHaveLength(1)
    expect(inbox[0].topic).toBe('mentor')
    expect(inbox[0].message).toContain('waiting for review')
  })

  it('leaves a student alone', async () => {
    const { completeOnboarding } = await import('@/server/onboarding/actions')
    as('student')
    await completeOnboarding()
    const [row] = await rows(`select mentor_review_status from app.users where id = $1`, [ids.student])
    expect(row.mentor_review_status).toBeNull()
    expect(await rows(`select 1 from app.enquiries where user_id = $1`, [ids.student])).toHaveLength(0)
  })
})

describe('vetting', () => {
  it('is pending, and not vetted, until staff decide', async () => {
    const { getMentorStanding, isVettedMentor } = await import('@/server/mentors/standing')
    expect(await getMentorStanding(ids.mentor!)).toEqual({ status: 'pending', vetted: false })
    expect(await isVettedMentor(ids.mentor!)).toBe(false)
  })

  it('counts mentors waiting for review', async () => {
    const { countMentorsAwaitingReview } = await import('@/server/mentors/review')
    expect(await countMentorsAwaitingReview()).toBeGreaterThanOrEqual(1)
  })

  it('lets only the mentors area decide', async () => {
    const { reviewMentor } = await import('@/server/mentors/review')
    as('reviewer', 'reviewer')
    await expect(reviewMentor(ids.mentor!, 'approved')).rejects.toMatchObject({ status: 403 })
    as('student')
    await expect(reviewMentor(ids.mentor!, 'approved')).rejects.toMatchObject({ status: 403 })
    as(null)
    await expect(reviewMentor(ids.mentor!, 'approved')).rejects.toMatchObject({ status: 401 })
    const [row] = await rows(`select mentor_review_status from app.users where id = $1`, [ids.mentor])
    expect(row.mentor_review_status).toBe('pending')
  })

  it('approves with an audit row and a notification, and repeating it changes nothing', async () => {
    const { reviewMentor } = await import('@/server/mentors/review')
    const { getMentorStanding } = await import('@/server/mentors/standing')
    as('manager', 'mentor_manager')
    expect(await reviewMentor(ids.mentor!, 'approved')).toEqual({ ok: true })
    expect(await reviewMentor(ids.mentor!, 'approved')).toEqual({ ok: true })
    expect(await getMentorStanding(ids.mentor!)).toEqual({ status: 'approved', vetted: true })
    const audit = await rows(`select action, actor_user_id from app.audit_logs where entity_type = 'user' and entity_id = $1 and action like 'mentor_%'`, [ids.mentor])
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({ action: 'mentor_approved', actor_user_id: ids.manager })
    const notes = await rows(`select 1 from app.notifications where user_id = $1 and title = 'Your mentor profile was approved'`, [ids.mentor])
    expect(notes).toHaveLength(1)
  })

  it('refuses a non-mentor account', async () => {
    const { reviewMentor } = await import('@/server/mentors/review')
    as('manager', 'mentor_manager')
    expect(await reviewMentor(ids.student!, 'approved')).toMatchObject({ ok: false })
  })

  it('shows declined, but a published profile linked to the account wins', async () => {
    const { reviewMentor } = await import('@/server/mentors/review')
    const { getMentorStanding } = await import('@/server/mentors/standing')
    as('manager', 'mentor_manager')
    expect(await reviewMentor(ids.mentor!, 'declined')).toEqual({ ok: true })
    expect(await getMentorStanding(ids.mentor!)).toEqual({ status: 'declined', vetted: false })
    published = { id: 'doc', slug: 'someone' }
    expect(await getMentorStanding(ids.mentor!)).toEqual({ status: 'approved', vetted: true })
    published = null
  })
})
