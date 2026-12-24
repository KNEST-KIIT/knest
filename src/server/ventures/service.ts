import { and, asc, count, desc, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db/client'
import { auditLogs, publicProfiles, users, ventures } from '@/db/schema'
import { isHttpUrl } from '@/lib/safe-http-url'
import { requireAdminArea, requireStaffOrThrow, requireUserOrThrow } from '@/server/auth/guards'

export type VentureResult<T = object> = ({ ok: true } & T) | { ok: false; error: string }

export const MAX_VENTURES_PER_PERSON = 5
export const STAGES = ['idea', 'building', 'launched'] as const
export const TEMPLATES = ['info', 'releasing_soon', 'contact'] as const
export const STAGE_LABELS: Record<(typeof STAGES)[number], string> = { idea: 'Idea', building: 'Building', launched: 'Launched' }
export const TEMPLATE_LABELS: Record<(typeof TEMPLATES)[number], { name: string; summary: string }> = {
  info: { name: 'About', summary: 'A simple page about what you are making and why.' },
  releasing_soon: { name: 'Releasing soon', summary: 'A teaser with your launch date, for something not ready yet.' },
  contact: { name: 'Contact us', summary: 'A page with a public email address, for people to reach you.' },
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const HANDLE = /^[a-z0-9][a-z0-9_-]{2,29}$/

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)

function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string })?.code ?? (error as { cause?: { code?: string } })?.cause?.code
  return code === '23505'
}

const urlField = z
  .string()
  .trim()
  .max(300)
  .nullish()
  .refine((v) => !v || isHttpUrl(v), 'Enter a web address that starts with https:// or http://')

function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  if (!y || !m || !d) return false
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

const ventureSchema = z.object({
  name: z.string().trim().min(2, 'Give it a name of at least 2 characters.').max(80, 'Keep the name under 80 characters.'),
  slug: z.string().trim().toLowerCase().optional(),
  tagline: z.string().trim().max(140, 'Keep the tagline under 140 characters.').default(''),
  story: z.string().transform((v) => v.replace(/\r\n/g, '\n').trim()).pipe(z.string().max(4000, 'Keep the description under 4,000 characters.')).default(''),
  stage: z.enum(STAGES, { error: 'Choose a stage.' }).default('idea'),
  template: z.enum(TEMPLATES, { error: 'Choose a page style.' }).default('info'),
  websiteUrl: urlField,
  contactEmail: z.string().trim().toLowerCase().max(254).nullish().refine((v) => !v || z.string().email().safeParse(v).success, 'Enter a valid email address.'),
  launchOn: z
    .string()
    .nullish()
    .refine((v) => !v || isValidCalendarDate(v), 'Enter the launch date as a real date.'),
})

export type VentureRow = typeof ventures.$inferSelect

// ---- A student's own ventures --------------------------------------------------------------------------------

export async function listMyVentures(): Promise<VentureRow[]> {
  const user = await requireUserOrThrow()
  return db.select().from(ventures).where(eq(ventures.ownerId, user.id)).orderBy(desc(ventures.updatedAt))
}

export async function getMyVenture(id: string): Promise<VentureRow | null> {
  const user = await requireUserOrThrow()
  return (await db.query.ventures.findFirst({ where: and(eq(ventures.id, id), eq(ventures.ownerId, user.id)) })) ?? null
}

