'use server'

import { randomInt } from 'node:crypto'
import { and, count, desc, eq, inArray, ne } from 'drizzle-orm'
import { db } from '@/db/client'
import {
  hackathonEvents,
  hackathonRegistrations,
  hackathonTeamMembers,
  hackathonTeams,
  hackathonSubmissions,
  hackathonAnnouncements,
  hackathonCommunityVotes,
  hackathonJudgeAssignments,
  hackathonScores,
} from '@/db/schema'
import { getSessionUser, requireUserOrThrow } from '@/server/auth/guards'
import { sanitizeSubmissionUrl } from './url-sanitize'
import { enforceRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'

export type ActionResult = { ok: true } | { ok: false; error: string }

/** Free text a person typed is kept to a size a page can show; lists are kept to a count and an item length. */
const clipText = (value: string | undefined, max: number) => (value ?? '').slice(0, max)
const clipList = (value: string[] | undefined, count: number, itemMax: number) =>
  (Array.isArray(value) ? value : []).filter((item) => typeof item === 'string').slice(0, count).map((item) => item.slice(0, itemMax))

/** Postgres unique-violation, however the driver wraps it. */
const isUniqueViolation = (error: unknown) => {
  const e = error as { code?: string; cause?: { code?: string } } | null
  return e?.code === '23505' || e?.cause?.code === '23505'
}

/** Teams can be made, joined and changed only while the event is accepting people or building. */
const TEAM_CHANGE_STATUSES = ['open', 'building']

// Every export of a 'use server' file is a public endpoint, callable by anyone who can find its id, so the
// reads below decide for themselves what the caller may see rather than relying on the page that uses them.
async function isHackathonStaff(): Promise<boolean> {
  const user = await getSessionUser()
  return user?.staffRole === 'super_admin' || user?.staffRole === 'program_manager'
}

// ---------------------------------------------------------------------------
// Read — public
// ---------------------------------------------------------------------------

/** List all hackathons visible on the public hub (not draft, not archived). */
export async function listPublicHackathons() {
  return db.query.hackathonEvents.findMany({
    where: and(
      ne(hackathonEvents.status, 'draft'),
      ne(hackathonEvents.status, 'archived'),
    ),
    columns: {
      id: true,
      slug: true,
      title: true,
      tagline: true,
      bannerImageKey: true,
      status: true,
      registrationsOpenAt: true,
      registrationsCloseAt: true,
      submissionsCloseAt: true,
      prizePoolSummary: true,
      tracks: true,
      minTeamSize: true,
      maxTeamSize: true,
      allowSolo: true,
      galleryPublic: true,
      communityVotingEnabled: true,
      updatedAt: true,
    },
    orderBy: [desc(hackathonEvents.registrationsOpenAt)],
  })
}

/** Get a single hackathon by slug. */
export async function getHackathonBySlug(slug: string) {
  const found = await db.query.hackathonEvents.findFirst({
    where: eq(hackathonEvents.slug, slug),
    columns: {
      id: true,
      slug: true,
      title: true,
      tagline: true,
      description: true,
      bannerImageKey: true,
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
      // Never expose webhook secrets to the client.
      discordWebhookUrl: false,
      telegramBotToken: false,
      telegramChatId: false,
    },
  })
  // A draft is the organiser's work in progress; the public list hides it and so must a direct address.
  if (found?.status === 'draft' && !(await isHackathonStaff())) return undefined
  return found
}

/**
 * Every export of this file is a public endpoint, so each public read checks the event itself: a draft is the
 * organiser's work in progress and must not leak through a direct call with its id.
 */
async function isVisibleToCaller(hackathonId: string): Promise<boolean> {
  const event = await db.query.hackathonEvents.findFirst({ where: eq(hackathonEvents.id, hackathonId), columns: { status: true } })
  if (!event) return false
  return event.status !== 'draft' || (await isHackathonStaff())
}

/** Count registered participants for a hackathon (public). */
export async function countRegistrations(hackathonId: string) {
  if (!(await isVisibleToCaller(hackathonId))) return 0
  const [row] = await db
    .select({ value: count() })
    .from(hackathonRegistrations)
    .where(eq(hackathonRegistrations.hackathonId, hackathonId))
  return row?.value ?? 0
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

/** Register the signed-in user for a hackathon. Idempotent. */
export async function registerForHackathon(
  hackathonId: string,
  opts: { selectedTracks?: string[]; lookingForTeam?: boolean; skills?: string[] } = {},
): Promise<ActionResult> {
  const user = await requireUserOrThrow()
  await enforceRateLimit(`hackathon:${user.id}`, RATE_LIMITS.applicationStart)

  // Check hackathon exists and is accepting registrations.
  const hackathon = await db.query.hackathonEvents.findFirst({
    where: eq(hackathonEvents.id, hackathonId),
    columns: { id: true, status: true, registrationsOpenAt: true, registrationsCloseAt: true },
  })
  if (!hackathon) return { ok: false, error: 'Hackathon not found.' }
  // The page offers registration only while the event is open; the server holds the same line.
  if (hackathon.status !== 'open') {
    return { ok: false, error: 'Registrations are not open for this hackathon.' }
  }
  if (hackathon.registrationsOpenAt && hackathon.registrationsOpenAt > new Date()) {
    return { ok: false, error: 'Registrations have not opened yet.' }
  }
  if (hackathon.registrationsCloseAt && hackathon.registrationsCloseAt < new Date()) {
    return { ok: false, error: 'Registrations have closed for this hackathon.' }
  }

  // Idempotent insert.
  await db
    .insert(hackathonRegistrations)
    .values({
      hackathonId,
      userId: user.id,
      selectedTracks: clipList(opts.selectedTracks, 20, 80),
      lookingForTeam: opts.lookingForTeam === true,
      skills: clipList(opts.skills, 30, 40),
    })
    .onConflictDoNothing()

  return { ok: true }
}

/** Check whether the signed-in user is registered for a hackathon. */
export async function getMyRegistration(hackathonId: string) {
  const user = await requireUserOrThrow()
  return db.query.hackathonRegistrations.findFirst({
    where: and(
      eq(hackathonRegistrations.hackathonId, hackathonId),
      eq(hackathonRegistrations.userId, user.id),
    ),
  })
}

// ---------------------------------------------------------------------------
// Teams — discovery
// ---------------------------------------------------------------------------

const OPEN_TEAMS_LIMIT = 100
const GALLERY_LIMIT = 200

/** List teams actively recruiting (lookingForMembers = true). */
export async function listOpenTeams(hackathonId: string) {
  if (!(await isVisibleToCaller(hackathonId))) return []
  return db.query.hackathonTeams.findMany({
    where: and(
      eq(hackathonTeams.hackathonId, hackathonId),
      eq(hackathonTeams.lookingForMembers, true),
    ),
    // The join code is an invitation. This action is callable from outside the page, so it never returns it.
    columns: { joinCode: false },
    with: {
      leader: { columns: { id: true, name: true, image: true } },
      members: {
        with: { user: { columns: { id: true, name: true, image: true } } },
      },
    },
    orderBy: [desc(hackathonTeams.createdAt)],
    // Public and unauthenticated: never unbounded (BE-10).
    limit: OPEN_TEAMS_LIMIT,
  })
}

/** Get the signed-in user's team for a hackathon (if any). */
export async function getMyTeam(hackathonId: string) {
  const user = await requireUserOrThrow()
  const membership = await db.query.hackathonTeamMembers.findFirst({
    where: and(
      eq(hackathonTeamMembers.hackathonId, hackathonId),
      eq(hackathonTeamMembers.userId, user.id),
    ),
    with: {
      team: {
        with: {
          members: {
            with: { user: { columns: { id: true, name: true, image: true, skills: true } } },
          },
        },
      },
    },
  })
  return membership?.team ?? null
}

// ---------------------------------------------------------------------------
// Teams — mutations
// ---------------------------------------------------------------------------

/** Generate a 6-char alphanumeric join code unique within the hackathon. */
async function generateJoinCode(hackathonId: string): Promise<string> {
  const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = Array.from(
      { length: 6 },
      () => CHARS[randomInt(CHARS.length)],
    ).join('')
    const existing = await db.query.hackathonTeams.findFirst({
      where: and(
        eq(hackathonTeams.hackathonId, hackathonId),
        eq(hackathonTeams.joinCode, code),
      ),
      columns: { id: true },
    })
    if (!existing) return code
  }
  throw new Error('Could not generate a unique join code after 10 attempts.')
}

export async function createTeam(
  hackathonId: string,
  opts: {
    name: string
    selectedTracks?: string[]
    techStack?: string[]
    recruitmentPitch?: string
  },
): Promise<ActionResult & { teamId?: string }> {
  const user = await requireUserOrThrow()
  await enforceRateLimit(`hackathon:${user.id}`, RATE_LIMITS.applicationStart)

  const hackathon = await db.query.hackathonEvents.findFirst({ where: eq(hackathonEvents.id, hackathonId), columns: { status: true } })
  if (!hackathon) return { ok: false, error: 'Hackathon not found.' }
  if (!TEAM_CHANGE_STATUSES.includes(hackathon.status)) return { ok: false, error: 'Teams can only be created while the hackathon is open.' }

  // Must be registered.
  const reg = await db.query.hackathonRegistrations.findFirst({
    where: and(
      eq(hackathonRegistrations.hackathonId, hackathonId),
      eq(hackathonRegistrations.userId, user.id),
    ),
    columns: { id: true },
  })
  if (!reg) return { ok: false, error: 'You must register for this hackathon before creating a team.' }

  // Cannot already be in a team.
  const existingMembership = await db.query.hackathonTeamMembers.findFirst({
    where: and(
      eq(hackathonTeamMembers.hackathonId, hackathonId),
      eq(hackathonTeamMembers.userId, user.id),
    ),
    columns: { id: true },
  })
  if (existingMembership) return { ok: false, error: 'You are already on a team for this hackathon.' }

  const name = typeof opts.name === 'string' ? opts.name.trim() : ''
  if (!name || name.length < 2) return { ok: false, error: 'Team name must be at least 2 characters.' }
  if (name.length > 60) return { ok: false, error: 'Team name must be 60 characters or fewer.' }

  const joinCode = await generateJoinCode(hackathonId)

  // The team and its leader are one fact: both rows or neither.
  try {
    const teamId = await db.transaction(async (tx) => {
      const [team] = await tx
        .insert(hackathonTeams)
        .values({
          hackathonId,
          name,
          joinCode,
          leaderId: user.id,
          selectedTracks: clipList(opts.selectedTracks, 20, 80),
          techStack: clipList(opts.techStack, 30, 40),
          recruitmentPitch: clipText(typeof opts.recruitmentPitch === 'string' ? opts.recruitmentPitch : undefined, 1000),
        })
        .returning({ id: hackathonTeams.id })
      if (!team) throw new Error('Failed to create team.')
      await tx.insert(hackathonTeamMembers).values({ teamId: team.id, hackathonId, userId: user.id, role: 'leader' })
      return team.id
    })
    return { ok: true, teamId }
  } catch (error) {
    // Two clicks at once: the second hits the one-team-per-person index.
    if (isUniqueViolation(error)) return { ok: false, error: 'You are already on a team for this hackathon.' }
    throw error
  }
}

export async function joinTeamByCode(
  hackathonId: string,
  joinCode: string,
): Promise<ActionResult> {
  const user = await requireUserOrThrow()
  await enforceRateLimit(`hackathon:${user.id}`, RATE_LIMITS.applicationStart)

  const code = typeof joinCode === 'string' ? joinCode.toUpperCase().trim().slice(0, 32) : ''
  const team = await db.query.hackathonTeams.findFirst({
    where: and(
      eq(hackathonTeams.hackathonId, hackathonId),
      eq(hackathonTeams.joinCode, code),
    ),
    columns: { id: true },
  })
  if (!team) return { ok: false, error: 'Invalid join code. Check the code and try again.' }

  // Check hackathon max team size.
  const hackathon = await db.query.hackathonEvents.findFirst({
    where: eq(hackathonEvents.id, hackathonId),
    columns: { maxTeamSize: true, status: true },
  })
  if (!hackathon) return { ok: false, error: 'Hackathon not found.' }
  if (!TEAM_CHANGE_STATUSES.includes(hackathon.status)) return { ok: false, error: 'Teams can only be joined while the hackathon is open.' }

  // Must be registered.
  const reg = await db.query.hackathonRegistrations.findFirst({
    where: and(
      eq(hackathonRegistrations.hackathonId, hackathonId),
      eq(hackathonRegistrations.userId, user.id),
    ),
    columns: { id: true },
  })
  if (!reg) return { ok: false, error: 'You must register for this hackathon before joining a team.' }

  // Cannot already be in a team (unique index enforces this too, but give a nicer error).
  const existingMembership = await db.query.hackathonTeamMembers.findFirst({
    where: and(
      eq(hackathonTeamMembers.hackathonId, hackathonId),
      eq(hackathonTeamMembers.userId, user.id),
    ),
    columns: { id: true },
  })
  if (existingMembership) return { ok: false, error: 'You are already on a team for this hackathon.' }

  try {
    // The size check and the insert happen under one lock on the team, so two people taking the last place
    // cannot both succeed.
    const outcome = await db.transaction(async (tx) => {
      const locked = await tx.select({ id: hackathonTeams.id }).from(hackathonTeams).where(eq(hackathonTeams.id, team.id)).for('update')
      if (locked.length === 0) return 'gone' as const
      const [size] = await tx.select({ value: count() }).from(hackathonTeamMembers).where(eq(hackathonTeamMembers.teamId, team.id))
      if ((size?.value ?? 0) >= hackathon.maxTeamSize) return 'full' as const
      await tx.insert(hackathonTeamMembers).values({ teamId: team.id, hackathonId, userId: user.id, role: 'member' })
      return 'joined' as const
    })
    if (outcome === 'gone') return { ok: false, error: 'Invalid join code. Check the code and try again.' }
    if (outcome === 'full') return { ok: false, error: 'This team is already at the maximum size.' }
    return { ok: true }
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'You are already on a team for this hackathon.' }
    throw error
  }
}

