import type { Metadata } from 'next'
import { PageHeader } from '@/components/admin'
import { ButtonLink, Card, EmptyState, Heading } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { requireUser } from '@/server/auth/guards'
import { listApplicationsForUser } from '@/server/applications/actions'
import { ApplicationStatusBadge } from './status-badge'

export const metadata: Metadata = { title: 'Your applications' }

export default async function ApplicationsPage() {
  const user = await requireUser('/dashboard/applications')
  const rows = await listApplicationsForUser(user.id)

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5 lg:py-8">
      <PageHeader
        title="Your applications"
        description="Track drafts, submitted cohort applications, and team feedback in one place."
        actions={<ButtonLink href="/programs" variant="secondary" size="sm">Browse programs</ButtonLink>}
      />

      {rows.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            heading="Nothing here yet"
            body="You haven't applied to anything yet. When you do, you'll be able to track it here."
            size="compact"
            action={<ButtonLink href="/programs">Browse programs</ButtonLink>}
          />
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {rows.map(({ application, programTitle, programSlug }) => (
            <Card key={application.id} variant="panel" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <Heading as="h2" size="heading">
                  {programTitle}
                </Heading>
                <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                  {application.submittedAt ? `Submitted ${formatDate(application.submittedAt)}` : 'Draft · Not submitted'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <ApplicationStatusBadge status={application.status} />
                {application.status === 'draft' && programSlug ? (
                  <ButtonLink href={`/apply/${programSlug}`} size="sm">
                    Continue
                  </ButtonLink>
                ) : (
                  <ButtonLink href={`/dashboard/applications/${application.id}`} variant="secondary" size="sm">
                    {application.status === 'draft' ? 'View draft' : 'View application'}
                  </ButtonLink>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
