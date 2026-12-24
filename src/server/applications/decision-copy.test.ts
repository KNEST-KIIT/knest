import { describe, expect, it } from 'vitest'
import { applicationStatus } from '@/db/schema'
import { applicationStatusChangedTemplate } from '@/server/notifications/templates'
import { mayExportApplications } from './review-constants'
import { cleanApplicantMessage, DECISION_COPY, MAX_APPLICANT_MESSAGE, nextStepsFor } from './decision-copy'
import { staffStatusChangeSchema } from './validation'

describe('decision copy', () => {
  it('has next steps for every application status, so no state is a dead end', () => {
    for (const status of applicationStatus.enumValues) {
      expect(DECISION_COPY[status].nextSteps.length, status).toBeGreaterThan(0)
    }
  })

  it('does not promise anything the product cannot back (no schedule, stipend or deadline)', () => {
    const all = Object.values(DECISION_COPY).flatMap((c) => [c.defaultMessage, ...c.nextSteps]).join(' ').toLowerCase()
    for (const banned of ['schedule', 'stipend', 'funding', 'grant', 'investor']) expect(all).not.toContain(banned)
  })

  it('sends the three outcomes somewhere useful', () => {
    expect(DECISION_COPY.accepted.action?.href).toBe('/dashboard')
    expect(DECISION_COPY.rejected.action?.href).toBe('/programs')
    expect(DECISION_COPY.waitlisted.action?.href).toBe('/programs')
  })

  it('falls back to the submitted guidance for an unknown status', () => {
    expect(nextStepsFor('something_new')).toBe(DECISION_COPY.submitted)
  })
})

describe('cleanApplicantMessage', () => {
  it('trims, normalises line endings and drops an empty message', () => {
    expect(cleanApplicantMessage('  Hello\r\nthere  ')).toBe('Hello\nthere')
    expect(cleanApplicantMessage('   ')).toBeNull()
    expect(cleanApplicantMessage(undefined)).toBeNull()
    expect(cleanApplicantMessage(42)).toBeNull()
  })
  it('bounds the length', () => {
    expect(cleanApplicantMessage('x'.repeat(MAX_APPLICANT_MESSAGE + 500))).toHaveLength(MAX_APPLICANT_MESSAGE)
  })
})

describe('status change input', () => {
  it('accepts a message to the applicant beside the internal note', () => {
    const parsed = staffStatusChangeSchema.safeParse({ status: 'accepted', note: 'strong', message: 'Welcome.' })
    expect(parsed.success).toBe(true)
  })
  it('refuses a message that is too long', () => {
    expect(staffStatusChangeSchema.safeParse({ status: 'accepted', message: 'x'.repeat(1501) }).success).toBe(false)
  })
})

describe('the decision e-mail', () => {
  it('carries the message to the applicant and keeps the subject neutral', () => {
    const accepted = applicationStatusChangedTemplate('Incubate', 'accepted', 'a1', 'Start details will follow.')
    const rejected = applicationStatusChangedTemplate('Incubate', 'rejected', 'a1', 'Try the next cohort.')
    expect(accepted.text).toContain('Start details will follow.')
    expect(accepted.subject).toBe(rejected.subject)
  })
  it('is unchanged when there is no message', () => {
    expect(applicationStatusChangedTemplate('Incubate', 'accepted', 'a1').text).not.toContain('null')
    expect(applicationStatusChangedTemplate('Incubate', 'accepted', 'a1', null).text).toBe(applicationStatusChangedTemplate('Incubate', 'accepted', 'a1').text)
  })
})

describe('who may export applications', () => {
  it('is program managers and super admins only', () => {
    expect(mayExportApplications('super_admin')).toBe(true)
    expect(mayExportApplications('program_manager')).toBe(true)
    for (const role of ['reviewer', 'content_admin', 'startup_manager', 'mentor_manager', 'lab_admin', null, undefined]) expect(mayExportApplications(role)).toBe(false)
  })
})