export async function disbandTeam(hackathonId: string): Promise<ActionResult> {
  const user = await requireUserOrThrow()

  const membership = await db.query.hackathonTeamMembers.findFirst({
    where: and(
      eq(hackathonTeamMembers.hackathonId, hackathonId),
      eq(hackathonTeamMembers.userId, user.id),
    ),
    with: { team: { columns: { id: true, leaderId: true } } },
  })
  if (!membership) return { ok: false, error: 'You are not on a team for this hackathon.' }
  if (membership.role !== 'leader') {
    return { ok: false, error: 'Only the team leader can disband the team.' }
  }

  // Under the team lock, so a leadership transfer or a submission cannot slip in between the checks and the deletes.
  const outcome = await db.transaction(async (tx) => {
    const locked = await tx.select({ id: hackathonTeams.id, leaderId: hackathonTeams.leaderId }).from(hackathonTeams).where(eq(hackathonTeams.id, membership.team.id)).for('update')
    const current = locked[0]
    if (!current) return 'gone' as const
    if (current.leaderId !== user.id) return 'not-leader' as const

    // Check if team has already submitted a final submission
    const [sub] = await tx
      .select({ id: hackathonSubmissions.id, status: hackathonSubmissions.status })
      .from(hackathonSubmissions)
      .where(and(eq(hackathonSubmissions.hackathonId, hackathonId), eq(hackathonSubmissions.teamId, membership.team.id)))
    if (sub?.status === 'submitted') return 'submitted' as const

    if (sub) await tx.delete(hackathonSubmissions).where(eq(hackathonSubmissions.id, sub.id))
    await tx.delete(hackathonTeamMembers).where(eq(hackathonTeamMembers.teamId, membership.team.id))
    await tx.delete(hackathonTeams).where(eq(hackathonTeams.id, membership.team.id))
    return 'disbanded' as const
  })
  if (outcome === 'submitted') return { ok: false, error: 'Cannot disband a team with a finalized submission.' }
  if (outcome === 'not-leader') return { ok: false, error: 'Only the team leader can disband the team.' }
  return { ok: true }
}

