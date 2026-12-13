/**
 * Role-by-role browser crawl of a LOCAL KNEST (pnpm dev:local). For every persona it signs in, visits a route set at
 * desktop and phone width, and records status, redirects, layout facts, clipped text, axe violations and console
 * errors to <out>/<persona>.json, with phone screenshots under <out>/shots. Read the result with
 * `pnpm audit:summary <out>`.
 *
 *   pnpm audit:crawl                                   all 16 personas, each with its own route set
 *   AUDIT_PERSONAS=admin,student pnpm audit:crawl      only these
 *   AUDIT_ROUTES=/dashboard,/admin/audit pnpm audit:crawl   an explicit list instead of the role's set
 *
 * Environment: AUDIT_BASE (default http://127.0.0.1:3000, loopback only), AUDIT_OUT (default ./audit-out),
 * AUDIT_PASSWORD (default: the seeded local password published in docs/LOCAL-TESTING.md), AUDIT_PERSONAS,
 * AUDIT_ROUTES, AUDIT_DISCOVER (extra routes followed from links per persona, default 12, 0 to switch off).
 *
 * It only ever talks to localhost: the demo password must never be sent to a real deployment.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import AxeBuilder from '@axe-core/playwright'
import { chromium } from 'playwright'
import { findClippedText, measurePage } from './probes.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const base = process.env.AUDIT_BASE ?? 'http://127.0.0.1:3000'
const host = new URL(base).hostname
if (!['127.0.0.1', 'localhost', '[::1]'].includes(host) && !host.endsWith('.localhost')) {
  console.error(`Refusing to run against ${host}: the crawler signs in with the seeded demo password and is for a local sandbox only.`)
  process.exit(2)
}
const password = process.env.AUDIT_PASSWORD ?? fs.readFileSync(path.join(root, 'docs/LOCAL-TESTING.md'), 'utf8').match(/\*\*`([^`]+)`\*\*/)?.[1]
if (!password) {
  console.error('No password: set AUDIT_PASSWORD or keep the seeded password in docs/LOCAL-TESTING.md.')
  process.exit(2)
}
const out = path.resolve(process.env.AUDIT_OUT ?? 'audit-out')
fs.mkdirSync(path.join(out, 'shots'), { recursive: true })

const PUBLIC = ['/', '/about', '/admissions', '/blog', '/contact', '/disclaimer', '/ecosystem', '/events', '/get-involved', '/hackathons', '/invest', '/mentors', '/privacy', '/programs', '/resources', '/search', '/startups', '/terms', '/terms/facilities', '/ventures']
const MEMBER = ['/dashboard', '/dashboard/account', '/dashboard/account/security', '/dashboard/applications', '/dashboard/events', '/dashboard/judging', '/dashboard/lab-booking', '/dashboard/lab-staff', '/dashboard/library', '/dashboard/mentor-requests', '/dashboard/notifications', '/dashboard/public-profile', '/dashboard/ventures', '/dashboard/ventures/new', '/dashboard/community/join', '/onboarding']
const STAFF = ['/admin/overview', '/admin/access', '/admin/access/rooms', '/admin/access/students', '/admin/analytics', '/admin/applications', '/admin/audit', '/admin/documents', '/admin/enquiries', '/admin/events', '/admin/hackathons', '/admin/hackathons/new', '/admin/interest', '/admin/labs', '/admin/labs/report', '/admin/mail', '/admin/members', '/admin/members/staff', '/admin/moderation', '/admin/notices', '/admin/notices/new', '/admin/settings', '/admin/ventures', '/admin']
const LAB = ['/dashboard', '/dashboard/lab-staff', '/dashboard/lab-booking']

