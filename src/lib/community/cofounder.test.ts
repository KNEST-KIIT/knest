import { describe, expect, it } from 'vitest'
import {
  checkCardProfile,
  checkIntroNote,
  checkMessageText,
  decodeDirectoryCursor,
  encodeDirectoryCursor,
  escapeLike,
  hasCardProfile,
  INTRO_LIMITS,
  introTransition,
  isUnread,
  MESSAGE_LIMITS,
  normaliseTag,
  parseDirectoryFilters,
  sharedTags,
} from './cofounder'

const now = new Date('2026-12-02T10:00:00.000Z')
const oldMember = new Date('2026-10-01T00:00:00.000Z')
const newMember = new Date('2026-12-01T00:00:00.000Z')

describe('normaliseTag', () => {
  it('lower-cases, collapses spaces and strips odd characters', () => {
    expect(normaliseTag('  Machine   Learning ')).toBe('machine learning')
    expect(normaliseTag('C++')).toBe('c++')
    expect(normaliseTag('B2B <script>')).toBe('b2b script')
  })
  it('refuses tags that are too short or too long', () => {
    expect(normaliseTag('a')).toBeNull()
    expect(normaliseTag('x'.repeat(31))).toBeNull()
    expect(normaliseTag('!!!')).toBeNull()
  })
})

describe('checkCardProfile', () => {
  it('accepts an empty card and normalises a full one', () => {
    expect(checkCardProfile({})).toEqual({ ok: true, profile: { building: '', lookingFor: '', commitment: null, areas: [] } })
    const r = checkCardProfile({ building: '  A tool for  clinics ', lookingFor: 'A technical co-founder', commitment: 'full_time', areas: ['Health', 'health', 'AI '] })
    expect(r).toEqual({ ok: true, profile: { building: 'A tool for  clinics', lookingFor: 'A technical co-founder', commitment: 'full_time', areas: ['health', 'ai'] } })
  })
  it('takes areas as a comma string too', () => {
    const r = checkCardProfile({ areas: 'fintech, edtech,,' })
    expect(r.ok && r.profile.areas).toEqual(['fintech', 'edtech'])
  })
  it('refuses links on the card', () => {
    const r = checkCardProfile({ building: 'See https://example.com' })
    expect(r).toMatchObject({ ok: false, field: 'building' })
  })
  it('refuses over-long text and says by how much', () => {
    const r = checkCardProfile({ lookingFor: 'x'.repeat(410) })
    expect(r).toMatchObject({ ok: false, field: 'lookingFor' })
    expect(!r.ok && r.error).toContain('10 over')
  })
  it('refuses an unknown commitment, too many areas and non-string input', () => {
    expect(checkCardProfile({ commitment: 'forever' })).toMatchObject({ ok: false, field: 'commitment' })
    expect(checkCardProfile({ areas: ['aa', 'bb', 'cc', 'dd', 'ee', 'ff', 'gg'] })).toMatchObject({ ok: false, field: 'areas' })
    expect(checkCardProfile({ areas: [1, 2] })).toMatchObject({ ok: false, field: 'areas' })
    expect(checkCardProfile({ building: 5 })).toMatchObject({ ok: false, field: 'building' })
    expect(checkCardProfile({ areas: ['!'] })).toMatchObject({ ok: false, field: 'areas' })
  })
})

describe('hasCardProfile', () => {
  const empty = { building: '', lookingFor: '', commitment: null, areas: [] }
  it('is false for an empty card with no skills and true when anything is set', () => {
    expect(hasCardProfile(empty)).toBe(false)
    expect(hasCardProfile(empty, ['design'])).toBe(true)
    expect(hasCardProfile({ ...empty, commitment: 'exploring' })).toBe(true)
    expect(hasCardProfile({ ...empty, building: '  ' })).toBe(false)
  })
})

describe('sharedTags', () => {
  it('matches skills and areas in either direction, case-insensitively, once each', () => {
    expect(sharedTags({ skills: ['Python', 'Design'], areas: ['health'] }, { skills: ['python'], areas: ['Health', 'python'] })).toEqual(['python', 'health'])
    expect(sharedTags({ skills: [], areas: [] }, { skills: ['x1'], areas: [] })).toEqual([])
  })
})

describe('parseDirectoryFilters', () => {
  it('defaults to relevance with no filters', () => {
    expect(parseDirectoryFilters({})).toEqual({ skill: null, school: null, commitment: null, lookingFor: null, sort: 'relevance' })
  })
  it('keeps valid values, lower-cases the skill and ignores junk', () => {
    expect(parseDirectoryFilters({ skill: ' React ', school: 'KIIT', commitment: 'part_time', lookingFor: 'designer', sort: 'newest' })).toEqual({
      skill: 'react',
      school: 'KIIT',
      commitment: 'part_time',
      lookingFor: 'designer',
      sort: 'newest',
    })
    expect(parseDirectoryFilters({ commitment: 'x', sort: 'random', skill: 5, school: '   ' })).toEqual({ skill: null, school: null, commitment: null, lookingFor: null, sort: 'relevance' })
  })
  it('caps a filter at sixty characters', () => {
    expect(parseDirectoryFilters({ lookingFor: 'a'.repeat(200) }).lookingFor).toHaveLength(60)
  })
})

