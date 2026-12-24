import 'server-only'

import { createHash } from 'node:crypto'
import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { applicationAnswers, applicationDocuments, applications, auditLogs, users } from '@/db/schema'
import { requireSelf, requireUserOrThrow, UnauthorizedError } from '@/server/auth/guards'
import { sendNotificationEmail, writeNotification } from '@/server/notifications/send'
import { applicationReceivedTemplate } from '@/server/notifications/templates'
import { track } from '@/server/analytics/track'
import { documentStorage, generateStorageKey, type DocumentStorage, type QuarantineUpload } from '@/server/storage'
import { enforceRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'
import { verifyFileContents } from '@/server/security/file-verify'
import { applicantMessage } from '@/server/security/scan-verdict'
import { getApplicationProgram, getApplicationProgramBySlug, getProgramTitlesByIds } from './program-questions'
import { closedReason } from './availability'
import { ALLOWED_UPLOAD_MIME_TYPES, findSubmissionProblem, MAX_UPLOAD_BYTES, schemaForQuestion } from './validation'

export type ActionResult = { ok: true } | { ok: false; error: string; code?: string }
export type UploadResult = { ok: true; scanStatus: 'pending' } | { ok: false; error: string; code?: string }

/** Read-only status for the signed-in owner, used by the public program CTA. */
export async function getApplicationStatusForUser(userId: string, programId: number) {
  await requireSelf(userId)
  const existing = await db.query.applications.findFirst({
    where: and(eq(applications.userId, userId), eq(applications.programId, programId)),
    columns: { status: true },
  })
  return existing?.status ?? null
}

/** Read-only lookup of the signed-in user's application to a program; creates nothing. */
export async function findApplicationForProgram(userId: string, programId: number) {
  await requireSelf(userId)
  const existing = await db.query.applications.findFirst({
    where: and(eq(applications.userId, userId), eq(applications.programId, programId)),
    columns: { id: true, status: true },
  })
  return existing ?? null
}

/**
 * Idempotent: returns the existing application (draft or otherwise) if the
 * user already started one, rather than erroring. Only the explicit Start
 * button calls this; viewing /apply/[program] never does (R-06).
 *
 * Atomic by construction (PHASE-5-6-RETROSPECTIVE.md §4 / PHASE-7-9-
 * RETROSPECTIVE.md §1): the insert leans on the unique index
 * (userId, programId) via onConflictDoNothing() rather than a
 * check-then-insert — two concurrent requests can no longer both pass a
 * check before either commits. Only the (rare) conflict case re-queries.
 */
export async function startApplication(
  programSlug: string,
): Promise<{ ok: true; applicationId: string } | { ok: false; error: string }> {
  const user = await requireUserOrThrow()
  const program = await getApplicationProgramBySlug(programSlug)

  if (!program) return { ok: false, error: 'That program doesn’t exist.' }
  const closed = closedReason(program)
  if (closed) return { ok: false, error: closed }

  // A repeat press of Start for an application that already exists must not
  // be penalised, so the limit only applies when this really is a new one.
  const alreadyStarted = await db.query.applications.findFirst({
    where: and(eq(applications.userId, user.id), eq(applications.programId, program.id)),
    columns: { id: true },
  })
  if (!alreadyStarted) {
    await enforceRateLimit(`application-start:${user.id}`, RATE_LIMITS.applicationStart)
  }

  const [created] = await db
    .insert(applications)
    .values({ userId: user.id, programId: program.id })
    .onConflictDoNothing({ target: [applications.userId, applications.programId] })
    .returning({ id: applications.id })

  if (created) {
    await track('application_start', { programId: program.id })
    return { ok: true, applicationId: created.id }
  }

  const existing = await db.query.applications.findFirst({
    where: and(eq(applications.userId, user.id), eq(applications.programId, program.id)),
    columns: { id: true },
  })
  if (!existing) return { ok: false, error: 'We couldn’t start that application.' }
  return { ok: true, applicationId: existing.id }
}

/** Ownership check only — callers add their own status check where it matters (draft-only writes vs. read access to any status). */
async function loadOwnedApplication(applicationId: string, userId: string) {
  const application = await db.query.applications.findFirst({
    where: eq(applications.id, applicationId),
  })
  if (!application || application.userId !== userId) return null
  return application
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/** Takes a row lock on the application and reports whether it is still a draft. Every write that must not outlive a submit goes through this, so they serialise with it. */
async function lockDraft(tx: Tx, applicationId: string): Promise<boolean> {
  const [row] = await tx
    .select({ status: applications.status })
    .from(applications)
    .where(eq(applications.id, applicationId))
    .for('update')
  return row?.status === 'draft'
}

export async function saveAnswer(
  applicationId: string,
  questionId: string,
  value: unknown,
): Promise<ActionResult> {
  const user = await requireUserOrThrow()
  const application = await loadOwnedApplication(applicationId, user.id)
  if (!application) throw new UnauthorizedError(403)
  if (application.status !== 'draft') {
    return { ok: false, error: 'This application has already been submitted.' }
  }

  const program = await getApplicationProgram(application.programId)
  // Told now, not after the last answer: a draft past its deadline cannot be submitted.
  const closedAnswer = program ? closedReason(program) : null
  if (closedAnswer) return { ok: false, error: `${closedAnswer} Your draft is kept but can’t be submitted.` }
  const question = program?.questions.find((q) => q.id === questionId)
  if (!question) return { ok: false, error: 'That question no longer exists on this program.' }

  const parsed = schemaForQuestion(question).safeParse(value)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check your answer.' }
  }

  // The draft check above was a read; the write re-checks under a row lock so
  // an answer cannot land after a concurrent submit has already frozen the
  // application (R-05). Submit takes the same lock.
  const saved = await db.transaction(async (tx) => {
    if (!(await lockDraft(tx, applicationId))) return false
    await tx
      .insert(applicationAnswers)
      .values({ applicationId, questionId, value: parsed.data })
      .onConflictDoUpdate({
        target: [applicationAnswers.applicationId, applicationAnswers.questionId],
        set: { value: parsed.data, updatedAt: new Date() },
      })
    await tx.update(applications).set({ updatedAt: new Date() }).where(eq(applications.id, applicationId))
    return true
  })
  if (!saved) return { ok: false, error: 'This application has already been submitted.' }

  return { ok: true }
}

/**
 * Accepts an upload into quarantine. The file is stored in the isolated quarantine bucket and recorded as
 * `pending`, bound to the exact object version S3 created. It is not readable, not downloadable and not
 * submittable until a GuardDuty verdict for that same bucket, key and version has been applied and the version has
 * been copied to clean storage (src/server/security/scan-processor.ts). This call never waits for screening and
 * never decides anything about the file's safety.
 */
export async function uploadDocument(
  applicationId: string,
  questionId: string,
  file: { name: string; type: string; size: number; buffer: Buffer },
): Promise<UploadResult> {
  const user = await requireUserOrThrow()
  await enforceRateLimit(`file-upload:${user.id}`, RATE_LIMITS.fileUpload)
  // Every accepted upload is scanned at a per-GB and per-object price, so the whole site has a ceiling too.
  await enforceRateLimit('file-upload:all', RATE_LIMITS.fileUploadAll)
  const application = await loadOwnedApplication(applicationId, user.id)
  if (!application) throw new UnauthorizedError(403)
  if (application.status !== 'draft') {
    return { ok: false, error: 'This application has already been submitted.' }
  }

  // Validated server-side regardless of what the client already checked
  // (spec §31) — a client-side check is a courtesy, never the enforcement.
  if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type)) {
    return { ok: false, error: 'We can take PDF, DOCX or PPTX files.' }
  }
  const program = await getApplicationProgram(application.programId)
  const closedUpload = program ? closedReason(program) : null
  if (closedUpload) return { ok: false, error: `${closedUpload} Your draft is kept but can’t be submitted.` }
  const question = program?.questions.find((candidate) => candidate.id === questionId)
  if (!question || question.fieldType !== 'file') {
    return { ok: false, error: 'That question does not accept a document.' }
  }
  if (file.buffer.byteLength > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'That file is over 10 MB. Try compressing it.' }
  }
  // The declared Content-Type above is client-supplied and trivially spoofed
  // (rename a .exe to .pdf) — this sniffs the actual file's magic numbers and
  // rejects a mismatch the same way an oversized file already is, before it
  // ever reaches storage (§4.2). This is a cheap first filter, not malware screening.
  if (!(await verifyFileContents(file.buffer, file.type))) {
    return { ok: false, error: 'We can take PDF, DOCX or PPTX files.' }
  }

  // Screening needs somewhere to put the file. Without it nothing is accepted: there is no unscreened path.
  const storage = documentStorage()
  if (!storage) {
    console.error('[uploads] document storage is not configured; refusing the upload')
    return { ok: false, error: 'Document uploads are unavailable right now. Try again later.', code: 'storage-unavailable' }
  }

  const sha256 = createHash('sha256').update(file.buffer).digest('hex')
  const storageKey = generateStorageKey(file.name)
  let quarantined: QuarantineUpload
  try {
    quarantined = await storage.putQuarantine({ key: storageKey, body: file.buffer, contentType: file.type, sha256Hex: sha256 })
  } catch (error) {
    console.error('[uploads] quarantine write failed:', error instanceof Error ? error.message : String(error))
    return { ok: false, error: 'We couldn’t store that file. Try again in a moment.', code: 'storage-unavailable' }
  }

  // Same row lock as saveAnswer and submit: a file cannot be attached to an
  // application that a concurrent submit has already frozen (R-05).
  const saved = await db.transaction(async (tx) => {
    if (!(await lockDraft(tx, applicationId))) return { ok: false as const }
    const previous = await tx.query.applicationDocuments.findFirst({
      where: and(eq(applicationDocuments.applicationId, applicationId), eq(applicationDocuments.questionId, questionId)),
    })
    const fresh = {
      fileName: file.name,
      storageKey,
      mimeType: file.type,
      fileSize: file.buffer.byteLength,
      uploadedAt: new Date(),
      scanStatus: 'pending' as const,
      quarantineBucket: quarantined.bucket,
      quarantineKey: quarantined.key,
      quarantineVersionId: quarantined.versionId,
      quarantineEtag: quarantined.etag,
      sha256,
      cleanVersionId: null,
      scanResult: null,
      scanReasons: null,
      scanThreat: null,
      scanEventId: null,
      scanDecidedAt: null,
    }
    await tx
      .insert(applicationDocuments)
      .values({ applicationId, questionId, ...fresh })
      .onConflictDoUpdate({ target: [applicationDocuments.applicationId, applicationDocuments.questionId], set: fresh })
    await tx.update(applications).set({ updatedAt: new Date() }).where(eq(applications.id, applicationId))
    return { ok: true as const, previous }
  })
  if (!saved.ok) {
    await storage.deleteQuarantineVersion(quarantined).catch(() => console.error('[uploads] quarantine cleanup failed'))
    return { ok: false, error: 'This application has already been submitted.' }
  }
  await discardStored(storage, saved.previous)
  return { ok: true, scanStatus: 'pending' }
}

