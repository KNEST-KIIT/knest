import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDb, createUser, db as pg } from '../support/helpers'

/**
 * PM-04: a member asks a vetted mentor for an introduction; the mentor accepts or declines; the requester can
 * withdraw; the staff inbox sees the request and the acceptance; stale requests lapse. The CMS lookup is replaced
 * (no published Mentors document exists in this database) and only the session is stubbed: everything else is the
 * real server module against the real database.
 */

vi.mock('server-only', () => ({}))
vi.mock('@/server/content/mentors', () => ({ getMentorByUserId: async () => null, getMentorBySlug: async () => null }))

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
const ids: Record<string, string> = {}
const as = (tag: string | null) => {
  current = tag ? { id: ids[tag]!, staffRole: null } : null
}
const rows = async (sql: string, values: unknown[] = []) => (await pg().query(sql, values)).rows
const MESSAGE = 'I am validating a campus laundry pickup idea and need advice on pricing.'

let svc: typeof import('@/server/mentors/requests')
const target = (tag: string, extra: Partial<import('@/server/mentors/requests').MentorTarget> = {}) => ({ userId: ids[tag], slug: `slug-${tag}`, name: `Mentor ${tag}`, availability: 'open', ...extra })

beforeAll(async () => {
  svc = await import('@/server/mentors/requests')
  for (const tag of ['asker', 'asker2', 'asker3', 'asker4', 'asker5', 'approved', 'pending', 'declined', 'busy', 'extra']) {
    ids[tag] = await createUser({ email: `${tag}-${stamp}@mentorreq.test`, platformRole: tag.startsWith('asker') ? 'founder' : 'mentor', cost: 4 })
  }
  await pg().query(`update app.users set mentor_review_status = 'approved' where id = any($1)`, [[ids.approved, ids.busy, ids.extra]])
  await pg().query(`update app.users set mentor_review_status = 'declined' where id = $1`, [ids.declined])
})

afterAll(async () => {
  await closeDb()
})

describe('asking a mentor', () => {
  it('refuses a message that says nothing', async () => {
    const res = await svc.requestMentorIntroduction(ids.asker!, target('approved'), { message: 'hi' })
    expect(res).toMatchObject({ ok: false, code: 'invalid' })
  })

  it('does not reveal or accept a mentor the team has not approved', async () => {
    for (const tag of ['pending', 'declined']) {
      const res = await svc.requestMentorIntroduction(ids.asker!, target(tag), { message: MESSAGE })
      expect(res, tag).toMatchObject({ ok: false, code: 'not-found' })
    }
    expect(await rows(`select 1 from app.mentor_requests where mentor_user_id = any($1)`, [[ids.pending, ids.declined]])).toHaveLength(0)
  })

  it('refuses a mentor with no linked account, an unavailable mentor, and yourself', async () => {
    expect(await svc.requestMentorIntroduction(ids.asker!, target('approved', { userId: null }), { message: MESSAGE })).toMatchObject({ ok: false, code: 'not-found' })
    expect(await svc.requestMentorIntroduction(ids.asker!, target('approved', { availability: 'unavailable' }), { message: MESSAGE })).toMatchObject({ ok: false, code: 'not-found' })
    expect(await svc.requestMentorIntroduction(ids.approved!, target('approved'), { message: MESSAGE })).toMatchObject({ ok: false, code: 'invalid' })
  })

  it('stores the request, tells the mentor, and puts a line in the staff inbox', async () => {
    const res = await svc.requestMentorIntroduction(ids.asker!, target('approved'), { need: 'fundraising', message: MESSAGE })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const [row] = await rows(`select status, need, mentor_slug, expires_at > now() + interval '13 days' as long_enough from app.mentor_requests where id = $1`, [res.id])
    expect(row).toMatchObject({ status: 'requested', mentor_slug: 'slug-approved', long_enough: true })
    const notes = await rows(`select type, href from app.notifications where user_id = $1 and type = 'mentor_request_received'`, [ids.approved])
    expect(notes).toHaveLength(1)
    expect(notes[0].href).toBe('/dashboard/mentor-requests')
    const inbox = await rows(`select topic, status, message from app.enquiries where user_id = $1`, [ids.asker])
    expect(inbox).toHaveLength(1)
    expect(inbox[0]).toMatchObject({ topic: 'mentor', status: 'new' })
    expect(inbox[0].message).toContain(res.id)
  })

  it('allows one open request per pair', async () => {
    const again = await svc.requestMentorIntroduction(ids.asker!, target('approved'), { message: MESSAGE })
    expect(again).toMatchObject({ ok: false, code: 'state' })
  })

  it('caps how many requests one member can have waiting', async () => {
    const first = await svc.requestMentorIntroduction(ids.asker2!, target('approved'), { message: MESSAGE })
    const second = await svc.requestMentorIntroduction(ids.asker2!, target('busy'), { message: MESSAGE })
    expect(first.ok && second.ok).toBe(true)
    // A third request waiting (a filler row against an unvetted mentor, so no notification is sent).
    await pg().query(
      `insert into app.mentor_requests (id, requester_id, mentor_user_id, mentor_slug, message, expires_at)
       values (gen_random_uuid()::text, $1, $2, 'filler', 'filler filler filler filler', now() + interval '5 days')`,
      [ids.asker2, ids.pending],
    )
    const fourth = await svc.requestMentorIntroduction(ids.asker2!, target('extra'), { message: MESSAGE })
    expect(fourth).toMatchObject({ ok: false, code: 'state' })
    if (!fourth.ok) expect(fourth.error).toContain('waiting')
  })
})

