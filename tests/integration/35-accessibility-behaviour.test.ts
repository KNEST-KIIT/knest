import AxeBuilder from '@axe-core/playwright'
import type { Page } from 'playwright'
import { describe, expect, it } from 'vitest'
import { istParts } from '../../src/server/labs/rules'
import { PUBLIC, a11y, brief, contextFor, registerA11yFixture } from '../support/a11y-fixture'
import { BASE } from '../support/helpers'

/**
 * What a scanner cannot see (keyboard, skip link, sideways scrolling, focus, reduced motion) and the states a
 * resting-page scan does not reach. See 35-accessibility.test.ts for the rationale and the split.
 */

registerA11yFixture()

describe('things a scanner cannot see', () => {
  it('no page scrolls sideways at phone width', async () => {
    const context = await contextFor('super', { width: 375, height: 740 })
    const wide: string[] = []
    try {
      for (const path of [...PUBLIC, `/programs/${a11y.programSlug}`, '/admin/overview', '/admin/applications', '/admin/members', '/admin/audit']) {
        const page = await context.newPage()
        await page.goto(`${BASE()}${path}`, { waitUntil: 'networkidle' })
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        if (overflow > 1) {
          const culprits = await page.evaluate(() => [...document.body.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1 && !el.closest('[class*="overflow-x-auto"]')).slice(0, 4).map((el) => el.tagName.toLowerCase() + '.' + String(el.className).slice(0, 70)))
          wide.push(`${path} (${overflow}px too wide; ${culprits.join(' | ')})`)
        }
        await page.close()
      }
    } finally {
      await context.close()
    }
    expect(wide).toEqual([])
  })

  it('the skip link is the first thing a keyboard reaches and it jumps to the main content', async () => {
    const context = await contextFor(null, { width: 1280, height: 900 })
    try {
      const page = await context.newPage()
      await page.goto(`${BASE()}/about`, { waitUntil: 'networkidle' })
      await page.keyboard.press('Tab')
      const first = await page.evaluate(() => ({ text: document.activeElement?.textContent?.trim() ?? '', href: (document.activeElement as HTMLAnchorElement | null)?.getAttribute('href') ?? '' }))
      expect(first.href).toBe('#main')
      expect(first.text.toLowerCase()).toContain('skip')
      await page.keyboard.press('Enter')
      expect(await page.evaluate(() => document.getElementById('main') !== null)).toBe(true)
    } finally {
      await context.close()
    }
  })

  it('opens a full-height mobile menu, contains keyboard focus and releases scroll on desktop', async () => {
    const context = await contextFor(null, { width: 375, height: 900 })
    try {
      const page = await context.newPage()
      await page.goto(`${BASE()}/about`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: 'Open menu', exact: true }).click()
      const panel = page.locator('#mobile-nav')
      const bounds = await panel.boundingBox()
      expect(bounds?.height).toBeGreaterThan(700)
      expect(bounds?.width).toBe(375)
      const login = panel.getByRole('link', { name: 'Log in', exact: true })
      await login.focus()
      await page.keyboard.press('Tab')
      expect(await page.getByRole('button', { name: 'Close menu' }).evaluate((node) => node === document.activeElement)).toBe(true)
      await page.keyboard.press('Escape')
      expect(await panel.count()).toBe(0)
      await page.getByRole('button', { name: 'Open menu', exact: true }).click()
      await page.setViewportSize({ width: 1280, height: 900 })
      await page.waitForFunction(() => !document.getElementById('mobile-nav') && document.body.style.overflow !== 'hidden')
    } finally {
      await context.close()
    }
  })

  it('restores the login controls after a network failure without losing entered values', async () => {
    const context = await contextFor(null, { width: 1280, height: 900 })
    try {
      const page = await context.newPage()
      await page.route('**/api/auth/password/login', (route) => route.abort('failed'))
      await page.goto(`${BASE()}/login`, { waitUntil: 'networkidle' })
      await page.getByLabel('Email address', { exact: true }).fill('offline@example.test')
      await page.getByLabel('Password', { exact: true }).fill('Offline-example-password-123')
      await page.getByRole('button', { name: /Log in/ }).click()
      await page.getByRole('alert').filter({ hasText: 'couldn’t confirm' }).waitFor()
      await page.waitForFunction(() => {
        const button = Array.from(document.querySelectorAll('button')).find((node) => node.textContent?.includes('Log in'))
        return button && !button.disabled
      })
      expect(await page.getByLabel('Email address', { exact: true }).inputValue()).toBe('offline@example.test')
      expect(await page.getByLabel('Password', { exact: true }).inputValue()).toBe('Offline-example-password-123')
    } finally {
      await context.close()
    }
  })

  it('every form field on the sign-in and contact forms has a label a screen reader can announce', async () => {
    const context = await contextFor(null, { width: 1280, height: 900 })
    try {
      for (const path of ['/login', '/signup', '/contact']) {
        const page = await context.newPage()
        await page.goto(`${BASE()}${path}`, { waitUntil: 'networkidle' })
        const unnamed = await page.evaluate(() =>
          [...document.querySelectorAll('input:not([type=hidden]):not([tabindex="-1"]), select, textarea')]
            .filter((el) => !(el as HTMLElement).closest('[aria-hidden="true"]'))
            .filter((el) => {
              const e = el as HTMLInputElement
              const labelled = e.labels && e.labels.length > 0
              return !labelled && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')
            })
            .map((el) => (el as HTMLInputElement).name || el.tagName),
        )
        expect(unnamed, path).toEqual([])
        await page.close()
      }
    } finally {
      await context.close()
    }
  })

  it('interactive controls show where keyboard focus is', async () => {
    const context = await contextFor(null, { width: 1280, height: 900 })
    try {
      const page = await context.newPage()
      await page.goto(`${BASE()}/login`, { waitUntil: 'networkidle' })
      await page.getByLabel('Email address').focus()
      const outline = await page.evaluate(() => {
        const style = getComputedStyle(document.activeElement as Element)
        return { outlineStyle: style.outlineStyle, outlineWidth: parseFloat(style.outlineWidth), boxShadow: style.boxShadow }
      })
      const visible = (outline.outlineStyle !== 'none' && outline.outlineWidth >= 2) || outline.boxShadow !== 'none'
      expect(visible, JSON.stringify(outline)).toBe(true)
    } finally {
      await context.close()
    }
  })

  it('respects reduced motion: nothing animates for a visitor who asked for none', async () => {
    const context = await contextFor(null, { width: 1280, height: 900 })
    try {
      const page = await context.newPage()
      await page.goto(`${BASE()}/`, { waitUntil: 'networkidle' })
      const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a as CSSAnimation).animationName !== undefined && (a.effect?.getComputedTiming().iterations ?? 1) === Infinity).length)
      expect(running).toBe(0)
    } finally {
      await context.close()
    }
  })
})

