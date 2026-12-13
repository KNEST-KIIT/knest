// Plain lists, with no schema library: the onboarding screens import these on the client, and keeping them out of
// validation.ts keeps zod (about 31 KB gzip) out of that route's first load.

export const PLATFORM_ROLES = [
  'student',
  'founder',
  'mentor',
  'investor',
  'alumni',
  'partner',
  'faculty',
  'other',
] as const

export const GOALS = [
  'build_startup',
  'explore',
  'join_program',
  'find_mentors',
  'meet_cofounders',
  'learn',
  'support_founders',
  'partner',
] as const

export const JOURNEY_STAGES = [
  'exploring',
  'idea',
  'validation',
  'mvp',
  'early_revenue',
  'scaling',
  'established',
] as const

export const MENTOR_AVAILABILITY = ['open', 'limited', 'unavailable'] as const
