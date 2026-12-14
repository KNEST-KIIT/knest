import { ButtonLink, EmptyState, Heading } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { listSentRequests } from '@/server/mentors/requests'
import { MentorRequestStatusBadge } from './mentor-requests/status-badge'

/**
 * The requester's side of PM-04 on a dashboard: who they asked and where each request stands. With none, it says
 * what to do first rather than leaving a gap.
 */
export async function MentorRequestsCard({ userId, hideWhenEmpty = false }: { userId: string; hideWhenEmpty?: boolean }) {
  const requests = (await listSentRequests(userId)).slice(0, 3)
  if (hideWhenEmpty && requests.length === 0) return null
  return (
    <section aria-labelledby="mentor-requests-heading" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <Heading as="h2" size="heading" uppercase={false} id="mentor-requests-heading">
            Your mentor requests
          </Heading>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)]">Ask a mentor for an introduction. The team sees every request.</p>
        </div>
        <ButtonLink href="/mentors" variant="secondary" size="sm" className="text-xs">
          Find a mentor
        </ButtonLink>
      </div>
      {requests.length === 0 ? (
        <EmptyState
          headingLevel="h3"
          className="border-none shadow-none"
          heading="You have not asked a mentor yet"
          body="Choose what you need help with, open a mentor and ask for an introduction."
          action={<ButtonLink href="/mentors">Browse mentors</ButtonLink>}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-4">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-sm font-semibold text-[var(--color-ink)]">{r.otherName}</p>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    Asked {formatDate(r.createdAt)}
                    {r.needLabel ? ` · ${r.needLabel}` : ''}
                  </p>
                </div>
                <MentorRequestStatusBadge status={r.status} />
              </li>
            ))}
          </ul>
          <p className="mt-4">
            <ButtonLink href="/dashboard/mentor-requests" variant="secondary" size="sm">
              See all requests
            </ButtonLink>
          </p>
        </>
      )}
    </section>
  )
}
