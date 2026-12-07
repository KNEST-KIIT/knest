import { describe, expect, it } from 'vitest'
import { STAFF_SCREENS, VIEWPORTS, brief, contextFor, registerA11yFixture, scan } from '../support/a11y-fixture'

/** The staff console at desktop width. The two widths are separate files so each fits the per-file duration budget. */

registerA11yFixture()

const viewport = VIEWPORTS.find((v) => v.name === 'desktop')!

describe('staff console at desktop width', () => {
  it('has no serious or critical accessibility violations on any screen', async () => {
    const context = await contextFor('super', viewport)
    try {
      for (const path of STAFF_SCREENS) {
        expect(brief(await scan(await context.newPage(), path)), path).toEqual([])
      }
    } finally {
      await context.close()
    }
  })
})
