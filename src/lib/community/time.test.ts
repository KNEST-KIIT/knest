import { describe, expect, it } from 'vitest'
import { timeAgo } from './time'

const now = Date.parse('2026-12-02T10:00:00.000Z')
const ago = (ms: number) => new Date(now - ms)
const MIN = 60_000

describe('timeAgo', () => {
  it('says just now under a minute, and never negative for a clock a little ahead', () => {
    expect(timeAgo(ago(20_000), now)).toBe('just now')
    expect(timeAgo(ago(-5000), now)).toBe('just now')
  })
  it('uses plain words with singular and plural', () => {
    expect(timeAgo(ago(MIN), now)).toBe('1 minute ago')
    expect(timeAgo(ago(5 * MIN), now)).toBe('5 minutes ago')
    expect(timeAgo(ago(60 * MIN), now)).toBe('1 hour ago')
    expect(timeAgo(ago(3 * 60 * MIN), now)).toBe('3 hours ago')
    expect(timeAgo(ago(24 * 60 * MIN), now)).toBe('1 day ago')
    expect(timeAgo(ago(3 * 24 * 60 * MIN), now)).toBe('3 days ago')
  })
  it('falls back to a date after a week', () => {
    expect(timeAgo(ago(10 * 24 * 60 * MIN), now)).toMatch(/Nov 2026/)
  })
})
