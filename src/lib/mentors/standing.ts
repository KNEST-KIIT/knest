/**
 * Whether a mentor account has been vetted (PM-17). A self-declared mentor is NOT a mentor on any member-facing
 * surface until the team has said so. Two things count as the team saying so, and either is enough:
 *   - the staff review status on the account is `approved`, or
 *   - a published Mentors profile in the CMS is linked to the account (staff publishing is itself the approval).
 * A published profile beats a stale `declined`: staff who later publish someone have changed their mind.
 */

export type MentorStandingStatus = 'pending' | 'approved' | 'declined'

export type MentorStanding = {
  /** The state to show the mentor themselves. */
  status: MentorStandingStatus
  /** True only when mentor chrome and incoming requests are allowed. */
  vetted: boolean
}

export function mentorStandingOf(input: { reviewStatus: MentorStandingStatus | null | undefined; hasPublishedProfile: boolean }): MentorStanding {
  if (input.hasPublishedProfile || input.reviewStatus === 'approved') return { status: 'approved', vetted: true }
  if (input.reviewStatus === 'declined') return { status: 'declined', vetted: false }
  return { status: 'pending', vetted: false }
}
