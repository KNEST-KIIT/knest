import { and, desc, eq, inArray, ne, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/db/client'
import { communityConnections, communityMemberState, users } from '@/db/schema'
import {
  CARD_LIMITS,
  checkCardProfile,
  decodeDirectoryCursor,
  encodeDirectoryCursor,
  escapeLike,
  hasCardProfile,
  NO_FILTERS,
  sharedTags,
  type CardProfile,
  type Commitment,
  type DirectoryFilters,
  type IntroStatus,
} from '@/lib/community/cofounder'
import { LIMITS, oneLine, showsNewBadge } from '@/lib/community/rules'
import { fail, member, notBlocked, tooMany, type Result } from './service'

/**
 * The co-founder card and the member directory. A card is shown only to members who joined, switched their card on,
 * are active, not suspended and not private; email and contact details are never selected. Blocks hide both ways.
 */

// ------------------------------------------------------------------------------------------------ my card

export type MyCard = CardProfile & { consent: boolean; skills: string[]; school: string | null; name: string }

export async function getMyCard(): Promise<Result<{ card: MyCard }>> {
  const m = await member('read')
  if (!m.ok) return m
  const me = await db.query.users.findFirst({ where: eq(users.id, m.userId), columns: { name: true, skills: true, school: true } })
  return {
    ok: true,
    card: {
      building: m.state.building,
      lookingFor: m.state.lookingFor,
      commitment: m.state.commitment,
      areas: m.state.areas,
      consent: m.state.consentAt !== null,
      skills: me?.skills ?? [],
      school: me?.school ?? null,
      name: me?.name ?? 'Member',
    },
  }
}

/** Saves the co-founder fields of the caller's own card. The member is always the session's. */
export async function saveMyCard(input: unknown): Promise<Result<{ card: CardProfile }> | { ok: false; error: string; code: 'invalid'; field: string }> {
  const m = await member('read')
  if (!m.ok) return m
  const checked = checkCardProfile((input && typeof input === 'object' ? input : {}) as Record<string, unknown>)
  if (!checked.ok) return { ok: false, error: checked.error, code: 'invalid', field: checked.field }
  if (await tooMany(`communityAction:${m.userId}`, 'communityManage')) return fail('Too many attempts. Wait a moment and try again.', 'rate-limited')
  await db
    .update(communityMemberState)
    .set({ building: checked.profile.building, lookingFor: checked.profile.lookingFor, commitment: checked.profile.commitment, areas: checked.profile.areas })
    .where(eq(communityMemberState.userId, m.userId))
  return { ok: true, card: checked.profile }
}

// ------------------------------------------------------------------------------------------------ directory

export type CardConnection = { id: string; status: IntroStatus; direction: 'sent' | 'received'; closed: boolean }

export type MemberCard = {
  id: string
  name: string
  school: string | null
  graduationYear: number | null
  role: string
  /** What they are building: the card's own text, or the first line of their bio when they have not written one. */
  building: string
  lookingFor: string
  commitment: Commitment | null
  areas: string[]
  skills: string[]
  openTo: string[]
  newHere: boolean
  /** Tags this member shares with the viewer. */
  shared: string[]
  connection: CardConnection | null
}

export const ELIGIBLE = (viewerId: string, now: Date): SQL[] => [
  eq(users.isActive, true),
  ne(users.profileVisibility, 'private'),
  ne(users.id, viewerId),
  sql`${communityMemberState.consentAt} is not null`,
  sql`(${communityMemberState.suspendedUntil} is null or ${communityMemberState.suspendedUntil} <= ${now.toISOString()}::timestamptz)`,
  notBlocked(viewerId, users.id),
]

/** Number of the viewer's tags (skills and areas) that this row's skills or areas also contain. Zero when the viewer has none. */
function scoreSql(viewerTags: string[]): SQL<number> {
  const json = JSON.stringify(viewerTags)
  return sql<number>`(select count(*)::int from jsonb_array_elements_text(${json}::jsonb) v where lower(v) = any (select lower(x) from unnest(${users.skills} || ${communityMemberState.areas}) x))`
}

function filterConditions(f: DirectoryFilters): SQL[] {
  const out: SQL[] = []
  if (f.skill) out.push(sql`exists (select 1 from unnest(${users.skills} || ${communityMemberState.areas}) x where lower(x) = ${f.skill})`)
  if (f.school) out.push(sql`${users.school} ilike ${`%${escapeLike(f.school)}%`}`)
  if (f.commitment) out.push(eq(communityMemberState.commitment, f.commitment))
  if (f.lookingFor) out.push(sql`${communityMemberState.lookingFor} ilike ${`%${escapeLike(f.lookingFor)}%`}`)
  return out
}

type ViewerTags = { skills: string[]; areas: string[]; tags: string[] }

async function viewerTags(userId: string, areas: string[]): Promise<ViewerTags> {
  const me = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { skills: true } })
  const skills = (me?.skills ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean)
  const tags = [...new Set([...skills, ...areas.map((a) => a.toLowerCase())])]
  return { skills, areas, tags }
}