export async function transferLeadership(
  hackathonId: string,
  newLeaderUserId: string,
): Promise<ActionResult> {
  const user = await requireUserOrThrow()

  const currentMembership = await db.query.hackathonTeamMembers.findFirst({
    where: and(
      eq(hackathonTeamMembers.hackathonId, hackathonId),
      eq(hackathonTeamMembers.userId, user.id),
    ),
    with: { team: { columns: { id: true, leaderId: true } } },
  })
  if (!currentMembership || currentMembership.role !== 'leader') {
    return { ok: false, error: 'Only the current team leader can transfer leadership.' }
  }
  const teamId = currentMembership.team.id

  // The roles are re-read under the team lock: the team must never end with no leader row, or two.
  const outcome = await db.transaction(async (tx) => {
    const locked = await tx.select({ leaderId: hackathonTeams.leaderId }).from(hackathonTeams).where(eq(hackathonTeams.id, teamId)).for('update')
    if (locked[0]?.leaderId !== user.id) return 'not-leader' as const

    const [target] = await tx
      .select({ id: hackathonTeamMembers.id })
      .from(hackathonTeamMembers)
      .where(and(eq(hackathonTeamMembers.teamId, teamId), eq(hackathonTeamMembers.userId, String(newLeaderUserId))))
    if (!target) return 'no-member' as const

    await tx.update(hackathonTeamMembers).set({ role: 'leader' }).where(eq(hackathonTeamMembers.id, target.id))
    await tx.update(hackathonTeamMembers).set({ role: 'member' }).where(eq(hackathonTeamMembers.id, currentMembership.id))
    await tx.update(hackathonTeams).set({ leaderId: String(newLeaderUserId) }).where(eq(hackathonTeams.id, teamId))
    return 'done' as const
  })
  if (outcome === 'not-leader') return { ok: false, error: 'Only the current team leader can transfer leadership.' }
  if (outcome === 'no-member') return { ok: false, error: 'The new leader must be an existing member of your team.' }
  return { ok: true }
}

