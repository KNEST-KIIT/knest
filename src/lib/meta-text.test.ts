import { describe, expect, it } from 'vitest'
import { clampDescription } from './meta-text'

describe('clampDescription', () => {
  it('leaves short text alone and collapses whitespace', () => {
    expect(clampDescription('  A short\n description. ')).toBe('A short description.')
  })

  it('returns undefined for nothing, so the layout description applies', () => {
    expect(clampDescription('')).toBeUndefined()
    expect(clampDescription('   ')).toBeUndefined()
    expect(clampDescription(null)).toBeUndefined()
  })

  it('cuts at a word boundary and never exceeds the limit', () => {
    const text = 'Mentorship for first-time founders who are validating an idea and need honest feedback from people who have shipped products. '.repeat(3)
    const out = clampDescription(text, 100)!
    expect(out.length).toBeLessThanOrEqual(100)
    expect(out.endsWith('…')).toBe(true)
    expect(out.slice(0, -1)).not.toMatch(/\s$/)
    expect(text.startsWith(out.slice(0, -1))).toBe(true)
  })
})
