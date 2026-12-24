import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/admin'
import { ButtonLink, Card, EmptyState, Heading, Tag } from '@/components/ui'
import type { StatusTone } from '@/components/ui/tag'
import { nowMs } from '@/lib/clock'
import { rangeLabel, STATUS_LABELS } from '@/lib/lab-format'
import { requireOnboardedUser } from '@/server/auth/guards'
import { isLabAttendanceQrEnabled, isLabBookingEnabled } from '@/server/features'
import { listActiveLabs, listMyBookings } from '@/server/labs/service'
import { BookingActions } from './booking-actions'

export const metadata = { title: 'Lab booking' }
export const dynamic = 'force-dynamic'

const BOOKING_TONE: Record<string, StatusTone> = {
  requested: 'caution',
  approved: 'positive',
  rejected: 'critical',
  cancelled: 'neutral',
  alternative_proposed: 'signal',
  completed: 'archive',
  no_show: 'critical',
}

export default async function LabBookingPage() {
  if (!isLabBookingEnabled()) notFound()
  const user = await requireOnboardedUser('/dashboard/lab-booking')
  const [labs, mine] = await Promise.all([listActiveLabs(), listMyBookings(user.id)])
  const now = nowMs()

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5 lg:py-8 space-y-10">
      <PageHeader
        title="Lab booking"
        description="Request time in a lab. The lab head approves each request, and you hear back by email and here."
      />

      <section aria-labelledby="labs">
        <Heading as="h2" size="heading">
          <span id="labs">Labs you can book</span>
        </Heading>
        {labs.length === 0 ? (
          <div className="mt-4">
            <EmptyState heading="No labs are open for booking yet" body="When a lab opens for booking it will appear here." size="compact" />
          </div>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {labs.map((lab) => (
              <li key={lab.id}>
                <Card variant="panel" className="flex h-full flex-col justify-between gap-4">
                  <div>
                    <p className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-semibold text-[var(--color-ink)]">
                      {lab.name}
                    </p>
                    <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                      {lab.department ? `${lab.department} · ` : ''}up to {lab.capacity} {lab.capacity === 1 ? 'person' : 'people'}
                    </p>
                  </div>
                  <div>
                    <ButtonLink href={`/dashboard/lab-booking/${lab.slug}`} variant="secondary" size="sm" iconAfter="arrow-right">
                      See times and book
                    </ButtonLink>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isLabAttendanceQrEnabled() && (
        <section aria-labelledby="pass">
          <Card variant="panel" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Heading as="h2" size="heading">
                <span id="pass">Lab pass</span>
              </Heading>
              <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                On the day, show your pass at the lab desk. It works without a connection once you have opened it online.
              </p>
            </div>
            <ButtonLink href="/lab-device" variant="secondary" size="sm" className="shrink-0">
              Open lab pass
            </ButtonLink>
          </Card>
        </section>
      )}

      <section aria-labelledby="mine">
        <Heading as="h2" size="heading">
          <span id="mine">Your bookings</span>
        </Heading>
        {mine.length === 0 ? (
          <p className="mt-4 text-[var(--color-ink-muted)]">You haven’t requested any lab time yet.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {mine.map(({ booking, labName, labSlug }) => {
              const live = ['requested', 'approved', 'alternative_proposed'].includes(booking.status)
              const upcoming = booking.endsAt.getTime() >= now
              return (
                <li key={booking.id}>
                  <Card variant="panel">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">
                          <Link href={`/dashboard/lab-booking/${labSlug}`} className="underline-offset-4 hover:text-[var(--color-signal)] hover:underline">
                            {labName}
                          </Link>
                        </p>
                        <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{rangeLabel(booking.startsAt, booking.endsAt)}</p>
                      </div>
                      <Tag tone={BOOKING_TONE[booking.status] ?? 'neutral'}>{STATUS_LABELS[booking.status] ?? booking.status}</Tag>
                    </div>
                    <p className="mt-2 text-[var(--color-ink-soft)]">{booking.purpose}</p>
                    {booking.status === 'alternative_proposed' && booking.proposedStartsAt && booking.proposedEndsAt && (
                      <p className="mt-2 text-[length:var(--text-small)]">
                        <strong>Suggested instead:</strong> {rangeLabel(booking.proposedStartsAt, booking.proposedEndsAt)}. Nothing is booked until you accept.
                      </p>
                    )}
                    {booking.decisionNote && (booking.status === 'rejected' || booking.status === 'cancelled' || booking.status === 'alternative_proposed' || booking.status === 'approved') && (
                      <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Note from the lab: {booking.decisionNote}</p>
                    )}
                    {live && upcoming && (
                      <div className="mt-4">
                        <BookingActions id={booking.id} status={booking.status} />
                      </div>
                    )}
                  </Card>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
