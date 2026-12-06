import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'

/**
 * PM-15 and the member-management gaps: the members list shows role, stage, school, joined and last active, filters by
 * them, exports (audited), and records the reason typed for a deactivation or a role change. Erasure is offered to super
 * admins only and still needs the address typed back.
 */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@members.test`
const SCHOOL = `School of Marine Studies ${stamp}`

let superAdmin: Session
let manager: Session
let student: Session
const ids: Record<string, string> = {}

const post = (path: string, who: Session | null, body?: unknown) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), origin: new URL(BASE()).origin, ...(who ? { cookie: who.cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

beforeAll(async () => {
  await createUser({ email: mail('super'), platformRole: 'other', staffRole: 'super_admin' })
  await createUser({ email: mail('manager'), platformRole: 'other', staffRole: 'program_manager' })
  await createUser({ email: mail('student'), platformRole: 'student' })
  for (const [tag, role, stage] of [['mentor1', 'mentor', null], ['founder1', 'founder', 'mvp'], ['founder2', 'founder', 'idea']] as const) {
    ids[tag] = await createUser({ email: mail(tag), platformRole: role })
    await db().query('update app.users set school = $1, journey_stage = $2::app.journey_stage where id = $3', [SCHOOL, stage, ids[tag]])
  }
  await db().query("update app.users set email_verified = null where id = $1", [ids.founder2])
  superAdmin = (await login(mail('super')))!
  manager = (await login(mail('manager')))!
  student = (await login(mail('student')))!
})
afterAll(closeDb)

const csv = async (query: string) => {
  const res = await get(`/api/admin/members/export?q=${stamp}${query}`, superAdmin)
  expect(res.status).toBe(200)
  const lines = (await res.text()).split('\r\n').filter(Boolean)
  return { header: lines[0], rows: lines.slice(1) }
}

describe('filters', () => {
  it('filters the export by role, stage, school and verification, exactly as the screen does', async () => {
    expect((await csv(`&school=${encodeURIComponent(SCHOOL)}`)).rows).toHaveLength(3)
    expect((await csv(`&school=${encodeURIComponent(SCHOOL)}&role=founder`)).rows).toHaveLength(2)
    expect((await csv(`&school=${encodeURIComponent(SCHOOL)}&role=mentor`)).rows).toHaveLength(1)
    expect((await csv(`&school=${encodeURIComponent(SCHOOL)}&stage=mvp`)).rows).toHaveLength(1)
    expect((await csv(`&school=${encodeURIComponent(SCHOOL)}&verified=no`)).rows).toHaveLength(1)
    expect((await csv(`&school=${encodeURIComponent(SCHOOL)}&verified=yes`)).rows).toHaveLength(2)
    expect((await csv('&staff=1')).rows).toHaveLength(2)
  })

  it('ignores a filter value the database does not know instead of failing', async () => {
    expect((await csv(`&school=${encodeURIComponent(SCHOOL)}&role=emperor&stage=rocket&verified=maybe`)).rows).toHaveLength(3)
  })

  it('shows the columns an operator needs on the screen', async () => {
    const html = await (await get(`/admin/members?q=${stamp}&school=${encodeURIComponent(SCHOOL)}`, superAdmin)).text()
    for (const text of ['Role and stage', 'School', 'Joined', 'Last active', 'Never signed in', SCHOOL, 'Email not verified', 'Export as CSV']) expect(html).toContain(text)
    expect(html).toContain('Erase data')
  })

  it('shows an empty result with a way back, not a blank screen', async () => {
    const html = await (await get(`/admin/members?q=${stamp}&school=Nowhere`, superAdmin)).text()
    expect(html).toContain('No account matches these filters')
    expect(html).toContain('Clear filters')
  })

  it('reports when someone last signed in', async () => {
    const { header, rows } = await csv('&staff=1')
    expect(header).toContain('Last active')
    // super and manager both signed in during setup
    for (const row of rows) expect(row.split(',').at(-1)).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })
})

describe('the export', () => {
  it('is for super admins only, and recorded', async () => {
    expect((await get('/api/admin/members/export', manager)).status).toBe(403)
    expect((await get('/api/admin/members/export', student)).status).toBe(403)
    expect((await get('/api/admin/members/export')).status).toBe(401)
    const audit = await db().query("select after from app.audit_logs where action = 'members_exported' order by created_at desc limit 1")
    expect(audit.rows[0].after.rows).toBeGreaterThan(0)
  })
})

describe('reasons on account changes', () => {
  it('records the reason with a deactivation and a reactivation', async () => {
    const id = ids.founder1!
    expect((await post(`/api/admin/members/${id}/active`, superAdmin, { isActive: false, reason: 'Left the institute' })).status).toBe(200)
    expect((await post(`/api/admin/members/${id}/active`, superAdmin, { isActive: true })).status).toBe(200)
    const rows = (await db().query("select action, after from app.audit_logs where entity_type = 'user' and entity_id = $1 order by created_at", [id])).rows
    expect(rows[0]).toMatchObject({ action: 'account_deactivated', after: { isActive: false, reason: 'Left the institute' } })
    expect(rows[1]).toMatchObject({ action: 'account_reactivated', after: { isActive: true, reason: null } })
  })

  it('records the reason with a role change, bounded in length', async () => {
    const id = ids.mentor1!
    const reason = 'Runs the mentor desk. ' + 'x'.repeat(900)
    expect((await post(`/api/admin/members/${id}/staff-role`, superAdmin, { staffRole: 'mentor_manager', reason })).status).toBe(200)
    const row = (await db().query("select after from app.audit_logs where action = 'staff_role_changed' and entity_id = $1", [id])).rows[0]
    expect(row.after.staffRole).toBe('mentor_manager')
    expect(row.after.reason.startsWith('Runs the mentor desk.')).toBe(true)
    expect(row.after.reason.length).toBe(500)
  })

  it('still refuses anyone who is not a super admin', async () => {
    expect((await post(`/api/admin/members/${ids.founder2}/active`, manager, { isActive: false, reason: 'x' })).status).toBe(403)
    expect((await post(`/api/admin/members/${ids.founder2}/staff-role`, student, { staffRole: 'reviewer', reason: 'x' })).status).toBe(403)
  })
})

describe('erasing a person’s data', () => {
  it('is offered only to super admins, and needs the address typed back', async () => {
    const id = ids.founder2!
    expect((await post(`/api/admin/members/${id}/anonymise`, manager, { confirmEmail: mail('founder2') })).status).toBe(403)
    expect((await post(`/api/admin/members/${id}/anonymise`, superAdmin, { confirmEmail: 'someone-else@members.test' })).status).toBe(400)
    expect((await db().query('select name from app.users where id = $1', [id])).rows[0].name).not.toBe('Former member')
    expect((await post(`/api/admin/members/${id}/anonymise`, superAdmin, { confirmEmail: ` ${mail('founder2').toUpperCase()} ` })).status).toBe(200)
    expect((await db().query('select name from app.users where id = $1', [id])).rows[0].name).toBe('Former member')
  })

  it('does not offer erasure to a manager, who cannot open the screen at all', async () => {
    const res = await get('/admin/members', manager)
    expect(res.status).toBe(404)
  })
})
