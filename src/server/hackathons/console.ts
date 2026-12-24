import 'server-only'

import { randomBytes } from 'node:crypto'
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, hackathonEvents, hackathonJudgeAssignments, hackathonRegistrations, hackathonScores, hackathonSubmissions, hackathonTeamMembers, hackathonTeams, users } from '@/db/schema'
import { requireAdminArea, requireStaffOrThrow } from '@/server/auth/guards'
import { notify } from '@/server/notifications/send'
import { judgeAssignedTemplate } from '@/server/notifications/templates'
import { assignJudge, getHackathonLeaderboard, hackathonProblem } from './admin'

export type ConsoleResult<T = object> = ({ ok: true } & T) | { ok: false; error: string }
export const HACKATHON_STATUSES = ['draft', 'open', 'building', 'judging', 'completed', 'archived'] as const
export type HackathonStatus = (typeof HACKATHON_STATUSES)[number]

type Track = { id: string; name: string; description: string; prize?: string }
type Criterion = { id: string; name: string; weight: number; description: string }

const newId = (prefix: string) => `${prefix}-${randomBytes(4).toString('hex')}`
const when = (value: unknown): Date | null => {
  if (typeof value !== 'string' || !value.trim()) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

// ---- Reads ---------------------------------------------------------------------------------------------------

export async function listHackathonsForAdmin() {
  await requireAdminArea('hackathons')
  const [events, regCounts, teamCounts, subCounts] = await Promise.all([
    db
      .select({
        id: hackathonEvents.id,
        slug: hackathonEvents.slug,
        title: hackathonEvents.title,
        status: hackathonEvents.status,
        registrationsCloseAt: hackathonEvents.registrationsCloseAt,
        submissionsCloseAt: hackathonEvents.submissionsCloseAt,
      })
      .from(hackathonEvents)
      .orderBy(desc(hackathonEvents.createdAt)),
    db.select({ hackathonId: hackathonRegistrations.hackathonId, total: count() }).from(hackathonRegistrations).groupBy(hackathonRegistrations.hackathonId),
    db.select({ hackathonId: hackathonTeams.hackathonId, total: count() }).from(hackathonTeams).groupBy(hackathonTeams.hackathonId),
    db
      .select({ hackathonId: hackathonSubmissions.hackathonId, total: count() })
      .from(hackathonSubmissions)
      .where(eq(hackathonSubmissions.status, 'submitted'))
      .groupBy(hackathonSubmissions.hackathonId),
  ])

  const regsByHack = new Map(regCounts.map((r) => [r.hackathonId, r.total]))
  const teamsByHack = new Map(teamCounts.map((t) => [t.hackathonId, t.total]))
  const subsByHack = new Map(subCounts.map((s) => [s.hackathonId, s.total]))

  return events.map((event) => ({
    ...event,
    registrations: regsByHack.get(event.id) ?? 0,
    teams: teamsByHack.get(event.id) ?? 0,
    submitted: subsByHack.get(event.id) ?? 0,
  }))
}

/** One hackathon for the edit form. The webhook secrets are never read here: they are not part of this form. */
export async function getHackathonForEdit(id: string) {
  await requireAdminArea('hackathons')
  return db.query.hackathonEvents.findFirst({
    where: eq(hackathonEvents.id, id),
    columns: {
      id: true,
      slug: true,
      title: true,
      tagline: true,
      description: true,
      status: true,
      minTeamSize: true,
      maxTeamSize: true,
      allowSolo: true,
      registrationsOpenAt: true,
      registrationsCloseAt: true,
      submissionsOpenAt: true,
      submissionsCloseAt: true,
      prizePoolSummary: true,
      tracks: true,
      judgingCriteria: true,
      galleryPublic: true,
      communityVotingEnabled: true,
    },
  })
}

export const PARTICIPANTS_LIMIT = 500

/** Everything the console tabs show for one hackathon. Each list is capped, with the true total beside it. */
export async function getHackathonConsole(id: string) {
  await requireAdminArea('hackathons')
  const event = await db.query.hackathonEvents.findFirst({ where: eq(hackathonEvents.id, id), columns: { id: true, slug: true, title: true, tagline: true, status: true, judgingCriteria: true, registrationsCloseAt: true, submissionsCloseAt: true } })
  if (!event) return null

  const [regTotal, participantsRaw, participantTeams, submissions, assignments, scoreCounts] = await Promise.all([
    db.select({ value: count() }).from(hackathonRegistrations).where(eq(hackathonRegistrations.hackathonId, id)),
    db
      .select({
        userId: users.id,
        name: users.name,
        email: users.email,
        school: users.school,
        graduationYear: users.graduationYear,
        skills: hackathonRegistrations.skills,
        tracks: hackathonRegistrations.selectedTracks,
        lookingForTeam: hackathonRegistrations.lookingForTeam,
        registeredAt: hackathonRegistrations.registeredAt,
      })
      .from(hackathonRegistrations)
      .innerJoin(users, eq(users.id, hackathonRegistrations.userId))
      .where(eq(hackathonRegistrations.hackathonId, id))
      .orderBy(desc(hackathonRegistrations.registeredAt))
      .limit(PARTICIPANTS_LIMIT),
    db
      .select({ userId: hackathonTeamMembers.userId, teamName: hackathonTeams.name })
      .from(hackathonTeamMembers)
      .innerJoin(hackathonTeams, eq(hackathonTeams.id, hackathonTeamMembers.teamId))
      .where(eq(hackathonTeams.hackathonId, id)),
    db
      .select({
        id: hackathonSubmissions.id,
        title: hackathonSubmissions.projectTitle,
        tagline: hackathonSubmissions.tagline,
        status: hackathonSubmissions.status,
        repoUrl: hackathonSubmissions.repoUrl,
        demoUrl: hackathonSubmissions.demoUrl,
        videoUrl: hackathonSubmissions.videoUrl,
        submittedAt: hackathonSubmissions.submittedAt,
        teamName: hackathonTeams.name,
      })
      .from(hackathonSubmissions)
      .innerJoin(hackathonTeams, eq(hackathonTeams.id, hackathonSubmissions.teamId))
      .where(eq(hackathonSubmissions.hackathonId, id))
      .orderBy(desc(hackathonSubmissions.submittedAt)),
    db
      .select({ judgeId: users.id, name: users.name, email: users.email, assigned: count() })
      .from(hackathonJudgeAssignments)
      .innerJoin(users, eq(users.id, hackathonJudgeAssignments.judgeUserId))
      .where(eq(hackathonJudgeAssignments.hackathonId, id))
      .groupBy(users.id, users.name, users.email),
    db.select({ judgeId: hackathonScores.judgeUserId, scored: sql<number>`count(distinct ${hackathonScores.submissionId})::int` }).from(hackathonScores).where(eq(hackathonScores.hackathonId, id)).groupBy(hackathonScores.judgeUserId),
  ])
  const teamByUser = new Map(participantTeams.map((t) => [t.userId, t.teamName]))
  const participants = participantsRaw.map((p) => ({ ...p, teamName: teamByUser.get(p.userId) ?? null }))
  const scored = new Map(scoreCounts.map((s) => [s.judgeId, s.scored]))
  return {
    event,
    registrationTotal: regTotal[0]?.value ?? 0,
    participants,
    submissions,
    judges: assignments.map((a) => ({ ...a, scored: scored.get(a.judgeId) ?? 0 })),
  }
}

/** The ranking, with each criterion's average and each project's judges. Read through the existing leaderboard so the numbers are the ones judges and organisers already trust. */
export async function getRanking(id: string) {
  await requireAdminArea('hackathons')
  return getHackathonLeaderboard(id)
}

// ---- Writes --------------------------------------------------------------------------------------------------

function cleanTracks(value: unknown): { ok: true; tracks: Track[] } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, tracks: [] }
  if (!Array.isArray(value) || value.length > 12) return { ok: false, error: 'Use up to 12 tracks.' }
  const tracks: Track[] = []
  for (const raw of value) {
    const row = raw as Partial<Track>
    const name = typeof row.name === 'string' ? row.name.trim() : ''
    if (!name) continue
    if (name.length > 80) return { ok: false, error: 'Keep each track name under 80 characters.' }
    tracks.push({ id: typeof row.id === 'string' && row.id ? row.id : newId('t'), name, description: (row.description ?? '').toString().trim().slice(0, 500), ...(row.prize?.toString().trim() ? { prize: row.prize.toString().trim().slice(0, 120) } : {}) })
  }
  return { ok: true, tracks }
}

