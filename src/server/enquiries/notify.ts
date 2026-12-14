import { and, desc, eq, ilike, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db/client'
import { auditLogs, enquiries } from '@/db/schema'
import { requireStaffOrThrow } from '@/server/auth/guards'

/**
 * "Notify me when it opens": interest in a program that is closed or not yet open.
 *
 * It is stored as an enquiry on the `program` topic whose message ends with a marker naming the program, so no table is
 * needed. Staff read the list per program, and write to those people when the program opens. The same person asking twice
 * is recorded once.
 */

const MARKER_PREFIX = '[notify-me:'
const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/

export const notifyRequestSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short.').max(100, 'Name is too long.'),
  email: z.string().trim().toLowerCase().email('That doesn’t look like an email address.').max(254),
})

export function isValidProgramSlug(value: unknown): value is string {
  return typeof value === 'string' && SLUG.test(value)
}

export function notifyMarker(slug: string): string {
  return `${MARKER_PREFIX}${slug}]`
}

export function notifyMessage(title: string, slug: string): string {
  return `Please email me when ${title} opens for applications. ${notifyMarker(slug)}`
}

/** The program slug a notify-me message names, or null for any other message. */
export function parseNotifySlug(message: string): string | null {
  const match = /\[notify-me:([a-z0-9][a-z0-9-]{0,99})\]\s*$/.exec(message)
  return match?.[1] ?? null
}

/** Records one person's interest. Returns `already` when they had asked before, so a double click or a second visit sends nothing new. */
export async function recordProgramInterest(input: { slug: string; title: string; name: string; email: string; userId?: string | null }): Promise<'recorded' | 'already'> {
  const existing = await db
    .select({ id: enquiries.id })
    .from(enquiries)
    .where(and(eq(enquiries.topic, 'program'), eq(enquiries.email, input.email), ilike(enquiries.message, `%${notifyMarker(input.slug)}`)))
    .limit(1)
  if (existing.length > 0) return 'already'
  await db.insert(enquiries).values({ name: input.name, email: input.email, topic: 'program', message: notifyMessage(input.title, input.slug), userId: input.userId ?? null })
  return 'recorded'
}

/** True when this account (by e-mail) has already asked to be told about this program. */
export async function hasProgramInterest(email: string, slug: string): Promise<boolean> {
  const rows = await db
    .select({ id: enquiries.id })
    .from(enquiries)
    .where(and(eq(enquiries.topic, 'program'), eq(enquiries.email, email.toLowerCase()), ilike(enquiries.message, `%${notifyMarker(slug)}`)))
    .limit(1)
  return rows.length > 0
}

export type InterestGroup = { slug: string; count: number; latest: Date; people: { name: string; email: string; at: Date }[] }

/** Everyone waiting to hear about each program, newest requests first. For program managers, content admins and super admins. */
export async function listProgramInterest(): Promise<InterestGroup[]> {
  await requireStaffOrThrow('interest')
  const rows = await db
    .select({ name: enquiries.name, email: enquiries.email, message: enquiries.message, createdAt: enquiries.createdAt })
    .from(enquiries)
    .where(and(eq(enquiries.topic, 'program'), sql`${enquiries.message} like '%[notify-me:%'`))
    .orderBy(desc(enquiries.createdAt))
    .limit(5000)
  const groups = new Map<string, InterestGroup>()
  for (const row of rows) {
    const slug = parseNotifySlug(row.message)
    if (!slug) continue
    const group = groups.get(slug) ?? { slug, count: 0, latest: row.createdAt, people: [] }
    group.count += 1
    group.people.push({ name: row.name, email: row.email, at: row.createdAt })
    groups.set(slug, group)
  }
  return [...groups.values()].sort((a, b) => b.latest.getTime() - a.latest.getTime())
}

/** One program's list as rows for a spreadsheet; the export is audited because it carries e-mail addresses. */
export async function exportProgramInterest(slug: string) {
  const staff = await requireStaffOrThrow('interest')
  const group = (await listProgramInterest()).find((g) => g.slug === slug)
  const people = group?.people ?? []
  await db.insert(auditLogs).values({ actorUserId: staff.id, action: 'program_interest_exported', entityType: 'program', entityId: slug, before: null, after: { rows: people.length } })
  return people
}
