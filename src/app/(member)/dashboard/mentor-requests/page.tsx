import type { Metadata } from 'next'
import { PageHeader } from '@/components/admin'
import { Alert, ButtonLink, Card, EmptyState, Heading } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { requireOnboardedUser } from '@/server/auth/guards'
import { listReceivedRequests, listSentRequests, type RequestRow } from '@/server/mentors/requests'
import { getMentorStanding } from '@/server/mentors/standing'
import { MentorRequestStatusBadge } from './status-badge'
import { RequestActions } from './request-actions'

export const metadata: Metadata = { title: 'Mentor requests' }

function RequestCard({ row, role }: { row: RequestRow; role: 'mentor' | 'requester' }) {
  return (
    <Card variant="panel" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className="font-medium text-[var(--color-ink)]">{role === 'mentor' ? row.otherName : `Asked ${row.otherName}`}</p>
          <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
            {formatDate(row.createdAt)}
            {row.needLabel ? ` · ${row.needLabel}` : ''}
          </p>
        </div>
        <MentorRequestStatusBadge status={row.status} />
      </div>
      <p className="max-w-[65ch] whitespace-pre-line text-[length:var(--text-small)] text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{row.message}</p>
      {row.response && (
        <p className="rounded-[var(--radius-sm)] bg-[var(--color-paper-soft)] p-3 text-[length:var(--text-small)] text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">
          <span className="font-medium text-[var(--color-ink)]">Note from the mentor: </span>
          {row.response}
        </p>
      )}
      {row.status === 'requested' && <RequestActions id={row.id} role={role} />}
    </Card>
  )
}

export default async function MentorRequestsPage() {
  const user = await requireOnboardedUser('/dashboard/mentor-requests')
  const standing = user.platformRole === 'mentor' ? await getMentorStanding(user.id) : null
  const [sent, received] = await Promise.all([listSentRequests(user.id), standing?.vetted ? listReceivedRequests(user.id) : Promise.resolve([])])

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5 lg:py-8">
      <PageHeader
        title="Mentor requests"
        description="Ask vetted mentors for 1-on-1 introductions, or answer incoming requests. Pending requests close automatically after 14 days."
        actions={<ButtonLink href="/mentors" variant="secondary" size="sm">Browse mentors</ButtonLink>}
      />

      {standing?.vetted && (
        <section aria-labelledby="received-heading" className="mt-6">
          <Heading as="h2" size="heading" uppercase={false} id="received-heading">
            Asked of you
          </Heading>
          {received.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                headingLevel="h3"
                size="compact"
                heading="Nobody has asked yet"
                body="When a founder or student asks you for an introduction it appears here, and you get a notification. Each request lapses after 14 days."
                action={
                  <ButtonLink href="/dashboard" variant="secondary" size="sm">
                    Back to your dashboard
                  </ButtonLink>
                }
              />
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-4">
              {received.map((row) => (
                <RequestCard key={row.id} row={row} role="mentor" />
              ))}
            </div>
          )}
        </section>
      )}

      {standing && !standing.vetted && (
        <Alert tone={standing.status === 'declined' ? 'warning' : 'info'} className="mt-6 max-w-[60ch]">
          {standing.status === 'declined'
            ? 'The team has not approved your mentor profile for now, so you are not listed to receive requests.'
            : 'Your mentor profile is with the team. You will receive requests here once it is approved.'}
        </Alert>
      )}

      <section aria-labelledby="sent-heading" className="mt-8">
        <Heading as="h2" size="heading" uppercase={false} id="sent-heading">
          Asked by you
        </Heading>
        {sent.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              headingLevel="h3"
              size="compact"
              heading="You have not asked a mentor yet"
              body="Pick the kind of help you need, open a mentor and ask for an introduction. You can have up to three requests waiting at once."
              action={<ButtonLink href="/mentors">Find a mentor</ButtonLink>}
            />
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {sent.map((row) => (
              <RequestCard key={row.id} row={row} role="requester" />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