function cleanCriteria(value: unknown): { ok: true; criteria: Criterion[] } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, criteria: [] }
  if (!Array.isArray(value) || value.length > 12) return { ok: false, error: 'Use up to 12 judging criteria.' }
  const criteria: Criterion[] = []
  for (const raw of value) {
    const row = raw as Partial<Criterion> & { weight?: unknown }
    const name = typeof row.name === 'string' ? row.name.trim() : ''
    if (!name) continue
    if (name.length > 80) return { ok: false, error: 'Keep each criterion name under 80 characters.' }
    const weight = Number(row.weight)
    criteria.push({ id: typeof row.id === 'string' && row.id ? row.id : newId('c'), name, weight, description: (row.description ?? '').toString().trim().slice(0, 500) })
  }
  if (criteria.length > 0) {
    if (criteria.some((c) => !Number.isInteger(c.weight) || c.weight < 1 || c.weight > 100)) return { ok: false, error: 'Each criterion needs a whole-number weight from 1 to 100.' }
    const total = criteria.reduce((sum, c) => sum + c.weight, 0)
    if (total !== 100) return { ok: false, error: `Criteria weights must add up to 100 (they add up to ${total}).` }
  }
  return { ok: true, criteria }
}

/**
 * Creates or edits a hackathon. Only the fields on the console form are written; the chat webhook settings are
 * left exactly as they are, so saving here never wipes them. A criterion that already has marks cannot be removed.
 */
