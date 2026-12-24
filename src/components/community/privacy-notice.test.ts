import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { COMMUNITY_PRIVACY_NOTICE_APPROVED, PrivacyNotice } from './privacy-notice'

describe('community privacy notice', () => {
  const html = renderToStaticMarkup(createElement(PrivacyNotice, { messageMonths: 9, reportMonths: 30 }))

  it('is marked as a draft pending counsel approval until the owner records approval', () => {
    expect(COMMUNITY_PRIVACY_NOTICE_APPROVED).toBe(false)
    expect(html).toContain('Draft, pending counsel approval')
  })

  it('states the retention periods it is given, not fixed numbers', () => {
    expect(html).toContain('9 months')
    expect(html).toContain('30 months')
  })

  it('says staff read a message only through a report, and that content is not used for tracking', () => {
    expect(html).toMatch(/only when a member reports it/i)
    expect(html).toMatch(/not used for advertising or tracking/i)
  })
})
