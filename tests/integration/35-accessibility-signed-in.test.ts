import { describe, expect, it } from 'vitest'
import { VIEWPORTS, a11y, brief, contextFor, registerA11yFixture, scan } from '../support/a11y-fixture'

/** Member, lab head and staff screens at both widths. See 35-accessibility.test.ts for the rationale and the split. */

registerA11yFixture()

describe.each(VIEWPORTS)('signed-in screens at $name width', ({ width, height }) => {
  it('member screens', async () => {
    const context = await contextFor('member', { width, height })
    try {
      for (const path of ['/dashboard', '/dashboard/applications', '/dashboard/events', `/apply/${a11y.programSlug}`, '/dashboard/lab-booking', `/dashboard/lab-booking/${a11y.labSlug}`]) {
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

  it('staff console', async () => {
    const context = await contextFor('super', { width, height })
    try {
      for (const path of ['/admin/overview', '/admin/applications', '/admin/enquiries', '/admin/members', '/admin/audit', '/admin/labs', '/admin/labs/report']) {
        expect(brief(await scan(await context.newPage(), path)), path).toEqual([])
      }
    } finally {
      await context.close()
    }
  })
})