/**
 * A resting-page scan never opens a menu or triggers an error. These scan the same pages after the
 * interaction, which is where the source review (docs/handover/ACCESSIBILITY-REVIEW.md) found most
 * of its problems.
 */
describe('states a resting-page scan does not reach', () => {
  const axeOn = async (page: Page, label: string) => {
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    const lines = results.violations.map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length}; first: ${v.nodes[0]?.target.join(' ')})`)
    if (lines.length) console.log(`[axe] ${label}\n  ${lines.join('\n  ')}`)
    return brief(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'))
  }

  it('the open mobile menu has no serious or critical violations', async () => {
    const context = await contextFor(null, { width: 375, height: 740 })
    try {
      const page = await context.newPage()
      await page.goto(`${BASE()}/about`, { waitUntil: 'networkidle' })
      await page.getByRole('button', { name: 'Open menu', exact: true }).click()
      await page.locator('#mobile-nav').waitFor()
      await page.waitForTimeout(500)
      expect(await axeOn(page, 'about with mobile menu open')).toEqual([])
    } finally {
      await context.close()
    }
  })

  it('the sign-in form in its error state has no serious or critical violations', async () => {
    const context = await contextFor(null, { width: 1280, height: 900 })
    try {
      const page = await context.newPage()
      await page.route('**/api/auth/password/login', (route) => route.abort('failed'))
      await page.goto(`${BASE()}/login`, { waitUntil: 'networkidle' })
      await page.getByLabel('Email address', { exact: true }).fill('offline@example.test')
      await page.getByLabel('Password', { exact: true }).fill('Offline-example-password-123')
      await page.getByRole('button', { name: /Log in/ }).click()
      await page.getByRole('alert').filter({ hasText: 'couldn’t confirm' }).waitFor()
      expect(await axeOn(page, 'login with error')).toEqual([])
    } finally {
      await context.close()
    }
  })

  it('the lab booking picker with a date chosen and slots loaded has no serious or critical violations', async () => {
    const context = await contextFor('member', { width: 375, height: 900 })
    try {
      const page = await context.newPage()
      await page.goto(`${BASE()}/dashboard/lab-booking/${a11y.labSlug}`, { waitUntil: 'networkidle' })
      const date = page.locator('input[type="date"]').first()
      if (await date.count()) {
        const chosen = istParts(new Date(Date.now() + 4 * 86_400_000)).date
        await date.fill(chosen)
        await page.waitForTimeout(1500)
      }
      expect(await axeOn(page, 'lab picker with slots')).toEqual([])
    } finally {
      await context.close()
    }
  })
})
