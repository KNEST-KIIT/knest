import type { journeyStage, platformRole, staffRole } from '@/db/schema'

export type PlatformRole = (typeof platformRole.enumValues)[number]
export type StaffRole = (typeof staffRole.enumValues)[number]
export type JourneyStage = (typeof journeyStage.enumValues)[number]

/**
 * Which staff roles may reach which areas of /admin (spec §24).
 *
 * Deliberately coarse — V1 forbids a granular permission matrix. `super_admin`
 * is absent from these lists because it is checked separately and passes
 * everything.
 */
export const ADMIN_AREAS = {
  content: ['content_admin'],
  programs: ['program_manager'],
  applications: ['program_manager', 'reviewer'],
  startups: ['startup_manager'],
  mentors: ['mentor_manager'],
  infrastructure: ['lab_admin'],
  users: [],
  // Contact-form messages: content admins and super admins.
  enquiries: ['content_admin'],
  // The audit trail of staff actions: super admin only.
  audit: [],
  settings: [],
  // Cross-program, ecosystem-wide — super_admin only, same as users/settings.
  analytics: [],
  // The email outbox: undelivered mail and its resend. Super admin only; messages carry personal links.
  mail: [],
  // The community report queue and its sanctions (hide, remove, warn, mute, suspend). Content admins and super admins.
  moderation: ['content_admin'],
  // Who registered for an event, and who came. Content admins run events; program managers need the headcount.
  events: ['content_admin', 'program_manager'],
  // People waiting to hear that a closed or not-yet-open program has opened ("notify me").
  interest: ['content_admin', 'program_manager'],
  // The document-screening queue: files that failed or could not be malware-checked. Program managers decide what happens to them.
  documents: ['program_manager'],
  // Student room access: which rooms exist, which access types open them, and which type each student holds.
  access: ['lab_admin'],
  // Notices to students: written, reviewed against a recipient count, and sent by content admins and program managers.
  notices: ['content_admin', 'program_manager'],
  // Hackathons: create and run them, see participants and submissions, judge and rank. Program managers and super admins.
  hackathons: ['program_manager'],
} as const satisfies Record<string, readonly StaffRole[]>

export type AdminArea = keyof typeof ADMIN_AREAS

export function canAccessArea(role: StaffRole | null, area: AdminArea): boolean {
  if (!role) return false
  if (role === 'super_admin') return true
  return (ADMIN_AREAS[area] as readonly StaffRole[]).includes(role)
}

/** Any non-null staff role can load the admin shell; areas are gated separately. */
export function isStaff(role: StaffRole | null): role is StaffRole {
  return role !== null
}
