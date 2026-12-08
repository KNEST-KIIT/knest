import { describe, expect, it } from 'vitest'
import { VIEWPORTS, a11y, brief, contextFor, registerA11yFixture, scan } from '../support/a11y-fixture'

/** Member and lab head screens at both widths. The staff console has its own files (35-accessibility-staff*.test.ts). See 35-accessibility.test.ts for the rationale and the split. */

registerA11yFixture()

describe.each(VIEWPORTS)('signed-in screens at $name width', ({ width, height }) => {
  it('member screens', async () => {
    const context = await contextFor('member', { width, height })
    try {
      for (const path of ['/dashboard', '/dashboard/applications', '/dashboard/events', `/apply/${a11y.programSlug}`, '/dashboard/lab-booking', `/dashboard/lab-booking/${a11y.labSlug}`, '/dashboard/ventures', '/dashboard/ventures/new', '/dashboard/public-profile']) {
        expect(brief(await scan(await context.newPage(), path)), path).toEqual([])
      }
    } finally {
      await context.close()
    }
  })

  it('lab head console', async () => {
    const context = await contextFor('head', { width, height })
    try {
      for (const path of ['/dashboard/lab-staff', `/dashboard/lab-staff/${a11y.labSlug}`, `/dashboard/lab-staff/${a11y.labSlug}/report`]) {
        expect(brief(await scan(await context.newPage(), path)), path).toEqual([])
      }
    } finally {
      await context.close()
    }
  })

})
