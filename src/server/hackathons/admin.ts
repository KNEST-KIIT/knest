import 'server-only'

import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/db/client'
import {
  emailOutbox,
  hackathonAnnouncements,
  hackathonEvents,
  hackathonJudgeAssignments,
  hackathonRegistrations,
  hackathonSubmissions,
  notifications,
  users,
} from '@/db/schema'
import { requireUserOrThrow, UnauthorizedError } from '@/server/auth/guards'
import type { StaffRole } from '@/server/auth/roles'
import { hackathonAnnouncementTemplate } from '@/server/notifications/templates'
import { isDiscordWebhookUrl, isTelegramBotToken, isTelegramChatId } from './webhook-safety'
import { dispatchHackathonWebhook } from './webhooks'
import { absoluteUrl } from '@/lib/site-url'

export type ActionResult = { ok: true } | { ok: false; error: string }

function requireOrganizerOrStaff(user: { staffRole: StaffRole | null }) {
  if (user.staffRole !== 'super_admin' && user.staffRole !== 'program_manager') {
    // A 403 the caller can answer with, not an anonymous Error that surfaces as a 500.
    throw new UnauthorizedError(403)
  }
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Why a hackathon's settings cannot be saved, or null. One message, for the organiser to read. */
export function hackathonProblem(data: {
  slug: string
  title: string
  minTeamSize?: number
  maxTeamSize?: number
  registrationsOpenAt?: Date | null
  registrationsCloseAt?: Date | null
  submissionsOpenAt?: Date | null
  submissionsCloseAt?: Date | null
  discordWebhookUrl?: string
  telegramBotToken?: string
  telegramChatId?: string
}): string | null {
  const slug = data.slug.trim().toLowerCase()
  if (!SLUG.test(slug) || slug.length > 80) return 'The address (slug) may use lowercase letters, numbers and single hyphens, up to 80 characters.'
  if (!data.title.trim() || data.title.trim().length > 160) return 'Give the hackathon a title of up to 160 characters.'
  const min = data.minTeamSize ?? 1
  const max = data.maxTeamSize ?? 4
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min || max > 50) return 'Team size must be whole numbers, with the smallest at least 1 and no larger than the largest.'
  const ordered = (a?: Date | null, b?: Date | null) => !a || !b || a.getTime() < b.getTime()
  if (!ordered(data.registrationsOpenAt, data.registrationsCloseAt)) return 'Registrations must close after they open.'
  if (!ordered(data.submissionsOpenAt, data.submissionsCloseAt)) return 'Submissions must close after they open.'
  const discord = data.discordWebhookUrl?.trim()
  if (discord && !isDiscordWebhookUrl(discord)) return 'That is not a Discord webhook address (https://discord.com/api/webhooks/...).'
  const token = data.telegramBotToken?.trim()
  const chat = data.telegramChatId?.trim()
  if ((token || chat) && !(token && chat)) return 'Telegram needs both a bot token and a chat id.'
  if (token && !isTelegramBotToken(token)) return 'That does not look like a Telegram bot token.'
  if (chat && !isTelegramChatId(chat)) return 'That does not look like a Telegram chat id.'
  return null
}

/**
 * Publish an announcement, notify participants, and dispatch webhooks.
 */
export async function createAndDispatchAnnouncement(
  hackathonId: string,
  data: {
    title: string
    body: string
    type: 'info' | 'success' | 'warning' | 'deadline' | 'winner'
    sendEmail?: boolean
  },
): Promise<ActionResult & { announcementId?: string }> {
  const user = await requireUserOrThrow()
  requireOrganizerOrStaff(user)

  const title = data.title?.trim() ?? ''
  const body = data.body?.trim() ?? ''
  if (!title || title.length > 160) return { ok: false, error: 'Give the announcement a title of up to 160 characters.' }
  if (!body || body.length > 4000) return { ok: false, error: 'Write a message of up to 4000 characters.' }
  if (!['info', 'success', 'warning', 'deadline', 'winner'].includes(data.type)) return { ok: false, error: 'Choose an announcement type.' }

  const hackathon = await db.query.hackathonEvents.findFirst({
    where: eq(hackathonEvents.id, hackathonId),
    columns: { id: true, title: true, slug: true },
  })
  if (!hackathon) return { ok: false, error: 'Hackathon not found.' }

  const wantEmail = data.sendEmail === true
  const registrations = await db
    .select({
      userId: hackathonRegistrations.userId,
      email: users.email,
      isActive: users.isActive,
      emailVerified: users.emailVerified,
    })
    .from(hackathonRegistrations)
    .innerJoin(users, eq(users.id, hackathonRegistrations.userId))
    .where(eq(hackathonRegistrations.hackathonId, hackathonId))

  const emailable = wantEmail
    ? registrations.filter((r) => r.isActive && r.emailVerified !== null)
    : []

  // 1. Insert announcement row, notifications, and optional outbox emails together.
  const announcement = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(hackathonAnnouncements)
      .values({
        hackathonId,
        authorId: user.id,
        title,
        body,
        type: data.type,
        emailSent: emailable.length > 0,
      })
      .returning({ id: hackathonAnnouncements.id })

    if (!row) return null

    if (registrations.length > 0) {
      const notificationRows = registrations.map((r) => ({
        userId: r.userId,
        type: 'hackathon_result_announced' as const,
        title: `${hackathon.title}: ${title}`,
        body: body.slice(0, 200),
        href: `/hackathons/${hackathon.slug}`,
      }))

      for (let i = 0; i < notificationRows.length; i += 50) {
        await tx.insert(notifications).values(notificationRows.slice(i, i + 50))
      }
    }

    if (emailable.length > 0) {
      const mail = hackathonAnnouncementTemplate({
        event: hackathon.title,
        slug: hackathon.slug,
        title,
        body,
      })
      const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000)
      for (let i = 0; i < emailable.length; i += 200) {
        await tx.insert(emailOutbox).values(
          emailable.slice(i, i + 200).map((r) => ({
            toAddress: r.email,
            subject: mail.subject,
            body: mail.text,
            html: mail.html,
            expiresAt,
          })),
        )
      }
    }

    return row
  })

  if (!announcement) return { ok: false, error: 'Failed to create announcement.' }

  // 2. Dispatch webhooks asynchronously
  await dispatchHackathonWebhook(
    hackathonId,
    {
      title,
      body,
      type: data.type,
      hackathonTitle: hackathon.title,
      hackathonSlug: hackathon.slug,
      actionUrl: absoluteUrl(`/hackathons/${hackathon.slug}`),
    },
    announcement.id,
  )

  return { ok: true, announcementId: announcement.id }
}