type StoredDocument = typeof applicationDocuments.$inferSelect

/** Removes what a replaced or deleted document left in storage. Best effort: lifecycle rules are the backstop. */
async function discardStored(storage: DocumentStorage, previous: StoredDocument | undefined | null): Promise<void> {
  if (!previous) return
  if (previous.quarantineBucket && previous.quarantineKey && previous.quarantineVersionId) {
    await storage
      .deleteQuarantineVersion({ bucket: previous.quarantineBucket, key: previous.quarantineKey, versionId: previous.quarantineVersionId })
      .catch(() => console.error('[uploads] superseded quarantine object cleanup failed'))
  }
  if (previous.cleanVersionId) {
    await storage.deleteClean(previous.storageKey).catch(() => console.error('[uploads] superseded clean object cleanup failed'))
  }
}

/** The owner takes a file off their draft, in any screening state, so a rejected file never blocks the application. */
export async function removeDocument(applicationId: string, questionId: string): Promise<ActionResult> {
  const user = await requireUserOrThrow()
  const application = await loadOwnedApplication(applicationId, user.id)
  if (!application) throw new UnauthorizedError(403)
  if (application.status !== 'draft') return { ok: false, error: 'This application has already been submitted.' }

  const removed = await db.transaction(async (tx) => {
    if (!(await lockDraft(tx, applicationId))) return { ok: false as const }
    const [row] = await tx
      .delete(applicationDocuments)
      .where(and(eq(applicationDocuments.applicationId, applicationId), eq(applicationDocuments.questionId, questionId)))
      .returning()
    if (row) await tx.update(applications).set({ updatedAt: new Date() }).where(eq(applications.id, applicationId))
    return { ok: true as const, row }
  })
  if (!removed.ok) return { ok: false, error: 'This application has already been submitted.' }
  if (!removed.row) return { ok: false, error: 'There is no file to remove.' }
  const storage = documentStorage()
  if (storage) await discardStored(storage, removed.row)
  return { ok: true }
}

