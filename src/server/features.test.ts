import { describe, expect, it } from 'vitest'
import { isCommunityEnabled, isLabAttendanceQrEnabled, isLabBookingEnabled } from './features'

describe('isLabBookingEnabled', () => {
  it('is on when unset: every feature ships on', () => expect(isLabBookingEnabled({})).toBe(true))
  it('is on for empty and for any value other than the exact string "false"', () => {
    for (const v of ['', 'true', '1', 'FALSE', 'no', ' false', 'off']) {
      expect(isLabBookingEnabled({ FEATURE_LAB_BOOKING: v }), JSON.stringify(v)).toBe(true)
    }
  })
  it('is off only for exactly "false"', () => expect(isLabBookingEnabled({ FEATURE_LAB_BOOKING: 'false' })).toBe(false))
})

describe('isLabAttendanceQrEnabled', () => {
  it('is on when unset', () => expect(isLabAttendanceQrEnabled({})).toBe(true))
  it('is on for empty and for any value other than the exact string "false"', () => {
    for (const v of ['', 'true', '1', 'FALSE', 'no', ' false']) {
      expect(isLabAttendanceQrEnabled({ FEATURE_LAB_ATTENDANCE_QR: v }), JSON.stringify(v)).toBe(true)
    }
  })
  it('is off only for exactly "false"', () => expect(isLabAttendanceQrEnabled({ FEATURE_LAB_ATTENDANCE_QR: 'false' })).toBe(false))
  it('also requires lab booking: switching booking off switches QR off too', () => {
    expect(isLabAttendanceQrEnabled({ FEATURE_LAB_BOOKING: 'false' })).toBe(false)
    expect(isLabAttendanceQrEnabled({ FEATURE_LAB_BOOKING: 'false', FEATURE_LAB_ATTENDANCE_QR: 'true' })).toBe(false)
  })
})

describe('isCommunityEnabled', () => {
  it('is off when unset: the community opens only on purpose', () => expect(isCommunityEnabled({})).toBe(false))
  it('is off for empty and for any value other than the exact string "true"', () => {
    for (const v of ['', 'false', '1', 'TRUE', 'yes', ' true', 'on']) {
      expect(isCommunityEnabled({ FEATURE_COMMUNITY: v }), JSON.stringify(v)).toBe(false)
    }
  })
  it('is on for exactly "true"', () => expect(isCommunityEnabled({ FEATURE_COMMUNITY: 'true' })).toBe(true))
})
