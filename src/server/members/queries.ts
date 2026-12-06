import { and, count, desc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, journeyStage, platformRole, users } from '@/db/schema'
import { likePattern } from '@/lib/pagination'
import { requireAdminArea, requireStaffOrThrow } from '@/server/auth/guards'

export const MEMBERS_PAGE_SIZE = 25
/** The sign-in window (src/server/auth/config.ts). A session's expiry minus this is when it was last extended. */
const SESSION_DAYS = 30

export type MemberFilters = {
  q?: string
  staffOnly?: boolean
  inactiveOnly?: boolean
  role?: (typeof platformRole.enumValues)[number]
  stage?: (typeof journeyStage.enumValues)[number]
  school?: string
  verified?: 'yes' | 'no'
}

/** Reads the filter parameters of the members screen, dropping anything that is not a value the database knows. */
export function parseMemberFilters(params: Record<string, string | undefined>): MemberFilters {
  const role = platformRole.enumValues.find((v) => v === params.role)
  const stage = journeyStage.enumValues.find((v) => v === params.stage)
  return {
    q: params.q?.trim() || undefined,
    staffOnly: params.staff === '1',
    inactiveOnly: params.inactive === '1',
    role,
    stage,
    school: params.school?.trim() ? params.school.trim().slice(0, 120) : undefined,
    verified: params.verified === 'yes' || params.verified === 'no' ? params.verified : undefined,
  }
}

function whereFor(filters: MemberFilters): SQL | undefined {
  const conditions: SQL[] = []
  if (filters.q) {
    const pattern = likePattern(filters.q)
    const match = or(ilike(users.email, pattern), ilike(users.name, pattern))
    if (match) conditions.push(match)
  }
  if (filters.staffOnly) conditions.push(isNotNull(users.staffRole))
  if (filters.inactiveOnly) conditions.push(eq(users.isActive, false))
  if (filters.role) conditions.push(eq(users.platformRole, filters.role))
  if (filters.stage) conditions.push(eq(users.journeyStage, filters.stage))
  if (filters.school) conditions.push(eq(users.school, filters.school))
  if (filters.verified === 'yes') conditions.push(isNotNull(users.emailVerified))
  if (filters.verified === 'no') conditions.push(isNull(users.emailVerified))
  return conditions.length ? and(...conditions) : undefined
}

const lastActive = sql<Date | null>`(select max(s.expires) - interval '${sql.raw(String(SESSION_DAYS))} days' from app.sessions s where s.user_id = ${users.id})`.mapWith((value) => (value ? new Date(value as string) : null))

const memberColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  platformRole: users.platformRole,
  staffRole: users.staffRole,
  journeyStage: users.journeyStage,
  school: users.school,
  isActive: users.isActive,
  emailVerified: users.emailVerified,
  createdAt: users.createdAt,
  lastActiveAt: lastActive,
}

/**
 * Accounts for the members screen (super admin only): enough to find a person, see where they are in the
 * programme, and act on their account. None of the profile text.
 */
export async function listMembers(filters: MemberFilters & { page?: number }) {
  await requireAdminArea('users')
  const where = whereFor(filters)
  const page = Math.max(1, filters.page ?? 1)

  const [total] = await db.select({ value: count() }).from(users).where(where)
  const rows = await db
    .select(memberColumns)
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt), desc(users.id))
    .limit(MEMBERS_PAGE_SIZE)
    .offset((page - 1) * MEMBERS_PAGE_SIZE)

  return { rows, total: total?.value ?? 0, page }
}

/** The distinct schools on record, for the school filter. */
export async function listMemberSchools(): Promise<string[]> {
  await requireAdminArea('users')
  const rows = await db.selectDistinct({ value: users.school }).from(users).where(isNotNull(users.school)).orderBy(users.school)
  return rows.map((r) => r.value).filter((v): v is string => Boolean(v))
}

export const MEMBERS_EXPORT_LIMIT = 5000

/** Every member matching the filters (up to a ceiling), for the spreadsheet export. Writes an audit row: the file carries personal data. */
export async function exportMembers(filters: MemberFilters) {
  const actor = await requireStaffOrThrow('users')
  const rows = await db.select(memberColumns).from(users).where(whereFor(filters)).orderBy(desc(users.createdAt), desc(users.id)).limit(MEMBERS_EXPORT_LIMIT)
  await db.insert(auditLogs).values({
    actorUserId: actor.id,
    action: 'members_exported',
    entityType: 'user',
    entityId: actor.id,
    before: null,
    after: { rows: rows.length, filters: JSON.parse(JSON.stringify(filters)) },
  })
  return rows
}
