/** Rows per page in the staff applications queue. Lives outside review.ts because a "use server" file may export only async functions. */
export const REVIEW_PAGE_SIZE = 25
export const IN_PROGRESS_STATUSES = ['under_review', 'shortlisted', 'interview', 'waitlisted'] as const
export type ReviewFilterStatus = 'submitted' | 'accepted' | 'rejected' | (typeof IN_PROGRESS_STATUSES)[number] | 'in_progress'

/** Only these roles may take applicant data out of the console as a file. A reviewer reads applications on screen. */
const EXPORT_ROLES = ['super_admin', 'program_manager'] as const

export function mayExportApplications(staffRole: string | null | undefined): boolean {
  return (EXPORT_ROLES as readonly (string | null | undefined)[]).includes(staffRole)
}

/** The stages shown as board columns, left to right. Draft is absent on purpose: a draft is the applicant's own work. */
export const BOARD_COLUMNS = ['submitted', 'under_review', 'shortlisted', 'interview', 'waitlisted', 'accepted', 'rejected'] as const
export const BOARD_CARDS_PER_COLUMN = 12