export async function leaveTeam(hackathonId: string): Promise<ActionResult> {
  const user = await requireUserOrThrow()

  const membership = await db.query.hackathonTeamMembers.findFirst({
    where: and(
      eq(hackathonTeamMembers.hackathonId, hackathonId),
      eq(hackathonTeamMembers.userId, user.id),
    ),
    with: { team: { columns: { id: true, leaderId: true } } },
  })
  if (!membership) return { ok: false, error: 'You are not on a team for this hackathon.' }

  if (membership.role === 'leader') {
    const otherMembers = await db.query.hackathonTeamMembers.findMany({
      where: and(
        eq(hackathonTeamMembers.teamId, membership.team.id),
        ne(hackathonTeamMembers.userId, user.id),
      ),
      columns: { id: true },
    })
    if (otherMembers.length === 0) {
      // Solo leader: automatically disband the team cleanly
      return disbandTeam(hackathonId)
    }
    return {
      ok: false,
      error:
        'Team leaders cannot leave while other members are in the team. Transfer leadership or disband the team.',
    }
  }

  // Only a plain member row is removed, under the team lock: if the leader has just handed this person the
  // team, the row is now a leader row and is left alone.
  const left = await db.transaction(async (tx) => {
    await tx.select({ id: hackathonTeams.id }).from(hackathonTeams).where(eq(hackathonTeams.id, membership.team.id)).for('update')
    const removed = await tx
      .delete(hackathonTeamMembers)
      .where(and(eq(hackathonTeamMembers.hackathonId, hackathonId), eq(hackathonTeamMembers.userId, user.id), eq(hackathonTeamMembers.role, 'member')))
      .returning({ id: hackathonTeamMembers.id })
    return removed.length > 0
  })
  if (!left) return { ok: false, error: 'Your role on this team just changed. Check the team and try again.' }

  return { ok: true }
}

