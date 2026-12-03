import { headers } from 'next/headers'
import { AppShell } from '@/components/shell/app-shell'
import { SkipLink } from '@/components/layout/skip-link'
import { requireUser } from '@/server/auth/guards'
import { memberShellProps } from '@/server/shell/member-shell'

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
  // Send a signed-out visitor back to the page they asked for, not always to /dashboard.
  const path = (await headers()).get('x-pathname')
  const user = await requireUser(path?.startsWith('/dashboard') ? path : '/dashboard')
  const shell = await memberShellProps(user)

  return (
    <>
      <SkipLink />
      <AppShell user={user} {...shell}>
        {children}
      </AppShell>
    </>
  )
}
