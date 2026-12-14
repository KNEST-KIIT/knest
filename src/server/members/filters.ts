import { journeyStage, platformRole } from '@/db/schema'

export type MemberFilters = {
  q?: string
  staffOnly?: boolean
  inactiveOnly?: boolean
  role?: (typeof platformRole.enumValues)[number]
  stage?: (typeof journeyStage.enumValues)[number]
  school?: string
  verified?: 'yes' | 'no'
}

/** Reads the filter parameters of the members screen, dropping anything that is not a value the database knows. */
export function parseMemberFilters(params: Record<string, string | undefined>): MemberFilters {
  const role = platformRole.enumValues.find((v) => v === params.role)
  const stage = journeyStage.enumValues.find((v) => v === params.stage)
  return {
    q: params.q?.trim() || undefined,
    staffOnly: params.staff === '1',
    inactiveOnly: params.inactive === '1',
    role,
    stage,
    school: params.school?.trim() ? params.school.trim().slice(0, 120) : undefined,
    verified: params.verified === 'yes' || params.verified === 'no' ? params.verified : undefined,
  }
}
