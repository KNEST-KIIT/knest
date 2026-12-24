import { describe, expect, it } from 'vitest'
import { cleanReason, MAX_REASON } from './reason'
import { parseMemberFilters } from './filters'

describe('parseMemberFilters', () => {
  it('reads known values and drops anything the database would not accept', () => {
    expect(parseMemberFilters({ role: 'mentor', stage: 'mvp', verified: 'no', staff: '1', inactive: '1', school: ' School of Law ', q: ' ada ' })).toEqual({
      q: 'ada',
      staffOnly: true,
      inactiveOnly: true,
      role: 'mentor',
      stage: 'mvp',
      school: 'School of Law',
      verified: 'no',
    })
    const unknown = parseMemberFilters({ role: 'admin', stage: 'rocket', verified: 'maybe', staff: 'yes' })
    expect(unknown.role).toBeUndefined()
    expect(unknown.stage).toBeUndefined()
    expect(unknown.verified).toBeUndefined()
    expect(unknown.staffOnly).toBe(false)
  })
  it('treats empty strings as no filter', () => {
    expect(parseMemberFilters({ q: '  ', school: '', role: '' })).toMatchObject({ q: undefined, school: undefined, role: undefined })
  })
})

describe('cleanReason', () => {
  it('keeps a typed reason, trimmed and bounded, and nothing else', () => {
    expect(cleanReason('  Left the program  ')).toBe('Left the program')
    expect(cleanReason('x'.repeat(MAX_REASON + 50))).toHaveLength(MAX_REASON)
    expect(cleanReason('   ')).toBeNull()
    expect(cleanReason(undefined)).toBeNull()
    expect(cleanReason({ a: 1 })).toBeNull()
  })
})
