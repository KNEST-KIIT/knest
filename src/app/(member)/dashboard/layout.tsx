import { AppShell } from '@/components/shell/app-shell'
import { memberNav } from '@/components/shell/nav-config'
import { SkipLink } from '@/components/layout/skip-link'
import { requireUser } from '@/server/auth/guards'
import type { StaffRole } from '@/server/auth/roles'
import { isCommunityEnabled, isLabBookingEnabled } from '@/server/features'
import { isLabAdmin, labsRunBy } from '@/server/labs/access'
import { countUnread } from '@/server/notifications/actions'

/**
 * Only requireUser() here, not requireOnboardedUser(): applying (/apply)
 * never required finishing onboarding, so an application can exist before
 * onboarding does. Blocking /dashboard/applications on onboarding completion
 * would let someone submit an application and then be unable to check its
 * status — a dead end this shell must not create. The root /dashboard page
 * is the one screen that genuinely needs onboarding data to render a
 * personalised next step, so it enforces completion itself.
 *
 * The chrome is the product shell, not the marketing header and footer: once signed in, the
 * member is inside the platform, and the public site is one account-menu link away.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/dashboard')
  const labs = isLabBookingEnabled()
  const [unreadCount, runsLabs] = await Promise.all([
    countUnread(user.id),
    labs ? labsRunBy(user.id).then((rows) => isLabAdmin((user.staffRole ?? null) as StaffRole | null) || rows.length > 0) : Promise.resolve(false),
  ])

  return (
    <>
      <SkipLink />
      <AppShell user={user} unreadCount={unreadCount} sections={memberNav({ labs, community: isCommunityEnabled(), runsLabs })}>
        {children}
      </AppShell>
    </>
  )
}