/** What the owner's form needs to show about one attached file. Nothing about buckets, versions or threats. */
export async function getDocumentScanStatus(applicationId: string, questionId: string) {
  const user = await requireUserOrThrow()
  const application = await loadOwnedApplication(applicationId, user.id)
  if (!application) throw new UnauthorizedError(403)
  const row = await db.query.applicationDocuments.findFirst({
    where: and(eq(applicationDocuments.applicationId, applicationId), eq(applicationDocuments.questionId, questionId)),
    columns: { fileName: true, scanStatus: true, scanReasons: true },
  })
  if (!row) return null
  return { fileName: row.fileName, scanStatus: row.scanStatus, message: applicantMessage(row.scanStatus, row.scanReasons ?? []) }
}

export async function submitApplication(applicationId: string): Promise<ActionResult> {
  const sessionUser = await requireUserOrThrow()
  const application = await loadOwnedApplication(applicationId, sessionUser.id)
  if (!application) throw new UnauthorizedError(403)
  if (application.status !== 'draft') {
    // The code lets the form treat a repeat as the success it is: a timeout after the commit makes the
    // person press Submit again, and that must not read as a failure.
    return { ok: false, error: 'This application has already been submitted.', code: 'already-submitted' }
  }

  const program = await getApplicationProgram(application.programId)
  if (!program) return { ok: false, error: 'That program no longer exists.' }
  // Two independent "is this still open" signals exist on a program; both
  // are checked here now, matching what startApplication already checks —
  // a staff member closing applicationStatus mid-cohort (with no deadline
  // set) previously blocked new applicants but not an existing draft from
  // submitting (PHASE-7-9-RETROSPECTIVE.md §1).
  const closedNow = closedReason(program)
  if (closedNow) return { ok: false, error: closedNow }

  // Identity matters here (spec §31, USER_JOURNEYS Journey 2) — verification
  // does not block signup or onboarding, only the moment a real decision
  // about a real person gets made.
  const user = await db.query.users.findFirst({
    where: eq(users.id, sessionUser.id),
    columns: { email: true, emailVerified: true },
  })
  if (!user?.emailVerified) {
    return { ok: false, error: 'Verify your email before submitting.', code: 'verify-required' }
  }


  // Status update and the notification's DB write commit together
  // (PHASE-7-9-RETROSPECTIVE.md §1) — a crash between the two previously
  // left the application marked submitted with no corresponding row for
  // the dashboard to show. The email send stays outside the transaction:
  // it already tolerates failure on its own (sendNotificationEmail never
  // throws) and must not hold a DB transaction open on a network call.
  const { subject, text, html } = applicationReceivedTemplate(program.title, applicationId)
  const notifyInput = {
    userId: sessionUser.id,
    type: 'application_received' as const,
    title: `We've got your application to ${program.title}`,
    body: `We'll be in touch. You can track its status any time.`,
    href: `/dashboard/applications/${applicationId}`,
    applicationId,
    email: { subject, text, html },
  }

  // The status change is conditional on the row still being a draft, so two
  // simultaneous submits cannot both succeed: exactly one updates a row and
  // writes the notification; the other is told it was already submitted. (The
  // earlier read-then-write let both through and sent two confirmations.)
  //
  // Validation runs inside the same transaction, after the row lock: answers
  // and uploads take that lock too, so what is validated is exactly what is
  // frozen — nothing can slip in between the check and the status change (R-05).
  const outcome = await db.transaction(async (tx) => {
    if (!(await lockDraft(tx, applicationId))) return { kind: 'already' as const }

    const [answers, documents] = await Promise.all([
      tx.select().from(applicationAnswers).where(eq(applicationAnswers.applicationId, applicationId)),
      tx.select().from(applicationDocuments).where(eq(applicationDocuments.applicationId, applicationId)),
    ])
    // A file counts only once it has passed screening. One still waiting holds the submission (the caller is told to
    // retry); one that was rejected must be replaced or removed first. Nothing unscreened is ever frozen into a submission.
    const waiting = documents.filter((d) => d.scanStatus === 'pending')
    if (waiting.length > 0) return { kind: 'scan-pending' as const, names: waiting.map((d) => d.fileName) }
    const blocked = documents.filter((d) => d.scanStatus !== 'clean')
    if (blocked.length > 0) return { kind: 'scan-blocked' as const, names: blocked.map((d) => d.fileName) }

    // Re-validate what is stored against the program's current questions (KN-31).
    const problem = findSubmissionProblem(
      program.questions,
      answers.map((a) => ({ questionId: a.questionId, value: a.value })),
      documents.map((d) => d.questionId),
    )
    if (problem) return { kind: 'invalid' as const, message: problem.message }

    await tx
      .update(applications)
      .set({ status: 'submitted', submittedAt: new Date(), updatedAt: new Date(), questionSnapshot: program.questions })
      .where(eq(applications.id, applicationId))

    await tx.insert(auditLogs).values({
      actorUserId: sessionUser.id,
      action: 'application_submitted',
      entityType: 'application',
      entityId: applicationId,
      before: { status: 'draft' },
      after: { status: 'submitted', programId: program.id, answers: answers.length, documents: documents.length },
    })

    await writeNotification(tx, notifyInput)
    return { kind: 'submitted' as const }
  })
  if (outcome.kind === 'already') return { ok: false, error: 'This application has already been submitted.', code: 'already-submitted' }
  if (outcome.kind === 'invalid') return { ok: false, error: outcome.message }
  if (outcome.kind === 'scan-pending') {
    return { ok: false, error: `We are still checking ${outcome.names.join(', ')} for malware. Try again in a minute or two.`, code: 'scan-pending' }
  }
  if (outcome.kind === 'scan-blocked') {
    return { ok: false, error: `${outcome.names.join(', ')} did not pass the security check. Remove it or upload a different file, then submit again.`, code: 'scan-blocked' }
  }

  await sendNotificationEmail(sessionUser.id, notifyInput.email)
  await track('application_submit', { applicationId, programId: program.id })

  return { ok: true }
}

