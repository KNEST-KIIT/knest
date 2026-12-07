import { describe, expect, it } from 'vitest'
import { isValidProgramSlug, notifyMarker, notifyMessage, notifyRequestSchema, parseNotifySlug } from './notify'

describe('notify-me marker', () => {
  it('round-trips the program slug through the message', () => {
    const message = notifyMessage('Incubate 2027', 'incubate-2027')
    expect(message).toContain('Incubate 2027')
    expect(parseNotifySlug(message)).toBe('incubate-2027')
  })
  it('reads nothing from an ordinary message, or one that only mentions the marker mid-text', () => {
    expect(parseNotifySlug('Can you tell me about the program?')).toBeNull()
    expect(parseNotifySlug(`${notifyMarker('a')} and then more text`)).toBeNull()
  })
})

describe('isValidProgramSlug', () => {
  it('accepts lower-case slugs and rejects anything that could reach a query or a path', () => {
    expect(isValidProgramSlug('incubate-2027')).toBe(true)
    for (const bad of ['', 'A', '../x', 'a b', 'a]', 'a%', "a'--", 'x'.repeat(101), 42, null]) expect(isValidProgramSlug(bad)).toBe(false)
  })
})

describe('notifyRequestSchema', () => {
  it('lower-cases and trims the address', () => {
    expect(notifyRequestSchema.parse({ name: ' Ada ', email: ' ADA@Example.com ' })).toEqual({ name: 'Ada', email: 'ada@example.com' })
  })
  it('rejects a missing name or a bad address', () => {
    expect(notifyRequestSchema.safeParse({ name: 'A', email: 'ada@example.com' }).success).toBe(false)
    expect(notifyRequestSchema.safeParse({ name: 'Ada', email: 'nope' }).success).toBe(false)
  })
})
