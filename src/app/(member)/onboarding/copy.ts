import type { RecommendedPath } from '@/server/onboarding/recommend'
import { GOALS, JOURNEY_STAGES, MENTOR_AVAILABILITY, PLATFORM_ROLES } from '@/server/onboarding/validation'

/** Every word the onboarding screens say, in one place. */

export const ROLE_LABELS: Record<(typeof PLATFORM_ROLES)[number], string> = {
  student: 'Student',
  founder: 'Founder',
  mentor: 'Mentor',
  investor: 'Investor',
  alumni: 'Alumni',
  partner: 'Partner',
  faculty: 'Faculty',
  other: 'Something else',
}

export const ROLE_DESCRIPTIONS: Record<(typeof PLATFORM_ROLES)[number], string> = {
  student: 'Learning, exploring ideas, joining teams.',
  founder: 'Building a venture and looking for incubation, labs or funding.',
  mentor: 'Guiding early-stage founders with what you have learned.',
  investor: 'Looking for verified campus ventures to back.',
  alumni: 'A KIIT graduate staying close, advising or scaling.',
  partner: 'A company or institution with tools, grants or pilots to offer.',
  faculty: 'Teaching or researching at KIIT and wanting to bring students and ideas to KNEST.',
  other: 'Another kind of collaborator.',
}

export const GOAL_LABELS: Record<(typeof GOALS)[number], string> = {
  build_startup: 'Build a startup',
  explore: 'Explore entrepreneurship',
  join_program: 'Join a program',
  find_mentors: 'Find mentors',
  meet_cofounders: 'Meet co-founders',
  learn: 'Learn something new',
  support_founders: 'Support founders',
  partner: 'Partner with KNEST',
}

export const GOAL_DESCRIPTIONS: Record<(typeof GOALS)[number], string> = {
  build_startup: 'Turn an idea into a company with campus backing.',
  explore: 'Learn how startups actually work.',
  join_program: 'Take part in a cohort, hackathon or grant track.',
  find_mentors: 'Talk to people who have done it before.',
  meet_cofounders: 'Find the right people to build with.',
  learn: 'Use playbooks, templates and masterclasses.',
  support_founders: 'Offer office hours, advice or capital.',
  partner: 'Sponsor a cohort or run a pilot on campus.',
}

export const STAGE_LABELS: Record<(typeof JOURNEY_STAGES)[number], string> = {
  exploring: 'Just exploring',
  idea: 'I have an idea',
  validation: 'Validating it',
  mvp: 'Building an MVP',
  early_revenue: 'Early revenue',
  scaling: 'Scaling',
  established: 'Established company',
}

export const STAGE_DESCRIPTIONS: Record<(typeof JOURNEY_STAGES)[number], string> = {
  exploring: 'Curious, with no problem picked yet.',
  idea: 'A problem and a first thought about solving it.',
  validation: 'Talking to the people you would build for.',
  mvp: 'Making the first working version.',
  early_revenue: 'First pilots, beta users or paying customers.',
  scaling: 'Growing distribution and the team.',
  established: 'A running company looking for capital or partners.',
}

export const AVAILABILITY_LABELS: Record<(typeof MENTOR_AVAILABILITY)[number], string> = {
  open: 'Open to requests',
  limited: 'Limited availability',
  unavailable: 'Not currently available',
}

export const AVAILABILITY_DESCRIPTIONS: Record<(typeof MENTOR_AVAILABILITY)[number], string> = {
  open: 'Founders can ask you for time.',
  limited: 'Founders can ask, and you choose which to take.',
  unavailable: 'Your profile stays listed but takes no requests.',
}

/** What the progress rail calls each step. */
export const STEP_LABELS: Record<string, string> = {
  role: 'Who you are',
  goals: 'Why you are here',
  stage: 'Where you are',
  interests: 'What pulls you',
  profile: 'About you',
  'mentor-profile': 'About you',
  recommendation: 'Your path',
}

export const PATH_NAMES: Record<RecommendedPath, string> = {
  EXPLORE: 'Explore',
  VALIDATE: 'Validate',
  BUILD: 'Build',
  GROW: 'Grow',
  MENTOR: 'Mentor',
  CONNECT: 'Connect',
  REFER: 'Refer',
}

/** The founder track, so a person can see where their path sits on it. */
export const FOUNDER_TRACK: RecommendedPath[] = ['EXPLORE', 'VALIDATE', 'BUILD', 'GROW']
