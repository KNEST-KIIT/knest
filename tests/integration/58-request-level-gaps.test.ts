import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, expectNotFound, get, login, uniqueIp, type Session } from '../support/helpers'
import { payloadClient } from '../support/payload'

/**
 * Audit Q-06: request-level coverage for three surfaces that only had one-line references.
 *  - POST /api/notifications/[id]/read is owner-only
 *  - GET /events/[slug]/calendar.ics returns a valid VEVENT for a published event and nothing for a draft
 *  - GET /dashboard/judging/[slug] sends a stranger to sign-in and answers 404 for an unknown event
 *
 * Not covered here: a judge seeing only their own scoring queue. That needs a hackathon, a team and a judge
 * assignment; it stays in the unit test src/server/hackathons/hackathons.test.ts.
 */

const stamp = Date.now()
const DAY = 24 * 60 * 60 * 1000
const ownerMail = `notice-owner-${stamp}@gaps.test`
const otherMail = `notice-other-${stamp}@gaps.test`
let owner: Session
let other: Session
let ownerId: string
let publishedSlug: string
let draftSlug: string
const publishedTitle = `Calendar Workshop ${stamp}`

const markRead = (id: string, who?: Session) =>
  fetch(`${BASE()}/api/notifications/${id}/read`, {
    method: 'POST',
    headers: { 'x-forwarded-for': uniqueIp(), ...(who ? { cookie: who.cookie } : {}) },
  })

async function onboarded(email: string): Promise<string> {
  const id = await createUser({ email, platformRole: 'student' })
  await db().query('update app.users set onboarding_completed_at = now() where id = $1', [id])
  return id
}

beforeAll(async () => {
  ownerId = await onboarded(ownerMail)
  await onboarded(otherMail)
  owner = (await login(ownerMail))!
  other = (await login(otherMail))!

  const payload = await payloadClient()
  const published = await payload.create({
    collection: 'events',
    data: {
      title: publishedTitle,
      summary: 'Created by the request-level gap suite',
      startsAt: new Date(Date.now() + 6 * DAY).toISOString(),
      endsAt: new Date(Date.now() + 6 * DAY + 2 * 60 * 60 * 1000).toISOString(),
      location: 'Campus 6, Room 204',
      _status: 'published',
    } as never,
    overrideAccess: true,
  })
  publishedSlug = (published as { slug: string }).slug
  const draft = await payload.create({
    collection: 'events',
    data: { title: `Unpublished Session ${stamp}`, summary: 'Draft', startsAt: new Date(Date.now() + 7 * DAY).toISOString(), _status: 'draft' } as never,
    overrideAccess: true,
    draft: true,
  })
  draftSlug = (draft as { slug: string }).slug
})
afterAll(closeDb)

describe('POST /api/notifications/[id]/read', () => {
  async function seedNotice(): Promise<string> {
    const res = await db().query(
      `insert into app.notifications (id, user_id, type, title, body) values (gen_random_uuid()::text, $1, 'event_registered', 'Seeded notice', 'For the gap suite') returning id`,
      [ownerId],
    )
    return res.rows[0].id as string
  }
  const readAt = async (id: string) => (await db().query('select read_at from app.notifications where id = $1', [id])).rows[0].read_at as Date | null

  it('asks a stranger to sign in and leaves the notice unread', async () => {
    const id = await seedNotice()
    const res = await markRead(id)
    expect(res.status).toBe(401)
    expect(await readAt(id)).toBeNull()
  })

  it('refuses another member and leaves the notice unread', async () => {
    const id = await seedNotice()
    const res = await markRead(id, other)
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('Notification not found.')
    expect(await readAt(id)).toBeNull()
  })

  it('lets the owner mark it read', async () => {
    const id = await seedNotice()
    const res = await markRead(id, owner)
    expect(res.status).toBe(200)
    expect(await readAt(id)).not.toBeNull()
  })

  it('answers cleanly for an id that does not exist', async () => {
    const res = await markRead('00000000-0000-0000-0000-000000000000', owner)
    expect(res.status).toBe(400)
  })
})

describe('GET /events/[slug]/calendar.ics', () => {
  it('returns a valid single-event calendar for a published event', async () => {
    const res = await get(`/events/${publishedSlug}/calendar.ics`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/^text\/calendar/)
    expect(res.headers.get('content-disposition')).toContain('.ics')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    const body = await res.text()
    const lines = body.split(/\r?\n/)
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(body).toContain('BEGIN:VEVENT')
    expect(body).toContain('END:VEVENT')
    expect(lines.filter(Boolean).at(-1)).toBe('END:VCALENDAR')
    expect(body).toMatch(/UID:event-\d+@/)
    expect(body).toMatch(/DTSTART:\d{8}T\d{6}Z/)
    expect(body).toContain(`SUMMARY:${publishedTitle}`)
    expect(body).toContain(`/events/${publishedSlug}`)
  })

  it('has no file for a draft or an unknown event', async () => {
    expect((await get(`/events/${draftSlug}/calendar.ics`)).status).toBe(404)
    expect((await get(`/events/does-not-exist-${stamp}/calendar.ics`)).status).toBe(404)
  })
})

describe('GET /dashboard/judging/[slug]', () => {
  it('sends a signed-out visitor to sign in, remembering where they were going', async () => {
    const res = await get('/dashboard/judging/some-hackathon')
    expect([302, 303, 307, 308]).toContain(res.status)
    const location = res.headers.get('location') ?? ''
    expect(location).toContain('/login')
    expect(decodeURIComponent(location)).toContain('/dashboard/judging/some-hackathon')
  })

  it('answers 404 to a signed-in member for an event that does not exist', async () => {
    await expectNotFound(await get(`/dashboard/judging/no-such-hackathon-${stamp}`, owner))
  })
})
