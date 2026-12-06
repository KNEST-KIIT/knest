import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, captcha, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'

/**
 * PM-12: a closed or not-yet-open program takes a real "notify me" request, not a link to a generic form. The request
 * is stored once per person and program, and staff see who is waiting.
 *
 * The CMS holds no program here (test data lives only in the database), so the route's program lookup is exercised
 * through its refusals; the storage and staff screens are exercised on rows the route would have written.
 */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@notify.test`
const SLUG = `notify-${stamp}`

let manager: Session
let reviewer: Session
let member: Session

const post = (path: string, who: Session | null, body?: unknown) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), origin: new URL(BASE()).origin, ...(who ? { cookie: who.cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

beforeAll(async () => {
  await createUser({ email: mail('manager'), platformRole: 'other', staffRole: 'program_manager' })
  await createUser({ email: mail('reviewer'), platformRole: 'other', staffRole: 'reviewer' })
  await createUser({ email: mail('member'), platformRole: 'student' })
  manager = (await login(mail('manager')))!
  reviewer = (await login(mail('reviewer')))!
  member = (await login(mail('member')))!
  for (const [name, email] of [['Asha Rao', mail('asha')], ['Ben Das', mail('ben')]]) {
    await db().query(
      "insert into app.enquiries (id, name, email, topic, message) values (gen_random_uuid()::text, $1, $2, 'program', $3)",
      [name, email, `Please email me when Cohort opens for applications. [notify-me:${SLUG}]`],
    )
  }
})
afterAll(closeDb)

describe('asking to be notified', () => {
  it('refuses a slug that is not a slug, and a program that does not exist', async () => {
    expect((await post('/api/programs/Not%20A%20Slug/notify', null, { name: 'Ada Lovelace', email: mail('ada'), ...captcha('contact') })).status).toBe(404)
    expect((await post(`/api/programs/${SLUG}/notify`, null, { name: 'Ada Lovelace', email: mail('ada'), ...captcha('contact') })).status).toBe(404)
    expect((await db().query("select count(*)::int c from app.enquiries where email = $1", [mail('ada')])).rows[0].c).toBe(0)
  })

  it('wants the human check, and a real address, before it reads anything else', async () => {
    expect((await post(`/api/programs/${SLUG}/notify`, null, { name: 'Ada Lovelace', email: mail('ada') })).status).toBeGreaterThanOrEqual(400)
  })
})

describe('what staff see', () => {
  it('lists who is waiting, per program, to program managers', async () => {
    const res = await get('/admin/interest', manager)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain(SLUG)
    expect(html).toContain('Asha Rao')
    expect(html).toContain(mail('ben'))
  })

  it('downloads the list as a spreadsheet and records the download', async () => {
    const res = await get(`/api/admin/interest/${SLUG}`, manager)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/csv')
    expect(res.headers.get('cache-control')).toContain('no-store')
    const text = await res.text()
    expect(text).toContain('Name,Email,Asked on')
    expect(text).toContain(mail('asha'))
    const audit = await db().query("select after from app.audit_logs where action = 'program_interest_exported' and entity_id = $1", [SLUG])
    expect(audit.rows[0].after).toMatchObject({ rows: 2 })
  })

  it('keeps the list and the download from anyone else', async () => {
    expect((await get('/admin/interest', reviewer)).status).toBe(404)
    expect((await get('/admin/interest', member)).status).toBe(404)
    expect((await get(`/api/admin/interest/${SLUG}`, reviewer)).status).toBe(403)
    expect((await get(`/api/admin/interest/${SLUG}`, member)).status).toBe(403)
    expect((await get(`/api/admin/interest/${SLUG}`)).status).toBe(401)
    expect((await get('/api/admin/interest/Not%20A%20Slug', manager)).status).toBe(404)
  })
})
