import { describe, expect, it } from 'vitest'
import { BASE } from '../support/helpers'

/**
 * Audit Q-03: files 55 and 56 call the route handlers in-process and flip the flag themselves, so they never prove that
 * a server STARTED with FEATURE_COMMUNITY=true serves the routes. CI sets the flag for this job; this file proves the
 * running server honours it. When the flag is not set (a local run) the file asserts the opposite, so it is
 * meaningful either way.
 */
const flagOn = process.env.FEATURE_COMMUNITY === 'true'

describe('the community flag on the running server', () => {
  it(flagOn ? 'serves the community API (401 for a stranger, not 404)' : 'hides the community API (404)', async () => {
    const res = await fetch(`${BASE()}/api/community/channels`, { headers: { 'x-forwarded-for': '203.0.113.201' } })
    if (flagOn) {
      expect([200, 401, 403]).toContain(res.status)
    } else {
      expect(res.status).toBe(404)
    }
  })
})
