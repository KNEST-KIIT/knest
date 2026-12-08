import 'server-only'

import { and, asc, count, desc, eq, ilike, inArray, ne, or } from 'drizzle-orm'
import { db } from '@/db/client'
import { applicationAnswers, applicationDocuments, applications, auditLogs, users } from '@/db/schema'
import { likePattern } from '@/lib/pagination'
import { BOARD_CARDS_PER_COLUMN, BOARD_COLUMNS, IN_PROGRESS_STATUSES, mayExportApplications, REVIEW_PAGE_SIZE, type ReviewFilterStatus } from './review-constants'

export { mayExportApplications }
import type { applicationStatus } from '@/db/schema'
import { requireAdminArea, requireStaffOrThrow, UnauthorizedError } from '@/server/auth/guards'
import { sendNotificationEmail, writeNotification } from '@/server/notifications/send'
import { applicationStatusChangedTemplate, applicationStatusInAppBody } from '@/server/notifications/templates'
import { track } from '@/server/analytics/track'
import { getApplicationProgram, getProgramTitlesByIds } from './program-questions'
import { cleanApplicantMessage } from './decision-copy'
import { isLegalStaffTransition } from './transitions'
import type { ActionResult } from './actions'

type Status = (typeof applicationStatus.enumValues)[number]

const MAX_DECISION_NOTE = 2000


/**
 * The reviewer queue: submitted applications only (a draft is the applicant's own work in progress
 * and is not for staff to read), newest submission first (oldest first when filtered to work awaiting review), filterable by program and status and
 * searchable by applicant name or e-mail, one page at a time.
 */
type ReviewFilters = { programId?: number; status?: ReviewFilterStatus; q?: string; page?: number; sort?: 'oldest' | 'newest' }

/** The filter shared by the queue and its export, so the file always holds exactly what the screen lists. */
function reviewConditions(filters: ReviewFilters) {
  const conditions = [ne(applications.status, 'draft')]
  if (filters.programId) conditions.push(eq(applications.programId, filters.programId))
  if (filters.status === 'in_progress') conditions.push(inArray(applications.status, [...IN_PROGRESS_STATUSES]))
  else if (filters.status) conditions.push(eq(applications.status, filters.status))
  const q = filters.q?.trim()
  if (q) {
    const pattern = likePattern(q)
    conditions.push(
      inArray(applications.userId, db.select({ id: users.id }).from(users).where(or(ilike(users.name, pattern), ilike(users.email, pattern)))),
    )
  }
  return conditions
}

export async function listApplicationsForReview(filters: ReviewFilters) {
  await requireAdminArea('applications')

  const where = and(...reviewConditions(filters))
  const page = Math.max(1, filters.page ?? 1)
  // A queue of work waiting on a reviewer is read oldest first, so the longest wait is never buried on the last page.
  const waiting = filters.status === 'submitted' || filters.status === 'under_review' || filters.status === 'in_progress'
  const oldestFirst = (filters.sort ?? (waiting ? 'oldest' : 'newest')) === 'oldest'

  const [total] = await db.select({ value: count() }).from(applications).where(where)
  const found = await db.query.applications.findMany({
    where,
    orderBy: oldestFirst ? [asc(applications.submittedAt), asc(applications.id)] : [desc(applications.submittedAt), desc(applications.id)],
    limit: REVIEW_PAGE_SIZE,
    offset: (page - 1) * REVIEW_PAGE_SIZE,
    with: { user: { columns: { id: true, name: true, email: true } } },
  })
  const rows = found

  // One batched lookup for every program referenced, not one per row (§5.2).
  const programs = await getProgramTitlesByIds([...new Set(rows.map((row) => row.programId))])

  return {
    total: total?.value ?? 0,
    page,
    rows: rows.map((row) => ({
      application: { id: row.id, status: row.status, submittedAt: row.submittedAt },
      applicant: row.user,
      programTitle: programs.get(row.programId)?.title ?? 'Unknown program',
    })),
  }
}

