import { describe, expect, it } from 'vitest'
import { PUBLIC, VIEWPORTS, a11y, brief, contextFor, registerA11yFixture, scan } from '../support/a11y-fixture'

/**
 * Accessibility, measured: axe-core (WCAG 2.0 to 2.2, levels A and AA) over every public screen at a desktop width.
 * The phone width, the signed-in screens and the behaviour checks live in 35-accessibility-*.test.ts, split so no
 * file goes over the per-file duration budget. A scan is not an audit: it finds roughly a third of real problems.
 * Serious and critical findings fail the test; every finding is printed so none is hidden.
 */

registerA11yFixture()

describe.each(VIEWPORTS.filter((v) => v.name === 'desktop'))('public pages at $name width', ({ width, height }) => {
  it.each(PUBLIC)('%s has no serious or critical accessibility violations', async (path) => {
    const context = await contextFor(null, { width, height })
    try {
      expect(brief(await scan(await context.newPage(), path))).toEqual([])
    } finally {
      await context.close()
    }
  })

  it('content detail pages are accessible too', async () => {
    const context = await contextFor(null, { width, height })
    try {
      for (const path of [`/programs/${a11y.programSlug}`, `/events/${a11y.eventSlug}`, `/mentors/${a11y.mentorSlug}`, `/blog/${a11y.articleSlug}`]) {
        expect(brief(await scan(await context.newPage(), path)), path).toEqual([])
      }
    } finally {
      await context.close()
    }
  })
})