// ---------------------------------------------------------------------------
// Submissions
// ---------------------------------------------------------------------------

/** Get draft or submitted submission for the current user's team. */
/** A team's own submission, drafts included: only its members (and hackathon staff) may read it. */
export async function getTeamSubmission(teamId: string) {
  const user = await requireUserOrThrow()
  if (!(await isHackathonStaff())) {
    const membership = await db.query.hackathonTeamMembers.findFirst({
      where: and(eq(hackathonTeamMembers.teamId, teamId), eq(hackathonTeamMembers.userId, user.id)),
      columns: { id: true },
    })
    if (!membership) return undefined
  }
  return db.query.hackathonSubmissions.findFirst({
    where: eq(hackathonSubmissions.teamId, teamId),
  })
}

/** Save (upsert) a submission draft. */
export async function saveSubmissionDraft(
  hackathonId: string,
  teamId: string,
  data: {
    projectTitle?: string
    tagline?: string
    description?: string
    repoUrl?: string
    demoUrl?: string
    videoUrl?: string
    figmaUrl?: string
    techStack?: string[]
    selectedTracks?: string[]
  },
): Promise<ActionResult> {
  const user = await requireUserOrThrow()

  // Verify user is on this team.
  const membership = await db.query.hackathonTeamMembers.findFirst({
    where: and(
      eq(hackathonTeamMembers.hackathonId, hackathonId),
      eq(hackathonTeamMembers.userId, user.id),
      eq(hackathonTeamMembers.teamId, teamId),
    ),
    columns: { id: true },
  })
  if (!membership) return { ok: false, error: 'You are not a member of this team.' }

  // Check for existing submission.
  const existing = await db.query.hackathonSubmissions.findFirst({
    where: and(
      eq(hackathonSubmissions.hackathonId, hackathonId),
      eq(hackathonSubmissions.teamId, teamId),
    ),
    columns: { id: true, status: true },
  })

  if (existing?.status === 'disqualified') {
    return { ok: false, error: 'This submission has been disqualified and cannot be edited.' }
  }
  if (existing?.status === 'submitted') {
    return { ok: false, error: 'Your submission has already been submitted and cannot be edited.' }
  }

  // Drafts are written while the event is taking entries, not after it has moved on or before it exists.
  const event = await db.query.hackathonEvents.findFirst({ where: eq(hackathonEvents.id, hackathonId), columns: { status: true } })
  if (!event || (event.status !== 'open' && event.status !== 'building')) {
    return { ok: false, error: 'This hackathon is not taking project entries right now.' }
  }

  const payload = {
    hackathonId,
    teamId,
    projectTitle: clipText(data.projectTitle, 160),
    tagline: clipText(data.tagline, 200),
    description: clipText(data.description, 10_000),
    repoUrl: sanitizeSubmissionUrl(data.repoUrl),
    demoUrl: sanitizeSubmissionUrl(data.demoUrl),
    videoUrl: sanitizeSubmissionUrl(data.videoUrl),
    figmaUrl: sanitizeSubmissionUrl(data.figmaUrl),
    techStack: clipList(data.techStack, 30, 40),
    selectedTracks: clipList(data.selectedTracks, 20, 80),
    updatedAt: new Date(),
  }

  // One atomic statement (BE-07). The read above is only for the friendly message: the freeze is enforced here, so a
  // draft save that races a submit can no longer rewrite a submitted project, and two first saves cannot collide on
  // the (hackathon_id, team_id) unique index.
  const changes = { ...payload, hackathonId: undefined, teamId: undefined }
  const written = await db
    .insert(hackathonSubmissions)
    .values(payload)
    .onConflictDoUpdate({
      target: [hackathonSubmissions.hackathonId, hackathonSubmissions.teamId],
      set: changes,
      setWhere: eq(hackathonSubmissions.status, 'draft'),
    })
    .returning({ id: hackathonSubmissions.id })
  if (written.length === 0) {
    const latest = await db.query.hackathonSubmissions.findFirst({
      where: and(
        eq(hackathonSubmissions.hackathonId, hackathonId),
        eq(hackathonSubmissions.teamId, teamId),
      ),
      columns: { status: true },
    })
    return {
      ok: false,
      error: latest?.status === 'disqualified'
        ? 'This submission has been disqualified and cannot be edited.'
        : 'Your submission has already been submitted and cannot be edited.',
    }
  }

  return { ok: true }
}

