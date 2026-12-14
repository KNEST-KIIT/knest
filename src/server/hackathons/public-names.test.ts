import { describe, expect, it } from 'vitest'
import { FORMER_MEMBER_LABEL, PRIVATE_MEMBER_LABEL, publicPerson } from './public-names'

describe('publicPerson (SEC-08)', () => {
  it('shows only a name, never an id or image', () => {
    const out = publicPerson({ name: 'Asha', isActive: true, profileVisibility: 'community', id: 'u1', image: 'k' } as never)
    expect(out).toEqual({ name: 'Asha' })
  })
  it('hides the name of a private profile and of an inactive account', () => {
    expect(publicPerson({ name: 'Asha', isActive: true, profileVisibility: 'private' }).name).toBe(PRIVATE_MEMBER_LABEL)
    expect(publicPerson({ name: 'Asha', isActive: false, profileVisibility: 'public' }).name).toBe(FORMER_MEMBER_LABEL)
    expect(publicPerson(null).name).toBe(FORMER_MEMBER_LABEL)
  })
})