describe('escapeLike', () => {
  it('escapes wildcard characters so a filter matches literally', () => {
    expect(escapeLike('100%_ok\\')).toBe('100\\%\\_ok\\\\')
  })
})

describe('directory cursors', () => {
  it('round-trips score, time and id', () => {
    const at = new Date('2026-11-30T08:15:00.123Z')
    const c = encodeDirectoryCursor(3, at, 'abcdef12-3456')
    expect(decodeDirectoryCursor(c)).toEqual({ score: 3, at, id: 'abcdef12-3456' })
  })
  it('rejects tampered or malformed cursors', () => {
    expect(decodeDirectoryCursor(null)).toBeNull()
    expect(decodeDirectoryCursor('!!!')).toBeNull()
    expect(decodeDirectoryCursor(Buffer.from('x|2026-11-30T08:15:00.123Z|abcdef12', 'utf8').toString('base64url'))).toBeNull()
    expect(decodeDirectoryCursor(Buffer.from('1|nope|abcdef12', 'utf8').toString('base64url'))).toBeNull()
    expect(decodeDirectoryCursor('a'.repeat(300))).toBeNull()
  })
})

describe('checkIntroNote', () => {
  it('requires a real note within the length range', () => {
    expect(checkIntroNote(undefined).ok).toBe(false)
    expect(checkIntroNote('hi').ok).toBe(false)
    expect(checkIntroNote('x'.repeat(INTRO_LIMITS.noteMax + 1))).toMatchObject({ ok: false })
    expect(checkIntroNote('  I like what you are building.  ')).toEqual({ ok: true, text: 'I like what you are building.' })
  })
  it('allows one link and no more', () => {
    expect(checkIntroNote('My work: https://a.example/x and more words').ok).toBe(true)
    expect(checkIntroNote('https://a.example/x and https://b.example/y together').ok).toBe(false)
  })
})

describe('checkMessageText', () => {
  it('refuses empty and over-long messages', () => {
    expect(checkMessageText('   ', oldMember, now).ok).toBe(false)
    expect(checkMessageText(3, oldMember, now).ok).toBe(false)
    expect(checkMessageText('x'.repeat(MESSAGE_LIMITS.bodyMax + 1), oldMember, now).ok).toBe(false)
    expect(checkMessageText('Hello there', oldMember, now)).toEqual({ ok: true, text: 'Hello there' })
  })
  it('applies the new-member link limit', () => {
    const two = 'https://a.example/1 https://b.example/2'
    expect(checkMessageText(two, newMember, now).ok).toBe(false)
    expect(checkMessageText(two, oldMember, now).ok).toBe(true)
  })
})

describe('introTransition', () => {
  it('lets the recipient accept or decline a requested intro', () => {
    expect(introTransition('requested', 'accept', 'recipient')).toEqual({ ok: true, next: 'accepted' })
    expect(introTransition('requested', 'decline', 'recipient')).toEqual({ ok: true, next: 'declined' })
  })
  it('lets only the requester withdraw', () => {
    expect(introTransition('requested', 'withdraw', 'requester')).toEqual({ ok: true, next: 'withdrawn' })
    expect(introTransition('requested', 'withdraw', 'recipient').ok).toBe(false)
  })
  it('keeps the requester from answering their own intro', () => {
    expect(introTransition('requested', 'accept', 'requester').ok).toBe(false)
    expect(introTransition('requested', 'decline', 'requester').ok).toBe(false)
  })
  it('allows nothing once an intro is answered', () => {
    for (const s of ['accepted', 'declined', 'withdrawn'] as const) {
      for (const a of ['accept', 'decline', 'withdraw'] as const) {
        expect(introTransition(s, a, 'recipient').ok, `${s} ${a}`).toBe(false)
        expect(introTransition(s, a, 'requester').ok, `${s} ${a}`).toBe(false)
      }
    }
  })
})

describe('isUnread', () => {
  it('treats a never-opened thread as unread and compares otherwise', () => {
    const m = new Date('2026-12-02T09:00:00.000Z')
    expect(isUnread(m, null)).toBe(true)
    expect(isUnread(m, new Date('2026-12-02T08:00:00.000Z'))).toBe(true)
    expect(isUnread(m, new Date('2026-12-02T09:00:00.000Z'))).toBe(false)
    expect(isUnread(m, new Date('2026-12-02T10:00:00.000Z'))).toBe(false)
  })
})