/** Finalize a submission. Only possible during the building phase. */
export async function submitProject(
  hackathonId: string,
  teamId: string,
): Promise<ActionResult> {
  const user = await requireUserOrThrow()

  const hackathon = await db.query.hackathonEvents.findFirst({
    where: eq(hackathonEvents.id, hackathonId),
    columns: { status: true, submissionsCloseAt: true, minTeamSize: true, allowSolo: true },
  })
  if (!hackathon) return { ok: false, error: 'Hackathon not found.' }
  if (hackathon.status !== 'building') {
    return { ok: false, error: 'Submissions are not currently open for this hackathon.' }
  }
  if (hackathon.submissionsCloseAt && hackathon.submissionsCloseAt < new Date()) {
    return { ok: false, error: 'The submission deadline has passed.' }
  }

  const membership = await db.query.hackathonTeamMembers.findFirst({
    where: and(
      eq(hackathonTeamMembers.hackathonId, hackathonId),
      eq(hackathonTeamMembers.userId, user.id),
      eq(hackathonTeamMembers.teamId, teamId),
    ),
    columns: { id: true },
  })
  if (!membership) return { ok: false, error: 'You are not a member of this team.' }

  const [{ value: teamMemberCount } = { value: 0 }] = await db
    .select({ value: count() })
    .from(hackathonTeamMembers)
    .where(and(eq(hackathonTeamMembers.hackathonId, hackathonId), eq(hackathonTeamMembers.teamId, teamId)))
  if (!hackathon.allowSolo && teamMemberCount < 2) {
    return { ok: false, error: 'Solo submissions are not allowed. Add at least one teammate before submitting.' }
  }
  if (teamMemberCount < hackathon.minTeamSize) {
    return { ok: false, error: `Your team needs at least ${hackathon.minTeamSize} members before submitting.` }
  }

  const submission = await db.query.hackathonSubmissions.findFirst({
    where: and(
      eq(hackathonSubmissions.hackathonId, hackathonId),
      eq(hackathonSubmissions.teamId, teamId),
    ),
    columns: { id: true, status: true, projectTitle: true, repoUrl: true },
  })
  if (!submission) return { ok: false, error: 'Save a draft first before submitting.' }
  if (submission.status === 'disqualified') return { ok: false, error: 'This submission has been disqualified and cannot be submitted.' }
  if (submission.status === 'submitted') return { ok: false, error: 'Already submitted.' }
  if (!submission.projectTitle?.trim()) {
    return { ok: false, error: 'Project title is required before submitting.' }
  }
  if (!submission.repoUrl?.trim()) {
    return { ok: false, error: 'Repository URL is required before submitting.' }
  }

  // Conditional on still being a draft (BE-07): a double submit from two tabs, or a submit racing another submit, flips once.
  const flipped = await db
    .update(hackathonSubmissions)
    .set({ status: 'submitted', submittedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(hackathonSubmissions.id, submission.id), eq(hackathonSubmissions.status, 'draft')))
    .returning({ id: hackathonSubmissions.id })
  if (flipped.length === 0) return { ok: false, error: 'Already submitted.' }

  return { ok: true }
}

