import { describe, expect, it } from 'vitest'
import { canConfirm, matchesTypedConfirmation } from './confirm-dialog'

describe('matchesTypedConfirmation', () => {
  it('ignores case and surrounding space', () => {
    expect(matchesTypedConfirmation('  Ada@Example.com ', 'ada@example.com')).toBe(true)
  })
  it('rejects a different phrase, and an empty expectation', () => {
    expect(matchesTypedConfirmation('ada@example.org', 'ada@example.com')).toBe(false)
    expect(matchesTypedConfirmation('', '')).toBe(false)
  })
})

describe('canConfirm', () => {
  it('needs a reason only when one is required', () => {
    expect(canConfirm({ reason: '', requireReason: false })).toBe(true)
    expect(canConfirm({ reason: '   ', requireReason: true })).toBe(false)
    expect(canConfirm({ reason: 'Requested by the member', requireReason: true })).toBe(true)
  })
  it('needs the typed phrase to match when one is asked for', () => {
    expect(canConfirm({ typed: 'nope', expectedTyped: 'erase' })).toBe(false)
    expect(canConfirm({ typed: 'ERASE', expectedTyped: 'erase' })).toBe(true)
  })
  it('needs both when both are asked for', () => {
    expect(canConfirm({ reason: 'x', requireReason: true, typed: 'bad', expectedTyped: 'erase' })).toBe(false)
    expect(canConfirm({ reason: '', requireReason: true, typed: 'erase', expectedTyped: 'erase' })).toBe(false)
    expect(canConfirm({ reason: 'x', requireReason: true, typed: 'erase', expectedTyped: 'erase' })).toBe(true)
  })
})
