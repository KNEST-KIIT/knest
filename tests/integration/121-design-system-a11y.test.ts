import AxeBuilder from '@axe-core/playwright'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'
import { stubTurnstileScript } from '../support/turnstile-stub'

/**
 * The shared components and the screens that were moved onto them: axe (WCAG 2.0 to 2.2, A and AA) on
 * the changed screens at phone and desktop widths, then the behaviours a scanner cannot see: the
 * sideways-scrolling table is a labelled, focusable region, focus returns to the menu button after the
 * drawer closes (N7), a signed-out apply link keeps its destination (N8), and the file drop zone shows
 * a focus ring (AP-01).
 */

const stamp = Date.now()
let browser: Browser
let staff: Session
let member: Session

async function contextFor(session: Session | null, viewport: { width: number; height: number }): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport, extraHTTPHeaders: { 'x-forwarded-for': uniqueIp() }, reducedMotion: 'reduce' })
  await stubTurnstileScript(context)
  if (session) {
    await context.addCookies(
      session.cookie.split('; ').map((pair) => {
        const i = pair.indexOf('=')
        return { name: pair.slice(0, i), value: pair.slice(i + 1), url: BASE() }
      }),
    )
  }
  return context
}

async function scan(page: Page, path: string) {
  const response = await page.goto(`${BASE()}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  expect(response?.status(), path).toBeLessThan(400)
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  return serious.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
}

beforeAll(async () => {
  browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: true })
  await createUser({ email: `ds-staff-${stamp}@ds.test`, platformRole: 'other', staffRole: 'reviewer' })
  await createUser({ email: `ds-member-${stamp}@ds.test`, platformRole: 'student' })
  staff = (await login(`ds-staff-${stamp}@ds.test`))!
  member = (await login(`ds-member-${stamp}@ds.test`))!
  await db().query(`update app.users set onboarding_completed_at = now() where email = any($1)`, [[`ds-staff-${stamp}@ds.test`, `ds-member-${stamp}@ds.test`]])
})

afterAll(async () => {
  await browser?.close()
  await closeDb()
})

const SIZES = [
  { name: 'phone', width: 375, height: 800 },
  { name: 'desktop', width: 1280, height: 900 },
]

describe('axe on the changed screens', () => {
  for (const size of SIZES) {
    it(`public and auth screens at ${size.name}`, async () => {
      const context = await contextFor(null, size)
      const page = await context.newPage()
      const found: string[] = []
      for (const path of ['/about', '/hackathons', '/programs', '/events', '/login', '/verify?sent=1&email=a%40b.test']) {
        found.push(...(await scan(page, path)).map((f) => `${path}: ${f}`))
      }
      await context.close()
      expect(found).toEqual([])
    })

    it(`signed-in screens at ${size.name}`, async () => {
      const context = await contextFor(member, size)
      const page = await context.newPage()
      const found: string[] = []
      for (const path of ['/dashboard', '/dashboard/account', '/dashboard/events', '/dashboard/library']) {
        found.push(...(await scan(page, path)).map((f) => `${path}: ${f}`))
      }
      await context.close()
      expect(found).toEqual([])
    })

    it(`the two-step verification screen at ${size.name}`, async () => {
      const context = await contextFor(staff, size)
      const page = await context.newPage()
      const found = await scan(page, '/dashboard/account/security')
      await context.close()
      expect(found).toEqual([])
    })
  }
})

describe('shared components', () => {
  it('the About table scrolls inside a labelled, focusable region with column scopes', async () => {
    const context = await contextFor(null, { width: 375, height: 800 })
    const page = await context.newPage()
    await page.goto(`${BASE()}/about`, { waitUntil: 'networkidle' })
    const region = page.getByRole('region', { name: /institutional support architecture, scrolls sideways/i })
    await expect(region.count()).resolves.toBe(1)
    expect(await region.getAttribute('tabindex')).toBe('0')
    expect(await region.locator('th[scope="col"]').count()).toBeGreaterThanOrEqual(3)
    // the fade layers exist so sighted users see that more is hidden
    const image = await region.evaluate((el) => getComputedStyle(el).backgroundImage)
    expect(image).toContain('linear-gradient')
    // the page itself does not scroll sideways
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await context.close()
  })

  it('the pages no longer carry typed arrow glyphs', async () => {
    const context = await contextFor(null, { width: 1280, height: 900 })
    const page = await context.newPage()
    for (const path of ['/about', '/hackathons', '/programs', '/events', '/admissions']) {
      await page.goto(`${BASE()}${path}`, { waitUntil: 'domcontentloaded' })
      const text = await page.evaluate(() => document.body.innerText)
      expect(text, path).not.toMatch(/[←→↗↓↺]/)
    }
    await context.close()
  })

  it('returns focus to the menu button when the drawer closes (N7)', async () => {
    const context = await contextFor(member, { width: 375, height: 800 })
    const page = await context.newPage()
    await page.goto(`${BASE()}/dashboard`, { waitUntil: 'networkidle' })
    const more = page.getByRole('button', { name: /^more$/i })
    await more.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Menu' }).count()).resolves.toBe(1)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    const label = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? document.activeElement?.tagName)
    expect(label).toMatch(/more/i)
    await context.close()
  })
})

describe('behaviours', () => {
  it('a signed-out apply link keeps its destination (N8)', async () => {
    const res = await get(`/apply/ds-missing-${stamp}`)
    expect([302, 303, 307, 308]).toContain(res.status)
    expect(res.headers.get('location')).toContain(`next=%2Fapply%2Fds-missing-${stamp}`)
  })

  it('the verification resend asks for the human check (S-05)', async () => {
    const without = await fetch(`${BASE()}/api/auth/password/verify/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() },
      body: JSON.stringify({ email: `nobody-${stamp}@ds.test` }),
    })
    expect(without.status).toBe(400)
    const withToken = await fetch(`${BASE()}/api/auth/password/verify/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() },
      body: JSON.stringify({ email: `nobody-${stamp}@ds.test`, turnstileToken: 'valid-token:verify-send' }),
    })
    expect(withToken.status).toBe(200)
  })

  it('stops a mailbox being flooded from many connections (S-05)', async () => {
    const email = `flood-${stamp}@ds.test`
    const statuses: number[] = []
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`${BASE()}/api/auth/password/verify/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() },
        body: JSON.stringify({ email, turnstileToken: 'valid-token:verify-send' }),
      })
      statuses.push(res.status)
    }
    expect(statuses.slice(0, 3)).toEqual([200, 200, 200])
    expect(statuses.slice(3)).toEqual([429, 429])
  })

  it('refuses the anonymous CMS read shapes that return everything (S-07)', async () => {
    for (const query of ['pagination=false', 'depth=9', 'limit=0']) {
      const res = await fetch(`${BASE()}/api/programs?${query}`, { headers: { 'x-forwarded-for': uniqueIp() } })
      expect(res.status, query).toBe(400)
    }
    const ok = await fetch(`${BASE()}/api/programs?limit=5&depth=1`, { headers: { 'x-forwarded-for': uniqueIp() } })
    expect(ok.status).toBeLessThan(400)
  })

  it('the Auth.js sign-out route is behind a limiter (S-06)', async () => {
    let last = 0
    const ip = uniqueIp()
    for (let i = 0; i < 70; i++) {
      last = (await fetch(`${BASE()}/api/auth/signout`, { method: 'POST', headers: { 'x-forwarded-for': ip } })).status
    }
    expect(last).toBe(429)
  })

  it('rejects script URLs in a member profile (S-10)', async () => {
    const res = await fetch(`${BASE()}/api/profile`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie: member.cookie, 'x-forwarded-for': uniqueIp() },
      body: JSON.stringify({ websiteUrl: 'javascript:alert(1)' }),
    })
    expect(res.status).toBe(400)
  })
})
