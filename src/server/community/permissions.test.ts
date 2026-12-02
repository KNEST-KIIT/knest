import { describe, expect, it } from 'vitest'
import { staffRole } from '@/db/schema'
import { canAccessArea } from '@/server/auth/roles'

describe('the moderation area', () => {
  it('is open to content admins and super admins only', () => {
    const allowed = staffRole.enumValues.filter((role) => canAccessArea(role, 'moderation'))
    expect(allowed.sort()).toEqual(['content_admin', 'super_admin'])
  })
  it('is closed to a signed-in member with no staff role', () => {
    expect(canAccessArea(null, 'moderation')).toBe(false)
  })
})
