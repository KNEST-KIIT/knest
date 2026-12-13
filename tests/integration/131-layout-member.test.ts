import { describe, expect, it } from 'vitest'
import { a11y, contextFor, registerA11yFixture } from '../support/a11y-fixture'
import { LAYOUT_WIDTHS, layoutProblems } from '../support/layout-probes'

/** Signed-in member and lab-head screens at phone, laptop and desktop width. Same checks as 130-layout-public. */

registerA11yFixture()

describe.each(LAYOUT_WIDTHS)('member screens at %ipx', (width) => {
  it('lay out inside their boxes', async () => {
    const context = await contextFor('member', { width, height: 800 })
    try {
      const page = await context.newPage()
      const problems: string[] = []
      for (const path of ['/dashboard', '/dashboard/applications', '/dashboard/events', '/dashboard/library', '/dashboard/mentor-requests', '/dashboard/ventures', '/dashboard/ventures/new', '/dashboard/public-profile', '/dashboard/account', '/dashboard/notifications', '/dashboard/lab-booking', `/dashboard/lab-booking/${a11y.labSlug}`, `/apply/${a11y.programSlug}`]) {
        problems.push(...(await layoutProblems(page, path, width)))
      }
      expect(problems).toEqual([])
    } finally {
      await context.close()
    }
  })

  it('lab head console lays out inside its boxes', async () => {
    const context = await contextFor('head', { width, height: 800 })
    try {
      const page = await context.newPage()
      const problems: string[] = []
      for (const path of ['/dashboard/lab-staff', `/dashboard/lab-staff/${a11y.labSlug}`, `/dashboard/lab-staff/${a11y.labSlug}/report`]) {
        problems.push(...(await layoutProblems(page, path, width)))
      }
      expect(problems).toEqual([])
    } finally {
      await context.close()
    }
  })
})
