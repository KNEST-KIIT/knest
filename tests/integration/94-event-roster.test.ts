import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'

/**
 * PM-09: staff see who registered for an event, mark who came, and download the roster. Attendance is an audited
 * record per registration (the latest entry wins), so the headcount and the roster always agree.
 */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@roster.test`
const EVENT = 950_000_000 + (stamp % 1000)

let contentAdmin: Session
let manager: Session
let reviewer: Session
let member: Session
let regAsha: string
let regBen: string

const post = (path: string, who: Session | null, body?: unknown) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), origin: new URL(BASE()).origin, ...(who ? { cookie: who.cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

async function register(tag: string, name: string) {
  const userId = await createUser({ email: mail(tag), platformRole: 'student' })
  await db().query("update app.users set name = $1, school = 'School of Biotechnology' where id = $2", [name, userId])
  return (await db().query('insert into app.event_registrations (id, user_id, event_id) values (gen_random_uuid()::text, $1, $2) returning id', [userId, EVENT])).rows[0].id as string
}

const auditCount = async (registrationId: string) =>
  (await db().query("select count(*)::int c from app.audit_logs where entity_type = 'event_registration' and entity_id = $1", [registrationId])).rows[0].c as number

beforeAll(async () => {
  await createUser({ email: mail('content'), platformRole: 'other', staffRole: 'content_admin' })
  await createUser({ email: mail('manager'), platformRole: 'other', staffRole: 'program_manager' })
  await createUser({ email: mail('reviewer'), platformRole: 'other', staffRole: 'reviewer' })
  await createUser({ email: mail('member'), platformRole: 'student' })
  contentAdmin = (await login(mail('content')))!
  manager = (await login(mail('manager')))!
  reviewer = (await login(mail('reviewer')))!
  member = (await login(mail('member')))!
  regAsha = await register('asha', `Asha Rao ${stamp}`)
  regBen = await register('ben', `=cmd|calc ${stamp}`)
})
afterAll(closeDb)

describe('who may open the roster', () => {
  it('is for content admins and program managers; reviewers and members get nothing', async () => {
    for (const who of [contentAdmin, manager]) {
      expect((await get('/admin/events', who)).status).toBe(200)
      expect((await get(`/admin/events/${EVENT}`, who)).status).toBe(200)
    }
    for (const who of [reviewer, member]) {
      expect((await get('/admin/events', who)).status).toBe(404)
      const res = await get(`/admin/events/${EVENT}`, who)
      expect(await res.text()).not.toContain(`Asha Rao ${stamp}`)
      expect(res.status).toBe(404)
    }
    expect((await get(`/api/admin/events/${EVENT}/roster`, reviewer)).status).toBe(403)
    expect((await get(`/api/admin/events/${EVENT}/roster`, member)).status).toBe(403)
    expect((await get(`/api/admin/events/${EVENT}/roster`)).status).toBe(401)
    expect((await post(`/api/admin/events/registrations/${regAsha}/attendance`, member, { attended: true })).status).toBe(403)
    expect((await post(`/api/admin/events/registrations/${regAsha}/attendance`, null, { attended: true })).status).toBe(401)
  })

  it('answers an unknown event with a not-found, not an empty roster', async () => {
    const res = await get('/admin/events/999999999', manager)
    expect(res.status === 404 || (await res.text()).includes('NEXT_HTTP_ERROR_FALLBACK;404')).toBe(true)
  })
})

describe('the roster and attendance', () => {
  it('lists every registrant with their school, and nobody marked yet', async () => {
    const html = await (await get(`/admin/events/${EVENT}`, manager)).text()
    expect(html).toContain(`Asha Rao ${stamp}`)
    expect(html).toContain('School of Biotechnology')
    expect(html).toMatch(/<strong>2<\/strong>\s*registered/)
    expect(html).toMatch(/<strong>0<\/strong>\s*marked as attended/)
  })

  it('marks attendance, records who did it, and is safe to repeat', async () => {
    expect((await post(`/api/admin/events/registrations/${regAsha}/attendance`, contentAdmin, { attended: true })).status).toBe(200)
    expect((await post(`/api/admin/events/registrations/${regAsha}/attendance`, contentAdmin, { attended: true })).status).toBe(200)
    expect(await auditCount(regAsha)).toBe(1)
    const entry = (await db().query("select action, after from app.audit_logs where entity_type = 'event_registration' and entity_id = $1", [regAsha])).rows[0]
    expect(entry.action).toBe('event_attendance_marked')
    expect(entry.after).toMatchObject({ attended: true, eventId: EVENT })

    const html = await (await get(`/admin/events/${EVENT}`, manager)).text()
    expect(html).toMatch(/<strong>1<\/strong>\s*marked as attended/)
  })

  it('can take it back, and the latest entry wins', async () => {
    expect((await post(`/api/admin/events/registrations/${regAsha}/attendance`, manager, { attended: false })).status).toBe(200)
    expect(await auditCount(regAsha)).toBe(2)
    const html = await (await get(`/admin/events/${EVENT}`, manager)).text()
    expect(html).toMatch(/<strong>0<\/strong>\s*marked as attended/)
  })

  it('refuses a non-boolean value and a registration that does not exist', async () => {
    expect((await post(`/api/admin/events/registrations/${regBen}/attendance`, manager, { attended: 'yes' })).status).toBe(400)
    expect((await post('/api/admin/events/registrations/not-a-registration/attendance', manager, { attended: true })).status).toBe(404)
    expect(await auditCount(regBen)).toBe(0)
  })
})

describe('the roster download', () => {
  it('is a spreadsheet with formulas neutralised, and is recorded', async () => {
    const res = await get(`/api/admin/events/${EVENT}/roster`, manager)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/csv')
    expect(res.headers.get('cache-control')).toContain('no-store')
    const text = await res.text()
    expect(text.split('\r\n')[0]).toBe('Name,Email,School,Stage,Registered,Attended')
    expect(text).toContain(`Asha Rao ${stamp}`)
    expect(text).toContain(`'=cmd|calc ${stamp}`)
    expect(text).not.toMatch(/(^|,)=cmd/m)
    const audit = await db().query("select after from app.audit_logs where action = 'event_roster_exported' and entity_id = $1", [String(EVENT)])
    expect(audit.rows[0].after).toMatchObject({ rows: 2 })
  })
})
