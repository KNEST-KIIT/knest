import { pgSchema } from 'drizzle-orm/pg-core'

/**
 * The `app` schema holds OPERATIONAL data (spec §32).
 *
 * Payload owns the `cms` schema and everything editorial in it. Nothing in this
 * file may be duplicated into a Payload collection: cross-schema references are
 * by stable ID and are resolved in `src/server/services/`, never by joining
 * across schemas inside a page component.
 */
export const appSchema = pgSchema('app')

/**
 * Two independent role axes (spec §02, §24).
 *
 * They are separate columns rather than one enum so that a person can be a
 * founder on the platform AND run the mentor programme for staff, without a
 * permission matrix. §24 forbids granular permissions in V1, so both stay coarse.
 */
export const platformRole = appSchema.enum('platform_role', [
  'student',
  'founder',
  'mentor',
  'investor',
  'alumni',
  'partner',
  'other',
  // Added in migration 0019: a first-class role with its own dashboard view (PM-08).
  'faculty',
])

export const staffRole = appSchema.enum('staff_role', [
  'reviewer',
  'content_admin',
  'program_manager',
  'startup_manager',
  'mentor_manager',
  'lab_admin',
  'super_admin',
])

/** Where someone is in their entrepreneurship journey (spec §09 step 3). */
export const journeyStage = appSchema.enum('journey_stage', [
  'exploring',
  'idea',
  'validation',
  'mvp',
  'early_revenue',
  'scaling',
  'established',
])

/** What a user controls about their own visibility (spec §26). */
export const profileVisibility = appSchema.enum('profile_visibility', [
  'public',
  'community',
  'private',
])

/**
 * A mentor's stated availability, collected in onboarding step 5 for the
 * mentor role. Mirrors the values on the CMS Mentors collection so a staff
 * member turning this into a public profile isn't translating between two
 * vocabularies.
 */
export const mentorAvailability = appSchema.enum('mentor_availability', [
  'open',
  'limited',
  'unavailable',
])

/**
 * Application lifecycle (spec §18). draft -> submitted is the only transition
 * the applicant can trigger; everything after is staff-driven and enforced
 * server-side by an explicit transition table (src/server/applications/
 * transitions.ts) — an application cannot skip from submitted to accepted.
 */
export const applicationStatus = appSchema.enum('application_status', [
  'draft',
  'submitted',
  'under_review',
  'shortlisted',
  'interview',
  'accepted',
  'rejected',
  'waitlisted',
])

/** The six field types a program's application question set can use (spec §18). */
export const applicationFieldType = appSchema.enum('application_field_type', [
  'text',
  'textarea',
  'select',
  'multiselect',
  'url',
  'file',
])

export const notificationType = appSchema.enum('notification_type', [
  'application_received',
  'application_status_changed',
  'application_deadline_reminder',
  'event_registered',
  'booking_requested',
  'booking_decided',
  'booking_alternative',
  'booking_cancelled',
  'hackathon_registered',
  'hackathon_team_joined',
  'hackathon_team_left',
  'hackathon_submission_received',
  'hackathon_result_announced',
  'document_screening_failed',
  'community_reply',
  'community_report_outcome',
  'community_warning',
  'community_intro',
  'community_intro_accepted',
  'community_message',
  'mentor_request_received',
  'mentor_request_decided',
  'notice',
])

/**
 * Whether an account belongs to the KIIT community (PM-10). Never a wall at signup:
 *   kiit_verified  the e-mail address is a verified kiit.ac.in address
 *   self_declared  the person said so; staff can confirm or change it
 *   external       everyone else (the default)
 */
export const affiliation = appSchema.enum('affiliation', ['kiit_verified', 'self_declared', 'external'])

/**
 * Where a self-declared mentor stands with the team (PM-03, PM-17). Null reads as pending for a mentor account.
 * Only an approved mentor sees mentor chrome and can receive introduction requests.
 */
export const mentorReviewStatus = appSchema.enum('mentor_review_status', ['pending', 'approved', 'declined'])

/**
 * Where an uploaded application document is in malware screening. The database owns this state.
 *
 *   pending      stored in the quarantine bucket; no verdict yet. Not readable by anyone.
 *   clean        GuardDuty reported NO_THREATS_FOUND for the exact bucket, key AND version recorded on the
 *                row, and that version was copied to clean storage. The only state a document can be read in.
 *   infected     GuardDuty reported THREATS_FOUND.
 *   unscannable  GuardDuty skipped the object (UNSUPPORTED: password protected, too large, unsupported
 *                archive), or the row pre-dates screening and was never verified.
 *   scan_error   GuardDuty could not scan (FAILED, ACCESS_DENIED), no verdict arrived in time, or the verdict
 *                could not be bound to the stored object.
 *
 * Everything except `clean` is a rejection: such a document is never served and never lets an application
 * be submitted. See src/server/security/scan-verdict.ts for the mapping from GuardDuty results.
 */
export const documentScanStatus = appSchema.enum('document_scan_status', [
  'pending',
  'clean',
  'infected',
  'unscannable',
  'scan_error',
])
