/** Plain data the last onboarding screen shows. Kept free of server imports so browser code and tests can use it. */

export type PreviewProgram = { slug: string; title: string; tagline: string; stages: string[]; open: boolean }
export type PreviewEvent = { slug: string; title: string; summary: string; startsAt: string }
export type PreviewResource = { slug: string; title: string; summary: string; format: string; stages: string[]; minutes: number | null }
export type OnboardingPreview = { programs: PreviewProgram[]; events: PreviewEvent[]; resources: PreviewResource[] }

export const EMPTY_PREVIEW: OnboardingPreview = { programs: [], events: [], resources: [] }

