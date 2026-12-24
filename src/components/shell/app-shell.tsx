import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { userPhotos } from '@/db/schema'
import type { SessionUser } from '@/server/auth/guards'
import { AppChrome } from './app-chrome'
import { identityLine, type ShellNavSection } from './nav-config'

/**
 * The signed-in product shell: a dark rail on desktop, a tab bar on phones, and none of the marketing
 * header or footer. It speaks about the member (name, role, stage) because that is what makes it theirs.
 */
export async function AppShell({
  user,
  sections,
  unreadCount,
  homeHref,
  areaLabel,
  navLabel,
  headerExtra,
  children,
}: {
  user: SessionUser
  sections: ShellNavSection[]
  unreadCount: number
  homeHref?: string
  areaLabel?: string
  navLabel?: string
  headerExtra?: React.ReactNode
  children: React.ReactNode
}) {
  const email = user.email ?? ''
  const name = user.name?.trim() || email.split('@')[0] || 'Member'
  // The photo a member uploads is stored in `user_photos` and served by /api/profile/photo, which is same-origin.
  // `users.image` is the sign-in provider's picture URL, which the content security policy does not allow, so it
  // is never used here. Only the timestamp is read, so the photo's bytes stay out of every page load.
  const photo = await db.query.userPhotos.findFirst({ where: eq(userPhotos.userId, user.id), columns: { updatedAt: true } })
  return (
    <AppChrome
      user={{
        name,
        email,
        image: photo ? `/api/profile/photo?v=${photo.updatedAt.getTime()}` : null,
        identity: identityLine(user.platformRole, user.journeyStage, user.staffRole),
        isStaff: Boolean(user.staffRole),
      }}
      sections={sections}
      unreadCount={unreadCount}
      homeHref={homeHref}
      areaLabel={areaLabel}
      navLabel={navLabel}
      headerExtra={headerExtra}
    >
      {children}
    </AppChrome>
  )
}