export async function getApplicationForReview(applicationId: string) {
  await requireAdminArea('applications')

  const application = await db.query.applications.findFirst({
    where: and(eq(applications.id, applicationId), ne(applications.status, 'draft')),
    with: { user: { columns: { id: true, name: true, email: true, school: true, graduationYear: true, journeyStage: true, platformRole: true, bio: true, linkedinUrl: true, websiteUrl: true, emailVerified: true, createdAt: true } } },
  })
  if (!application) return null
  const [earlier] = await db
    .select({ value: count() })
    .from(applications)
    .where(and(eq(applications.userId, application.userId), ne(applications.id, application.id), ne(applications.status, 'draft')))

  const program = await getApplicationProgram(application.programId, { includeUnpublished: true })
  const [answers, documents, history] = await Promise.all([
    db.query.applicationAnswers.findMany({ where: eq(applicationAnswers.applicationId, applicationId) }),
    db.query.applicationDocuments.findMany({ where: eq(applicationDocuments.applicationId, applicationId) }),
    db.select({ id: auditLogs.id, action: auditLogs.action, createdAt: auditLogs.createdAt, after: auditLogs.after, actorName: users.name })
      .from(auditLogs).leftJoin(users, eq(auditLogs.actorUserId, users.id))
      .where(and(eq(auditLogs.entityType, 'application'), eq(auditLogs.entityId, applicationId)))
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(30),
  ])

  // Review shows what the applicant was actually asked: the questions frozen at
  // submit, not whatever the program says today (or nothing, if it was deleted).
  const asSubmitted = application.questionSnapshot
    ? {
        id: application.programId,
        title: program?.title ?? 'Program no longer available',
        slug: program?.slug ?? '',
        applicationStatus: program?.applicationStatus ?? ('closed' as const),
        applicationDeadline: program?.applicationDeadline ?? null,
        questions: application.questionSnapshot,
      }
    : program

  return {
    application: { id: application.id, programId: application.programId, status: application.status, submittedAt: application.submittedAt },
    applicant: application.user,
    earlierApplications: earlier?.value ?? 0,
    program: asSubmitted,
    answers,
    documents,
    history: history.map((entry) => {
      const after = entry.after && typeof entry.after === 'object' ? entry.after as Record<string, unknown> : {}
      return { id: entry.id, action: entry.action, createdAt: entry.createdAt, actorName: entry.actorName,
        status: typeof after.status === 'string' ? after.status : '',
        note: typeof after.note === 'string' ? after.note : null,
        applicantMessage: typeof after.applicantMessage === 'string' ? after.applicantMessage : null }
    }),
  }
}

/**
 * Called only from src/app/api/admin/applications/[id]/status/route.ts — a
 * route handler, so this uses requireStaffOrThrow (throws, caught at the API
 * boundary) rather than requireAdminArea (calls notFound(), correct for a
 * page component but not for a route — PHASE-7-9-RETROSPECTIVE.md §1,
 * carried over unfixed from PHASE-5-6-RETROSPECTIVE.md §1). Verified live:
 * a non-staff request now gets a JSON 403 instead of an empty-body 404.
 */
export async function changeApplicationStatus(
  applicationId: string,
  newStatus: Status,
  note?: string,
  applicantMessage?: string,
): Promise<ActionResult> {
  const staff = await requireStaffOrThrow('applications')
  const messageToApplicant = cleanApplicantMessage(applicantMessage)

  if (note !== undefined && note !== null && (typeof note !== 'string' || note.length > MAX_DECISION_NOTE)) {
    return { ok: false, error: `The note must be text of at most ${MAX_DECISION_NOTE} characters.` }
  }

  const application = await db.query.applications.findFirst({ where: eq(applications.id, applicationId) })
  if (!application) return { ok: false, error: 'That application doesn’t exist.' }

  if (application.status === 'draft') {
    return { ok: false, error: 'Cannot change the status of a draft application; only the applicant can submit.' }
  }

  if (newStatus === 'submitted' || newStatus === 'draft') {
    return { ok: false, error: `Staff cannot transition an application to ${newStatus}. Only the applicant can submit.` }
  }

  if (!isLegalStaffTransition(application.status, newStatus)) {
    return {
      ok: false,
      error: `Can’t move an application from ${application.status} to ${newStatus}.`,
    }
  }

  const program = await getApplicationProgram(application.programId, { includeUnpublished: true })
  const { subject, text, html } = applicationStatusChangedTemplate(program?.title ?? 'a KNEST program', newStatus, applicationId, messageToApplicant)
  const notifyInput = {
    userId: application.userId,
    type: 'application_status_changed' as const,
    title: subject,
    // The in-app item links through `href`; the bare address belongs in the email only.
    body: applicationStatusInAppBody(program?.title ?? 'a KNEST program', newStatus, messageToApplicant),
    href: `/dashboard/applications/${applicationId}`,
    applicationId,
    email: { subject, text, html },
  }

  // Status update, audit log insert, and the notification's DB write commit
  // together (PHASE-7-9-RETROSPECTIVE.md §1) — previously a crash between
  // any two of these left either a status change with no audit trail, or an
  // application already marked with its new status while the client that
  // triggered it saw an error. The email send stays outside the transaction
  // for the same reason as submitApplication's.
  const terminal = newStatus === 'accepted' || newStatus === 'rejected'
  //
  // The update is conditional on the status that was just read, so two
  // reviewers acting at once cannot both win: the second finds the row already
  // moved, writes nothing (no audit row, no second notification) and is told so.
  const moved = await db.transaction(async (tx) => {
    const updated = await tx
      .update(applications)
      .set({
        status: newStatus,
        decisionAt: terminal ? new Date() : application.decisionAt,
        decisionNote: note ?? application.decisionNote,
        updatedAt: new Date(),
      })
      .where(and(eq(applications.id, applicationId), eq(applications.status, application.status)))
      .returning({ id: applications.id })
    if (updated.length === 0) return false

    await tx.insert(auditLogs).values({
      actorUserId: staff.id,
      action: 'application_status_changed',
      entityType: 'application',
      entityId: applicationId,
      before: { status: application.status },
      after: { status: newStatus, note: note ?? null, applicantMessage: messageToApplicant },
    })

    await writeNotification(tx, notifyInput)
    return true
  })
  if (!moved) {
    return { ok: false, error: 'Someone else changed this application first. Reload to see its current status.', code: 'conflict' }
  }

  await sendNotificationEmail(application.userId, notifyInput.email)
  if (newStatus === 'accepted') {
    await track('application_accepted', { applicationId, programId: application.programId }, { userId: application.userId })
  }

  return { ok: true }
}

