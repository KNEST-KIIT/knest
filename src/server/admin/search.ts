import { desc, eq, ilike, or } from 'drizzle-orm'
import { db } from '@/db/client'
import { applications, enquiries, users } from '@/db/schema'
import { likePattern } from '@/lib/pagination'
import { canAccessArea, type StaffRole } from '@/server/auth/roles'

export const SEARCH_MIN_LENGTH = 2
const PER_GROUP = 5

export type SearchHit = { id: string; title: string; subtitle: string; href: string }
export type SearchResults = { people?: SearchHit[]; applications?: SearchHit[]; enquiries?: SearchHit[] }

/**
 * One box for finding a person, an application or an enquiry. Each group appears only for a role that may open
 * its screen, shows at most five hits, and carries just enough to recognise the record (a name and an address),
 * never profile text or answers.
 */
export async function searchStaff(role: StaffRole, query: string): Promise<SearchResults> {
  const q = query.trim().slice(0, 100)
  if (q.length < SEARCH_MIN_LENGTH) return {}
  const pattern = likePattern(q)
  const out: SearchResults = {}
  const jobs: Promise<void>[] = []

  if (canAccessArea(role, 'users')) {
    jobs.push(
      db
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(or(ilike(users.email, pattern), ilike(users.name, pattern)))
        .orderBy(desc(users.createdAt))
        .limit(PER_GROUP)
        .then((rows) => void (out.people = rows.map((r) => ({ id: r.id, title: r.name?.trim() || r.email, subtitle: r.email, href: `/admin/members/${r.id}` })))),
    )
  }

  if (canAccessArea(role, 'applications')) {
    jobs.push(
      db
        .select({ id: applications.id, status: applications.status, name: users.name, email: users.email })
        .from(applications)
        .innerJoin(users, eq(users.id, applications.userId))
        .where(or(ilike(users.email, pattern), ilike(users.name, pattern)))
        .orderBy(desc(applications.updatedAt))
        .limit(PER_GROUP)
        .then((rows) => void (out.applications = rows.map((r) => ({ id: r.id, title: r.name?.trim() || r.email, subtitle: `Application, ${r.status.replace(/_/g, ' ')}`, href: `/admin/applications/${r.id}` })))),
    )
  }

  if (canAccessArea(role, 'enquiries')) {
    jobs.push(
      db
        .select({ id: enquiries.id, name: enquiries.name, email: enquiries.email, status: enquiries.status })
        .from(enquiries)
        .where(or(ilike(enquiries.email, pattern), ilike(enquiries.name, pattern)))
        .orderBy(desc(enquiries.createdAt))
        .limit(PER_GROUP)
        .then((rows) => void (out.enquiries = rows.map((r) => ({ id: r.id, title: r.name, subtitle: `Enquiry from ${r.email}, ${r.status}`, href: `/admin/enquiries?status=${r.status}` })))),
    )
  }

  await Promise.all(jobs)
  return out
}
