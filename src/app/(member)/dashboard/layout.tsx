import { SiteFooter } from '@/components/layout/site-footer'
import { SiteHeader, type NavItem } from '@/components/layout/site-header'
import { SkipLink } from '@/components/layout/skip-link'
import { requireUser } from '@/server/auth/guards'
import { isCommunityEnabled, isLabBookingEnabled } from '@/server/features'
import { countUnread } from '@/server/notifications/actions'

/** The member's own destinations. Public pages stay one click away in the footer. */
function memberNav(): NavItem[] {
  return [
    { href: '/dashboard', label: 'Home', exact: true },
    { href: '/dashboard/applications', label: 'Applications' },
    { href: '/dashboard/library', label: 'Library' },
    { href: '/events', label: 'Events' },
    ...(isLabBookingEnabled() ? [{ href: '/dashboard/lab-booking', label: 'Labs' }] : []),
    ...(isCommunityEnabled() ? [{ href: '/dashboard/community', label: 'Community' }] : []),
  ]
}

/**
 * Only requireUser() here, not requireOnboardedUser(): applying (/apply)
 * never required finishing onboarding, so an application can exist before
 * onboarding does. Blocking /dashboard/applications on onboarding completion
 * would let someone submit an application and then be unable to check its
 * status — a dead end this shell must not create. The root /dashboard page
 * is the one screen that genuinely needs onboarding data to render a
 * personalised next step, so it enforces completion itself.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/dashboard')
  const unreadCount = await countUnread(user.id)

  return (
    <>
      <SkipLink />
      <SiteHeader signedIn unreadCount={unreadCount} nav={memberNav()} />
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  )
}
