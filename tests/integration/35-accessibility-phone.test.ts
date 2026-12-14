import { describe, expect, it } from 'vitest'
import { PUBLIC, VIEWPORTS, a11y, brief, contextFor, registerA11yFixture, scan } from '../support/a11y-fixture'

/** The public screens at a phone width. See 35-accessibility.test.ts for the rationale and the split. */

registerA11yFixture()

describe.each(VIEWPORTS.filter((v) => v.name === 'phone'))('public pages at $name width', ({ width, height }) => {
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
