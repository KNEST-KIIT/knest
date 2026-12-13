import { describe, expect, it } from 'vitest'
import { STAFF_SCREENS, contextFor, registerA11yFixture } from '../support/a11y-fixture'
import { LAYOUT_WIDTHS, layoutProblems } from '../support/layout-probes'

/** Every staff-console screen at phone, laptop and desktop width. Same checks as 130-layout-public. */

registerA11yFixture()

describe.each(LAYOUT_WIDTHS)('staff console at %ipx', (width) => {
  it('lays out inside its boxes', async () => {
    const context = await contextFor('super', { width, height: 800 })
    try {
      const page = await context.newPage()
      const problems: string[] = []
      for (const path of STAFF_SCREENS) problems.push(...(await layoutProblems(page, path, width)))
      expect(problems).toEqual([])
    } finally {
      await context.close()
    }
  })
})