type Row = {
  id: string
  name: string | null
  school: string | null
  graduationYear: number | null
  role: string
  bio: string | null
  skills: string[]
  goals: string[]
  building: string
  lookingFor: string
  commitment: Commitment | null
  areas: string[]
  joinedAt: Date
  score: number
}

async function selectCards(viewerId: string, mine: ViewerTags, where: SQL[], order: 'relevance' | 'newest', limit: number, cursor: ReturnType<typeof decodeDirectoryCursor>, now: Date): Promise<Row[]> {
  const score = scoreSql(mine.tags)
  const keyset = cursor
    ? order === 'relevance'
      ? sql`(${score}, ${communityMemberState.joinedAt}, ${users.id}) < (${cursor.score}::int, ${cursor.at.toISOString()}::timestamptz, ${cursor.id})`
      : sql`(${communityMemberState.joinedAt}, ${users.id}) < (${cursor.at.toISOString()}::timestamptz, ${cursor.id})`
    : undefined
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      school: users.school,
      graduationYear: users.graduationYear,
      // A self-declared mentor is shown as a plain member until the team has approved them (PM-17).
      role: sql<string>`case when ${users.platformRole} = 'mentor' and ${users.mentorReviewStatus} is distinct from 'approved' then 'other' else ${users.platformRole}::text end`,
      bio: users.bio,
      skills: users.skills,
      goals: users.goals,
      building: communityMemberState.building,
      lookingFor: communityMemberState.lookingFor,
      commitment: communityMemberState.commitment,
      areas: communityMemberState.areas,
      joinedAt: communityMemberState.joinedAt,
      score,
    })
    .from(communityMemberState)
    .innerJoin(users, eq(users.id, communityMemberState.userId))
    .where(and(...ELIGIBLE(viewerId, now), ...where, keyset))
    .orderBy(...(order === 'relevance' ? [desc(score), desc(communityMemberState.joinedAt), desc(users.id)] : [desc(communityMemberState.joinedAt), desc(users.id)]))
    .limit(limit)
  return rows as Row[]
}

async function connectionsWith(viewerId: string, ids: string[]): Promise<Map<string, CardConnection>> {
  const map = new Map<string, CardConnection>()
  if (ids.length === 0) return map
  const rows = await db
    .select({ id: communityConnections.id, requesterId: communityConnections.requesterId, recipientId: communityConnections.recipientId, status: communityConnections.status, closedAt: communityConnections.closedAt })
    .from(communityConnections)
    .where(or(and(eq(communityConnections.requesterId, viewerId), inArray(communityConnections.recipientId, ids)), and(eq(communityConnections.recipientId, viewerId), inArray(communityConnections.requesterId, ids))))
  for (const r of rows) {
    const sent = r.requesterId === viewerId
    map.set(sent ? r.recipientId : r.requesterId, { id: r.id, status: r.status, direction: sent ? 'sent' : 'received', closed: r.closedAt !== null })
  }
  return map
}

