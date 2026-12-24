import { PageHeader } from '@/components/admin'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ButtonLink, EmptyState, Table, Tag } from '@/components/ui'
import { formatEventTime } from '@/lib/dates'
import { listEvents } from '@/server/content/events'
import { registrationCountsByEvent } from '@/server/events/roster'
import { requireStaff } from '@/server/auth/guards'
import { canAccessArea } from '@/server/auth/roles'

export const metadata: Metadata = { title: 'Events — Admin' }
export const dynamic = 'force-dynamic'

export default async function AdminEventsPage() {
  const staff = await requireStaff()
  const canNotify = canAccessArea(staff.staffRole, 'notices')
  const [events, counts] = await Promise.all([listEvents(), registrationCountsByEvent()])
  const rows = [...events].sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime())

  return (
    <div>
      <PageHeader title="Events" description={<>Who registered for each event, and who came. Open an event to see its roster, mark attendance and download the list. Events that register on another site have no roster here.</>} />

      {rows.length === 0 ? (
        <div className="mt-8">
          <EmptyState heading="No events yet" body="Events published in the content manager appear here, with their registrations." size="compact" />
        </div>
      ) : (
        <Table
          className="mt-8"
          rows={rows}
          rowKey={(event) => String(event.id)}
          columns={[
            {
              header: 'Event',
              cell: (event) => (
                <Link href={`/admin/events/${event.id}`} className="font-medium text-[var(--color-signal)] underline">
                  {event.title}
                </Link>
              ),
            },
            { header: 'When', cell: (event) => formatEventTime(event.startsAt) },
            { header: 'Registered', cell: (event) => (event.registrationUrl ? <Tag>External registration</Tag> : `${counts.get(event.id)?.registered ?? 0}${event.capacity ? ` of ${event.capacity}` : ''}`) },
            { header: 'Attended', cell: (event) => (event.registrationUrl ? '—' : (counts.get(event.id)?.attended ?? 0)) },
            // A one-click way to write to the people registered for this event; an external-registration event has no list of ours.
            ...(canNotify ? [{ header: 'Mail', cell: (event: (typeof rows)[number]) => (event.registrationUrl ? '—' : <ButtonLink href={`/admin/notices/new?audience=event&ref=${event.id}`} size="sm" variant="secondary">Email<span className="sr-only"> people registered for {event.title}</span></ButtonLink>) }] : []),
          ]}
          renderCard={(event) => (
            <div className="flex flex-col gap-1">
              <Link href={`/admin/events/${event.id}`} className="font-medium text-[var(--color-signal)] underline">
                {event.title}
              </Link>
              <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{formatEventTime(event.startsAt)}</p>
              <p className="text-[length:var(--text-small)]">
                {event.registrationUrl ? 'External registration' : `${counts.get(event.id)?.registered ?? 0} registered · ${counts.get(event.id)?.attended ?? 0} attended`}
              </p>
            </div>
          )}
        />
      )}
    </div>
  )
}
