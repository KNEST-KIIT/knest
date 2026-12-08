import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb, createUser, db, get, login, type Session } from '../support/helpers'

/**
 * PM-05 and PM-06: a reviewer sees who the applicant is, program managers can export the queue (audited, neutralised
 * against formula injection, respecting the filter) and compare two applications side by side. Reviewers cannot export.
 */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@review.test`
const PROGRAM = 940_000_000 + (stamp % 1000)
const OTHER_PROGRAM = PROGRAM + 1

let reviewer: Session
let manager: Session
let superAdmin: Session
let student: Session
let a: string
let b: string
let c: string

async function seed(tag: string, programId: number, status: string, profile: Record<string, unknown> = {}) {
  const userId = await createUser({ email: mail(tag), platformRole: 'student' })
  await db().query(
    'update app.users set name = $1, school = $2, graduation_year = $3, journey_stage = $4, bio = $5, linkedin_url = $6 where id = $7',
    [profile.name ?? tag, profile.school ?? null, profile.year ?? null, profile.stage ?? null, profile.bio ?? null, profile.linkedin ?? null, userId],
  )
  const res = await db().query(
    "insert into app.applications (id, user_id, program_id, status, submitted_at) values (gen_random_uuid()::text, $1, $2, $3::app.application_status, now() - interval '3 days') returning id",
    [userId, programId, status],
  )
  return res.rows[0].id as string
}

beforeAll(async () => {
  await createUser({ email: mail('reviewer'), platformRole: 'other', staffRole: 'reviewer' })
  await createUser({ email: mail('manager'), platformRole: 'other', staffRole: 'program_manager' })
  await createUser({ email: mail('super'), platformRole: 'other', staffRole: 'super_admin' })
  await createUser({ email: mail('student'), platformRole: 'student' })
  reviewer = (await login(mail('reviewer')))!
  manager = (await login(mail('manager')))!
  superAdmin = (await login(mail('super')))!
  student = (await login(mail('student')))!
  a = await seed('asha', PROGRAM, 'submitted', { name: `Asha Rao ${stamp}`, school: 'School of Computer Engineering', year: 2027, stage: 'idea', bio: 'Builds low-cost sensors.', linkedin: 'https://www.linkedin.com/in/asha' })
  b = await seed('ben', PROGRAM, 'under_review', { name: `=HYPERLINK("http://evil.test") ${stamp}`, school: 'School of Law', stage: 'mvp', linkedin: 'javascript:alert(1)' })
  c = await seed('chen', OTHER_PROGRAM, 'submitted', { name: `Chen ${stamp}` })
})
afterAll(closeDb)

describe('the applicant profile on the review page', () => {
  it('shows who the applicant is to a reviewer', async () => {
    const html = await (await get(`/admin/applications/${a}`, reviewer)).text()
    for (const text of ['Applicant', 'School of Computer Engineering', '2027', 'Idea', 'Builds low-cost sensors.', 'LinkedIn (opens in a new tab)', 'None before this one']) expect(html).toContain(text)
  })

  it('never makes a non-web link clickable', async () => {
    const html = await (await get(`/admin/applications/${b}`, reviewer)).text()
    expect(html).not.toContain('javascript:alert(1)')
    expect(html).toContain('None given')
  })

  it('keeps the page from a member who is not staff', async () => {
    const res = await get(`/admin/applications/${a}`, student)
    const html = await res.text()
    expect(html).not.toContain('Builds low-cost sensors.')
    expect(res.status === 404 || html.includes('NEXT_HTTP_ERROR_FALLBACK;404')).toBe(true)
  })
})

describe('exporting the queue', () => {
  it('is for program managers and super admins, not reviewers or members', async () => {
    expect((await get('/api/admin/applications/export', reviewer)).status).toBe(403)
    expect((await get('/api/admin/applications/export', student)).status).toBe(403)
    expect((await get('/api/admin/applications/export')).status).toBe(401)
    expect((await get('/api/admin/applications/export', manager)).status).toBe(200)
    expect((await get('/api/admin/applications/export', superAdmin)).status).toBe(200)
  })

  it('writes the filtered rows, with spreadsheet formulas neutralised and no-store headers', async () => {
    const res = await get(`/api/admin/applications/export?program=${PROGRAM}&q=${stamp}`, manager)
    expect(res.headers.get('content-type')).toContain('text/csv')
    expect(res.headers.get('content-disposition')).toContain('attachment')
    expect(res.headers.get('cache-control')).toContain('no-store')
    const text = await res.text()
    expect(text.split('\r\n')[0]).toBe('Name,Email,School,Graduation year,Stage,Program,Status,Submitted,Waiting days')
    expect(text).toContain(`Asha Rao ${stamp}`)
    expect(text).toContain('School of Computer Engineering')
    // the formula in a name is written as text, never as a formula
    expect(text).toContain(`'=HYPERLINK`)
    expect(text).not.toMatch(/(^|,)=HYPERLINK/m)
    // the other program is filtered out
    expect(text).not.toContain(`Chen ${stamp}`)
  })

  it('records every export with the filters and the row count', async () => {
    const rows = (await db().query("select after from app.audit_logs where action = 'applications_exported' order by created_at desc limit 20")).rows
    expect(rows.some((r) => r.after.programId === PROGRAM && r.after.rows === 2)).toBe(true)
    // a refused export writes nothing
    const before = (await db().query("select count(*)::int c from app.audit_logs where action = 'applications_exported'")).rows[0].c
    await get('/api/admin/applications/export', reviewer)
    expect((await db().query("select count(*)::int c from app.audit_logs where action = 'applications_exported'")).rows[0].c).toBe(before)
  })
})

describe('comparing two applications', () => {
  it('shows both applicants side by side for the same program', async () => {
    const html = await (await get(`/admin/applications/compare?id=${a}&id=${b}`, reviewer)).text()
    expect(html).toContain(`Asha Rao ${stamp}`)
    expect(html).toContain('School of Law')
    expect(html).toContain('Compare applications')
  })

  it('explains itself instead of failing when the choice is not two, or not the same program', async () => {
    expect(await (await get(`/admin/applications/compare?id=${a}`, reviewer)).text()).toContain('Choose two applications')
    expect(await (await get(`/admin/applications/compare?id=${a}&id=${c}`, reviewer)).text()).toContain('Only applications to the same program can be compared')
    expect(await (await get(`/admin/applications/compare?id=${a}&id=${a}`, reviewer)).text()).toContain('two different applications')
  })

  it('is not open to a member who is not staff', async () => {
    const res = await get(`/admin/applications/compare?id=${a}&id=${b}`, student)
    const html = await res.text()
    expect(html).not.toContain(`Asha Rao ${stamp}`)
    expect(res.status === 404 || html.includes('NEXT_HTTP_ERROR_FALLBACK;404')).toBe(true)
  })
})
