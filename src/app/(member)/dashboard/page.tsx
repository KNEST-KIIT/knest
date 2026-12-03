import type { Metadata } from 'next'
import { Carousel, Heading, LibraryCard, Section } from '@/components/ui'
import Link from 'next/link'
import { requireOnboardedUser } from '@/server/auth/guards'
import { buildLibrary } from '@/server/library/items'
import { loadLibraryItems } from '@/server/library/load'
import { listNotificationsForUser } from '@/server/notifications/actions'
import { NotificationsList } from './notifications-list'
import { StudentDashboard } from './student-view'
import { FounderDashboard } from './founder-view'
import { MentorDashboard } from './mentor-view'
import { ContributionDashboard } from './contribution-view'
// This page alone enforces onboarding completion — see the layout for why.

export const metadata: Metadata = { title: 'Dashboard' }

/**
 * Role-aware, per CONTENT_SPEC.md §5: a student sees one next step, a
 * founder sees where their applications stand, a mentor sees their profile
 * and who they support. Investors, alumni and partners get contribution
 * paths supported by the public ecosystem pages and staff enquiry queue.
 */
/** "Good morning" by the hour in India, where every member is: a greeting that is true when it is read. */
function timeOfDay(): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()))
  return hour < 5 ? 'Working late' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

export default async function DashboardPage() {
  const user = await requireOnboardedUser('/dashboard')
  const firstName = user.name?.split(' ')[0]

  const greeting =
    user.platformRole === 'founder'
      ? `${firstName ? `${firstName}, h` : 'H'}ere's where things stand.`
      : user.platformRole === 'mentor'
        ? `Thanks for being here${firstName ? `, ${firstName}` : ''}.`
        : `${timeOfDay()}${firstName ? `, ${firstName}` : ''}.`

  const notifications = await listNotificationsForUser(user.id)
  // The slider shows what KNEST has featured, ordered for this person. It disappears when there is nothing.
  const library = await loadLibraryItems()
  const featured = buildLibrary({ ...library, stage: user.journeyStage ?? null }).featured

  const notificationsSlot = notifications.length > 0 ? (
    <NotificationsList notifications={notifications} />
  ) : null

  return (
    <Section>
      <Heading as="h1" size="display">
        {greeting}
      </Heading>

      <div className="mt-8">
        {user.platformRole === 'founder' ? (
          <FounderDashboard user={user} notificationsSlot={notificationsSlot} />
        ) : user.platformRole === 'mentor' ? (
          <>
            <MentorDashboard user={user} />
            {notificationsSlot && <div className="mt-8">{notificationsSlot}</div>}
          </>
        ) : user.platformRole === 'investor' || user.platformRole === 'alumni' || user.platformRole === 'partner' ? (
          <>
            <ContributionDashboard role={user.platformRole} />
            {notificationsSlot && <div className="mt-8">{notificationsSlot}</div>}
          </>
        ) : (
          <StudentDashboard user={user} notificationsSlot={notificationsSlot} />
        )}
      </div>

      {featured.length > 0 && (
        <section aria-labelledby="dashboard-featured" className="mt-10">
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-mono text-[length:var(--text-micro)] uppercase tracking-widest text-[var(--color-ink-muted)]">From the school</p>
              <Heading as="h2" size="heading" id="dashboard-featured">
                Featured in the library
              </Heading>
            </div>
            <Link href="/dashboard/library" className="inline-flex min-h-[var(--control-height-lg)] items-center text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline underline-offset-4">
              Open the library<span aria-hidden="true">&nbsp;→</span>
            </Link>
          </div>
          <Carousel label="Featured in the library">
            {featured.map((item) => (
              <LibraryCard key={item.key} item={item} />
            ))}
          </Carousel>
        </section>
      )}
    </Section>
  )
}