export async function listApplicationsForUser(userId: string) {
  await requireSelf(userId)
  const rows = await db.query.applications.findMany({
    where: eq(applications.userId, userId),
    columns: { id: true, programId: true, status: true, submittedAt: true, updatedAt: true },
    orderBy: [desc(applications.updatedAt)],
  })

  // One batched lookup for every program referenced, not one per row (§5.2).
  const programs = await getProgramTitlesByIds([...new Set(rows.map((row) => row.programId))])

  return rows.map((row) => {
    const program = programs.get(row.programId)
    return { application: row, programTitle: program?.title ?? 'Unknown program', programSlug: program?.slug ?? null }
  })
}

export async function getOwnedApplicationDetail(applicationId: string, userId: string) {
  await requireSelf(userId)
  const application = await loadOwnedApplication(applicationId, userId)
  if (!application) return null

  const program = await getApplicationProgram(application.programId)
  const [answers, storedDocuments] = await Promise.all([
    db.query.applicationAnswers.findMany({ where: eq(applicationAnswers.applicationId, applicationId) }),
    db.query.applicationDocuments.findMany({ where: eq(applicationDocuments.applicationId, applicationId) }),
  ])
  // The applicant sees a file's name and screening state in words. Bucket names, versions, checksums and threat names stay on the server.
  const documents = storedDocuments.map((d) => ({
    id: d.id,
    questionId: d.questionId,
    fileName: d.fileName,
    fileSize: d.fileSize,
    scanStatus: d.scanStatus,
    scanMessage: applicantMessage(d.scanStatus, d.scanReasons ?? []),
  }))

  // After submission the applicant sees the questions they actually answered.
  const asSubmitted =
    application.questionSnapshot ? { ...program, title: program?.title ?? 'Program no longer available', questions: application.questionSnapshot } : program

  return {
    application: {
      id: application.id,
      programId: application.programId,
      status: application.status,
      submittedAt: application.submittedAt,
      updatedAt: application.updatedAt,
    },
    program: asSubmitted,
    answers,
    documents,
    decisionMessage: await latestDecisionMessage(applicationId),
  }
}

