import type { Metadata } from 'next'
import { Carousel, Heading, LibraryCard, Section } from '@/components/ui'
import Link from 'next/link'
import { requireOnboardedUser } from '@/server/auth/guards'
import { getCommunityBadges } from '@/server/community/connections'
import { isCommunityEnabled } from '@/server/features'
import { buildLibrary } from '@/server/library/items'
import { loadLibraryItems } from '@/server/library/load'
import { listNotificationsForUser } from '@/server/notifications/actions'
import { db } from '@/db/client'
import { users } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { getMyIncubationRoom } from '@/server/access/member'
import { IdentityStrip } from './identity-strip'
import { IncubationRoomCard } from './incubation-room-card'
import { LabsYouRun } from './labs-you-run'
import { MyHackathons } from './my-hackathons'
import { listMyHackathons } from '@/server/hackathons/mine'
import { listMyLabs } from '@/server/labs/my-labs'
import { WelcomeNote } from './welcome-note'
import { NotificationsList } from './notifications-list'
import { StudentDashboard } from './student-view'
import { FounderDashboard } from './founder-view'
import { MentorDashboard } from './mentor-view'
import { ContributionDashboard } from './contribution-view'
import { FacultyDashboard } from './faculty-view'
import { getMentorByUserId } from '@/server/content/mentors'
import { getMentorStanding } from '@/server/mentors/standing'
import { deriveAffiliation } from '@/lib/affiliation'
import { Icon } from '@/components/ui/icon'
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
  // Everything below depends only on who is signed in, so the reads run together: the page waits for the slowest one,
  // not for the sum of them. A mentor is labelled a mentor only once the team has vetted them (PM-17); the standing
  // needs the mentor profile, so those two chain inside the group.
  const communityEnabled = isCommunityEnabled()
  const [mentorStanding, notifications, incubationRoom, myLabs, myHackathons, profile, library, communityBadges] = await Promise.all([
    user.platformRole === 'mentor' ? getMentorByUserId(user.id).then((mentorProfile) => getMentorStanding(user.id, mentorProfile)) : null,
    listNotificationsForUser(user.id),
    user.platformRole === 'student' && !user.staffRole ? getMyIncubationRoom(user.id) : null,
    listMyLabs(user.id),
    listMyHackathons(user.id),
    db.query.users.findFirst({
      where: eq(users.id, user.id),
      columns: { school: true, graduationYear: true, bio: true, skills: true, interests: true, goals: true, onboardingCompletedAt: true, email: true, emailVerified: true, affiliation: true },
    }),
    // The slider shows what KNEST has featured, ordered for this person. It disappears when there is nothing.
    loadLibraryItems(),
    // The Community card exists only while the feature is on. Not joined: a join prompt; joined: what needs attention.
    communityEnabled ? getCommunityBadges(user.id) : null,
  ])

  const greeting =
    user.platformRole === 'founder'
      ? `${firstName ? `${firstName}, h` : 'H'}ere's where things stand.`
      : user.platformRole === 'mentor'
        ? mentorStanding?.vetted
          ? `Thanks for being here${firstName ? `, ${firstName}` : ''}.`
          : `${timeOfDay()}${firstName ? `, ${firstName}` : ''}.`
        : `${timeOfDay()}${firstName ? `, ${firstName}` : ''}.`

  // A verified kiit.ac.in address upgrades the stored affiliation the first time it is seen here (PM-10). Never blocks.
  if (profile) {
    const next = deriveAffiliation({ email: profile.email, emailVerified: profile.emailVerified, current: profile.affiliation })
    if (next !== profile.affiliation) await db.update(users).set({ affiliation: next, affiliationUpdatedAt: new Date() }).where(eq(users.id, user.id)).catch((error) => console.error('affiliation sync failed', error))
  }
  // Within three days of finishing onboarding, a one-time welcome. After that it never renders.
  const justOnboarded = Boolean(profile?.onboardingCompletedAt && new Date().getTime() - profile.onboardingCompletedAt.getTime() < 3 * 24 * 60 * 60 * 1000)
  const featured = buildLibrary({ ...library, stage: user.journeyStage ?? null }).featured

  const notificationsSlot = notifications.length > 0 ? (
    <NotificationsList notifications={notifications} />
  ) : null

  return (
    <Section>
      <Heading as="h1" size="page">
        {greeting}
      </Heading>
      {profile && !user.staffRole && (
        <IdentityStrip
          platformRole={user.platformRole}
          journeyStage={user.journeyStage ?? null}
          note={mentorStanding && !mentorStanding.vetted ? 'profile in review' : undefined}
          profile={{ school: profile.school, graduationYear: profile.graduationYear, bio: profile.bio, skills: profile.skills, interests: profile.interests, goals: profile.goals }}
        />
      )}
      {myLabs.length > 0 && <LabsYouRun labs={myLabs} />}
      {myHackathons.length > 0 && <MyHackathons hackathons={myHackathons} />}
      {incubationRoom && <IncubationRoomCard room={incubationRoom} />}
      {justOnboarded && !user.staffRole && <WelcomeNote firstName={firstName ?? null} />}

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
        ) : user.platformRole === 'faculty' ? (
          <FacultyDashboard user={user} audience="faculty" notificationsSlot={notificationsSlot} runsLab={myLabs.length > 0} />
        ) : (
          <StudentDashboard user={user} notificationsSlot={notificationsSlot} />
        )}
      </div>

      {communityEnabled && (
        <section aria-labelledby="dashboard-community" className="mt-10 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6">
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
            <Link href="/dashboard/library" className="inline-flex min-h-[var(--control-height-lg)] items-center gap-1.5 text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline underline-offset-4">
              Open the library <Icon name="arrow-right" className="inline size-[1rem] align-[-0.2em]" />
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
