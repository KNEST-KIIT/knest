import { describe, expect, it } from 'vitest'
import { EMPTY_PREVIEW, type OnboardingPreview } from './preview-types'
import { pickStartHere } from './start-here'

const preview: OnboardingPreview = {
  programs: [
    { slug: 'closed-idea', title: 'Closed idea program', tagline: 'x', stages: ['idea'], open: false },
    { slug: 'idea-open', title: 'Idea open', tagline: 'Test it first.', stages: ['idea', 'validation'], open: true },
    { slug: 'scale-open', title: 'Scale open', tagline: 'Grow.', stages: ['scaling'], open: true },
  ],
  events: [
    { slug: 'mixer', title: 'Founders mixer', summary: 'Meet people.', startsAt: '2026-12-20T10:30:00.000Z' },
    { slug: 'demo-day', title: 'Demo day', summary: 'Pitch.', startsAt: '2026-12-28T10:30:00.000Z' },
  ],
  resources: [
    { slug: 'pitch-deck', title: 'Pitch deck template', summary: 'Template.', format: 'template', stages: ['scaling'], minutes: null },
    { slug: 'ten-interviews', title: 'Ten customer interviews', summary: 'How.', format: 'video', stages: ['idea'], minutes: 12 },
  ],
}

describe('pickStartHere', () => {
  it('gives a founder-stage person an open program for their stage, the next event and a resource for their stage', () => {
    const items = pickStartHere(preview, 'idea', 'student')
    expect(items.map((i) => [i.kind, i.href])).toEqual([
      ['program', '/programs/idea-open'],
      ['event', '/events/mixer'],
      ['resource', '/resources/ten-interviews'],
    ])
    expect(items[0]?.meta).toBe('Applications open')
    expect(items[2]?.meta).toBe('Video, 12 min')
  })

  it('never offers a closed program or one for another stage', () => {
    const items = pickStartHere(preview, 'idea', 'founder')
    expect(items.some((i) => i.href === '/programs/closed-idea')).toBe(false)
    expect(items.some((i) => i.href === '/programs/scale-open')).toBe(false)
  })

  it('leaves a kind out when nothing fits, instead of padding the list', () => {
    expect(pickStartHere(preview, 'mvp', 'founder').map((i) => i.kind)).toEqual(['event'])
    expect(pickStartHere(preview, null, 'student').map((i) => i.kind)).toEqual(['event'])
  })

  it('gives mentors, investors and partners the next events and a resource, with no program', () => {
    for (const role of ['mentor', 'investor', 'partner']) {
      const items = pickStartHere(preview, 'idea', role)
      expect(items.map((i) => i.kind)).toEqual(['event', 'event', 'resource'])
    }
  })

  it('returns nothing when KNEST has published nothing yet', () => {
    expect(pickStartHere(EMPTY_PREVIEW, 'idea', 'student')).toEqual([])
    expect(pickStartHere(EMPTY_PREVIEW, null, 'mentor')).toEqual([])
  })
})