/**
 * What the team last wrote to the applicant about this application, from the status change that carried it. Only that
 * one field is read from the audit row: the internal note stored beside it never leaves the staff console.
 */
async function latestDecisionMessage(applicationId: string): Promise<{ message: string; at: Date } | null> {
  const rows = await db
    .select({ after: auditLogs.after, createdAt: auditLogs.createdAt })
    .from(auditLogs)
    .where(and(eq(auditLogs.entityType, 'application'), eq(auditLogs.entityId, applicationId), eq(auditLogs.action, 'application_status_changed')))
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(1)
  const after = rows[0]?.after
  const message = after && typeof after === 'object' && 'applicantMessage' in after ? (after as { applicantMessage?: unknown }).applicantMessage : null
  return typeof message === 'string' && message.trim() !== '' && rows[0] ? { message, at: rows[0].createdAt } : null
}

/**
 * An accepted applicant chooses to switch their dashboard to the founder view. Never done silently: it runs only from
 * the button on their accepted application, it needs that application to be theirs and accepted, and it changes only
 * the roles that are not already founder-like (a mentor or investor who happened to apply keeps their role).
 */
export async function switchToFounderView(applicationId: string): Promise<ActionResult> {
  const user = await requireUserOrThrow()
  const application = await loadOwnedApplication(applicationId, user.id)
  if (!application) return { ok: false, error: 'We couldn’t find that application.' }
  if (application.status !== 'accepted') return { ok: false, error: 'You can switch to the founder view once your application is accepted.' }
  const current = await db.query.users.findFirst({ where: eq(users.id, user.id), columns: { platformRole: true } })
  if (current?.platformRole === 'founder') return { ok: true }
  if (current?.platformRole !== 'student' && current?.platformRole !== 'other') return { ok: false, error: 'Your account already has a role that fits. Nothing was changed.' }
  await db.transaction(async (tx) => {
    await tx.update(users).set({ platformRole: 'founder', updatedAt: new Date() }).where(eq(users.id, user.id))
    await tx.insert(auditLogs).values({
      actorUserId: user.id,
      action: 'founder_view_chosen',
      entityType: 'user',
      entityId: user.id,
      before: { platformRole: current?.platformRole ?? null },
      after: { platformRole: 'founder', applicationId },
    })
  })
  return { ok: true }
}
