import type { Metadata } from 'next'
import { BackLink, EmptyState, Heading } from '@/components/ui'
import { Pagination } from '@/components/ui/pagination'
import { pageInfo, parsePage } from '@/lib/pagination'
import { requireUser } from '@/server/auth/guards'
import { countNotificationsForUser, listNotificationsForUser } from '@/server/notifications/actions'
import { NotificationsList } from '../notifications-list'

export const metadata: Metadata = { title: 'Notifications' }
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 20

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [user, params] = await Promise.all([requireUser('/dashboard/notifications'), searchParams])
  const requestedPage = parsePage(params.page)
  const total = await countNotificationsForUser(user.id)
  const info = pageInfo(total, requestedPage, PAGE_SIZE)
  const notifications = await listNotificationsForUser(user.id, PAGE_SIZE, (info.page - 1) * PAGE_SIZE)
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
        <>
          <NotificationsList key={info.page} notifications={notifications} initialExpanded />
          <Pagination info={info} hrefFor={(page) => (page > 1 ? `/dashboard/notifications?page=${page}` : '/dashboard/notifications')} />
        </>
      )}
    </div>
  )
}