export async function createVenture(input: unknown): Promise<VentureResult<{ id: string; slug: string }>> {
  const user = await requireUserOrThrow()
  const parsed = ventureSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the details.' }
  const data = parsed.data
  const slug = (data.slug || slugify(data.name)).slice(0, 50)
  if (slug.length < 3 || !SLUG.test(slug)) return { ok: false, error: 'The page address needs at least 3 letters or numbers, with single hyphens between words.' }

  try {
    return await db.transaction(async (tx): Promise<VentureResult<{ id: string; slug: string }>> => {
      // Lock the owner's row so two quick requests cannot both slip under the limit.
      await tx.execute(sql`select id from app.users where id = ${user.id} for update`)
      const [owned] = await tx.select({ value: count() }).from(ventures).where(eq(ventures.ownerId, user.id))
      if ((owned?.value ?? 0) >= MAX_VENTURES_PER_PERSON) return { ok: false, error: `You can have up to ${MAX_VENTURES_PER_PERSON} ventures. Delete one you no longer need first.` }
      const [row] = await tx
        .insert(ventures)
        .values({ ownerId: user.id, slug, name: data.name, tagline: data.tagline, story: data.story, stage: data.stage, template: data.template, websiteUrl: data.websiteUrl?.trim() || null, contactEmail: data.contactEmail || null, launchOn: data.launchOn || null })
        .returning({ id: ventures.id, slug: ventures.slug })
      return { ok: true, id: row!.id, slug: row!.slug }
    })
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'Someone already uses that page address. Choose another.' }
    throw error
  }
}

export async function updateVenture(id: string, input: unknown): Promise<VentureResult> {
  const user = await requireUserOrThrow()
  const parsed = ventureSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the details.' }
  const data = parsed.data
  try {
    return await db.transaction(async (tx): Promise<VentureResult> => {
      const row = await tx.query.ventures.findFirst({ where: and(eq(ventures.id, id), eq(ventures.ownerId, user.id)) })
      if (!row) return { ok: false, error: 'We couldn’t find that venture.' }
      let slug = row.slug
      // The address is fixed once the page has been public, so a link that was shared keeps working.
      if (data.slug && data.slug !== row.slug) {
        if (row.publishedAt) return { ok: false, error: 'The page address can’t change after the page has been published.' }
        if (!SLUG.test(data.slug) || data.slug.length < 3 || data.slug.length > 50) return { ok: false, error: 'The page address needs at least 3 letters or numbers, with single hyphens between words.' }
        slug = data.slug
      }
      await tx
        .update(ventures)
        .set({ slug, name: data.name, tagline: data.tagline, story: data.story, stage: data.stage, template: data.template, websiteUrl: data.websiteUrl?.trim() || null, contactEmail: data.contactEmail || null, launchOn: data.launchOn || null, updatedAt: new Date() })
        .where(eq(ventures.id, id))
      return { ok: true }
    })
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'Someone already uses that page address. Choose another.' }
    throw error
  }
}

/** Publishes or unpublishes the owner's own page. A page staff have taken down stays down until staff reinstate it. */
export async function setVenturePublished(id: string, published: boolean): Promise<VentureResult> {
  const user = await requireUserOrThrow()
  return db.transaction(async (tx): Promise<VentureResult> => {
    const row = await tx.query.ventures.findFirst({ where: and(eq(ventures.id, id), eq(ventures.ownerId, user.id)) })
    if (!row) return { ok: false, error: 'We couldn’t find that venture.' }
    if (row.status === 'unpublished') return { ok: false, error: 'The team has taken this page down. Contact them if you think that was a mistake.' }
    if (published) {
      if (!row.tagline && !row.story) return { ok: false, error: 'Add a tagline or a description before you publish, so the page says something.' }
      if (row.template === 'contact' && !row.contactEmail) return { ok: false, error: 'The Contact us style needs an email address to show. Add one, or choose another style.' }
      if (row.template === 'releasing_soon' && !row.launchOn) return { ok: false, error: 'The Releasing soon style needs a launch date.' }
    }
    if ((row.status === 'published') === published) return { ok: true }
    await tx.update(ventures).set({ status: published ? 'published' : 'draft', publishedAt: published ? (row.publishedAt ?? new Date()) : row.publishedAt, updatedAt: new Date() }).where(eq(ventures.id, id))
    await tx.insert(auditLogs).values({ actorUserId: user.id, action: published ? 'venture_published' : 'venture_unpublished_by_owner', entityType: 'venture', entityId: id, before: { status: row.status }, after: { status: published ? 'published' : 'draft', slug: row.slug } })
    return { ok: true }
  })
}

