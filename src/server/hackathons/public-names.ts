/**
 * What a public hackathon page may say about a person (SEC-08). Team and gallery reads are callable by anyone,
 * so they carry a display name and nothing else: no account id (a stable handle for scraping), no photo. A person
 * who set their profile to private, or whose account is gone, is a neutral label instead of their name.
 */
export type PublicPersonRow = { name: string | null; isActive: boolean; profileVisibility: 'public' | 'community' | 'private' }

export const PRIVATE_MEMBER_LABEL = 'Private member'
export const FORMER_MEMBER_LABEL = 'Former member'

export function publicPerson(user: PublicPersonRow | null | undefined): { name: string | null } {
  if (!user) return { name: FORMER_MEMBER_LABEL }
  if (!user.isActive) return { name: FORMER_MEMBER_LABEL }
  if (user.profileVisibility === 'private') return { name: PRIVATE_MEMBER_LABEL }
  return { name: user.name }
}
