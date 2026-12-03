import type { Metadata } from 'next'
import { Carousel, Heading, LibraryCard, Section } from '@/components/ui'
import Link from 'next/link'
import { requireOnboardedUser } from '@/server/auth/guards'
import type { StaffRole } from '@/server/auth/roles'
import { getCommunityBadges } from '@/server/community/connections'
import { isCommunityEnabled, isLabBookingEnabled } from '@/server/features'
import { isLabAdmin, labsRunBy } from '@/server/labs/access'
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
export default async function DashboardPage() {
  const user = await requireOnboardedUser('/dashboard')
  const firstName = user.name?.split(' ')[0]

  const greeting =
    user.platformRole === 'founder'
      ? `${firstName ? `${firstName}, h` : 'H'}ere's where things stand.`
      : user.platformRole === 'mentor'
        ? `Thanks for being here${firstName ? `, ${firstName}` : ''}.`
        : `Welcome back${firstName ? `, ${firstName}` : ''}.`

  const notifications = await listNotificationsForUser(user.id)
  // The slider shows what KNEST has featured, ordered for this person. It disappears when there is nothing.
  const library = await loadLibraryItems()
  const featured = buildLibrary({ ...library, stage: user.journeyStage ?? null }).featured
  // Lab heads, assistants and administrators get a link to their console while lab booking is on.
  const runsLabs = isLabBookingEnabled() && (isLabAdmin((user.staffRole ?? null) as StaffRole | null) || (await labsRunBy(user.id)).length > 0)

  // The Community card exists only while the feature is on. Not joined: a join prompt; joined: what needs attention.
  const communityEnabled = isCommunityEnabled()
  const communityBadges = communityEnabled ? await getCommunityBadges(user.id) : null

  const notificationsSlot = notifications.length > 0 ? (
    <NotificationsList notifications={notifications} />
  ) : null

  return (
    <Section>
      <Heading as="h1" size="display">
        {greeting}
      </Heading>

      {runsLabs && (
        <p className="mt-6">
          <Link href="/dashboard/lab-staff" className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
            Your labs: requests, schedule and reports
          </Link>
        </p>
      )}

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

      {communityEnabled && (
        <section aria-labelledby="dashboard-community" className="mt-10 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white p-6">
          <Heading as="h2" size="heading" id="dashboard-community">
            Community
          </Heading>
          {communityBadges ? (
            <>
              <p className="mt-2 text-[var(--color-ink-soft)]">
                {communityBadges.newIntros + communityBadges.unreadMessages === 0
                  ? 'You are up to date. Browse members to find a co-founder.'
                  : [
                      communityBadges.newIntros > 0 ? `${communityBadges.newIntros} new ${communityBadges.newIntros === 1 ? 'intro' : 'intros'}` : null,
                      communityBadges.unreadMessages > 0 ? `${communityBadges.unreadMessages} unread ${communityBadges.unreadMessages === 1 ? 'message' : 'messages'}` : null,
                    ]
                      .filter(Boolean)
                      .join(' and ')}
              </p>
              <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
                <Link href={communityBadges.newIntros > 0 ? '/dashboard/community/intros' : '/dashboard/community'} className="inline-flex min-h-[44px] items-center font-semibold text-[var(--color-signal)] underline underline-offset-4">
                  {communityBadges.newIntros > 0 ? 'Answer your intros' : 'Open the community'}
                </Link>
                {communityBadges.unreadMessages > 0 && (
                  <Link href="/dashboard/community/messages" className="inline-flex min-h-[44px] items-center font-semibold text-[var(--color-signal)] underline underline-offset-4">
                    Read your messages
                  </Link>
                )}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 max-w-[56ch] text-[var(--color-ink-soft)]">Meet other KIIT builders, ask questions and find a co-founder. Joining takes a minute and is for members aged 18 and over.</p>
              <p className="mt-3">
                <Link href="/dashboard/community/join" className="inline-flex min-h-[44px] items-center font-semibold text-[var(--color-signal)] underline underline-offset-4">
                  Join the community
                </Link>
              </p>
            </>
          )}
        </section>
      )}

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