// ---------------------------------------------------------------------------
// Gallery — public submissions
// ---------------------------------------------------------------------------

export async function listGallerySubmissions(hackathonId: string) {
  // The organiser chooses whether the gallery is public; a private one shows nothing to the public, and a
  // draft event shows nothing at all.
  const hackathon = await db.query.hackathonEvents.findFirst({ where: eq(hackathonEvents.id, hackathonId), columns: { galleryPublic: true, status: true } })
  if (!hackathon) return []
  if (!(await isHackathonStaff()) && (!hackathon.galleryPublic || hackathon.status === 'draft')) return []
  // Only return submitted projects for public gallery.
  const rows = await db.query.hackathonSubmissions.findMany({
    where: and(
      eq(hackathonSubmissions.hackathonId, hackathonId),
      eq(hackathonSubmissions.status, 'submitted'),
    ),
    // Public and unauthenticated: newest first and bounded (BE-10).
    orderBy: [desc(hackathonSubmissions.submittedAt), desc(hackathonSubmissions.id)],
    limit: GALLERY_LIMIT,
    with: {
      team: {
        with: {
          members: { with: { user: { columns: { id: true, name: true, image: true } } } },
        },
        columns: { id: true, name: true, selectedTracks: true, techStack: true },
      },
      communityVotes: { columns: { id: true } },
    },
    columns: {
      id: true,
      projectTitle: true,
      tagline: true,
      description: true,
      repoUrl: true,
      demoUrl: true,
      videoUrl: true,
      techStack: true,
      selectedTracks: true,
      coverImageKey: true,
      submittedAt: true,
    },
  })
  // The viewer's own votes only, so the button can start in the right state without exposing who voted.
  const viewer = await getSessionUser()
  const mine = new Set<string>()
  if (viewer && rows.length > 0) {
    const votes = await db
      .select({ submissionId: hackathonCommunityVotes.submissionId })
      .from(hackathonCommunityVotes)
      .where(and(eq(hackathonCommunityVotes.userId, viewer.id), inArray(hackathonCommunityVotes.submissionId, rows.map((r) => r.id))))
    for (const v of votes) mine.add(v.submissionId)
  }
  return rows.map((r) => ({ ...r, viewerHasVoted: mine.has(r.id) }))
}

// ---------------------------------------------------------------------------
// Community votes
// ---------------------------------------------------------------------------

export async function toggleCommunityVote(
  hackathonId: string,
  submissionId: string,
): Promise<ActionResult & { voted?: boolean }> {
  const user = await requireUserOrThrow()
  await enforceRateLimit(`hackathon-vote:${user.id}`, { capacity: 60, refillIntervalSeconds: 60 * 60 })

  // The submission decides which hackathon the vote belongs to. The id the caller sends is only checked
  // against it: trusting it let a vote for one event be recorded under another that had voting switched on.
  const submission = await db.query.hackathonSubmissions.findFirst({
    where: eq(hackathonSubmissions.id, submissionId),
    with: { team: { with: { members: { columns: { userId: true } } } } },
    columns: { id: true, hackathonId: true, status: true },
  })
  if (!submission || submission.hackathonId !== hackathonId || submission.status !== 'submitted') return { ok: false, error: 'Submission not found.' }

  const hackathon = await db.query.hackathonEvents.findFirst({
    where: eq(hackathonEvents.id, submission.hackathonId),
    columns: { communityVotingEnabled: true, galleryPublic: true, status: true },
  })
  if (!hackathon?.communityVotingEnabled || !hackathon.galleryPublic) {
    return { ok: false, error: 'Community voting is not enabled for this hackathon.' }
  }
  // Votes open once projects are in and close when the event is archived; a draft has nothing to vote on.
  if (!['judging', 'completed'].includes(hackathon.status)) {
    return { ok: false, error: 'Voting is not open yet.' }
  }

  const onTeam = submission.team?.members.some((m) => m.userId === user.id)
  if (onTeam) return { ok: false, error: 'You cannot vote for your own team\'s submission.' }

  const existing = await db.query.hackathonCommunityVotes.findFirst({
    where: and(
      eq(hackathonCommunityVotes.submissionId, submissionId),
      eq(hackathonCommunityVotes.userId, user.id),
    ),
    columns: { id: true },
  })

  if (existing) {
    await db.delete(hackathonCommunityVotes).where(eq(hackathonCommunityVotes.id, existing.id))
    return { ok: true, voted: false }
  }

  try {
    await db.insert(hackathonCommunityVotes).values({
      submissionId,
      hackathonId: submission.hackathonId,
      userId: user.id,
    })
  } catch (error) {
    // Two clicks at once: the second hits the unique index. The vote exists, which is what was asked for.
    const e = error as { code?: string; cause?: { code?: string } } | null
    if (e?.code !== '23505' && e?.cause?.code !== '23505') throw error
  }
  return { ok: true, voted: true }
}