/** The accounts seeded by pnpm dev:local, and the screens each one is expected to use. */
const PERSONAS = {
  'student-ready': ['/', ...PUBLIC.slice(1), ...MEMBER],
  student: ['/', ...MEMBER],
  founder: ['/', ...MEMBER],
  investor: ['/', ...MEMBER],
  mentor: ['/', ...MEMBER],
  alumni: ['/', ...MEMBER],
  partner: ['/', ...MEMBER],
  labhead: LAB,
  assistant: LAB,
  admin: ['/dashboard', ...STAFF],
  reviewer: ['/dashboard', ...STAFF],
  manager: ['/dashboard', ...STAFF],
  content: ['/dashboard', ...STAFF],
  startupmanager: ['/dashboard', ...STAFF],
  mentormanager: ['/dashboard', ...STAFF],
  labadmin: ['/dashboard', ...STAFF],
}
const VIEWS = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } }
const personas = (process.env.AUDIT_PERSONAS ?? Object.keys(PERSONAS).join(',')).split(',').filter(Boolean)
const discoverCap = Number(process.env.AUDIT_DISCOVER ?? 12)

async function signIn(browser, persona) {
  const context = await browser.newContext({ viewport: VIEWS.desktop })
  const page = await context.newPage()
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForTimeout(1500)
  await page.getByLabel(/email/i).first().fill(`${persona}@knest.local`)
  await page.getByLabel(/^password/i).first().fill(password)
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 }).catch(() => {}), page.getByRole('button', { name: /sign in|log in/i }).first().click()])
  // The post-login redirect chain must settle, or the first visit is aborted mid-navigation.
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(2500)
  return { context, page }
}

const browser = await chromium.launch()
for (const persona of personas) {
  const routes = process.env.AUDIT_ROUTES ? process.env.AUDIT_ROUTES.split(',') : (PERSONAS[persona] ?? ['/dashboard'])
  const result = { persona, pages: [], fatal: null }
  try {
    const { context, page } = await signIn(browser, persona)
    const known = new Set(routes)
    const discovered = new Map()
    const queue = [...routes]
    for (let i = 0; i < queue.length; i++) {
      const route = queue[i]
      for (const [view, size] of Object.entries(VIEWS)) {
        await page.setViewportSize(size)
        const record = { route, view }
        const errors = []
        const onConsole = (m) => m.type() === 'error' && errors.push(m.text().slice(0, 140))
        const onError = (e) => errors.push(`pageerror: ${String(e.message).slice(0, 140)}`)
        page.on('console', onConsole)
        page.on('pageerror', onError)
        const started = Date.now()
        try {
          const response = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 90_000 })
          record.status = response?.status()
          await page.waitForTimeout(900)
          record.final = new URL(page.url()).pathname
          record.ms = Date.now() - started
          if (record.status === 200) {
            Object.assign(record, await page.evaluate(measurePage))
            record.clipped = await page.evaluate(findClippedText)
            if (record.final === route) {
              const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze().catch(() => null)
              record.axe = axe ? axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}(${v.nodes.length})`) : ['axe-failed']
              if (discoverCap > 0) {
                const hrefs = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute('href').split('#')[0].split('?')[0]))])
                for (const href of hrefs) {
                  if (known.has(href) || /^\/(api|_next)/.test(href) || /logout|signout|\.(ics|csv|png|jpg|pdf)$/.test(href)) continue
                  const key = href.split('/').slice(0, 3).join('/')
                  if (!discovered.has(key) && discovered.size < discoverCap) discovered.set(key, href)
                }
              }
              if (view === 'phone') await page.screenshot({ path: path.join(out, 'shots', `${persona}__${route.replace(/\W+/g, '_') || 'home'}__phone.jpg`), type: 'jpeg', quality: 45 }).catch(() => {})
            }
          }
        } catch (error) {
          record.error = String(error.message).slice(0, 120)
        }
        record.consoleErrors = errors.slice(0, 3)
        page.off('console', onConsole)
        page.off('pageerror', onError)
        result.pages.push(record)
      }
      // Follow one link per section once the listed routes are done.
      if (i === queue.length - 1 && discovered.size) {
        for (const href of discovered.values()) {
          known.add(href)
          queue.push(href)
        }
        discovered.clear()
      }
    }
    await context.close()
  } catch (error) {
    result.fatal = String(error.message).slice(0, 200)
  }
  fs.writeFileSync(path.join(out, `${persona}.json`), JSON.stringify(result, null, 1))
  console.log(`done ${persona}: ${result.pages.length} page loads${result.fatal ? `, FATAL ${result.fatal}` : ''}`)
}
await browser.close()
