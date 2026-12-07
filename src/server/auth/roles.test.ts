import { describe, expect, it } from 'vitest'
import { staffRole } from '@/db/schema'
import { ADMIN_AREAS, canAccessArea, isStaff, type AdminArea, type StaffRole } from './roles'

const ALL_AREAS = Object.keys(ADMIN_AREAS) as AdminArea[]
const NON_SUPER_ROLES: StaffRole[] = [
  'reviewer',
  'content_admin',
  'program_manager',
  'startup_manager',
  'mentor_manager',
  'lab_admin',
]

describe('role coverage', () => {
  it('this file lists every staff role the database enum knows (NF-11: lab_admin was missing)', () => {
    expect([...NON_SUPER_ROLES, 'super_admin'].sort()).toEqual([...staffRole.enumValues].sort())
  })

  it('analytics is super_admin only; infrastructure is lab_admin (plus super_admin)', () => {
    for (const role of NON_SUPER_ROLES) {
      expect(canAccessArea(role, 'analytics')).toBe(false)
      expect(canAccessArea(role, 'infrastructure')).toBe(role === 'lab_admin')
    }
  })
})

describe('canAccessArea', () => {
  it('refuses every area when there is no staff role', () => {
    for (const area of ALL_AREAS) {
      expect(canAccessArea(null, area)).toBe(false)
    }
  })

  it('allows super_admin everywhere', () => {
    for (const area of ALL_AREAS) {
      expect(canAccessArea('super_admin', area)).toBe(true)
    }
  })

  it('confines each staff role to its declared areas', () => {
    for (const role of NON_SUPER_ROLES) {
      for (const area of ALL_AREAS) {
        const expected = (ADMIN_AREAS[area] as readonly StaffRole[]).includes(role)
        expect(canAccessArea(role, area)).toBe(expected)
      }
    }
  })

  it('reserves users and settings for super_admin alone', () => {
    for (const role of NON_SUPER_ROLES) {
      expect(canAccessArea(role, 'users')).toBe(false)
      expect(canAccessArea(role, 'settings')).toBe(false)
    }
  })

  it('lets a reviewer into applications but not programs', () => {
    expect(canAccessArea('reviewer', 'applications')).toBe(true)
    expect(canAccessArea('reviewer', 'programs')).toBe(false)
  })
})

describe('applicant journey and review screens', () => {
  it('lets only the roles that run events and programs reach rosters, program interest and screening', () => {
    expect(canAccessArea('content_admin', 'events')).toBe(true)
    expect(canAccessArea('program_manager', 'events')).toBe(true)
    expect(canAccessArea('content_admin', 'interest')).toBe(true)
    expect(canAccessArea('program_manager', 'interest')).toBe(true)
    expect(canAccessArea('program_manager', 'documents')).toBe(true)
    for (const role of ['reviewer', 'startup_manager', 'mentor_manager', 'lab_admin'] as const) {
      expect(canAccessArea(role, 'events')).toBe(false)
      expect(canAccessArea(role, 'interest')).toBe(false)
      expect(canAccessArea(role, 'documents')).toBe(false)
    }
    // Screening shows threat names and applicant files' state: not for content admins.
    expect(canAccessArea('content_admin', 'documents')).toBe(false)
  })

  it('keeps the audit trail and member erasure with super_admin alone', () => {
    for (const role of NON_SUPER_ROLES) {
      expect(canAccessArea(role, 'audit')).toBe(false)
      expect(canAccessArea(role, 'users')).toBe(false)
    }
  })
})

describe('isStaff', () => {
  it('treats a null role as non-staff and any role as staff', () => {
    expect(isStaff(null)).toBe(false)
    for (const role of [...NON_SUPER_ROLES, 'super_admin' as const]) {
      expect(isStaff(role)).toBe(true)
    }
  })
})