export async function saveHackathon(id: string | null, input: Record<string, unknown>): Promise<ConsoleResult<{ id: string }>> {
  const actor = await requireStaffOrThrow('hackathons')
  const status = typeof input.status === 'string' && (HACKATHON_STATUSES as readonly string[]).includes(input.status) ? (input.status as HackathonStatus) : 'draft'
  const slug = String(input.slug ?? '').trim().toLowerCase()
  const title = String(input.title ?? '')
  const registrationsOpenAt = when(input.registrationsOpenAt)
  const registrationsCloseAt = when(input.registrationsCloseAt)
  const submissionsOpenAt = when(input.submissionsOpenAt)
  const submissionsCloseAt = when(input.submissionsCloseAt)
  const minTeamSize = Number(input.minTeamSize ?? 1)
  const maxTeamSize = Number(input.maxTeamSize ?? 4)
  const problem = hackathonProblem({ slug, title, minTeamSize, maxTeamSize, registrationsOpenAt, registrationsCloseAt, submissionsOpenAt, submissionsCloseAt })
  if (problem) return { ok: false, error: problem }
  const tracks = cleanTracks(input.tracks)
  if (!tracks.ok) return tracks
  const criteria = cleanCriteria(input.judgingCriteria)
  if (!criteria.ok) return criteria

  const values = {
    slug,
    title: title.trim(),
    tagline: String(input.tagline ?? '').trim().slice(0, 300) || null,
    description: String(input.description ?? '').trim().slice(0, 20_000) || null,
    status,
    minTeamSize,
    maxTeamSize,
    allowSolo: input.allowSolo !== false,
    registrationsOpenAt,
    registrationsCloseAt,
    submissionsOpenAt,
    submissionsCloseAt,
    prizePoolSummary: String(input.prizePoolSummary ?? '').trim().slice(0, 1000) || null,
    tracks: tracks.tracks,
    judgingCriteria: criteria.criteria,
    galleryPublic: input.galleryPublic === true,
    communityVotingEnabled: input.communityVotingEnabled === true,
    updatedAt: new Date(),
  }

  try {
    return await db.transaction(async (tx): Promise<ConsoleResult<{ id: string }>> => {
      if (id) {
        const before = await tx.query.hackathonEvents.findFirst({ where: eq(hackathonEvents.id, id), columns: { judgingCriteria: true, title: true, status: true } })
        if (!before) return { ok: false, error: 'That hackathon no longer exists.' }
        const kept = new Set(criteria.criteria.map((c) => c.id))
        const dropped = before.judgingCriteria.filter((c) => !kept.has(c.id)).map((c) => c.id)
        if (dropped.length > 0) {
          const marked = await tx.select({ value: count() }).from(hackathonScores).where(and(eq(hackathonScores.hackathonId, id), inArray(hackathonScores.criterionId, dropped)))
          if ((marked[0]?.value ?? 0) > 0) return { ok: false, error: 'A criterion that judges have already marked cannot be removed. Rename it or change its weight instead.' }
        }
        await tx.update(hackathonEvents).set(values).where(eq(hackathonEvents.id, id))
        await tx.insert(auditLogs).values({ actorUserId: actor.id, action: before.status !== status ? 'hackathon_status_changed' : 'hackathon_updated', entityType: 'hackathon', entityId: id, before: { title: before.title, status: before.status }, after: { title: values.title, status } })
        return { ok: true, id }
      }
      const [row] = await tx.insert(hackathonEvents).values({ ...values, organizerId: actor.id }).returning({ id: hackathonEvents.id })
      await tx.insert(auditLogs).values({ actorUserId: actor.id, action: 'hackathon_created', entityType: 'hackathon', entityId: row!.id, before: null, after: { title: values.title, slug } })
      return { ok: true, id: row!.id }
    })
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } } | null
    if (e?.code === '23505' || e?.cause?.code === '23505') return { ok: false, error: 'Another hackathon already uses that address (slug). Choose a different one.' }
    throw error
  }
}

