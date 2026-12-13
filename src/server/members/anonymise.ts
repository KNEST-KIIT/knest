import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import {
  accounts,
  applicationAnswers,
  applicationDocuments,
  applications,
  auditLogs,
  communityBlocks,
  communityConnections,
  communityMemberState,
  communityPosts,
  communityReactions,
  communityReports,
  emailOutbox,
  enquiries,
  eventRegistrations,
  hackathonRegistrations,
  labDeviceKeys,
  mentorRequests,
  notifications,
  publicProfiles,
  sessions,
  userPhotos,
  users,
  ventures,
  verificationTokens,
} from '@/db/schema'
import { requireStaffOrThrow } from '@/server/auth/guards'
import { scopedIdentifier } from '@/server/auth/tokens'
import { documentStorage } from '@/server/storage'
import type { MemberResult } from './actions'

/**
 * Erasure of a person, without erasing the records the platform has to keep.
 *
 * "Delete my account" and "keep applications and decisions for five years" pull in different directions, and a
 * hard DELETE of the user row cannot honour both (applications cascade from it; device keys and scan events
 * restrict it). So the account is ANONYMISED: the row stays, with nothing left that identifies the person,
 * and everything that points at it (applications, audit entries, bookings, scans) keeps pointing at a row that
 * is now "Former member". The person can no longer sign in or be contacted, and nothing can be linked back.
 *
 * What is removed: name, e-mail, password, photo, profile text, skills and interests, every sign-in session,
 * linked Google identity, public profile and venture pages, mentor-request messages, outstanding e-mail links, in-app notifications, event registrations, the free text of
 * their contact-form messages, and their devices' keys are revoked.
 *
 * What is kept: the application records (status, dates, decisions) and the audit trail, because those are the
 * organisation's records. Whether the applicant's own typed answers and uploaded documents are also removed is the
 * `scrubApplicationContent` choice: off keeps them for the retention period, on replaces answers with a marker and
 * deletes the files. That default is a policy decision for the owner, and the call records which was chosen.
 *
 * Super administrator only. Staff accounts cannot be anonymised until their staff role is removed, and nobody can
 * anonymise themselves, so the last administrator can never be erased by accident.
 */

type StoredDoc = { key: string; bucket: string | null; qKey: string | null; versionId: string | null }

export const ANONYMISED_DOMAIN = 'anonymised.invalid'
export const FORMER_MEMBER = 'Former member'

export const anonymisedEmail = (userId: string) => `anonymised-${userId}@${ANONYMISED_DOMAIN}`
export const isAnonymisedEmail = (email: string) => email.endsWith(`@${ANONYMISED_DOMAIN}`)

