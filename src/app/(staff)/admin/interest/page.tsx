import { PageHeader } from '@/components/admin'
import type { Metadata } from 'next'
import { DownloadLink } from '@/components/staff/download-link'
import { EmptyState, Heading } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { requireAdminArea } from '@/server/auth/guards'
import { getContentClient } from '@/server/content/payload-client'
import { listProgramInterest } from '@/server/enquiries/notify'

export const metadata: Metadata = { title: 'Program interest — Admin' }
export const dynamic = 'force-dynamic'

const SHOWN_PER_PROGRAM = 25

export default async function ProgramInterestPage() {
  await requireAdminArea('interest')
  const groups = await listProgramInterest()
  const payload = await getContentClient()
  const programs = await payload.find({ collection: 'programs', limit: 200, depth: 0, overrideAccess: false })
  const bySlug = new Map(programs.docs.map((p) => [p.slug, p]))

  return (
    <div>
      <PageHeader title="Program interest" description={<>People who asked to be told when a closed or not-yet-open program opens. When a program opens, download its list and write to them. Each download is recorded in the audit trail.</>} />

      {groups.length === 0 ? (
        <div className="mt-8">
          <EmptyState heading="No one is waiting yet" body="When a visitor presses “Notify me” on a program that is closed or opening soon, they appear here, grouped by program." size="compact" />
        </div>
      ) : (
        <ul className="mt-8 flex flex-col gap-6">
          {groups.map((group) => {
            const program = bySlug.get(group.slug)
            const title = program?.title ?? group.slug
            return (
              <li key={group.slug} className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <Heading as="h2" size="heading">
                      {title}
                    </Heading>
                    <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                      {group.count} {group.count === 1 ? 'person' : 'people'} waiting · latest request {formatDate(group.latest)}
                      {program ? ` · applications ${program.applicationStatus.replaceAll('_', ' ')}` : ' · program not found in the CMS'}
                    </p>
                  </div>
                  <DownloadLink href={`/api/admin/interest/${encodeURIComponent(group.slug)}`}>Download list as CSV</DownloadLink>
                </div>
                <ul className="mt-4 divide-y divide-[var(--color-line)] text-[length:var(--text-small)]">
                  {group.people.slice(0, SHOWN_PER_PROGRAM).map((person) => (
                    <li key={`${person.email}-${person.at.toISOString()}`} className="flex flex-wrap justify-between gap-2 py-2 [overflow-wrap:anywhere]">
                      <span>
                        {person.name} · {person.email}
                      </span>
                      <span className="text-[var(--color-ink-muted)]">{formatDate(person.at)}</span>
                    </li>
                  ))}
                </ul>
                {group.count > SHOWN_PER_PROGRAM && <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Showing the latest {SHOWN_PER_PROGRAM}. The download has everyone.</p>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
