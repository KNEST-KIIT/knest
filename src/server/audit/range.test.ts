import { describe, expect, it } from 'vitest'
import { auditRange, parseDateOnly } from './range'

describe('parseDateOnly', () => {
  it('accepts a real date and rejects shapes and impossible days', () => {
    expect(parseDateOnly('2026-12-06')).toBe('2026-12-06')
    for (const bad of ['2026-02-30', '2026-13-01', '06-12-2026', '2026-12-6', '', undefined, '2026-12-06T00:00']) expect(parseDateOnly(bad)).toBeNull()
  })
})

describe('auditRange', () => {
  it('covers whole days in India time: from the start of the first day to the start of the day after the last', () => {
    const range = auditRange('2026-12-01', '2026-12-01')!
    expect(range.start?.toISOString()).toBe('2026-11-30T18:30:00.000Z')
    expect(range.end?.toISOString()).toBe('2026-12-01T18:30:00.000Z')
  })
  it('leaves an end open when only one date is given', () => {
    expect(auditRange('2026-12-01', undefined)).toEqual({ start: new Date('2026-11-30T18:30:00.000Z'), end: null })
    expect(auditRange(undefined, '2026-12-01')?.start).toBeNull()
  })
  it('refuses a range that ends before it begins', () => {
    expect(auditRange('2026-12-05', '2026-12-01')).toBeNull()
  })
  it('ignores an invalid date instead of failing', () => {
    expect(auditRange('nonsense', undefined)).toEqual({ start: null, end: null })
  })
})