/** Removes a team's project from the ranking, or puts it back. A reason is required and kept in the audit trail. */
export async function setSubmissionDisqualified(submissionId: string, disqualified: boolean, reason: unknown): Promise<ConsoleResult> {
  const actor = await requireStaffOrThrow('hackathons')
  const note = typeof reason === 'string' ? reason.trim().slice(0, 500) : ''
  if (disqualified && note.length < 3) return { ok: false, error: 'Give a reason. It is recorded in the audit trail.' }
  return db.transaction(async (tx): Promise<ConsoleResult> => {
    const row = await tx.query.hackathonSubmissions.findFirst({ where: eq(hackathonSubmissions.id, submissionId), columns: { id: true, status: true, hackathonId: true, projectTitle: true } })
    if (!row) return { ok: false, error: 'We couldn’t find that submission.' }
    if (disqualified && row.status === 'disqualified') return { ok: true }
    if (!disqualified && row.status !== 'disqualified') return { ok: true }
    await tx.update(hackathonSubmissions).set({ status: disqualified ? 'disqualified' : 'submitted', updatedAt: new Date() }).where(eq(hackathonSubmissions.id, submissionId))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: disqualified ? 'hackathon_submission_disqualified' : 'hackathon_submission_reinstated', entityType: 'hackathon', entityId: row.hackathonId, before: { submissionId, status: row.status }, after: { submissionId, title: row.projectTitle, reason: note || null } })
    return { ok: true }
  })
}

/** Gives a judge every submitted project in a hackathon, by the judge's email address. The judge needs an account. */
export async function assignJudgeByEmail(hackathonId: string, email: unknown): Promise<ConsoleResult<{ assigned: number }>> {
  const actor = await requireStaffOrThrow('hackathons')
  const address = typeof email === 'string' ? email.trim().toLowerCase() : ''
  if (!address.includes('@')) return { ok: false, error: 'Enter the judge’s email address.' }
  const judge = await db.query.users.findFirst({ where: eq(users.email, address), columns: { id: true, isActive: true, emailVerified: true } })
  if (!judge || !judge.isActive || !judge.emailVerified) return { ok: false, error: 'No active account with a verified email has that address. A judge needs a KNEST account first.' }
  const submitted = await db.select({ id: hackathonSubmissions.id }).from(hackathonSubmissions).where(and(eq(hackathonSubmissions.hackathonId, hackathonId), eq(hackathonSubmissions.status, 'submitted')))
  if (submitted.length === 0) return { ok: false, error: 'There are no submitted projects to judge yet.' }
  const result = await assignJudge(hackathonId, judge.id, submitted.map((s) => s.id))
  if (!result.ok) return result
  await db.insert(auditLogs).values({ actorUserId: actor.id, action: 'hackathon_judge_assigned', entityType: 'hackathon', entityId: hackathonId, before: null, after: { judgeId: judge.id, projects: submitted.length } })
  await tellJudge(hackathonId, judge.id, submitted.length)
  return { ok: true, assigned: submitted.length }
}

/** Tells a judge where to mark: an in-app notice and an email, both linking to their scoring screen. Never fails the assignment. */
async function tellJudge(
  hackathonId: string,
  judgeId: string,
  projects: number,
  added = false,
  prefetchedEvent?: { slug: string; title: string },
) {
  const event = prefetchedEvent ?? await db.query.hackathonEvents.findFirst({ where: eq(hackathonEvents.id, hackathonId), columns: { slug: true, title: true } })
  if (!event) return
  const href = `/dashboard/judging/${event.slug}`
  const what = `${projects} ${projects === 1 ? 'project' : 'projects'}`
  await notify({
    userId: judgeId,
    type: 'notice',
    title: added ? `${projects} more ${projects === 1 ? 'project' : 'projects'} to judge for ${event.title}` : `You are judging ${event.title}`,
    body: `${added ? `${projects} more ${projects === 1 ? 'project' : 'projects'}` : what} to mark. Open your judging screen to score each one against the rubric.`,
    href,
    email: judgeAssignedTemplate({ event: event.title, slug: event.slug, projects, added }),
  }).catch((error) => console.error('hackathon_judge_notify_failed', error instanceof Error ? error.message : error))
}

