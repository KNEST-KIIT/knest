import type { Metadata } from 'next'
import { BackLink, EmptyState, Heading } from '@/components/ui'
import { requireUser } from '@/server/auth/guards'
import { listNotificationsForUser } from '@/server/notifications/actions'
import { NotificationsList } from '../notifications-list'

export const metadata: Metadata = { title: 'Notifications' }
export const dynamic = 'force-dynamic'

export default async function NotificationsPage() {
  const user = await requireUser('/dashboard/notifications')
  const notifications = await listNotificationsForUser(user.id)
  const backHref = user.staffRole ? '/admin/overview' : '/dashboard'
  const backLabel = user.staffRole ? 'Back to staff console' : 'Back to dashboard'

  return (
    <div className="mx-auto w-full max-w-4xl px-3 py-6 sm:px-5 lg:py-8">
      <BackLink href={backHref}>{backLabel}</BackLink>
      <div className="mt-2 mb-6">
        <Heading as="h1" size="page">
          Notifications
        </Heading>
        <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          Updates on your applications, events, lab bookings, mentoring, and team activity.
        </p>
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          heading="You are all caught up"
          body="Notices about your applications, events, and bookings appear here as things happen."
          size="compact"
        />
      ) : (
        <NotificationsList notifications={notifications} initialExpanded />
      )}
    </div>
  )
}
