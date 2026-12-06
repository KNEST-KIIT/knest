import 'server-only'

import { and, asc, count, desc, eq, inArray, lt } from 'drizzle-orm'
import { db } from '@/db/client'
import { applicationDocuments, applications, auditLogs, users } from '@/db/schema'
import { requireAdminArea, requireStaffOrThrow } from '@/server/auth/guards'
import { sendNotificationEmail, writeNotification } from '@/server/notifications/send'
import { documentScreeningFailedTemplate } from '@/server/notifications/templates'
import { getProgramTitlesByIds } from '@/server/applications/program-questions'
import { applicantMessage } from './scan-verdict'

/**
 * The staff view of malware screening: uploads that were rejected (infected, could not be scanned, scan failed) and
 * uploads still waiting for a verdict for longer than they should. A rejected file is never readable and never lets an
 * application be submitted, so the only useful action is to tell the applicant, in plain words, to upload it again.
 * The threat name and GuardDuty detail are shown here and nowhere the applicant can reach.
 */

export const SCREENING_PAGE_SIZE = 25
/** A file still waiting this long after upload has probably lost its verdict; the sweeper marks it failed shortly after. */
export const STUCK_AFTER_MINUTES = 15

export type ScreeningView = 'rejected' | 'waiting'

export function parseScreeningView(value: string | undefined): ScreeningView {
  return value === 'waiting' ? 'waiting' : 'rejected'
}

const rejected = () => inArray(applicationDocuments.scanStatus, ['infected', 'unscannable', 'scan_error'])
const stuck = () => and(eq(applicationDocuments.scanStatus, 'pending'), lt(applicationDocuments.uploadedAt, new Date(Date.now() - STUCK_AFTER_MINUTES * 60_000)))

export async function listScreeningQueue(options: { view: ScreeningView; page?: number }) {
  await requireAdminArea('documents')
  const page = Math.max(1, options.page ?? 1)
  // Drafts are included: an applicant stuck on a rejected file cannot submit.
  const where = options.view === 'rejected' ? rejected() : stuck()

  const base = db
    .select({
      id: applicationDocuments.id,
      fileName: applicationDocuments.fileName,
      fileSize: applicationDocuments.fileSize,
      scanStatus: applicationDocuments.scanStatus,
      scanResult: applicationDocuments.scanResult,
      scanReasons: applicationDocuments.scanReasons,
      scanThreat: applicationDocuments.scanThreat,
      uploadedAt: applicationDocuments.uploadedAt,
      scanDecidedAt: applicationDocuments.scanDecidedAt,
      applicationId: applications.id,
      applicationStatus: applications.status,
      programId: applications.programId,
      applicantName: users.name,
      applicantEmail: users.email,
    })
    .from(applicationDocuments)
    .innerJoin(applications, eq(applications.id, applicationDocuments.applicationId))
    .innerJoin(users, eq(users.id, applications.userId))
  const [total] = await db
    .select({ value: count() })
    .from(applicationDocuments)
    .innerJoin(applications, eq(applications.id, applicationDocuments.applicationId))
    .where(where)
  const rows = await base
    .where(where)
    .orderBy(options.view === 'waiting' ? asc(applicationDocuments.uploadedAt) : desc(applicationDocuments.scanDecidedAt), desc(applicationDocuments.id))
    .limit(SCREENING_PAGE_SIZE)
    .offset((page - 1) * SCREENING_PAGE_SIZE)
  const programs = await getProgramTitlesByIds([...new Set(rows.map((row) => row.programId))])
  return {
    total: total?.value ?? 0,
    page,
    rows: rows.map((row) => ({ ...row, programTitle: programs.get(row.programId)?.title ?? 'Unknown program' })),
  }
}

/** How many files need a person's attention, for the badge on the screen and the overview. */
export async function screeningCounts() {
  await requireAdminArea('documents')
  const [rejectedCount] = await db.select({ value: count() }).from(applicationDocuments).where(rejected())
  const [waitingCount] = await db.select({ value: count() }).from(applicationDocuments).where(stuck())
  return { rejected: rejectedCount?.value ?? 0, waiting: waitingCount?.value ?? 0 }
}

/**
 * Tells the applicant to upload a rejected (or stuck) file again, with the plain-words reason, by notification and
 * e-mail. Audited. The file stays as recorded: uploading a replacement is what clears it.
 */
export async function requestNewUpload(documentId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const staff = await requireStaffOrThrow('documents')
  const [row] = await db
    .select({
      id: applicationDocuments.id,
      fileName: applicationDocuments.fileName,
      scanStatus: applicationDocuments.scanStatus,
      scanReasons: applicationDocuments.scanReasons,
      applicationId: applications.id,
      userId: applications.userId,
    })
    .from(applicationDocuments)
    .innerJoin(applications, eq(applications.id, applicationDocuments.applicationId))
    .where(eq(applicationDocuments.id, documentId))
  if (!row) return { ok: false, error: 'That file doesn’t exist.' }
  if (row.scanStatus === 'clean') return { ok: false, error: 'That file passed the check. There is nothing to redo.' }

  // A file still waiting is described as one that could not be checked, which is what the applicant needs to act on.
  const message = applicantMessage(row.scanStatus === 'pending' ? 'scan_error' : row.scanStatus, row.scanReasons ?? [])
  const email = documentScreeningFailedTemplate({ fileName: row.fileName, message, applicationId: row.applicationId })
  await db.transaction(async (tx) => {
    await writeNotification(tx, {
      userId: row.userId,
      type: 'document_screening_failed',
      title: 'A file did not pass the security check',
      body: `${row.fileName}: ${message}`,
      href: `/dashboard/applications/${row.applicationId}`,
      applicationId: row.applicationId,
      email,
    })
    await tx.insert(auditLogs).values({
      actorUserId: staff.id,
      action: 'document_reupload_requested',
      entityType: 'application_document',
      entityId: row.id,
      before: { scanStatus: row.scanStatus },
      after: { applicationId: row.applicationId },
    })
  })
  await sendNotificationEmail(row.userId, email)
  return { ok: true }
}
