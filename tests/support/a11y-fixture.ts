import AxeBuilder from '@axe-core/playwright'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'
import { afterAll, beforeAll, expect } from 'vitest'
import { istInstant, istParts } from '../../src/server/labs/rules'
import { BASE, closeDb, createUser, db, login, uniqueIp, type Session } from './helpers'
import { payloadClient, richText } from './payload'
import { stubTurnstileScript } from './turnstile-stub'

/**
 * Shared set-up for the accessibility suites (35-accessibility*.test.ts). One file used to hold every scan and
 * took about five minutes, twice the per-file duration budget (audit Q-05). The scans are split across files by
 * what they cover; each file calls `registerA11yFixture()` once, which creates its own content, accounts and
 * browser, and tears them down.
 */

export const a11y = {
  browser: undefined as unknown as Browser,
  programSlug: '',
  eventSlug: '',
  mentorSlug: '',
  articleSlug: '',
  labSlug: '',
  sessions: {} as Record<string, Session>,
}

export const PUBLIC = ['/', '/about', '/programs', '/events', '/mentors', '/startups', '/ventures', '/resources', '/blog', '/ecosystem', '/invest', '/get-involved', '/contact', '/privacy', '/terms', '/terms/facilities', '/disclaimer', '/search', '/search?q=lab', '/login', '/signup', '/reset']

/** Every staff-console screen the scan covers, at both widths. Split across two files by viewport to stay inside the duration budget. */
export const STAFF_SCREENS = [
  '/admin/overview',
  '/admin/applications',
  '/admin/applications?view=board',
  '/admin/enquiries',
  '/admin/events',
  '/admin/interest',
  '/admin/documents',
  '/admin/members',
  '/admin/members/staff',
  '/admin/access',
  '/admin/access/rooms',
  '/admin/access/students',
  '/admin/audit',
  '/admin/analytics',
  '/admin/mail',
  '/admin/settings',
  '/admin/notices',
  '/admin/notices/new',
  '/admin/hackathons',
  '/admin/hackathons/new',
  '/admin/ventures',
  '/admin/labs',
  '/admin/labs/report',
]

export const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'phone', width: 375, height: 740 },
] as const

export async function contextFor(role: string | null, viewport: { width: number; height: number }): Promise<BrowserContext> {
  const context = await a11y.browser.newContext({ viewport, extraHTTPHeaders: { 'x-forwarded-for': uniqueIp() }, reducedMotion: 'reduce' })
  await stubTurnstileScript(context)
  const session = role ? a11y.sessions[role] : null
  if (session) {
    const cookies = session.cookie.split('; ').map((pair) => {
      const i = pair.indexOf('=')
      return { name: pair.slice(0, i), value: pair.slice(i + 1), url: BASE() }
    })
    await context.addCookies(cookies)
  }
  return context
}

