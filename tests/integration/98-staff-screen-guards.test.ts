import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb, createUser, get, login, type Session } from '../support/helpers'

/**
 * Every screen added for the applicant journey and the review console is behind the existing role areas: a role that
 * may not open it, a member with no staff role and a visitor all get a real 404 (or a sign-in redirect), and the
 * navigation lists only what the role may open.
 */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@guards.test`
const ROLES = ['reviewer', 'content_admin', 'program_manager', 'startup_manager', 'mentor_manager', 'lab_admin', 'super_admin'] as const

const sessions: Record<string, Session> = {}
let member: Session

// path -> the staff roles allowed in (super_admin passes everything)
const SCREENS: [string, readonly string[]][] = [
  ['/admin/events', ['content_admin', 'program_manager', 'super_admin']],
  ['/admin/interest', ['content_admin', 'program_manager', 'super_admin']],
  ['/admin/documents', ['program_manager', 'super_admin']],
  ['/admin/applications/compare', ['program_manager', 'reviewer', 'super_admin']],
  ['/admin/members', ['super_admin']],
  ['/admin/audit', ['super_admin']],
  ['/admin/members/staff', ['super_admin']],
  ['/admin/access', ['lab_admin', 'super_admin']],
  ['/admin/access/rooms', ['lab_admin', 'super_admin']],
  ['/admin/access/students', ['lab_admin', 'super_admin']],
  ['/admin/settings', ['super_admin']],
  ['/admin/overview', ROLES],
]

beforeAll(async () => {
  for (const role of ROLES) {
    await createUser({ email: mail(role), platformRole: 'other', staffRole: role })
    sessions[role] = (await login(mail(role)))!
  }
  await createUser({ email: mail('member'), platformRole: 'student' })
  member = (await login(mail('member')))!
})
afterAll(closeDb)

describe('new staff screens', () => {
  it.each(SCREENS)('%s', async (path, allowed) => {
    for (const role of ROLES) {
      const res = await get(path, sessions[role])
      expect(res.status, `${role} on ${path}`).toBe(allowed.includes(role) ? 200 : 404)
    }
    expect((await get(path, member)).status).toBe(404)
    expect([307, 308, 404]).toContain((await get(path)).status)
  })
})

describe('new staff downloads', () => {
  const DOWNLOADS: [string, readonly string[]][] = [
    ['/api/admin/applications/export', ['program_manager', 'super_admin']],
    ['/api/admin/members/export', ['super_admin']],
    ['/api/admin/audit/export', ['super_admin']],
    ['/api/admin/events/1/roster', ['content_admin', 'program_manager', 'super_admin']],
    ['/api/admin/interest/some-program', ['content_admin', 'program_manager', 'super_admin']],
  ]
  it.each(DOWNLOADS)('%s', async (path, allowed) => {
    for (const role of ROLES) {
      const res = await get(path, sessions[role])
      if (allowed.includes(role)) expect(res.status, `${role} on ${path}`).toBe(200)
      else expect(res.status, `${role} on ${path}`).toBe(403)
    }
    expect((await get(path, member)).status).toBe(403)
    expect((await get(path)).status).toBe(401)
  })
})

describe('navigation', () => {
  it('lists the new screens only for roles that may open them', async () => {
    const reviewer = await (await get('/admin/overview', sessions.reviewer!)).text()
    for (const hidden of ['/admin/events', '/admin/documents', '/admin/interest', '/admin/members', '/admin/audit']) expect(reviewer).not.toContain(`href="${hidden}"`)

    const manager = await (await get('/admin/overview', sessions.program_manager!)).text()
    for (const shown of ['/admin/events', '/admin/documents', '/admin/interest', '/admin/applications']) expect(manager).toContain(`href="${shown}"`)
    expect(manager).not.toContain('href="/admin/members"')

    const content = await (await get('/admin/overview', sessions.content_admin!)).text()
    expect(content).toContain('href="/admin/events"')
    expect(content).toContain('href="/admin/interest"')
    expect(content).not.toContain('href="/admin/documents"')
  })
})
