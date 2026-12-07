import { describe, expect, it } from 'vitest'
import { journeyStage, platformRole } from '@/db/schema'
import { JOURNEY_STEPS, journeyStepIndex, STAGE_TO_STEP } from './journey'
import { deriveAffiliation, isKiitEmail } from './affiliation'
import { checkRequestMessage, checkResponseNote, expiryFor, isExpired, MENTOR_REQUEST_LIMITS, requestTransition } from './mentors/requests'
import { DEFAULT_MESSAGE_RETENTION_MONTHS, DEFAULT_REPORT_RETENTION_MONTHS, retentionConfig, retentionCutoff } from './community/retention'

describe('journey strip (PM-01)', () => {
  it('maps every stored stage onto a real step', () => {
    for (const stage of journeyStage.enumValues) {
      expect(STAGE_TO_STEP[stage], stage).toBeDefined()
      const index = journeyStepIndex(stage)
      expect(JOURNEY_STEPS[index], stage).toBeDefined()
      expect(JOURNEY_STEPS[index]!.id).toBe(STAGE_TO_STEP[stage])
    }
  })

  it('puts the two stages the strip used to lose on the right step', () => {
    expect(journeyStepIndex('validation')).toBe(1)
    expect(journeyStepIndex('established')).toBe(JOURNEY_STEPS.length - 1)
  })

  it('shows all five steps, in order, for the five direct stages', () => {
    expect(['exploring', 'idea', 'mvp', 'early_revenue', 'scaling'].map(journeyStepIndex)).toEqual([0, 1, 2, 3, 4])
  })

  it('falls back to the first step for no stage or an unknown one, never -1', () => {
    expect(journeyStepIndex(null)).toBe(0)
    expect(journeyStepIndex(undefined)).toBe(0)
    expect(journeyStepIndex('nonsense')).toBe(0)
  })
})

describe('KIIT affiliation (PM-10)', () => {
  it('accepts kiit.ac.in and its subdomains, in any case', () => {
    expect(isKiitEmail('2205001@kiit.ac.in')).toBe(true)
    expect(isKiitEmail('Someone@KIIT.AC.IN')).toBe(true)
    expect(isKiitEmail('a@mail.kiit.ac.in')).toBe(true)
  })

  it('rejects look-alikes and malformed addresses', () => {
    for (const email of ['a@kiit.ac.in.evil.com', 'a@notkiit.ac.in', 'a@kiit-ac.in', 'a@evilkiit.ac.in', 'kiit.ac.in', '', null, undefined, 'a@b.com', 'a@kiit.ac.in@evil.com']) {
      expect(isKiitEmail(email), String(email)).toBe(false)
    }
  })

  it('needs a verified address to become kiit_verified', () => {
    const verified = new Date()
    expect(deriveAffiliation({ email: 'a@kiit.ac.in', emailVerified: verified, current: 'external' })).toBe('kiit_verified')
    expect(deriveAffiliation({ email: 'a@kiit.ac.in', emailVerified: null, current: 'external' })).toBe('external')
  })

  it('never lowers a value and keeps a self-declaration', () => {
    expect(deriveAffiliation({ email: 'a@gmail.com', emailVerified: new Date(), current: 'self_declared' })).toBe('self_declared')
    expect(deriveAffiliation({ email: 'a@gmail.com', emailVerified: new Date(), current: 'kiit_verified' })).toBe('kiit_verified')
  })
})

describe('faculty role (PM-08)', () => {
  it('is a stored platform role', () => {
    expect(platformRole.enumValues).toContain('faculty')
  })
})

describe('mentor requests (PM-04)', () => {
  it('requires a real message', () => {
    expect(checkRequestMessage('too short').ok).toBe(false)
    expect(checkRequestMessage(undefined).ok).toBe(false)
    expect(checkRequestMessage('x'.repeat(MENTOR_REQUEST_LIMITS.messageMax + 1)).ok).toBe(false)
    const ok = checkRequestMessage('  I am testing pricing for a campus laundry app and need advice.  ')
    expect(ok).toEqual({ ok: true, text: 'I am testing pricing for a campus laundry app and need advice.' })
  })

  it('treats the response note as optional and bounded', () => {
    expect(checkResponseNote(undefined)).toEqual({ ok: true, text: null })
    expect(checkResponseNote('   ')).toEqual({ ok: true, text: null })
    expect(checkResponseNote('x'.repeat(MENTOR_REQUEST_LIMITS.responseMax + 1)).ok).toBe(false)
  })

  it('lets only the mentor answer and only the requester withdraw', () => {
    expect(requestTransition('requested', 'accept', 'mentor')).toEqual({ ok: true, next: 'accepted' })
    expect(requestTransition('requested', 'decline', 'mentor')).toEqual({ ok: true, next: 'declined' })
    expect(requestTransition('requested', 'withdraw', 'requester')).toEqual({ ok: true, next: 'withdrawn' })
    expect(requestTransition('requested', 'accept', 'requester').ok).toBe(false)
    expect(requestTransition('requested', 'withdraw', 'mentor').ok).toBe(false)
  })

  it('refuses any move once a request is no longer open', () => {
    for (const status of ['accepted', 'declined', 'withdrawn', 'expired'] as const) {
      expect(requestTransition(status, 'accept', 'mentor').ok, status).toBe(false)
    }
  })

  it('expires an open request after the window and no other', () => {
    const now = new Date('2026-12-01T00:00:00Z')
    const expiresAt = expiryFor(now)
    expect(expiresAt.getTime() - now.getTime()).toBe(MENTOR_REQUEST_LIMITS.expiryDays * 86_400_000)
    expect(isExpired({ status: 'requested', expiresAt }, now)).toBe(false)
    expect(isExpired({ status: 'requested', expiresAt }, expiresAt)).toBe(true)
    expect(isExpired({ status: 'accepted', expiresAt }, new Date(expiresAt.getTime() + 1))).toBe(false)
  })
})

describe('community retention config', () => {
  it('uses the spec proposal when nothing is set', () => {
    expect(retentionConfig({})).toEqual({ messageMonths: DEFAULT_MESSAGE_RETENTION_MONTHS, reportMonths: DEFAULT_REPORT_RETENTION_MONTHS })
  })

  it('reads the period from the environment', () => {
    expect(retentionConfig({ COMMUNITY_MESSAGE_RETENTION_MONTHS: '6', COMMUNITY_REPORT_RETENTION_MONTHS: '36' })).toEqual({ messageMonths: 6, reportMonths: 36 })
  })

  it('rejects zero, negatives, words and absurd values instead of deleting everything', () => {
    for (const bad of ['0', '-3', 'twelve', '1.5', '', '9999']) {
      expect(retentionConfig({ COMMUNITY_MESSAGE_RETENTION_MONTHS: bad }).messageMonths, bad).toBe(DEFAULT_MESSAGE_RETENTION_MONTHS)
    }
  })

  it('computes the cutoff in calendar months', () => {
    expect(retentionCutoff(new Date('2026-12-06T10:00:00Z'), 12).toISOString()).toBe('2025-12-06T10:00:00.000Z')
    expect(retentionCutoff(new Date('2026-03-15T00:00:00Z'), 6).toISOString()).toBe('2025-09-15T00:00:00.000Z')
  })
})
