import type { MetadataRoute } from 'next'
import { absoluteUrl } from '@/lib/site-url'
import { toVideoEmbed } from '@/lib/video-embed'
import { listArticles } from '@/server/content/articles'
import { listEvents } from '@/server/content/events'
import { listMentors } from '@/server/content/mentors'
import { listPrograms } from '@/server/content/programs'
import { listResources } from '@/server/content/resources'
import { listStartups } from '@/server/content/startups'
import { listPublicHackathons } from '@/server/hackathons/actions'
import { db } from '@/db/client'
import { publicProfiles, users, ventures } from '@/db/schema'
import { and, eq } from 'drizzle-orm'

/** Generated when requested, so a newly published page appears without a rebuild. */
export const dynamic = 'force-dynamic'

/** Public pages, including the owner-confirmed policy documents. Indexing remains controlled site-wide. */
const STATIC_PATHS = ['/', '/about', '/admissions', '/programs', '/events', '/hackathons', '/mentors', '/startups', '/ventures', '/resources', '/blog', '/ecosystem', '/invest', '/get-involved', '/contact', '/privacy', '/terms', '/terms/facilities', '/disclaimer']

async function safely<T>(label: string, load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load()
  } catch (error) {
    // The static pages are still listed; a content outage must not turn the sitemap into an error.
    console.error(`sitemap: could not list ${label}:`, error)
    return []
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [programs, events, mentors, startups, resources, articles, hackathons, studentVentures, studentProfiles] = await Promise.all([
    safely('programs', () => listPrograms()),
    safely('events', () => listEvents()),
    safely('mentors', () => listMentors()),
    safely('startups', () => listStartups()),
    safely('resources', () => listResources()),
    safely('articles', () => listArticles(500)),
    // Drafts and archived hackathons are already excluded by the loader.
    safely('hackathons', () => listPublicHackathons()),
    safely('student ventures', () => db.select({ slug: ventures.slug, updatedAt: ventures.updatedAt }).from(ventures).innerJoin(users, eq(users.id, ventures.ownerId)).where(and(eq(ventures.status, 'published'), eq(users.isActive, true))).limit(2000)),
    safely('student profiles', () => db.select({ handle: publicProfiles.handle, updatedAt: publicProfiles.updatedAt }).from(publicProfiles).innerJoin(users, eq(users.id, publicProfiles.userId)).where(and(eq(publicProfiles.isPublished, true), eq(users.isActive, true))).limit(2000)),
  ])

  const dated = (path: string, updatedAt?: string | null) => ({
    url: absoluteUrl(path),
    ...(updatedAt ? { lastModified: new Date(updatedAt) } : {}),
  })

  return [
    ...STATIC_PATHS.map((path) => ({ url: absoluteUrl(path) })),
    ...programs.map((p) => dated(`/programs/${p.slug}`, p.updatedAt)),
    ...events.map((e) => dated(`/events/${e.slug}`, e.updatedAt)),
    ...mentors.map((m) => dated(`/mentors/${m.slug}`, m.updatedAt)),
    ...startups.map((s) => dated(`/startups/${s.slug}`, s.updatedAt)),
    ...resources
      .filter((r) => Boolean(r.body || r.file || (r.format === 'video' && toVideoEmbed(r.externalUrl))))
      .map((r) => dated(`/resources/${r.slug}`, r.updatedAt)),
    ...hackathons.flatMap((h) => [
      dated(`/hackathons/${h.slug}`, h.updatedAt.toISOString()),
      ...(h.galleryPublic ? [dated(`/hackathons/${h.slug}/gallery`, h.updatedAt.toISOString())] : []),
    ]),
    ...articles.map((a) => dated(`/blog/${a.slug}`, a.updatedAt)),
    ...studentVentures.map((v) => dated(`/v/${v.slug}`, v.updatedAt.toISOString())),
    ...studentProfiles.map((p) => dated(`/u/${p.handle}`, p.updatedAt.toISOString())),
  ]
}