export async function scan(page: Page, path: string) {
  const response = await page.goto(`${BASE()}${path}`, { waitUntil: 'networkidle' })
  // entrance fades finish within about a second; scanning mid-fade measures a colour that is not the final one
  await page.waitForTimeout(1500)
  // a page that is not found has nothing to scan; surface it instead of passing silently
  expect(response?.status(), path).toBeLessThan(400)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  const lines = results.violations.map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length} element${v.nodes.length === 1 ? '' : 's'}; first: ${v.nodes[0]?.target.join(' ')})`)
  if (lines.length) console.log(`[axe] ${path}\n  ${lines.join('\n  ')}`)
  return results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
}

export const brief = (violations: Awaited<ReturnType<typeof scan>>) => violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)

/** Registers the beforeAll and afterAll for the calling test file. Call it once, at the top level. */
export function registerA11yFixture(): void {
  const stamp = Date.now()

  beforeAll(async () => {
    a11y.browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: true })

    const payload = await payloadClient()
    const program = await payload.create({
      collection: 'programs',
      data: { title: `Accessible Program ${stamp}`, slug: `a11y-program-${stamp}`, tagline: 'A program for the accessibility suite', whoItsFor: richText('People who want to test things.'), stage: ['idea'], applicationStatus: 'open', applicationQuestions: [{ label: 'Describe it', fieldType: 'textarea', required: true, maxLength: 500 }], _status: 'published' } as never,
      overrideAccess: true,
    })
    a11y.programSlug = (program as { slug: string }).slug
    const event = await payload.create({
      collection: 'events',
      data: { title: `Accessible Event ${stamp}`, summary: 'An event for the accessibility suite', startsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), location: 'Campus 6', _status: 'published' } as never,
      overrideAccess: true,
    })
    a11y.eventSlug = (event as { slug: string }).slug
    const mentor = await payload.create({
      collection: 'mentors',
      data: { name: `Accessible Mentor ${stamp}`, slug: `a11y-mentor-${stamp}`, title: 'Founder', organization: 'Example Works', bio: 'Helps with early validation.', expertise: ['product'], _status: 'published' } as never,
      overrideAccess: true,
    })
    a11y.mentorSlug = (mentor as { slug: string }).slug
    const article = await payload.create({
      collection: 'articles',
      data: { title: `Accessible Article ${stamp}`, slug: `a11y-article-${stamp}`, summary: 'An article for the accessibility suite', body: richText('Some readable text for the page.'), publishedAt: new Date().toISOString(), _status: 'published' } as never,
      overrideAccess: true,
    })
    a11y.articleSlug = (article as { slug: string }).slug

    const roles: [string, { platformRole: 'student' | 'other'; staffRole?: 'super_admin' | 'content_admin' | 'lab_admin' }][] = [
      ['member', { platformRole: 'student' }],
      ['super', { platformRole: 'other', staffRole: 'super_admin' }],
      ['head', { platformRole: 'student' }],
    ]
    for (const [tag, opts] of roles) {
      const email = `a11y-${tag}-${stamp}@a11y.test`
      const id = await createUser({ email, ...opts })
      await db().query('update app.users set name = $2, onboarding_completed_at = now(), journey_stage = $3 where id = $1', [id, `A11y ${tag}`, 'idea'])
      a11y.sessions[tag] = (await login(email))!
    }

    // a lab with hours, a head, and one booking, so the lab screens have real content
    const headId = (await db().query('select id from app.users where email = $1', [`a11y-head-${stamp}@a11y.test`])).rows[0].id as string
    const memberId = (await db().query('select id from app.users where email = $1', [`a11y-member-${stamp}@a11y.test`])).rows[0].id as string
    a11y.labSlug = `a11y-lab-${stamp}`
    const lab = await db().query("insert into app.labs (id, slug, name, department, capacity, description) values (gen_random_uuid()::text, $1, $2, 'Engineering', 4, 'A lab for the accessibility suite.') returning id", [a11y.labSlug, `Accessible Lab ${stamp}`])
    const labId = lab.rows[0].id as string
    for (let weekday = 0; weekday < 7; weekday++) await db().query('insert into app.lab_hours (id, lab_id, weekday, opens_minute, closes_minute) values (gen_random_uuid()::text, $1, $2, 540, 1080)', [labId, weekday])
    await db().query("insert into app.lab_staff (id, lab_id, user_id, role) values (gen_random_uuid()::text, $1, $2, 'head')", [labId, headId])
    const when = istInstant(istParts(new Date(Date.now() + 4 * 86_400_000)).date, 10 * 60)
    await db().query("insert into app.lab_bookings (id, lab_id, user_id, starts_at, ends_at, purpose, headcount) values (gen_random_uuid()::text, $1, $2, $3, $4, 'Testing prototypes', 2)", [labId, memberId, when, new Date(when.getTime() + 3_600_000)])
    await db().query("insert into app.enquiries (id, name, email, topic, message) values (gen_random_uuid()::text, 'A11y Person', 'a11y@example.test', 'general', 'A message for the accessibility suite to display.')")
  })

  afterAll(async () => {
    await a11y.browser?.close()
    await closeDb()
  })
}
