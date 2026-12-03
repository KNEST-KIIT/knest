import type { SessionUser } from '@/server/auth/guards'
import { AppChrome } from './app-chrome'
import { identityLine, type ShellNavSection } from './nav-config'

/**
 * The signed-in product shell: a dark rail on desktop, a tab bar on phones, and none of the marketing
 * header or footer. It speaks about the member (name, role, stage) because that is what makes it theirs.
 */
export function AppShell({
  user,
  sections,
  unreadCount,
  homeHref,
  areaLabel,
  navLabel,
  children,
}: {
  user: SessionUser
  sections: ShellNavSection[]
  unreadCount: number
  homeHref?: string
  areaLabel?: string
  navLabel?: string
  children: React.ReactNode
}) {
  const email = user.email ?? ''
  const name = user.name?.trim() || email.split('@')[0] || 'Member'
  return (
    <AppChrome
      user={{
        name,
        email,
        image: user.image ?? null,
        identity: identityLine(user.platformRole, user.journeyStage, user.staffRole),
        isStaff: Boolean(user.staffRole),
      }}
      sections={sections}
      unreadCount={unreadCount}
      homeHref={homeHref}
      areaLabel={areaLabel}
      navLabel={navLabel}
    >
      {children}
    </AppChrome>
  )
}