/** Gives every judge already on a hackathon the projects submitted since they were assigned, and tells them. */
export async function syncJudges(hackathonId: string): Promise<ConsoleResult<{ added: number }>> {
  const actor = await requireStaffOrThrow('hackathons')
  const [existingRows, submitted, event] = await Promise.all([
    db
      .select({ judgeUserId: hackathonJudgeAssignments.judgeUserId, submissionId: hackathonJudgeAssignments.submissionId })
      .from(hackathonJudgeAssignments)
      .where(eq(hackathonJudgeAssignments.hackathonId, hackathonId)),
    db
      .select({ id: hackathonSubmissions.id })
      .from(hackathonSubmissions)
      .where(and(eq(hackathonSubmissions.hackathonId, hackathonId), eq(hackathonSubmissions.status, 'submitted'))),
    db.query.hackathonEvents.findFirst({ where: eq(hackathonEvents.id, hackathonId), columns: { slug: true, title: true } }),
  ])

  const haveByJudge = new Map<string, Set<string>>()
  for (const row of existingRows) {
    let set = haveByJudge.get(row.judgeUserId)
    if (!set) {
      set = new Set<string>()
      haveByJudge.set(row.judgeUserId, set)
    }
    set.add(row.submissionId)
  }
  if (haveByJudge.size === 0) return { ok: false, error: 'No judges are assigned yet. Add a judge first.' }

  const pendingNotifications: Array<{ judgeId: string; count: number }> = []
  let added = 0
  for (const [judgeId, have] of haveByJudge) {
    const missing = submitted.filter((s) => !have.has(s.id)).map((s) => s.id)
    if (missing.length === 0) continue
    const result = await assignJudge(hackathonId, judgeId, missing)
    if (!result.ok) return result
    added += missing.length
    pendingNotifications.push({ judgeId, count: missing.length })
  }

  await Promise.all([
    ...pendingNotifications.map(({ judgeId, count }) => tellJudge(hackathonId, judgeId, count, true, event ?? undefined)),
    db.insert(auditLogs).values({
      actorUserId: actor.id,
      action: 'hackathon_judges_synced',
      entityType: 'hackathon',
      entityId: hackathonId,
      before: null,
      after: { added },
    }),
  ])
  return { ok: true, added }
}

/** The hackathons a person is judging, for their own nav and judging index. Not staff-only: anyone can be a judge. */
export async function listMyJudging(userId: string) {
  return db
    .select({
      slug: hackathonEvents.slug,
      title: hackathonEvents.title,
      status: hackathonEvents.status,
      assigned: sql<number>`count(*)::int`,
      scored: sql<number>`(select count(distinct s.submission_id)::int from app.hackathon_scores s where s.hackathon_id = ${hackathonEvents.id} and s.judge_user_id = ${userId})`,
    })
    .from(hackathonJudgeAssignments)
    .innerJoin(hackathonEvents, eq(hackathonEvents.id, hackathonJudgeAssignments.hackathonId))
    .where(eq(hackathonJudgeAssignments.judgeUserId, userId))
    .groupBy(hackathonEvents.id, hackathonEvents.slug, hackathonEvents.title, hackathonEvents.status)
}

export async function removeJudge(hackathonId: string, judgeUserId: string): Promise<ConsoleResult> {
  const actor = await requireStaffOrThrow('hackathons')
  const removed = await db.delete(hackathonJudgeAssignments).where(and(eq(hackathonJudgeAssignments.hackathonId, hackathonId), eq(hackathonJudgeAssignments.judgeUserId, judgeUserId))).returning({ id: hackathonJudgeAssignments.id })
  if (removed.length === 0) return { ok: false, error: 'That judge is not assigned to this hackathon.' }
  await db.insert(auditLogs).values({ actorUserId: actor.id, action: 'hackathon_judge_removed', entityType: 'hackathon', entityId: hackathonId, before: { judgeId: judgeUserId, projects: removed.length }, after: null })
  return { ok: true }
}

