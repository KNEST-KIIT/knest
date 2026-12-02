import { describe, expect, it } from 'vitest'
import {
  checkModeration,
  checkPostText,
  countLinks,
  countsAsStrike,
  decodeCursor,
  duplicateKey,
  encodeCursor,
  isNewMember,
  laterOf,
  LIMITS,
  linkLimitFor,
  normaliseText,
  oneLine,
  reportStatusFor,
  sanctionEnd,
  showsNewBadge,
  withinEditWindow,
  writeStanding,
} from './rules'

const now = new Date('2026-12-02T10:00:00.000Z')
const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000)

describe('normaliseText', () => {
  it('trims, unifies newlines and strips control and direction-override characters', () => {
    expect(normaliseText('  hi\r\nthere\u0000‮  ')).toBe('hi\nthere')
  })
  it('collapses runs of blank lines to one', () => {
    expect(normaliseText('a\n\n\n\n\nb')).toBe('a\n\nb')
  })
})

describe('countLinks', () => {
  it('counts a markdown link and a bare address once each', () => {
    expect(countLinks('see [docs](https://example.com/a) and https://other.dev/x')).toBe(2)
  })
  it('does not count the same address twice, or trailing punctuation as part of it', () => {
    expect(countLinks('https://a.dev/x. also https://a.dev/x')).toBe(1)
  })
  it('counts no links in plain text', () => {
    expect(countLinks('no links, just words: example.com is not a link here')).toBe(0)
  })
})

describe('new-member limits', () => {
  it('a member is new for seven days', () => {
    expect(isNewMember(daysAgo(6), now)).toBe(true)
    expect(isNewMember(daysAgo(8), now)).toBe(false)
  })
  it('the New here badge shows for fourteen days', () => {
    expect(showsNewBadge(daysAgo(13), now)).toBe(true)
    expect(showsNewBadge(daysAgo(15), now)).toBe(false)
  })
  it('allows one link in the first week and five after', () => {
    expect(linkLimitFor(daysAgo(1), now)).toBe(1)
    expect(linkLimitFor(daysAgo(30), now)).toBe(5)
  })
})

describe('checkPostText', () => {
  const veteran = daysAgo(60)
  it('accepts a normal post and returns trimmed text', () => {
    expect(checkPostText({ title: ' Hello ', body: ' I am building a thing. ' }, 'post', veteran, now)).toEqual({ ok: true, title: 'Hello', body: 'I am building a thing.' })
  })
  it('refuses an empty or non-string body', () => {
    expect(checkPostText({ body: '   ' }, 'post', veteran, now).ok).toBe(false)
    expect(checkPostText({ body: 42 }, 'post', veteran, now).ok).toBe(false)
    expect(checkPostText({}, 'reply', veteran, now).ok).toBe(false)
  })
  it('enforces 4000 characters for a post and 2000 for a reply, and says by how much', () => {
    expect(checkPostText({ body: 'a'.repeat(LIMITS.postBodyMax) }, 'post', veteran, now).ok).toBe(true)
    const over = checkPostText({ body: 'a'.repeat(LIMITS.postBodyMax + 5) }, 'post', veteran, now)
    expect(over.ok).toBe(false)
    if (!over.ok) expect(over.error).toMatch(/5 over/)
    expect(checkPostText({ body: 'a'.repeat(LIMITS.replyBodyMax + 1) }, 'reply', veteran, now).ok).toBe(false)
  })
  it('refuses a title on a reply and a title that is too long', () => {
    expect(checkPostText({ title: 'x', body: 'hello' }, 'reply', veteran, now).ok).toBe(false)
    expect(checkPostText({ title: 'x'.repeat(LIMITS.titleMax + 1), body: 'hello' }, 'post', veteran, now).ok).toBe(false)
  })
  it('limits a new member to one link, and anyone to five', () => {
    const two = 'https://a.dev and https://b.dev'
    expect(checkPostText({ body: two }, 'post', daysAgo(1), now).ok).toBe(false)
    expect(checkPostText({ body: 'https://a.dev' }, 'post', daysAgo(1), now).ok).toBe(true)
    expect(checkPostText({ body: two }, 'post', veteran, now).ok).toBe(true)
    const six = Array.from({ length: 6 }, (_, i) => `https://site${i}.dev`).join(' ')
    expect(checkPostText({ body: six }, 'post', veteran, now).ok).toBe(false)
  })
})

describe('duplicateKey', () => {
  it('treats spacing and capitals as the same message', () => {
    expect(duplicateKey('Hello   World\n')).toBe(duplicateKey('hello world'))
  })
})

describe('withinEditWindow', () => {
  it('allows fifteen minutes and not a second more', () => {
    expect(withinEditWindow(new Date(now.getTime() - 15 * 60 * 1000), now)).toBe(true)
    expect(withinEditWindow(new Date(now.getTime() - 15 * 60 * 1000 - 1), now)).toBe(false)
  })
})