async function toCards(viewerId: string, mine: ViewerTags, rows: Row[], now: Date): Promise<MemberCard[]> {
  const conns = await connectionsWith(viewerId, rows.map((r) => r.id))
  return rows.map((r) => ({
    id: r.id,
    name: r.name ?? 'Member',
    school: r.school,
    graduationYear: r.graduationYear,
    role: r.role,
    building: r.building || oneLine(r.bio),
    lookingFor: r.lookingFor,
    commitment: r.commitment,
    areas: r.areas.slice(0, CARD_LIMITS.areasMax),
    skills: r.skills.slice(0, 6),
    openTo: r.goals.slice(0, 4),
    newHere: showsNewBadge(r.joinedAt, now),
    shared: sharedTags({ skills: mine.skills, areas: mine.areas }, { skills: r.skills, areas: r.areas }).slice(0, 6),
    connection: conns.get(r.id) ?? null,
  }))
}

export type DirectoryPage = { members: MemberCard[]; nextCursor: string | null; recommended: MemberCard[]; hasProfile: boolean; filters: DirectoryFilters }

const isFiltered = (f: DirectoryFilters) => Boolean(f.skill || f.school || f.commitment || f.lookingFor)

/**
 * Members who chose to be listed, filtered, and ordered by relevance (shared skills and focus areas with the viewer)
 * and then newest. On the first unfiltered page a short "recommended" strip is added when the viewer has a card or
 * skills to match against.
 */
export async function listMembers(filters: DirectoryFilters = NO_FILTERS, before: string | null = null, now = new Date()): Promise<Result<DirectoryPage>> {
  const m = await member('read', now)
  if (!m.ok) return m
  if (await tooMany(`communityDirectory:${m.userId}`, 'communityDirectory')) return fail('You are browsing quickly. Wait a moment and try again.', 'rate-limited')
  const cursor = decodeDirectoryCursor(before)
  if (before && !cursor) return fail('That page link is not valid. Go back to the first page.', 'invalid')

  const mine = await viewerTags(m.userId, m.state.areas)
  const hasProfile = hasCardProfile({ building: m.state.building, lookingFor: m.state.lookingFor, commitment: m.state.commitment, areas: m.state.areas }, mine.skills)
  const order = filters.sort === 'newest' || mine.tags.length === 0 ? 'newest' : 'relevance'
  const rows = await selectCards(m.userId, mine, filterConditions(filters), order, LIMITS.directoryPageSize + 1, cursor, now)
  const page = rows.slice(0, LIMITS.directoryPageSize)
  const last = page[page.length - 1]

  let recommended: MemberCard[] = []
  if (!before && !isFiltered(filters) && hasProfile && mine.tags.length > 0) {
    const score = scoreSql(mine.tags)
    const alreadyInTouch = sql`not exists (select 1 from ${communityConnections} c where ((c.requester_id = ${m.userId} and c.recipient_id = ${users.id}) or (c.recipient_id = ${m.userId} and c.requester_id = ${users.id})) and c.status in ('requested', 'accepted', 'declined'))`
    const picks = (await selectCards(m.userId, mine, [alreadyInTouch, sql`${score} > 0`], 'relevance', 4, null, now)) as Row[]
    recommended = await toCards(m.userId, mine, picks, now)
  }

  return {
    ok: true,
    members: await toCards(m.userId, mine, page, now),
    nextCursor: rows.length > LIMITS.directoryPageSize && last ? encodeDirectoryCursor(order === 'relevance' ? last.score : 0, last.joinedAt, last.id) : null,
    recommended,
    hasProfile,
    filters,
  }
}
