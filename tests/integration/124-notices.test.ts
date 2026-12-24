import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@notices.test`
let content: Session
let manager: Session
let lab: Session
let reviewer: Session
let roomId: string
const students: Record<string, string> = {}

const post = (path: string, session: Session | null, body: unknown) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { ...(session ? { cookie: session.cookie } : {}), 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() },
    body: JSON.stringify(body),
  })
const json = async (res: Response) => (await res.json()) as Record<string, unknown>

beforeAll(async () => {
  await createUser({ email: mail('content'), platformRole: 'other', staffRole: 'content_admin' })
  await createUser({ email: mail('manager'), platformRole: 'other', staffRole: 'program_manager' })
  await createUser({ email: mail('lab'), platformRole: 'other', staffRole: 'lab_admin' })
  await createUser({ email: mail('rev'), platformRole: 'other', staffRole: 'reviewer' })
  for (const name of ['s1', 's2', 's3', 'unverified', 'inactive']) students[name] = await createUser({ email: mail(name), platformRole: 'student' })
  students.mentor = await createUser({ email: mail('mentor'), platformRole: 'mentor' })
  await db().query('update app.users set email_verified = null where id = $1', [students.unverified])
  await db().query('update app.users set is_active = false where id = $1', [students.inactive])
  content = (await login(mail('content')))!
  manager = (await login(mail('manager')))!
  lab = (await login(mail('lab')))!
  reviewer = (await login(mail('rev')))!

  // an incubation room holding all of them, so the audience is exactly known whatever else is in the database
  const level = await db().query("insert into app.access_levels (id, name, sort_order) values (gen_random_uuid()::text, $1, 99) returning id", [`Notice room ${stamp}`])
  roomId = level.rows[0].id as string
  for (const id of Object.values(students)) await db().query('insert into app.student_access (user_id, level_id) values ($1, $2)', [id, roomId])
})
afterAll(closeDb)

describe('notices', () => {
  it('counts only people who can be reached, from the same code that sends', async () => {
    const res = await post('/api/admin/notices/preview', content, { audience: 'room', audienceRef: roomId })
    expect(res.status).toBe(200)
    // s1, s2, s3 and the mentor are reachable; the unverified and the deactivated student are not
    expect(await json(res)).toMatchObject({ count: 4, label: `Students in Notice room ${stamp}` })

    const picked = await json(await post('/api/admin/notices/preview', content, { audience: 'selected', audienceEmails: `${mail('s1')}, ${mail('s2').toUpperCase()}\n nobody-${stamp}@notices.test ${mail('s1')}` }))
    expect(picked).toMatchObject({ count: 2, unmatched: [`nobody-${stamp}@notices.test`] })

    await db().query('insert into app.event_registrations (id, user_id, event_id) values (gen_random_uuid()::text, $1, 987654), (gen_random_uuid()::text, $2, 987654)', [students.s1, students.unverified])
    expect(await json(await post('/api/admin/notices/preview', manager, { audience: 'event', audienceRef: '987654' }))).toMatchObject({ count: 1 })
  })

  it('reaches everyone, or chosen kinds of member, and sends a wide audience only against the number reviewed', async () => {
    const preview = '/api/admin/notices/preview'
    const everyone = await json(await post(preview, content, { audience: 'everyone' }))
    // s1, s2, s3, the mentor and the four staff accounts at least; never the unverified or deactivated student
    expect(everyone).toMatchObject({ broad: true })
    expect(everyone.count as number).toBeGreaterThanOrEqual(8)

    const mentors = await json(await post(preview, content, { audience: 'roles', audienceRef: 'mentor' }))
    expect(mentors).toMatchObject({ broad: true })
    expect(mentors.count as number).toBeGreaterThanOrEqual(1)
    const both = await json(await post(preview, content, { audience: 'roles', audienceRef: 'mentor,student,mentor' }))
    expect(both.count as number).toBeGreaterThanOrEqual((mentors.count as number) + 3)
    expect((await post(preview, content, { audience: 'roles', audienceRef: '' })).status).toBe(400)
    expect((await post(preview, content, { audience: 'roles', audienceRef: 'mentor,wizard' })).status).toBe(400)

    // a wide send needs the exact number that was reviewed
    const created = await post('/api/admin/notices', content, { title: `Wide send ${stamp}`, body: 'Hello mentors.', audience: 'roles', audienceRef: 'mentor', sendEmail: false })
    expect(created.status).toBe(201)
    const id = (await json(created)).id as string
    const missing = await post(`/api/admin/notices/${id}/send`, content, {})
    expect(missing.status).toBe(400)
    expect(String((await json(missing)).error)).toContain('Review it again')
    expect((await post(`/api/admin/notices/${id}/send`, content, { confirmedCount: (mentors.count as number) + 1 })).status).toBe(400)
    expect((await db().query('select status from app.notices where id = $1', [id])).rows[0].status).toBe('draft')
    const sent = await post(`/api/admin/notices/${id}/send`, content, { confirmedCount: mentors.count })
    expect(sent.status).toBe(200)
    expect(await json(sent)).toMatchObject({ recipients: mentors.count })
  })

  it('sends a test only to the sender, and links every queued email to its notice', async () => {
    const title = `Test first ${stamp}`
    const created = await post('/api/admin/notices', content, { title, body: 'Check how this looks.', audience: 'room', audienceRef: roomId })
    const id = (await json(created)).id as string

    const test = await post(`/api/admin/notices/${id}/test`, content, {})
    expect(test.status).toBe(200)
    expect(await json(test)).toMatchObject({ to: mail('content') })
    const mine = await db().query("select notice_id from app.email_outbox where to_address = $1 and subject = $2", [mail('content'), `[Test] ${title}`])
    expect(mine.rows).toEqual([{ notice_id: null }])
    // nobody in the audience received anything, and the notice is still a draft
    expect((await db().query("select count(*)::int n from app.email_outbox where subject = $1 and to_address <> $2", [`[Test] ${title}`, mail('content')])).rows[0].n).toBe(0)
    expect((await db().query('select status from app.notices where id = $1', [id])).rows[0].status).toBe('draft')
    // a role without the notices area cannot send tests
    expect((await post(`/api/admin/notices/${id}/test`, reviewer, {})).status).toBeGreaterThanOrEqual(400)

    expect((await post(`/api/admin/notices/${id}/send`, content, {})).status).toBe(200)
    expect((await db().query('select count(*)::int n from app.email_outbox where notice_id = $1', [id])).rows[0].n).toBe(4)
  })

  it('refuses an applicant audience for a program that does not exist', async () => {
    expect((await post('/api/admin/notices/preview', content, { audience: 'program_applicants', audienceRef: '999999' })).status).toBe(400)
    expect((await post('/api/admin/notices/preview', content, { audience: 'program_applicants', audienceRef: 'abc' })).status).toBe(400)
  })

  it('refuses bad input in plain words', async () => {
    const base = { title: 'Hello there', body: 'A message', audience: 'room', audienceRef: roomId }
    expect((await post('/api/admin/notices', content, { ...base, title: 'Hi' })).status).toBe(400)
    expect((await post('/api/admin/notices', content, { ...base, body: '   ' })).status).toBe(400)
    expect((await post('/api/admin/notices', content, { ...base, audience: 'everybody' })).status).toBe(400)
    expect((await post('/api/admin/notices', content, { ...base, audienceRef: '' })).status).toBe(400)
    expect((await post('/api/admin/notices', content, { ...base, audience: 'selected', audienceEmails: 'not-an-address' })).status).toBe(400)
    expect((await post('/api/admin/notices/preview', content, { audience: 'hackathon', audienceRef: 'no-such-hackathon' })).status).toBe(400)
  })

  it('sends once: records who it reached, writes in-app notices and queues the emails, and audits it', async () => {
    const created = await post('/api/admin/notices', content, { title: `Lab closed Friday ${stamp}`, body: 'The workshop is closed on Friday.\nBack on Monday.', audience: 'room', audienceRef: roomId, sendEmail: true })
    expect(created.status).toBe(201)
    const id = (await json(created)).id as string
    expect((await db().query('select status, recipient_count from app.notices where id = $1', [id])).rows[0]).toEqual({ status: 'draft', recipient_count: 0 })

    const sent = await post(`/api/admin/notices/${id}/send`, content, {})
    expect(sent.status).toBe(200)
    expect(await json(sent)).toMatchObject({ recipients: 4 })

    expect((await db().query('select status, recipient_count, sent_by is not null as by from app.notices where id = $1', [id])).rows[0]).toEqual({ status: 'sent', recipient_count: 4, by: true })
    expect((await db().query('select count(*)::int n from app.notice_recipients where notice_id = $1', [id])).rows[0].n).toBe(4)
    const notes = await db().query("select count(*)::int n from app.notifications where type = 'notice' and title = $1", [`Lab closed Friday ${stamp}`])
    expect(notes.rows[0].n).toBe(4)
    const queued = await db().query("select count(*)::int n from app.email_outbox where subject = $1 and status = 'pending'", [`Lab closed Friday ${stamp}`])
    expect(queued.rows[0].n).toBe(4)
    // nobody who cannot be reached was written to
    expect((await db().query('select count(*)::int n from app.notice_recipients where notice_id = $1 and user_id = any($2)', [id, [students.unverified, students.inactive]])).rows[0].n).toBe(0)
    expect((await db().query("select count(*)::int n from app.audit_logs where action = 'notice_sent' and entity_id = $1", [id])).rows[0].n).toBe(1)

    // a second send, and deleting a sent notice, are both refused
    expect((await post(`/api/admin/notices/${id}/send`, content, {})).status).toBe(400)
    expect((await post(`/api/admin/notices/${id}/delete`, content, {})).status).toBe(400)
    expect((await db().query('select count(*)::int n from app.notifications where type = \'notice\' and title = $1', [`Lab closed Friday ${stamp}`])).rows[0].n).toBe(4)
  })

  it('can leave email off, and can delete a draft', async () => {
    const id = (await json(await post('/api/admin/notices', manager, { title: `Quiet notice ${stamp}`, body: 'In-app only.', audience: 'selected', audienceEmails: mail('s1'), sendEmail: false }))).id as string
    expect((await post(`/api/admin/notices/${id}/send`, manager, {})).status).toBe(200)
    expect((await db().query("select count(*)::int n from app.email_outbox where subject = $1", [`Quiet notice ${stamp}`])).rows[0].n).toBe(0)
    expect((await db().query("select count(*)::int n from app.notifications where title = $1", [`Quiet notice ${stamp}`])).rows[0].n).toBe(1)

    const draft = (await json(await post('/api/admin/notices', manager, { title: `Throwaway ${stamp}`, body: 'x', audience: 'selected', audienceEmails: mail('s2') }))).id as string
    expect((await post(`/api/admin/notices/${draft}/delete`, manager, {})).status).toBe(200)
    expect((await db().query('select count(*)::int n from app.notices where id = $1', [draft])).rows[0].n).toBe(0)
  })

  it('does not send to nobody', async () => {
    const id = (await json(await post('/api/admin/notices', content, { title: `Empty audience ${stamp}`, body: 'x', audience: 'selected', audienceEmails: mail('unverified') }))).id as string
    expect((await post('/api/admin/notices/preview', content, { audience: 'selected', audienceEmails: mail('unverified') }))).toBeTruthy()
    const res = await post(`/api/admin/notices/${id}/send`, content, {})
    expect(res.status).toBe(400)
    expect((await db().query('select status from app.notices where id = $1', [id])).rows[0].status).toBe('draft')
  })

  it('is open to content admins and program managers only, on the screens and the API', async () => {
    for (const session of [reviewer, lab]) {
      expect([401, 403, 404]).toContain((await post('/api/admin/notices', session, { title: 'Nope nope', body: 'x', audience: 'all_students' })).status)
      expect((await get('/admin/notices', session)).status).toBe(404)
    }
    expect([401, 403, 404]).toContain((await post('/api/admin/notices', null, { title: 'Nope nope', body: 'x', audience: 'all_students' })).status)
    for (const session of [content, manager]) {
      expect((await get('/admin/notices', session)).status).toBe(200)
      expect((await get('/admin/notices/new', session)).status).toBe(200)
    }
  })

  it('shows the event page a way to email its participants', async () => {
    const html = await (await get('/admin/events/987654', content)).text()
    // an event that exists only through registrations still opens, and carries the shortcut
    expect(html).toContain('/admin/notices/new?audience=event&amp;ref=987654')
  })
})