describe('cursors', () => {
  const id = '3f2b8a90-1111-4222-8333-444455556666'
  it('round-trips a time and id', () => {
    const at = new Date('2026-12-01T08:30:15.123Z')
    expect(decodeCursor(encodeCursor(at, id))).toEqual({ at, id })
  })
  it('rejects garbage, oversize and tampered values instead of throwing', () => {
    expect(decodeCursor(null)).toBeNull()
    expect(decodeCursor('')).toBeNull()
    expect(decodeCursor('not-a-cursor')).toBeNull()
    expect(decodeCursor('x'.repeat(500))).toBeNull()
    expect(decodeCursor(Buffer.from("2026-12-01T08:30:15.123Z|1' or 1=1 --", 'utf8').toString('base64url'))).toBeNull()
    expect(decodeCursor(Buffer.from('yesterday|' + id, 'utf8').toString('base64url'))).toBeNull()
  })
})

describe('writeStanding', () => {
  it('lets a member in good standing write', () => {
    expect(writeStanding({ mutedUntil: null, suspendedUntil: null }, now)).toEqual({ ok: true })
  })
  it('refuses a muted member until the mute ends, then lets them write', () => {
    const muted = { mutedUntil: new Date(now.getTime() + 1000), suspendedUntil: null }
    expect(writeStanding(muted, now)).toMatchObject({ ok: false, code: 'muted' })
    expect(writeStanding(muted, new Date(now.getTime() + 2000))).toEqual({ ok: true })
  })
  it('a suspension outranks a mute', () => {
    const both = { mutedUntil: new Date(now.getTime() + 1000), suspendedUntil: new Date(now.getTime() + 1000) }
    expect(writeStanding(both, now)).toMatchObject({ ok: false, code: 'suspended' })
  })
})

describe('checkModeration', () => {
  it('needs a known action and a written reason', () => {
    expect(checkModeration({ action: 'explode', reason: 'because' }, 'post').ok).toBe(false)
    expect(checkModeration({ action: 'warn' }, 'post').ok).toBe(false)
    expect(checkModeration({ action: 'warn', reason: 'abc' }, 'post').ok).toBe(false)
    expect(checkModeration({ action: 'warn', reason: 'x'.repeat(LIMITS.reasonMax + 1) }, 'post').ok).toBe(false)
    expect(checkModeration({ action: 'warn', reason: 'Rude to a newcomer.' }, 'post')).toMatchObject({ ok: true, action: 'warn', duration: null })
  })
  it('hide and remove apply to posts only', () => {
    expect(checkModeration({ action: 'hide', reason: 'Spam link.' }, 'user').ok).toBe(false)
    expect(checkModeration({ action: 'remove', reason: 'Spam link.' }, 'user').ok).toBe(false)
    expect(checkModeration({ action: 'remove', reason: 'Spam link.' }, 'post').ok).toBe(true)
  })
  it('mute and suspend need a permitted length, and other actions refuse one', () => {
    expect(checkModeration({ action: 'mute', reason: 'Cool off.' }, 'post').ok).toBe(false)
    expect(checkModeration({ action: 'mute', reason: 'Cool off.', duration: '30d' }, 'post').ok).toBe(false)
    expect(checkModeration({ action: 'mute', reason: 'Cool off.', duration: '24h' }, 'post')).toMatchObject({ ok: true, duration: '24h' })
    expect(checkModeration({ action: 'suspend', reason: 'Repeated abuse.', duration: '24h' }, 'user').ok).toBe(false)
    expect(checkModeration({ action: 'suspend', reason: 'Repeated abuse.', duration: '30d' }, 'user')).toMatchObject({ ok: true, duration: '30d' })
    expect(checkModeration({ action: 'warn', reason: 'Please be kind.', duration: '7d' }, 'post').ok).toBe(false)
  })
})

describe('sanctions', () => {
  it('adds the length to now', () => {
    expect(sanctionEnd('24h', now).toISOString()).toBe('2026-12-03T10:00:00.000Z')
    expect(sanctionEnd('7d', now).toISOString()).toBe('2026-12-09T10:00:00.000Z')
  })
  it('never shortens a longer sanction already running', () => {
    const long = new Date('2027-01-01T00:00:00.000Z')
    expect(laterOf(long, sanctionEnd('7d', now))).toBe(long)
    expect(laterOf(null, sanctionEnd('7d', now)).toISOString()).toBe('2026-12-09T10:00:00.000Z')
  })
  it('a dismissal is the only action that does not count as actioned, and warn, hide and remove are the strikes', () => {
    expect(reportStatusFor('dismiss')).toBe('dismissed')
    expect(reportStatusFor('mute')).toBe('actioned')
    expect(['hide', 'remove', 'warn'].every((a) => countsAsStrike(a as 'hide'))).toBe(true)
    expect(countsAsStrike('mute')).toBe(false)
    expect(countsAsStrike('dismiss')).toBe(false)
  })
})

describe('oneLine', () => {
  it('takes the first non-empty line and shortens a long one', () => {
    expect(oneLine('\n\nBuilding a farm app\nsecond line')).toBe('Building a farm app')
    expect(oneLine('a'.repeat(300), 20)).toHaveLength(20)
    expect(oneLine(null)).toBe('')
  })
})