export async function anonymiseMember(userId: string, options: { scrubApplicationContent?: boolean } = {}): Promise<MemberResult> {
  const actor = await requireStaffOrThrow('users') // super admin only
  if (userId === actor.id) return { ok: false, error: 'You can’t anonymise your own account.' }
  const scrub = options.scrubApplicationContent === true

  const outcome = await db.transaction(async (tx): Promise<{ error?: string; docs: StoredDoc[] }> => {
    // The same lock as role changes and deactivation, so an administrator cannot be erased while another is demoted.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('knest:staff-membership'))`)
    const currentActor = await tx.query.users.findFirst({ where: eq(users.id, actor.id), columns: { isActive: true, staffRole: true } })
    if (!currentActor?.isActive || currentActor.staffRole !== 'super_admin') return { error: 'Your staff access changed. Sign in again.', docs: [] }

    const target = await tx.query.users.findFirst({ where: eq(users.id, userId), columns: { id: true, email: true, staffRole: true } })
    if (!target) return { error: 'We couldn’t find that account.', docs: [] }
    if (target.staffRole) return { error: 'Remove their staff role first. Staff accounts are not anonymised directly.', docs: [] }
    if (isAnonymisedEmail(target.email)) return { docs: [] }

    const now = new Date()
    await tx
      .update(users)
      .set({
        name: FORMER_MEMBER,
        email: anonymisedEmail(userId),
        emailVerified: null,
        passwordHash: null,
        image: null,
        bio: null,
        organization: null,
        school: null,
        graduationYear: null,
        linkedinUrl: null,
        websiteUrl: null,
        skills: [],
        interests: [],
        goals: [],
        expertiseAreas: [],
        yearsOfExperience: null,
        mentorAvailability: null,
        profileVisibility: 'private',
        isActive: false,
        updatedAt: now,
      })
      .where(eq(users.id, userId))

    // Nothing that could sign them in, or reach them, survives.
    await tx.delete(sessions).where(eq(sessions.userId, userId))
    await tx.delete(userPhotos).where(eq(userPhotos.userId, userId))
    await tx.delete(accounts).where(eq(accounts.userId, userId))
    // Exact identifiers, never a LIKE: `_` and `%` in an address are wildcards and would match another person's token (BE-13).
    await tx.delete(verificationTokens).where(
      inArray(verificationTokens.identifier, [
        scopedIdentifier('verify-email', target.email),
        scopedIdentifier('reset-password', target.email),
        scopedIdentifier('link-google', target.email),
      ]),
    )
    // Mail already queued or sent to the old address keeps the address, the subject and perhaps a live link. Scrub it
    // (BE-09). Anything still waiting to go out is expired, since there is nobody left to send it to.
    await tx
      .update(emailOutbox)
      .set({
        toAddress: anonymisedEmail(userId),
        subject: '',
        body: '',
        html: null,
        lastError: null,
        status: sql`case when ${emailOutbox.status} = 'pending' then 'expired'::app.email_status else ${emailOutbox.status} end`,
      })
      .where(sql`lower(${emailOutbox.toAddress}) = lower(${target.email})`)
    await tx.delete(notifications).where(eq(notifications.userId, userId))
    await tx.delete(eventRegistrations).where(eq(eventRegistrations.userId, userId))
    await tx.update(hackathonRegistrations).set({ skills: [] }).where(eq(hackathonRegistrations.userId, userId))
    // Device keys are referenced by scan history and cannot be deleted; revoking them ends their use.
    await tx.update(labDeviceKeys).set({ revokedAt: now, revokedBy: actor.id, revokedReason: 'Account anonymised' }).where(and(eq(labDeviceKeys.userId, userId), isNull(labDeviceKeys.revokedAt)))

    // Community content: the account leaves the card directory, reactions and blocks, and their posts become
    // "Former member". A post nobody replied to loses its words; one with replies keeps them so the thread still
    // reads, but is no longer tied to a person. Reports about them keep their frozen copy (a record the organisation
    // must keep); the note a person wrote as a reporter is removed.
    await tx.delete(communityMemberState).where(eq(communityMemberState.userId, userId))
    // Intros and the messages in them are personal data too: both go (messages cascade). A report already made about a
    // message keeps its own frozen copy.
    await tx.delete(communityConnections).where(or(eq(communityConnections.requesterId, userId), eq(communityConnections.recipientId, userId)))
    await tx.delete(communityReactions).where(eq(communityReactions.userId, userId))
    await tx.delete(communityBlocks).where(or(eq(communityBlocks.blockerId, userId), eq(communityBlocks.blockedId, userId)))
    await tx
      .update(communityPosts)
      .set({ body: '[removed on request]', title: null, status: 'removed', deletedAt: now })
      .where(and(eq(communityPosts.authorId, userId), sql`not exists (select 1 from ${communityPosts} r where r.root_id = ${communityPosts.id} and r.author_id is distinct from ${userId})`))
    await tx.update(communityPosts).set({ authorId: null }).where(eq(communityPosts.authorId, userId))
    await tx.update(communityReports).set({ reporterId: null, note: null }).where(eq(communityReports.reporterId, userId))
    await tx.update(communityReports).set({ targetUserId: null }).where(and(eq(communityReports.targetUserId, userId), ne(communityReports.status, 'open')))

    // The public portfolio page and the venture mini-sites carry the person's own words and links, and are
    // served to anyone: unpublish them and blank the free text (SEC-05). Rows stay (staff takedown records, the
    // unique handle/slug), but no longer say anything. The handle and slug are replaced as they can be a name.
    await tx
      .update(publicProfiles)
      .set({ handle: sql`'former-' || ${publicProfiles.userId}`, headline: '', about: '', githubUrl: null, isPublished: false, updatedAt: now })
      .where(eq(publicProfiles.userId, userId))
    await tx
      .update(ventures)
      .set({
        slug: sql`'removed-' || ${ventures.id}`,
        name: 'Removed venture',
        tagline: '',
        story: '',
        websiteUrl: null,
        contactEmail: null,
        launchOn: null,
        status: 'unpublished',
        moderationReason: 'Owner account removed',
        moderatedBy: null,
        moderatedAt: now,
        updatedAt: now,
      })
      .where(eq(ventures.ownerId, userId))
    // What they wrote to a mentor is theirs; the request row stays as a record that it happened.
    await tx.update(mentorRequests).set({ message: '[removed on request]' }).where(eq(mentorRequests.requesterId, userId))

    // Contact-form messages they sent while signed in: who they are and what they wrote.
    await tx.update(enquiries).set({ name: FORMER_MEMBER, email: anonymisedEmail(userId), message: '[removed on request]' }).where(eq(enquiries.userId, userId))

    let docs: StoredDoc[] = []
    if (scrub) {
      const owned = await tx.select({ id: applications.id }).from(applications).where(eq(applications.userId, userId))
      const applicationIds = owned.map((a) => a.id)
      if (applicationIds.length > 0) {
        await tx.update(applicationAnswers).set({ value: sql`to_jsonb('[removed on request]'::text)`, updatedAt: now }).where(inArray(applicationAnswers.applicationId, applicationIds))
        const gone = await tx.delete(applicationDocuments).where(inArray(applicationDocuments.applicationId, applicationIds)).returning({ key: applicationDocuments.storageKey, bucket: applicationDocuments.quarantineBucket, qKey: applicationDocuments.quarantineKey, versionId: applicationDocuments.quarantineVersionId })
        docs = gone
      }
    }

    // The trail names the actor and the choice. It never carries the person's old details.
    await tx.insert(auditLogs).values({
      actorUserId: actor.id,
      action: 'account_anonymised',
      entityType: 'user',
      entityId: userId,
      before: null,
      after: { scrubApplicationContent: scrub },
    })
    return { docs }
  })

  if (outcome.error !== undefined) return { ok: false, error: outcome.error }
  // Files are removed after the commit: a failed delete leaves an orphan the daily reconcile reports, never a
  // half-anonymised account.
  const storage = documentStorage()
  if (!storage && outcome.docs.length > 0) console.error('[anonymise] document storage is not configured; stored documents were not deleted')
  for (const doc of outcome.docs) {
    if (!storage) break
    await storage.deleteClean(doc.key).catch(() => console.error('[anonymise] could not delete a stored document; reconcile will report it'))
    if (doc.bucket && doc.qKey && doc.versionId) {
      await storage.deleteQuarantineVersion({ bucket: doc.bucket, key: doc.qKey, versionId: doc.versionId }).catch(() => console.error('[anonymise] could not delete a quarantined document; reconcile will report it'))
    }
  }
  return { ok: true }
}
