import { afterEach, describe, expect, it } from 'vitest'
import { applicationReceivedTemplate, applicationStatusChangedTemplate, hackathonAnnouncementTemplate } from './templates'

it('does not promise a response date or interview details that the platform does not hold', () => {
  expect(applicationReceivedTemplate('Incubate').text).not.toContain('by the date')
  expect(applicationStatusChangedTemplate('Incubate', 'interview').text).toContain('contact you to arrange')
})

it('links application updates directly to the matching receipt', () => {
  expect(applicationReceivedTemplate('Incubate', 'application-123').text).toContain('/dashboard/applications/application-123')
  expect(applicationStatusChangedTemplate('Incubate', 'under_review', 'application-123').text).toContain('/dashboard/applications/application-123')
})

const original = process.env.NEXT_PUBLIC_SITE_URL
afterEach(() => {
  if (original === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
  else process.env.NEXT_PUBLIC_SITE_URL = original
})

describe('notification e-mails link to the site, not to a bare path', () => {
  it('uses the configured origin and tolerates a trailing slash', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://knest.example/'
    expect(applicationReceivedTemplate('Incubate').text).toContain('https://knest.example/dashboard/applications')
    expect(applicationStatusChangedTemplate('Incubate', 'accepted').text).toContain('https://knest.example/dashboard/applications')
  })

  it('keeps the subject identical for every outcome', () => {
    const subjects = new Set(['accepted', 'rejected', 'waitlisted', 'shortlisted'].map((s) => applicationStatusChangedTemplate('Incubate', s as never).subject))
    expect(subjects.size).toBe(1)
  })

  it('builds hackathon announcement emails with stripped header newlines and an absolute link', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://knest.example/'
    const mail = hackathonAnnouncementTemplate({
      event: 'Buildathon',
      slug: 'buildathon-2026',
      title: 'Schedule update\r\nPitch order',
      body: 'Demo pitch order is live now.',
    })
    expect(mail.subject).toBe('Buildathon: Schedule update Pitch order')
    expect(mail.subject).not.toMatch(/[\r\n]/)
    expect(mail.text).toContain('https://knest.example/hackathons/buildathon-2026?tab=announcements')
    expect(mail.html).toContain('Demo pitch order is live now.')
  })
})
