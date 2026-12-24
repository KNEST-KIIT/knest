import type { Page } from 'playwright'
import { expect } from 'vitest'
import { findClippedText, findOverflowing, measurePage } from '../../scripts/audit/probes.mjs'
import { BASE } from './helpers'

/**
 * The layout checks shared by the three layout-integrity suites (130 public, 131 member, 132 staff). They are the
 * in-browser probes of the audit crawler, turned into assertions, so what `pnpm audit:crawl` can report by hand a
 * pull request now fails on its own:
 *  - text drawn outside the box it belongs to (a heading cut off by an overflow:hidden column);
 *  - the page scrolling sideways;
 *  - at phone width, a control under 24px or a text field under 16px (iOS zooms the page on focus).
 */
export const LAYOUT_WIDTHS = [375, 1024, 1280] as const

export async function layoutProblems(page: Page, path: string, width: number): Promise<string[]> {
  const response = await page.goto(`${BASE()}${path}`, { waitUntil: 'networkidle' })
  // The suites run with reduced motion, so there is no entrance to wait out; this only lets late fonts settle.
  await page.waitForTimeout(500)
  expect(response?.status(), path).toBeLessThan(400)
  const measure = await page.evaluate(measurePage)
  const clipped = await page.evaluate(findClippedText)
  const problems: string[] = []
  for (const line of clipped) problems.push(`${path} @${width}: ${line}`)
  if (measure.overflow > 1) problems.push(`${path} @${width}: page scrolls sideways by ${measure.overflow}px; widest: ${(await page.evaluate(findOverflowing)).join(' | ')}`)
  if (width <= 480) {
    if (measure.smallTargets > 0) problems.push(`${path} @${width}: ${measure.smallTargets} control(s) under 24px (${measure.smallSample.join(', ')})`)
    if (measure.smallInputs > 0) problems.push(`${path} @${width}: ${measure.smallInputs} text field(s) under 16px`)
  }
  return problems
}