/**
 * Assign a judge to a list of submissions.
 */
export async function assignJudge(
  hackathonId: string,
  judgeUserId: string,
  submissionIds: string[],
): Promise<ActionResult> {
  const user = await requireUserOrThrow()
  requireOrganizerOrStaff(user)

  // Verify the target user exists and can sign in
  const judge = await db.query.users.findFirst({
    where: eq(users.id, judgeUserId),
    columns: { id: true, name: true, isActive: true },
  })
  if (!judge || !judge.isActive) return { ok: false, error: 'Judge user not found.' }

  // Every submission must belong to THIS hackathon: the ids come from the caller, and an assignment under the
  // wrong event would let a judge score work that is not part of it.
  const ids = [...new Set(submissionIds)]
  if (ids.length === 0) return { ok: false, error: 'Choose at least one submission.' }

  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200)
    const owned = await db.query.hackathonSubmissions.findMany({
      where: and(eq(hackathonSubmissions.hackathonId, hackathonId), inArray(hackathonSubmissions.id, chunk)),
      columns: { id: true },
    })
    if (owned.length !== chunk.length) return { ok: false, error: 'One of those submissions does not belong to this hackathon.' }
  }

  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200)
    await db
      .insert(hackathonJudgeAssignments)
      .values(
        chunk.map((submissionId) => ({
          hackathonId,
          judgeUserId,
          submissionId,
        })),
      )
      .onConflictDoNothing()
  }

  return { ok: true }
}

/**
 * Calculate the full judging leaderboard with criteria weights and judge averages.
 */
export async function getHackathonLeaderboard(hackathonId: string) {
  // Scores before the results are announced are the organisers' to see, not the public's.
  const user = await requireUserOrThrow()
  requireOrganizerOrStaff(user)
  const hackathon = await db.query.hackathonEvents.findFirst({
    where: eq(hackathonEvents.id, hackathonId),
    columns: { id: true, title: true, judgingCriteria: true },
  })
  if (!hackathon) throw new Error('Hackathon not found.')

  const criteriaMap = new Map<string, number>()
  for (const c of hackathon.judgingCriteria) {
    criteriaMap.set(c.id, c.weight)
  }

  // Fetch all submitted projects
  const submissions = await db.query.hackathonSubmissions.findMany({
    where: and(
      eq(hackathonSubmissions.hackathonId, hackathonId),
      eq(hackathonSubmissions.status, 'submitted'),
    ),
    with: {
      team: {
        with: {
          members: {
            with: { user: { columns: { id: true, name: true, image: true } } },
          },
        },
      },
      scores: true,
      communityVotes: { columns: { id: true } },
    },
  })

  // Compute weighted score for each submission
  const results = submissions.map((sub) => {
    // Group scores by criterion
    const scoresByCriterion = new Map<string, number[]>()
    for (const scoreRow of sub.scores) {
      const list = scoresByCriterion.get(scoreRow.criterionId) ?? []
      list.push(scoreRow.score)
      scoresByCriterion.set(scoreRow.criterionId, list)
    }

    let totalWeightedScore = 0
    const criteriaBreakdown: { criterionId: string; avgScore: number; weight: number }[] = []

    for (const criterion of hackathon.judgingCriteria) {
      const scores = scoresByCriterion.get(criterion.id) ?? []
      const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0
      const weightedContribution = (avg * criterion.weight) / 10 // score is 1-10, normalized
      totalWeightedScore += weightedContribution
      criteriaBreakdown.push({
        criterionId: criterion.id,
        avgScore: Math.round(avg * 10) / 10,
        weight: criterion.weight,
      })
    }

    return {
      submissionId: sub.id,
      projectTitle: sub.projectTitle,
      tagline: sub.tagline,
      repoUrl: sub.repoUrl,
      demoUrl: sub.demoUrl,
      videoUrl: sub.videoUrl,
      teamName: sub.team.name,
      teamMembers: sub.team.members.map((m) => m.user.name ?? 'Member'),
      selectedTracks: sub.selectedTracks,
      communityVoteCount: sub.communityVotes.length,
      judgesCount: new Set(sub.scores.map((s) => s.judgeUserId)).size,
      totalWeightedScore: Math.round(totalWeightedScore * 10) / 10,
      criteriaBreakdown,
    }
  })

  // Sort descending by weighted score, break ties by community votes
  results.sort((a, b) => {
    if (b.totalWeightedScore !== a.totalWeightedScore) {
      return b.totalWeightedScore - a.totalWeightedScore
    }
    return b.communityVoteCount - a.communityVoteCount
  })

  return results
}
