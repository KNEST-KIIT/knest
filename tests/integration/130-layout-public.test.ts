import { describe, expect, it } from 'vitest'
import { PUBLIC, contextFor, registerA11yFixture } from '../support/a11y-fixture'
import { LAYOUT_WIDTHS, layoutProblems } from '../support/layout-probes'

/**
 * Public pages at phone, laptop and desktop width: no text cut off by its own column, no sideways scroll, and phone
 * controls large enough to touch. The homepage headline was once clipped at 1024 to 1280px while every other check
 * passed, because a clipped heading does not make the page scroll. See tests/support/layout-probes.ts.
 */

registerA11yFixture()

describe.each(LAYOUT_WIDTHS)('public pages at %ipx', (width) => {
  it('lay out inside their boxes', async () => {
    const context = await contextFor(null, { width, height: 800 })
    try {
      const page = await context.newPage()
      const problems: string[] = []
      for (const path of PUBLIC) problems.push(...(await layoutProblems(page, path, width)))
      expect(problems).toEqual([])
    } finally {
      await context.close()
    }
  })
})
