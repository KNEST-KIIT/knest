import type { Metadata } from 'next'
import { PageHeader } from '@/components/admin'
import { ButtonLink, Card, EmptyState, Tag } from '@/components/ui'
import { formatEventTime } from '@/lib/dates'
import { requireUser } from '@/server/auth/guards'
import { listRegisteredEventsForUser } from '@/server/events/actions'

export const metadata: Metadata = { title: 'Your events' }

/** Mirrors dashboard/applications' pattern: requireUser only, not requireOnboardedUser — checking what you've registered for is basic account functionality, not gated behind onboarding completion (spec: never a dead end). */
export default async function DashboardEventsPage() {
  const user = await requireUser('/dashboard/events')
  const rows = await listRegisteredEventsForUser(user.id)
  // An event that has started but not ended is still upcoming for this list;
  // registration closes on the end time too, so the two agree.
  const now = new Date().getTime()
  const endOf = (e: { startsAt: string; endsAt?: string | null }) => new Date(e.endsAt ?? e.startsAt).getTime()
  const upcoming = rows.filter((r) => r.event && endOf(r.event) >= now)
  const past = rows.filter((r) => r.event && endOf(r.event) < now)

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5 lg:py-8">
      <PageHeader
        title="Your events"
        description="Upcoming workshops, sessions, and demo days you have registered for."
        actions={<ButtonLink href="/events" variant="secondary" size="sm">Browse events</ButtonLink>}
      />

      {rows.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            heading="Nothing here yet"
            body="You haven't registered for anything yet. When you do, you'll be able to track it here."
            size="compact"
            action={<ButtonLink href="/events">Browse events</ButtonLink>}
          />
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-8">
          {upcoming.length > 0 && (
            <div>
              <h2 className="text-[length:var(--text-small)] font-semibold uppercase tracking-[0.08em] text-[var(--color-ink-muted)]">
                Upcoming
              </h2>
              <div className="mt-4 flex flex-col gap-4">
                {upcoming.map(({ event, registration }) =>
                  event ? (
                    <Card key={registration.id} variant="panel" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-medium">{event.title}</p>
                        <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                          {formatEventTime(event.startsAt)}
                        </p>
                      </div>
                      <ButtonLink href={`/events/${event.slug}`} variant="secondary" size="sm">
                        View event
                      </ButtonLink>
                    </Card>
                  ) : null,
                )}
              </div>
            </div>
          )}

          {past.length > 0 && (
            <div>
              <h2 className="text-[length:var(--text-small)] font-semibold uppercase tracking-[0.08em] text-[var(--color-ink-muted)]">
                Past
              </h2>
              <div className="mt-4 flex flex-col gap-4">
                {past.map(({ event, registration }) =>
                  event ? (
                    <Card key={registration.id} variant="panel" className="flex flex-col gap-3 bg-[var(--color-paper-soft)] sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{event.title}</p>
                          <Tag tone="archive">Finished</Tag>
                        </div>
                        <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                          {formatEventTime(event.startsAt)}
                        </p>
                      </div>
                      <ButtonLink href={`/events/${event.slug}`} variant="ghost" size="sm">
                        View details
                      </ButtonLink>
                    </Card>
                  ) : null,
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
