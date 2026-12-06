/**
 * The student journey strip (PM-01). The account stores seven stages (`journey_stage`); the strip shows five
 * steps, so each stage maps onto exactly one step. One mapping, used by the dashboard and tested over every
 * enum value, so a stage added to the enum without a step fails the unit test instead of silently showing
 * "Stage 1".
 */

export const JOURNEY_STEPS = [
  { id: 'exploring', label: 'Exploring', subtitle: 'Problem Hunt' },
  { id: 'idea', label: 'Idea Validation', subtitle: 'Problem Validation' },
  { id: 'mvp', label: 'MVP Prototype', subtitle: 'Code & Hardware' },
  { id: 'early_revenue', label: 'Early Traction', subtitle: 'Pilot & Users' },
  { id: 'scaling', label: 'Incubated Venture', subtitle: 'KNEST Cohort' },
] as const

export type JourneyStepId = (typeof JOURNEY_STEPS)[number]['id']

/** Which step each stored stage sits on. `validation` is still the idea step; `established` is the last. */
export const STAGE_TO_STEP: Record<string, JourneyStepId> = {
  exploring: 'exploring',
  idea: 'idea',
  validation: 'idea',
  mvp: 'mvp',
  early_revenue: 'early_revenue',
  scaling: 'scaling',
  established: 'scaling',
}

/** The zero-based step for a stage. An unknown or missing stage is the first step, never -1. */
export function journeyStepIndex(stage: string | null | undefined): number {
  const id = stage ? STAGE_TO_STEP[stage] : undefined
  const index = JOURNEY_STEPS.findIndex((step) => step.id === id)
  return index >= 0 ? index : 0
}