export async function deleteVenture(id: string): Promise<VentureResult> {
  const user = await requireUserOrThrow()
  const removed = await db.delete(ventures).where(and(eq(ventures.id, id), eq(ventures.ownerId, user.id))).returning({ slug: ventures.slug, status: ventures.status })
  if (removed.length === 0) return { ok: false, error: 'We couldn’t find that venture.' }
  await db.insert(auditLogs).values({ actorUserId: user.id, action: 'venture_deleted', entityType: 'venture', entityId: id, before: { slug: removed[0]!.slug, status: removed[0]!.status }, after: null })
  return { ok: true }
}

// ---- The public side -----------------------------------------------------------------------------------------

export type PublicVenture = VentureRow & { ownerName: string | null; ownerHandle: string | null }

/** A published venture by its address, with who made it and, if they have a published profile, where to find it. */
export async function getPublishedVenture(slug: string): Promise<PublicVenture | null> {
  const clean = slug.trim().toLowerCase()
  if (!SLUG.test(clean)) return null
  const [row] = await db
    .select({
      venture: ventures,
      ownerName: users.name,
      ownerActive: users.isActive,
      ownerHandle: sql<string | null>`(select p.handle from app.public_profiles p where p.user_id = ${ventures.ownerId} and p.is_published)`,
    })
    .from(ventures)
    .innerJoin(users, eq(users.id, ventures.ownerId))
    .where(and(eq(sql`lower(${ventures.slug})`, clean), eq(ventures.status, 'published')))
    .limit(1)
  if (!row || !row.ownerActive) return null
  return { ...row.venture, ownerName: row.ownerName, ownerHandle: row.ownerHandle }
}

export async function listPublishedVentures(limit = 60): Promise<{ slug: string; name: string; tagline: string; stage: (typeof STAGES)[number]; template: (typeof TEMPLATES)[number]; ownerName: string | null; publishedAt: Date | null }[]> {
  return db
    .select({ slug: ventures.slug, name: ventures.name, tagline: ventures.tagline, stage: ventures.stage, template: ventures.template, ownerName: users.name, publishedAt: ventures.publishedAt })
    .from(ventures)
    .innerJoin(users, eq(users.id, ventures.ownerId))
    .where(and(eq(ventures.status, 'published'), eq(users.isActive, true)))
    .orderBy(desc(ventures.publishedAt))
    .limit(limit)
}

// ---- Public profile ------------------------------------------------------------------------------------------

export async function getMyPublicProfile() {
  const user = await requireUserOrThrow()
  const [profile, account] = await Promise.all([
    db.query.publicProfiles.findFirst({ where: eq(publicProfiles.userId, user.id) }),
    db.query.users.findFirst({ where: eq(users.id, user.id), columns: { name: true, school: true, skills: true, linkedinUrl: true, websiteUrl: true } }),
  ])
  return { profile: profile ?? null, account: account ?? null }
}

const profileSchema = z.object({
  handle: z.string().trim().toLowerCase(),
  headline: z.string().trim().max(120, 'Keep the headline under 120 characters.').default(''),
  about: z.string().transform((v) => v.replace(/\r\n/g, '\n').trim()).pipe(z.string().max(2000, 'Keep the about text under 2,000 characters.')).default(''),
  githubUrl: urlField,
  isPublished: z.boolean().default(false),
})

export async function savePublicProfile(input: unknown): Promise<VentureResult<{ handle: string }>> {
  const user = await requireUserOrThrow()
  const parsed = profileSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the details.' }
  const data = parsed.data
  if (!HANDLE.test(data.handle)) return { ok: false, error: 'Your handle needs 3 to 30 letters, numbers, hyphens or underscores, starting with a letter or number.' }
  const account = await db.query.users.findFirst({ where: eq(users.id, user.id), columns: { name: true } })
  if (data.isPublished && !account?.name?.trim()) return { ok: false, error: 'Add your name to your account before you publish a public profile.' }
  const values = { handle: data.handle, headline: data.headline, about: data.about, githubUrl: data.githubUrl?.trim() || null, isPublished: data.isPublished, updatedAt: new Date() }
  try {
    await db.insert(publicProfiles).values({ userId: user.id, ...values }).onConflictDoUpdate({ target: publicProfiles.userId, set: values })
    return { ok: true, handle: data.handle }
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'Someone already uses that handle. Choose another.' }
    throw error
  }
}