// ---------------------------------------------------------------------------
// Announcements — read
// ---------------------------------------------------------------------------

export async function listAnnouncements(hackathonId: string) {
  if (!(await isVisibleToCaller(hackathonId))) return []
  return db.query.hackathonAnnouncements.findMany({
    where: eq(hackathonAnnouncements.hackathonId, hackathonId),
    with: { author: { columns: { id: true, name: true } } },
    orderBy: [desc(hackathonAnnouncements.createdAt)],
    limit: 20,
  })
}

// ---------------------------------------------------------------------------
// Judge console — read
// ---------------------------------------------------------------------------

export async function getMyJudgeQueue(hackathonId: string) {
  const user = await requireUserOrThrow()

  const assignments = await db.query.hackathonJudgeAssignments.findMany({
    where: and(
      eq(hackathonJudgeAssignments.hackathonId, hackathonId),
      eq(hackathonJudgeAssignments.judgeUserId, user.id),
    ),
    with: {
      submission: {
        with: {
          team: { columns: { id: true, name: true } },
          scores: {
            where: eq(hackathonScores.judgeUserId, user.id),
          },
        },
      },
    },
  })
  return assignments.filter((a) => a.submission?.status === 'submitted')
}

/** Submit/update scores for one submission from the current judge. */
export async function submitJudgeScores(
  hackathonId: string,
  submissionId: string,
  scores: { criterionId: string; score: number; notes?: string }[],
): Promise<ActionResult> {
  const user = await requireUserOrThrow()

  if (!Array.isArray(scores) || scores.length === 0 || scores.length > 50) {
    return { ok: false, error: 'Send between 1 and 50 scores.' }
  }
  // Validate score range.
  for (const s of scores) {
    if (typeof s?.criterionId !== 'string' || !Number.isInteger(s.score) || s.score < 1 || s.score > 10) {
      return { ok: false, error: 'Scores must be integers between 1 and 10.' }
    }
    if (s.notes !== undefined && (typeof s.notes !== 'string' || s.notes.length > 2000)) {
      return { ok: false, error: 'Notes must be text of at most 2000 characters.' }
    }
  }
  if (new Set(scores.map((s) => s.criterionId)).size !== scores.length) {
    return { ok: false, error: 'Each criterion can be scored once.' }
  }

  // Only the event's own judging criteria can be scored, and only while it is being judged.
  const event = await db.query.hackathonEvents.findFirst({
    where: eq(hackathonEvents.id, hackathonId),
    columns: { judgingCriteria: true, status: true },
  })
  if (!event) return { ok: false, error: 'Hackathon not found.' }
  if (event.status !== 'judging') return { ok: false, error: 'Scoring is open only while the event is in judging.' }
  const known = new Set(((event.judgingCriteria ?? []) as { id: string }[]).map((c) => c.id))
  if (scores.some((s) => !known.has(s.criterionId))) return { ok: false, error: 'One of those criteria does not belong to this hackathon.' }

  // Verify judge assignment.
  const assignment = await db.query.hackathonJudgeAssignments.findFirst({
    where: and(
      eq(hackathonJudgeAssignments.hackathonId, hackathonId),
      eq(hackathonJudgeAssignments.submissionId, submissionId),
      eq(hackathonJudgeAssignments.judgeUserId, user.id),
    ),
    columns: { id: true },
  })
  if (!assignment) return { ok: false, error: 'You are not assigned to judge this submission.' }

  const submission = await db.query.hackathonSubmissions.findFirst({
    where: and(eq(hackathonSubmissions.id, submissionId), eq(hackathonSubmissions.hackathonId, hackathonId)),
    columns: { status: true },
  })
  if (!submission || submission.status !== 'submitted') {
    return { ok: false, error: 'Only active submitted projects can be scored.' }
  }

  // Upsert every criterion score in one transaction (BE-22): a failure part-way leaves no half-saved scorecard.
  await db.transaction(async (tx) => {
    for (const s of scores) {
      await tx
        .insert(hackathonScores)
        .values({
          submissionId,
          judgeUserId: user.id,
          hackathonId,
          criterionId: s.criterionId,
          score: s.score,
          notes: s.notes,
        })
        .onConflictDoUpdate({
          target: [
            hackathonScores.submissionId,
            hackathonScores.judgeUserId,
            hackathonScores.criterionId,
          ],
          set: { score: s.score, notes: s.notes ?? null, updatedAt: new Date() },
        })
    }
  })

  return { ok: true }
}