const DAY_MS = 24 * 60 * 60 * 1000
const EXPORT_LIMIT = 5000

/**
 * The applications queue, under the screen's filters, as rows for a spreadsheet. Restricted to program managers and
 * super admins, and every export is written to the audit trail with its filters and row count: the file carries names,
 * e-mail addresses and schools, and it leaves the system.
 */
export async function exportApplications(filters: Omit<ReviewFilters, 'page'>) {
  const staff = await requireStaffOrThrow('applications')
  if (!mayExportApplications(staff.staffRole)) throw new UnauthorizedError(403)

  const rows = await db.query.applications.findMany({
    where: and(...reviewConditions(filters)),
    orderBy: [desc(applications.submittedAt), desc(applications.id)],
    limit: EXPORT_LIMIT,
    with: { user: { columns: { name: true, email: true, school: true, graduationYear: true, journeyStage: true } } },
  })
  const programs = await getProgramTitlesByIds([...new Set(rows.map((row) => row.programId))])
  const now = Date.now()
  const out = rows.map((row) => ({
    name: row.user.name,
    email: row.user.email,
    school: row.user.school,
    graduationYear: row.user.graduationYear,
    stage: row.user.journeyStage,
    program: programs.get(row.programId)?.title ?? 'Unknown program',
    status: row.status,
    submittedAt: row.submittedAt,
    waitingDays: (row.status === 'submitted' || row.status === 'under_review') && row.submittedAt ? Math.max(0, Math.floor((now - row.submittedAt.getTime()) / DAY_MS)) : null,
  }))

  await db.insert(auditLogs).values({
    actorUserId: staff.id,
    action: 'applications_exported',
    entityType: 'application',
    entityId: 'queue',
    before: null,
    after: { rows: out.length, programId: filters.programId ?? null, status: filters.status ?? null, q: filters.q ?? null },
  })
  return out
}

/**
 * Two applications for the same program, side by side. Both must be submitted (a draft is the applicant's own work) and
 * both must answer the same questions, so the columns line up by question.
 */
export async function compareApplications(idA: string, idB: string) {
  await requireAdminArea('applications')
  if (idA === idB) return { ok: false as const, error: 'Choose two different applications to compare.' }
  const [a, b] = await Promise.all([getApplicationForReview(idA), getApplicationForReview(idB)])
  if (!a || !b) return { ok: false as const, error: 'One of those applications could not be found.' }
  if (a.application.programId !== b.application.programId) return { ok: false as const, error: 'Only applications to the same program can be compared, because they answer different questions.' }
  return { ok: true as const, a, b }
}

/**
 * The review queue laid out by stage. Each column holds the real total for its stage and the first cards in it
 * (oldest first for work that is waiting, newest first once decided), so a stage with hundreds of applications
 * stays light and links to the full list for the rest. It uses the same filter as the list and its export.
 */
export async function listApplicationsBoard(filters: Pick<ReviewFilters, 'programId' | 'q'>) {
  await requireAdminArea('applications')
  const columns = await Promise.all(
    BOARD_COLUMNS.map(async (status) => {
      const where = and(...reviewConditions({ ...filters, status }))
      const waiting = status === 'submitted' || status === 'under_review'
      const [total] = await db.select({ value: count() }).from(applications).where(where)
      const found = await db.query.applications.findMany({
        where,
        orderBy: waiting ? [asc(applications.submittedAt), asc(applications.id)] : [desc(applications.submittedAt), desc(applications.id)],
        limit: BOARD_CARDS_PER_COLUMN,
        with: { user: { columns: { id: true, name: true, email: true } } },
      })
      return { status, total: total?.value ?? 0, found }
    }),
  )
  const programs = await getProgramTitlesByIds([...new Set(columns.flatMap((c) => c.found.map((row) => row.programId)))])
  return columns.map((column) => ({
    status: column.status,
    total: column.total,
    cards: column.found.map((row) => ({
      id: row.id,
      applicant: row.user.name?.trim() || row.user.email,
      programTitle: programs.get(row.programId)?.title ?? 'Unknown program',
      submittedAt: row.submittedAt,
    })),
  }))
}
