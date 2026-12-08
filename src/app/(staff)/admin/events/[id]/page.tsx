import { PageHeader } from '@/components/admin'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { DownloadLink } from '@/components/staff/download-link'
import { ButtonLink, EmptyState, Table } from '@/components/ui'
import { formatDate, formatEventTime } from '@/lib/dates'
import { humanize } from '@/lib/humanize'
import { requireStaff } from '@/server/auth/guards'
import { canAccessArea } from '@/server/auth/roles'
import { getEventById } from '@/server/content/events'
import { getRoster, type RosterRow } from '@/server/events/roster'
import { AttendanceToggle } from './attendance-toggle'

export const metadata: Metadata = { title: 'Event roster — Admin' }
export const dynamic = 'force-dynamic'

export default async function EventRosterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const eventId = Number(id)
  if (!Number.isInteger(eventId) || eventId < 1) notFound()
  const staff = await requireStaff()
  const canNotify = canAccessArea(staff.staffRole, 'notices')
  const [event, roster] = await Promise.all([getEventById(eventId), getRoster(eventId)])
  if (!event && roster.length === 0) notFound()

  const attended = roster.filter((r) => r.attended).length
  const label = (row: RosterRow) => row.name ?? row.email

  return (
    <div>
      <PageHeader
        crumbs={[{ label: 'Events', href: '/admin/events' }, { label: event?.title ?? 'Event' }]}
        title={event?.title ?? 'Event no longer published'}
        description={event ? `${formatEventTime(event.startsAt)}${event.location ? ` · ${event.location}` : ''}` : undefined}
        actions={canNotify ? <ButtonLink href={`/admin/notices/new?audience=event&ref=${eventId}`} variant="secondary">Email participants</ButtonLink> : undefined}
      />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p role="status" className="text-[var(--color-ink-soft)]">
          <strong>{roster.length}</strong> registered{event?.capacity ? ` of ${event.capacity} places` : ''} · <strong>{attended}</strong> marked as attended
        </p>
        {roster.length > 0 && <DownloadLink href={`/api/admin/events/${eventId}/roster`}>Download roster as CSV</DownloadLink>}
      </div>

      {roster.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            heading="No one has registered yet"
            body={event?.registrationUrl ? 'This event registers on another site, so KNEST does not hold its roster.' : 'Registrations appear here as members register from the event page. Share the event page to get the first ones.'}
            size="compact"
          />
        </div>
      ) : (
        <Table
          className="mt-6"
          rows={roster}
          rowKey={(row) => row.registrationId}
          columns={[
            {
              header: 'Registrant',
              cell: (row) => (
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="font-medium">{label(row)}</p>
                  <p className="text-[var(--color-ink-muted)]">{row.email}</p>
                </div>
              ),
            },
            { header: 'School', cell: (row) => row.school ?? <span className="text-[var(--color-ink-muted)]">Not given</span> },
            { header: 'Stage', cell: (row) => (row.stage ? humanize(row.stage) : <span className="text-[var(--color-ink-muted)]">Not given</span>) },
            { header: 'Registered', cell: (row) => formatDate(row.registeredAt) },
            { header: 'Attendance', cell: (row) => <AttendanceToggle registrationId={row.registrationId} attended={row.attended} who={label(row)} /> },
          ]}
          renderCard={(row) => (
            <div className="flex flex-col gap-2 [overflow-wrap:anywhere]">
              <p className="font-medium">{label(row)}</p>
              <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                {row.email} · registered {formatDate(row.registeredAt)}
              </p>
              <AttendanceToggle registrationId={row.registrationId} attended={row.attended} who={label(row)} />
            </div>
          )}
        />
      )}
    </div>
  )
}
