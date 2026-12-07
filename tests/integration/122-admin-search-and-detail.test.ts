import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, expectNotFound, get, login, uniqueIp, type Session } from '../support/helpers'

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@search.test`
let superAdmin: Session
let reviewer: Session
let member: Session
let targetId: string

const search = (q: string, session: Session | null) =>
  fetch(`${BASE()}/api/admin/search?q=${encodeURIComponent(q)}`, { headers: { ...(session ? { cookie: session.cookie } : {}), 'x-forwarded-for': uniqueIp() } })

beforeAll(async () => {
  await createUser({ email: mail('boss'), platformRole: 'other', staffRole: 'super_admin' })
  await createUser({ email: mail('rev'), platformRole: 'other', staffRole: 'reviewer' })
  await createUser({ email: mail('plain'), platformRole: 'student' })
  targetId = await createUser({ email: mail('findme-zyx'), platformRole: 'student' })
  superAdmin = (await login(mail('boss')))!
  reviewer = (await login(mail('rev')))!
  member = (await login(mail('plain')))!
})
afterAll(closeDb)

describe('staff search', () => {
  it('finds a person for a super admin, with a link to the account', async () => {
    const res = await search('findme-zyx', superAdmin)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { people?: { href: string; subtitle: string }[] }
    expect(body.people?.some((p) => p.href === `/admin/members/${targetId}` && p.subtitle.includes('findme-zyx'))).toBe(true)
  })

  it('shows a reviewer only the groups their role may open', async () => {
    const res = await search('findme-zyx', reviewer)
    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body.people).toBeUndefined()
    expect(body.enquiries).toBeUndefined()
  })

  it('answers nothing for a one-letter query, and refuses members and visitors', async () => {
    expect(await (await search('f', superAdmin)).json()).toEqual({})
    expect((await search('findme', member)).status).toBe(403)
    expect((await search('findme', null)).status).toBe(403)
  })

  it('treats a wildcard as plain text', async () => {
    const body = (await (await search('%%', superAdmin)).json()) as { people?: unknown[] }
    expect(body.people ?? []).toHaveLength(0)
  })
})

describe('applications board', () => {
  it('renders the stages for a reviewer and a super admin, and stays closed to members', async () => {
    for (const session of [superAdmin, reviewer]) {
      const res = await get('/admin/applications?view=board', session)
      expect(res.status).toBe(200)
      const html = await res.text()
      expect(html).toContain('Applications by stage')
      expect(html).toContain('Under review')
    }
    expect((await get('/admin/applications?view=board', member)).status).toBe(404)
  })
})

describe('account detail', () => {
  it('opens for a super admin and carries no profile text', async () => {
    await db().query("update app.users set bio = 'PRIVATE-BIO-TEXT' where id = $1", [targetId])
    const res = await get(`/admin/members/${targetId}`, superAdmin)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('findme-zyx')
    expect(html).not.toContain('PRIVATE-BIO-TEXT')
  })

  it('is a 404 for a reviewer, a member, a visitor and an unknown id', async () => {
    expect((await get(`/admin/members/${targetId}`, reviewer)).status).toBe(404)
    expect((await get(`/admin/members/${targetId}`, member)).status).toBe(404)
    expect([307, 308, 404]).toContain((await get(`/admin/members/${targetId}`)).status)
    await expectNotFound(await get('/admin/members/not-a-real-id', superAdmin))
  })
})
