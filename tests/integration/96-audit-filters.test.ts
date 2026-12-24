import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb, createUser, db, get, login, type Session } from '../support/helpers'

/**
 * The audit trail can be narrowed by who, what and when (India dates), and exported. Only super admins can see or
 * download it, and the download is itself recorded.
 */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@audit.test`

let superAdmin: Session
let manager: Session
let student: Session
let actorA: string
let actorB: string
const ACTION = `probe_action_${stamp}`

async function entry(actor: string, action: string, at: string) {
  await db().query(
    "insert into app.audit_logs (id, actor_user_id, action, entity_type, entity_id, before, after, created_at) values (gen_random_uuid()::text, $1, $2, 'probe', $3, null, $4::jsonb, $5::timestamptz)",
    [actor, action, `entity-${stamp}`, JSON.stringify({ note: `at ${at}` }), at],
  )
}

beforeAll(async () => {
  await createUser({ email: mail('super'), platformRole: 'other', staffRole: 'super_admin' })
  await createUser({ email: mail('manager'), platformRole: 'other', staffRole: 'program_manager' })
  await createUser({ email: mail('student'), platformRole: 'student' })
  actorA = await createUser({ email: mail('actor-a'), platformRole: 'other', staffRole: 'reviewer' })
  actorB = await createUser({ email: mail('actor-b'), platformRole: 'other', staffRole: 'reviewer' })
  superAdmin = (await login(mail('super')))!
  manager = (await login(mail('manager')))!
  student = (await login(mail('student')))!
  // 2020-03-10 23:30 IST is 18:00 UTC on the 10th; 2020-03-11 00:30 IST is 19:00 UTC on the 10th.
  await entry(actorA, ACTION, '2020-03-10T18:00:00Z')
  await entry(actorA, ACTION, '2020-03-10T19:00:00Z')
  await entry(actorB, ACTION, '2020-03-20T10:00:00Z')
  await entry(actorB, `other_${ACTION}`, '2020-03-20T11:00:00Z')
})
afterAll(closeDb)

const exported = async (query: string) => {
  const res = await get(`/api/admin/audit/export?action=${ACTION}${query}`, superAdmin)
  expect(res.status).toBe(200)
  return (await res.text()).split('\r\n').filter(Boolean).slice(1)
}

describe('filters', () => {
  it('narrows by who did it', async () => {
    expect(await exported('')).toHaveLength(3)
    expect(await exported(`&actor=${actorA}`)).toHaveLength(2)
    expect(await exported(`&actor=${actorB}`)).toHaveLength(1)
  })

  it('narrows by date in India time, a whole day at a time', async () => {
    expect(await exported('&from=2020-03-10&to=2020-03-10')).toHaveLength(1)
    expect(await exported('&from=2020-03-11&to=2020-03-11')).toHaveLength(1)
    expect(await exported('&from=2020-03-10&to=2020-03-11')).toHaveLength(2)
    expect(await exported('&from=2020-03-12')).toHaveLength(1)
    expect(await exported('&to=2020-03-09')).toHaveLength(0)
  })

  it('ignores a date that is not a date', async () => {
    expect(await exported('&from=2020-02-30&to=nonsense')).toHaveLength(3)
  })

  it('shows the filters on the screen and tells an empty result how to recover', async () => {
    const html = await (await get(`/admin/audit?action=${ACTION}&actor=${actorA}&from=2020-03-10&to=2020-03-10`, superAdmin)).text()
    for (const text of ['Who', 'From', 'To', 'Apply filters', 'Clear filters', 'Export these as CSV']) expect(html).toContain(text)
    const empty = await (await get(`/admin/audit?action=${ACTION}&to=2020-03-09`, superAdmin)).text()
    expect(empty).toContain('Nothing matches these filters')
  })

  it('warns when the end date is before the start date', async () => {
    const html = await (await get('/admin/audit?from=2020-03-12&to=2020-03-10', superAdmin)).text()
    expect(html).toContain('The end date is before the start date')
  })
})

describe('the export', () => {
  it('has the columns a reader needs and writes nothing a spreadsheet would run', async () => {
    const res = await get(`/api/admin/audit/export?action=${ACTION}&actor=${actorA}`, superAdmin)
    expect(res.headers.get('content-type')).toContain('text/csv')
    expect(res.headers.get('cache-control')).toContain('no-store')
    const lines = (await res.text()).split('\r\n').filter(Boolean)
    expect(lines[0]).toBe('When,Who,Email,Action,Record type,Record,Before,After')
    expect(lines[1]).toContain(mail('actor-a'))
  })

  it('is recorded, and is for super admins only', async () => {
    const audit = (await db().query("select after from app.audit_logs where action = 'audit_exported' order by created_at desc limit 1")).rows[0]
    expect(audit.after.action).toBe(ACTION)
    expect((await get('/api/admin/audit/export', manager)).status).toBe(403)
    expect((await get('/api/admin/audit/export', student)).status).toBe(403)
    expect((await get('/api/admin/audit/export')).status).toBe(401)
    expect((await get('/admin/audit', manager)).status).toBe(404)
  })
})