describe('answering', () => {
  let requestId = ''
  it('lets the mentor accept, notifies the requester and tells the staff to make the introduction', async () => {
    const made = await svc.requestMentorIntroduction(ids.asker3!, target('approved'), { message: MESSAGE })
    expect(made.ok).toBe(true)
    if (!made.ok) return
    requestId = made.id

    as('asker3')
    expect(await svc.answerMentorRequest(requestId, 'accept')).toMatchObject({ ok: false, code: 'state' })

    as('asker4')
    expect(await svc.answerMentorRequest(requestId, 'accept')).toMatchObject({ ok: false, code: 'not-found' })

    as('approved')
    const accepted = await svc.answerMentorRequest(requestId, 'accept', 'Happy to help.')
    expect(accepted).toMatchObject({ ok: true, status: 'accepted' })
    const [row] = await rows(`select status, response, responded_at is not null as answered from app.mentor_requests where id = $1`, [requestId])
    expect(row).toMatchObject({ status: 'accepted', response: 'Happy to help.', answered: true })
    const notes = await rows(`select body from app.notifications where user_id = $1 and type = 'mentor_request_decided'`, [ids.asker3])
    expect(notes).toHaveLength(1)
    expect(notes[0].body).toContain('arrange the introduction')
    const staff = await rows(`select message from app.enquiries where user_id = $1 and message like 'Mentor request accepted%'`, [ids.asker3])
    expect(staff).toHaveLength(1)

    // A second answer is refused: a request is answered once.
    expect(await svc.answerMentorRequest(requestId, 'decline')).toMatchObject({ ok: false, code: 'state' })
  })

  it('lets the mentor decline with a note', async () => {
    const made = await svc.requestMentorIntroduction(ids.asker4!, target('approved'), { message: MESSAGE })
    expect(made.ok).toBe(true)
    if (!made.ok) return
    as('approved')
    expect(await svc.answerMentorRequest(made.id, 'decline', 'Not my area.')).toMatchObject({ ok: true, status: 'declined' })
    const [row] = await rows(`select status, response from app.mentor_requests where id = $1`, [made.id])
    expect(row).toMatchObject({ status: 'declined', response: 'Not my area.' })
  })

  it('lets the requester withdraw, and nobody else', async () => {
    const made = await svc.requestMentorIntroduction(ids.asker5!, target('approved'), { message: MESSAGE })
    expect(made.ok).toBe(true)
    if (!made.ok) return
    as('approved')
    expect(await svc.answerMentorRequest(made.id, 'withdraw')).toMatchObject({ ok: false, code: 'state' })
    as('asker5')
    expect(await svc.answerMentorRequest(made.id, 'withdraw')).toMatchObject({ ok: true, status: 'withdrawn' })
  })

  it('rejects an unknown action and an unknown request', async () => {
    as('approved')
    expect(await svc.answerMentorRequest(requestId, 'bless')).toMatchObject({ ok: false, code: 'invalid' })
    expect(await svc.answerMentorRequest('does-not-exist', 'accept')).toMatchObject({ ok: false, code: 'not-found' })
  })

  it('needs a session', async () => {
    as(null)
    await expect(svc.answerMentorRequest(requestId, 'accept')).rejects.toMatchObject({ status: 401 })
  })
})

describe('expiry and lists', () => {
  it('lapses a request nobody answered and tells the requester', async () => {
    await pg().query(`delete from app.mentor_requests where requester_id = $1`, [ids.asker])
    const made = await svc.requestMentorIntroduction(ids.asker!, target('busy'), { message: MESSAGE })
    expect(made.ok).toBe(true)
    if (!made.ok) return
    await pg().query(`update app.mentor_requests set expires_at = now() - interval '1 minute' where id = $1`, [made.id])
    expect(await svc.expireStaleRequests()).toBeGreaterThanOrEqual(1)
    const [row] = await rows(`select status from app.mentor_requests where id = $1`, [made.id])
    expect(row.status).toBe('expired')
    const notes = await rows(`select title from app.notifications where user_id = $1 and type = 'mentor_request_decided' and title like '%no answer%'`, [ids.asker])
    expect(notes).toHaveLength(1)
    // Running it again changes nothing.
    expect(await svc.expireStaleRequests()).toBe(0)
  })

  it('lists each side only its own requests, open ones first for the mentor', async () => {
    const sent = await svc.listSentRequests(ids.asker3!)
    expect(sent.length).toBeGreaterThan(0)
    const received = await svc.listReceivedRequests(ids.approved!)
    expect(received.length).toBeGreaterThan(0)
    const firstClosed = received.findIndex((r) => r.status !== 'requested')
    const lastOpen = received.map((r) => r.status).lastIndexOf('requested')
    if (firstClosed >= 0 && lastOpen >= 0) expect(lastOpen).toBeLessThan(firstClosed)
    expect(await svc.countOpenReceived(ids.pending!)).toBeGreaterThanOrEqual(1)
  })
})
