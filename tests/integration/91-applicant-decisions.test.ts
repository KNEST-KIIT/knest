import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, decodeMailText, get, login, readMail, uniqueIp, type Session } from '../support/helpers'

/**
 * PM-02 and PM-13: an applicant is told the decision, the team's own words and what to do next, by notification,
 * e-mail and their application page, and an accepted applicant can choose the founder view. The internal note never
 * reaches them.
 */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@decision.test`
const MESSAGE = `Welcome aboard. Start details arrive by email ${stamp}`
const INTERNAL = `INTERNAL-ONLY-${stamp}`

let manager: Session
let reviewer: Session
let applicant: Session
let other: Session
let applicantId: string
let applicationId: string
let waitlistId: string

const post = (path: string, who: Session | null, body?: unknown) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), origin: new URL(BASE()).origin, ...(who ? { cookie: who.cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

async function seed(userId: string, programId: number, status: string) {
  const res = await db().query(
    "insert into app.applications (id, user_id, program_id, status, submitted_at) values (gen_random_uuid()::text, $1, $2, $3::app.application_status, now()) returning id",
    [userId, programId, status],
  )
  return res.rows[0].id as string
}

beforeAll(async () => {
  await createUser({ email: mail('manager'), platformRole: 'other', staffRole: 'program_manager' })
  await createUser({ email: mail('reviewer'), platformRole: 'other', staffRole: 'reviewer' })
  applicantId = await createUser({ email: mail('applicant'), platformRole: 'student' })
  await createUser({ email: mail('other'), platformRole: 'student' })
  manager = (await login(mail('manager')))!
  reviewer = (await login(mail('reviewer')))!
  applicant = (await login(mail('applicant')))!
  other = (await login(mail('other')))!
  applicationId = await seed(applicantId, 930_000_000 + (stamp % 1000), 'interview')
  waitlistId = await seed(await createUser({ email: mail('waiting'), platformRole: 'student' }), 930_000_000 + (stamp % 1000), 'interview')
})
afterAll(closeDb)

describe('the message to the applicant', () => {
  it('refuses a status change from someone who is not staff, and a message that is too long', async () => {
    expect((await post(`/api/admin/applications/${applicationId}/status`, null, { status: 'accepted', message: MESSAGE })).status).toBe(401)
    expect((await post(`/api/admin/applications/${applicationId}/status`, applicant, { status: 'accepted', message: MESSAGE })).status).toBe(403)
    expect((await post(`/api/admin/applications/${applicationId}/status`, manager, { status: 'accepted', message: 'x'.repeat(1501) })).status).toBe(400)
  })

  it('records the message with the decision, and keeps the internal note separate', async () => {
    const res = await post(`/api/admin/applications/${applicationId}/status`, reviewer, { status: 'accepted', note: INTERNAL, message: MESSAGE })
    expect(res.status, await res.clone().text()).toBe(200)
    const audit = await db().query("select after from app.audit_logs where entity_type = 'application' and entity_id = $1 and action = 'application_status_changed'", [applicationId])
    expect(audit.rows[0].after).toMatchObject({ status: 'accepted', note: INTERNAL, applicantMessage: MESSAGE })
  })

  it('puts the message in the in-app notification and not the internal note', async () => {
    const rows = (await db().query('select title, body, href from app.notifications where user_id = $1 and application_id = $2', [applicantId, applicationId])).rows
    expect(rows.length).toBe(1)
    expect(rows[0].body).toContain(MESSAGE)
    expect(JSON.stringify(rows)).not.toContain(INTERNAL)
    expect(rows[0].href).toBe(`/dashboard/applications/${applicationId}`)
  })

  it('sends the message by e-mail with a neutral subject, and not the internal note', async () => {
    let found: { subject: string; text: string } | undefined
    for (let attempt = 0; attempt < 20 && !found; attempt++) {
      for (const m of readMail().filter((x) => x.to.some((t) => t.includes(mail('applicant'))))) {
        const text = decodeMailText(m.body)
        if (text.includes(MESSAGE)) found = { subject: /^subject:\s*(.*)$/im.exec(m.body)?.[1] ?? '', text }
      }
      if (!found) await new Promise((r) => setTimeout(r, 500))
    }
    expect(found, 'no e-mail carried the message').toBeDefined()
    expect(found!.text).not.toContain(INTERNAL)
    expect(found!.subject.toLowerCase()).not.toContain('accepted')
  })

  it('shows the message and next steps on the applicant’s own page, and not to anyone else', async () => {
    const page = await get(`/dashboard/applications/${applicationId}`, applicant)
    expect(page.status).toBe(200)
    const html = await page.text()
    expect(html).toContain('What happens next')
    expect(html).toContain(MESSAGE)
    expect(html).not.toContain(INTERNAL)
    // an accepted student is offered the founder view, never switched silently
    expect(html).toContain('Switch to the founder view')
    const stranger = await get(`/dashboard/applications/${applicationId}`, other)
    const strangerHtml = await stranger.text()
    expect(strangerHtml).not.toContain(MESSAGE)
    expect(stranger.status === 404 || strangerHtml.includes('NEXT_HTTP_ERROR_FALLBACK;404')).toBe(true)
    expect([307, 308, 404]).toContain((await get(`/dashboard/applications/${applicationId}`, null)).status)
  })

  it('shows standard next steps when the team wrote nothing', async () => {
    const res = await post(`/api/admin/applications/${waitlistId}/status`, manager, { status: 'waitlisted' })
    expect(res.status, await res.clone().text()).toBe(200)
    const owner = (await db().query('select user_id from app.applications where id = $1', [waitlistId])).rows[0].user_id as string
    const email = (await db().query('select email from app.users where id = $1', [owner])).rows[0].email as string
    const session = (await login(email))!
    const html = await (await get(`/dashboard/applications/${waitlistId}`, session)).text()
    expect(html).toContain('What happens next')
    expect(html).toContain('See other programs')
    expect(html).not.toContain('Message from the KNEST team')
  })
})

describe('an accepted applicant becomes a founder, by choice', () => {
  it('refuses the switch for an application that is not theirs or not accepted', async () => {
    expect((await post(`/api/applications/${applicationId}/founder`, null)).status).toBe(401)
    expect((await post(`/api/applications/${applicationId}/founder`, other)).status).toBe(400)
    const role = async () => (await db().query('select platform_role from app.users where id = $1', [applicantId])).rows[0].platform_role
    expect(await role()).toBe('student')
    const draftUser = await createUser({ email: mail('stuck'), platformRole: 'student' })
    const pending = await seed(draftUser, 930_000_500 + (stamp % 100), 'under_review')
    const session = (await login(mail('stuck')))!
    expect((await post(`/api/applications/${pending}/founder`, session)).status).toBe(400)
    expect((await db().query('select platform_role from app.users where id = $1', [draftUser])).rows[0].platform_role).toBe('student')
  })

  it('switches the role once they choose, records it, and is safe to repeat', async () => {
    expect((await post(`/api/applications/${applicationId}/founder`, applicant)).status).toBe(200)
    expect((await db().query('select platform_role from app.users where id = $1', [applicantId])).rows[0].platform_role).toBe('founder')
    expect((await post(`/api/applications/${applicationId}/founder`, applicant)).status).toBe(200)
    const audit = await db().query("select count(*)::int c from app.audit_logs where action = 'founder_view_chosen' and entity_id = $1", [applicantId])
    expect(audit.rows[0].c).toBe(1)
  })

  it('does not overwrite a mentor’s role', async () => {
    const mentorId = await createUser({ email: mail('mentor'), platformRole: 'mentor' })
    const app = await seed(mentorId, 930_000_700 + (stamp % 100), 'accepted')
    const session = (await login(mail('mentor')))!
    expect((await post(`/api/applications/${app}/founder`, session)).status).toBe(400)
    expect((await db().query('select platform_role from app.users where id = $1', [mentorId])).rows[0].platform_role).toBe('mentor')
  })
})