/** A published profile by handle, with the person's published ventures. Nothing private is read: no email, no photo, no applications. */
export async function getPublicProfile(handle: string) {
  const clean = handle.trim().toLowerCase()
  if (!HANDLE.test(clean)) return null
  const [row] = await db
    .select({ profile: publicProfiles, name: users.name, school: users.school, graduationYear: users.graduationYear, skills: users.skills, linkedinUrl: users.linkedinUrl, websiteUrl: users.websiteUrl, active: users.isActive })
    .from(publicProfiles)
    .innerJoin(users, eq(users.id, publicProfiles.userId))
    .where(and(eq(sql`lower(${publicProfiles.handle})`, clean), eq(publicProfiles.isPublished, true)))
    .limit(1)
  if (!row || !row.active || !row.name?.trim()) return null
  const owned = await db
    .select({ slug: ventures.slug, name: ventures.name, tagline: ventures.tagline, stage: ventures.stage })
    .from(ventures)
    .where(and(eq(ventures.ownerId, row.profile.userId), eq(ventures.status, 'published')))
    .orderBy(desc(ventures.publishedAt))
  return {
    handle: row.profile.handle,
    name: row.name.trim(),
    school: row.school,
    graduationYear: row.graduationYear,
    skills: row.skills,
    headline: row.profile.headline,
    about: row.profile.about,
    githubUrl: row.profile.githubUrl,
    linkedinUrl: row.linkedinUrl,
    websiteUrl: row.websiteUrl,
    ventures: owned,
  }
}

// ---- Staff ---------------------------------------------------------------------------------------------------

export const STAFF_VENTURES_PAGE = 25

/** Every venture, for the staff who look after public content. Takedown is here. */
export async function listVenturesForStaff(page = 1) {
  await requireAdminArea('content')
  const p = Math.max(1, page)
  const [total] = await db.select({ value: count() }).from(ventures)
  const rows = await db
    .select({ id: ventures.id, slug: ventures.slug, name: ventures.name, tagline: ventures.tagline, status: ventures.status, template: ventures.template, publishedAt: ventures.publishedAt, moderationReason: ventures.moderationReason, ownerName: users.name, ownerEmail: users.email })
    .from(ventures)
    .innerJoin(users, eq(users.id, ventures.ownerId))
    .orderBy(asc(sql`${ventures.status} = 'published'`), desc(ventures.updatedAt))
    .limit(STAFF_VENTURES_PAGE)
    .offset((p - 1) * STAFF_VENTURES_PAGE)
  return { rows, total: total?.value ?? 0, page: p }
}

/** Takes a page down (with a reason that is kept) or puts it back to draft so its owner can publish it again. */
export async function moderateVenture(id: string, takeDown: boolean, reason: unknown): Promise<VentureResult> {
  const actor = await requireStaffOrThrow('content')
  const note = typeof reason === 'string' ? reason.trim().slice(0, 500) : ''
  if (takeDown && note.length < 3) return { ok: false, error: 'Give a reason. It is kept in the audit trail and shown to the owner.' }
  return db.transaction(async (tx): Promise<VentureResult> => {
    const row = await tx.query.ventures.findFirst({ where: eq(ventures.id, id) })
    if (!row) return { ok: false, error: 'We couldn’t find that venture.' }
    if (takeDown && row.status === 'unpublished') return { ok: true }
    if (!takeDown && row.status !== 'unpublished') return { ok: true }
    await tx
      .update(ventures)
      .set(takeDown ? { status: 'unpublished', moderationReason: note, moderatedBy: actor.id, moderatedAt: new Date() } : { status: 'draft', moderationReason: null, moderatedBy: actor.id, moderatedAt: new Date() })
      .where(eq(ventures.id, id))
    await tx.insert(auditLogs).values({ actorUserId: actor.id, action: takeDown ? 'venture_taken_down' : 'venture_reinstated', entityType: 'venture', entityId: id, before: { status: row.status }, after: { slug: row.slug, reason: note || null } })
    return { ok: true }
  })
}
