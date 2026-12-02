import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb, createUser, db, get, login, type Session } from '../support/helpers'
import { payloadClient, richText } from '../support/payload'

/**
 * The member library: what a signed-in person sees, how a video plays, how an outside resource opens, and
 * the security header that lets only YouTube and Vimeo players into the page. Against the production build.
 */

const stamp = Date.now()
let member: Session
let slugs: { guide: string; video: string; outside: string }

beforeAll(async () => {
  const email = `library-${stamp}@lib.test`
  const id = await createUser({ email, platformRole: 'student' })
  await db().query('update app.users set onboarding_completed_at = now(), journey_stage = $2 where id = $1', [id, 'idea'])
  member = (await login(email))!

  const payload = await payloadClient()
  const make = async (data: Record<string, unknown>) =>
    payload.create({ collection: 'resources', data: { _status: 'published', ...data } as never, overrideAccess: true })
  slugs = { guide: `lib-guide-${stamp}`, video: `lib-video-${stamp}`, outside: `lib-outside-${stamp}` }
  await make({ title: `Idea guide ${stamp}`, slug: slugs.guide, summary: 'For people with an idea.', format: 'guide', stages: ['idea'], featured: true, body: richText('Guide body.') })
  await make({ title: `Interview video ${stamp}`, slug: slugs.video, summary: 'Watch it.', format: 'video', stages: ['idea'], externalUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' })
  await make({ title: `Outside article ${stamp}`, slug: slugs.outside, summary: 'Read it elsewhere.', format: 'article', stages: ['scaling'], externalUrl: 'https://example.org/outside' })
})
afterAll(closeDb)

describe('library page', () => {
  it('requires a signed-in, onboarded person', async () => {
    const res = await get('/dashboard/library')
    expect([302, 307]).toContain(res.status)
    expect(res.headers.get('location') ?? '').toContain('/login')
  })

  it('shows what KNEST has published, with the reader stage first and a filter by type', async () => {
    const html = await (await get('/dashboard/library', member)).text()
    expect(html).toContain(`Idea guide ${stamp}`)
    expect(html).toContain(`Interview video ${stamp}`)
    expect(html).toContain(`Outside article ${stamp}`)
    expect(html).toContain('Featured')
    expect(html).toContain('Browse everything')
    expect(html).toContain('format=video')
  })

  it('opens an outside resource in a new tab and says so, and keeps an embeddable video on KNEST', async () => {
    const html = await (await get('/dashboard/library', member)).text()
    expect(html).toContain('href="https://example.org/outside"')
    expect(html).toContain('opens another site in a new tab')
    expect(html).toContain(`href="/resources/${slugs.video}"`)
  })

  it('filters by type', async () => {
    const html = await (await get('/dashboard/library?format=video', member)).text()
    expect(html).toContain(`Interview video ${stamp}`)
    // The filter narrows "Browse everything"; an article that is not featured is gone from the page.
    expect(html).not.toContain(`Outside article ${stamp}`)
    expect(html).toMatch(/aria-current="page"[^>]*>Videos/)
  })

  it('shows the featured slider on the dashboard', async () => {
    const html = await (await get('/dashboard', member)).text()
    expect(html).toContain('Featured in the library')
    expect(html).toContain('/dashboard/library')
  })
})

describe('video resources', () => {
  it('play in a sandboxed privacy-enhanced frame on their own page', async () => {
    const res = await get(`/resources/${slugs.video}`)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('src="https://www.youtube-nocookie.com/embed/jNQXAC9IVRw"')
    expect(html).toContain('sandbox=')
    expect(html).not.toContain('autoplay')
  })

  it('are the only frames, with Turnstile, that the page policy allows', async () => {
    const res = await get(`/resources/${slugs.video}`)
    const csp = res.headers.get('content-security-policy') ?? ''
    const frameSrc = csp.split('; ').find((d) => d.startsWith('frame-src')) ?? ''
    expect(frameSrc).toBe('frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com https://player.vimeo.com')
  })

  it('a resource that only links elsewhere has no page of its own: it shows the not-found screen, not an empty page', async () => {
    // KNOWN LIMITATION: this section has a loading boundary, so the status is 200 even though the screen says
    // the page does not exist (a soft 404). The library never links here for such a resource, it opens the
    // outside address directly. See docs/audit/2026-12-01-ux-design-audit.md.
    const html = await (await get(`/resources/${slugs.outside}`)).text()
    expect(html).toMatch(/doesn.t exist/)
    expect(html).not.toContain('Open resource')
  })
})
