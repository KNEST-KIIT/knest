import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, expectNotFound, get, login, uniqueIp, type Session } from '../support/helpers'

/** Student ventures with public pages, public profiles, and the staff takedown. */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@ventures.test`
let owner: Session
let other: Session
let content: Session
let reviewer: Session
const ids: Record<string, string> = {}

const post = (path: string, who: Session | null, body: unknown = {}) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), ...(who ? { cookie: who.cookie } : {}) },
    body: JSON.stringify(body),
  })
const json = async (res: Response) => ({ status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> })
const act = (id: string, who: Session | null, action: string, rest: Record<string, unknown> = {}) => post(`/api/ventures/${id}`, who, { action, ...rest })

beforeAll(async () => {
  for (const tag of ['owner', 'other']) {
    ids[tag] = await createUser({ email: mail(tag), platformRole: 'student' })
    await db().query("update app.users set name = $2, school = 'School of Engineering', graduation_year = 2028, skills = '{rust,design}', onboarding_completed_at = now(), journey_stage = 'idea' where id = $1", [ids[tag], `Student ${tag}`])
  }
  await createUser({ email: mail('content'), platformRole: 'other', staffRole: 'content_admin' })
  await createUser({ email: mail('rev'), platformRole: 'other', staffRole: 'reviewer' })
  owner = (await login(mail('owner')))!
  other = (await login(mail('other')))!
  content = (await login(mail('content')))!
  reviewer = (await login(mail('rev')))!
})
afterAll(closeDb)

describe('ventures', () => {
  it('creates a draft, with an address made from the name, and keeps it off the public site', async () => {
    const created = await json(await post('/api/ventures', owner, { name: `Rocket Fuel ${stamp}`, tagline: 'Faster rockets', story: 'Line one.\nLine two.', stage: 'building', template: 'info' }))
    expect(created.status).toBe(201)
    ids.v1 = created.body.id as string
    expect(created.body.slug).toBe(`rocket-fuel-${stamp}`)
    expect((await get(`/v/${created.body.slug}`)).status).toBe(404) // a draft is not public
    expect((await get('/ventures')).status).toBe(200)
    expect(await (await get('/ventures')).text()).not.toContain(`Rocket Fuel ${stamp}`)
  })

  it('refuses bad input, taken addresses and more than five ventures', async () => {
    expect((await post('/api/ventures', owner, { name: 'x' })).status).toBe(400)
    expect((await post('/api/ventures', owner, { name: 'Fine name', websiteUrl: 'javascript:alert(1)' })).status).toBe(400)
    expect((await post('/api/ventures', owner, { name: 'Fine name', launchOn: '2026-02-30' })).status).toBe(400)
    expect((await post('/api/ventures', owner, { name: 'Fine name', contactEmail: 'not-an-email' })).status).toBe(400)
    expect((await post('/api/ventures', owner, { name: 'Fine name', slug: 'Bad Slug!' })).status).toBe(400)
    expect((await post('/api/ventures', other, { name: 'Someone Else', slug: `rocket-fuel-${stamp}` })).status).toBe(400) // address already taken
    expect((await post('/api/ventures', null, { name: 'Anonymous' })).status).toBe(401)
    for (let i = 0; i < 4; i++) expect((await post('/api/ventures', owner, { name: `Extra ${i} ${stamp}` })).status).toBe(201)
    expect((await post('/api/ventures', owner, { name: `One too many ${stamp}` })).status).toBe(400)
  })

  it('publishes only a page that says something, and shows each page style', async () => {
    const empty = await json(await post('/api/ventures', other, { name: `Silent ${stamp}` }))
    expect((await act(empty.body.id as string, other, 'publish')).status).toBe(400) // no tagline or story
    const soon = await json(await post('/api/ventures', other, { name: `Soon ${stamp}`, tagline: 'Coming', template: 'releasing_soon' }))
    expect((await act(soon.body.id as string, other, 'publish')).status).toBe(400) // needs a launch date
    const contact = await json(await post('/api/ventures', other, { name: `Contact ${stamp}`, tagline: 'Talk to us', template: 'contact' }))
    expect((await act(contact.body.id as string, other, 'publish')).status).toBe(400) // needs an email

    expect((await act(ids.v1!, owner, 'publish')).status).toBe(200)
    const page = await get(`/v/rocket-fuel-${stamp}`)
    expect(page.status).toBe(200)
    const html = await page.text()
    expect(html).toContain(`Rocket Fuel ${stamp}`)
    expect(html).toContain('Faster rockets')
    expect(html).toContain('Student owner')
    expect(await (await get('/ventures')).text()).toContain(`Rocket Fuel ${stamp}`)

    expect((await post(`/api/ventures/${soon.body.id}`, other, { action: 'update', venture: { name: `Soon ${stamp}`, tagline: 'Coming', template: 'releasing_soon', launchOn: '2030-01-15' } })).status).toBe(200)
    expect((await act(soon.body.id as string, other, 'publish')).status).toBe(200)
    expect(await (await get(`/v/soon-${stamp}`)).text()).toContain('15 January 2030')

    expect((await post(`/api/ventures/${contact.body.id}`, other, { action: 'update', venture: { name: `Contact ${stamp}`, tagline: 'Talk to us', template: 'contact', contactEmail: 'hello@example.test' } })).status).toBe(200)
    expect((await act(contact.body.id as string, other, 'publish')).status).toBe(200)
    expect(await (await get(`/v/contact-${stamp}`)).text()).toContain('mailto:hello@example.test')
    // the contact address of a page that did not choose the contact style is never shown
    expect(await (await get(`/v/rocket-fuel-${stamp}`)).text()).not.toContain('mailto:')
  })

  it('treats the text as text, never as markup', async () => {
    const v = await json(await post('/api/ventures', other, { name: `Markup ${stamp}`, tagline: '<img src=x onerror=alert(1)>', story: '<script>alert(1)</script>' }))
    await act(v.body.id as string, other, 'publish')
    const html = await (await get(`/v/markup-${stamp}`)).text()
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;script&gt;')
  })

  it('lets only the owner edit, change or delete a venture, and fixes the address once public', async () => {
    expect((await act(ids.v1!, other, 'update', { venture: { name: 'Hijacked' } })).status).toBe(400)
    expect((await act(ids.v1!, other, 'unpublish')).status).toBe(400)
    expect((await act(ids.v1!, other, 'delete')).status).toBe(400)
    expect((await act(ids.v1!, null, 'delete')).status).toBe(401)
    expect((await db().query('select name from app.ventures where id = $1', [ids.v1])).rows[0].name).toBe(`Rocket Fuel ${stamp}`)
    // renaming the page is fine; moving its address after it was public is not
    expect((await act(ids.v1!, owner, 'update', { venture: { name: `Rocket Fuel ${stamp}`, slug: `rocket-fuel-${stamp}`, tagline: 'Even faster' } })).status).toBe(200)
    expect((await act(ids.v1!, owner, 'update', { venture: { name: `Rocket Fuel ${stamp}`, slug: `moved-${stamp}`, tagline: 'Even faster' } })).status).toBe(400)
    expect((await act(ids.v1!, owner, 'unpublish')).status).toBe(200)
    expect((await get(`/v/rocket-fuel-${stamp}`)).status).toBe(404)
  })
})

describe('staff takedown', () => {
  it('takes a page down with a reason, keeps the owner from republishing it, and reinstates it', async () => {
    const v = (await json(await post('/api/ventures', other, { name: `Takedown ${stamp}`, tagline: 'Questionable' }))).body.id as string
    // delete one of the other's earlier ventures if the limit was reached
    await act(v, other, 'publish')
    expect((await get(`/v/takedown-${stamp}`)).status).toBe(200)

    expect((await post(`/api/admin/ventures/${v}/moderate`, content, { takeDown: true })).status).toBe(400) // reason required
    expect([401, 403, 404]).toContain((await post(`/api/admin/ventures/${v}/moderate`, reviewer, { takeDown: true, reason: 'No' })).status)
    expect((await post(`/api/admin/ventures/${v}/moderate`, content, { takeDown: true, reason: 'Misleading claims' })).status).toBe(200)
    expect((await get(`/v/takedown-${stamp}`)).status).toBe(404)
    expect((await act(v, other, 'publish')).status).toBe(400)
    const editor = await (await get(`/dashboard/ventures/${v}`, other)).text()
    expect(editor).toContain('Misleading claims')

    expect((await post(`/api/admin/ventures/${v}/moderate`, content, { takeDown: false })).status).toBe(200)
    expect((await act(v, other, 'publish')).status).toBe(200)
    expect((await get(`/v/takedown-${stamp}`)).status).toBe(200)
    const trail = await db().query("select action from app.audit_logs where entity_id = $1 and action in ('venture_taken_down','venture_reinstated') order by created_at", [v])
    expect(trail.rows.map((r) => r.action)).toEqual(['venture_taken_down', 'venture_reinstated'])
  })

  it('shows the staff list to content admins and not to reviewers', async () => {
    expect((await get('/admin/ventures', content)).status).toBe(200)
    expect((await get('/admin/ventures', reviewer)).status).toBe(404)
  })
})

describe('public profiles', () => {
  it('is private until published, and shows only what it says it shows', async () => {
    expect((await get('/u/student-owner')).status).toBe(404)
    const saved = await json(await post('/api/profile/public', owner, { handle: `owner-${stamp}`, headline: 'Builder of things', about: 'I make rockets.', githubUrl: 'https://github.com/example', isPublished: false }))
    expect(saved.status).toBe(200)
    expect((await get(`/u/owner-${stamp}`)).status).toBe(404) // saved but not published

    // the form always sends every field, and a save replaces them all
    expect((await post('/api/profile/public', owner, { handle: `owner-${stamp}`, headline: 'Builder of things', about: 'I make rockets.', githubUrl: 'https://github.com/example', isPublished: true })).status).toBe(200)
    const page = await get(`/u/owner-${stamp}`)
    expect(page.status).toBe(200)
    const html = await page.text()
    expect(html).toContain('Student owner')
    expect(html).toContain('Builder of things')
    expect(html).toContain('School of Engineering')
    expect(html).toContain('rust')
    expect(html).not.toContain(mail('owner')) // the email is never shown
    expect(html).toContain('https://github.com/example'.replace('https://', '')) // the link, in some form
    expect((await db().query("select count(*)::int n from app.ventures where owner_id = $1 and status = 'published'", [ids.owner])).rows[0].n).toBe(0)

    // a published venture of theirs appears on the profile
    expect((await act(ids.v1!, owner, 'publish')).status).toBe(200)
    expect(await (await get(`/u/owner-${stamp}`)).text()).toContain('/v/')
  })

  it('refuses a bad or taken handle, and hides the profile of a deactivated person', async () => {
    expect((await post('/api/profile/public', other, { handle: 'a!' })).status).toBe(400)
    expect((await post('/api/profile/public', other, { handle: `owner-${stamp}` })).status).toBe(400)
    expect((await post('/api/profile/public', other, { handle: `other-${stamp}`, githubUrl: 'javascript:alert(1)' })).status).toBe(400)
    expect((await post('/api/profile/public', null, { handle: 'anything' })).status).toBe(401)
    await db().query('update app.users set is_active = false where id = $1', [ids.owner])
    expect((await get(`/u/owner-${stamp}`)).status).toBe(404)
    await db().query('update app.users set is_active = true where id = $1', [ids.owner])
  })

  it('opens the editor screens for the signed-in student only', async () => {
    for (const path of ['/dashboard/ventures', '/dashboard/ventures/new', '/dashboard/public-profile']) {
      expect((await get(path, owner)).status, path).toBe(200)
      expect([307, 308, 404], path).toContain((await get(path)).status)
    }
    await expectNotFound(await get(`/dashboard/ventures/${ids.v1}`, other)) // someone else's venture
  })
})
