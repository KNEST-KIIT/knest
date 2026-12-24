import { headers } from 'next/headers'
import { SiteFooter } from '@/components/layout/site-footer'
import { SiteHeader } from '@/components/layout/site-header'
import { SkipLink } from '@/components/layout/skip-link'
import { AppShell } from '@/components/shell/app-shell'
import { getSessionUser } from '@/server/auth/guards'
import { countUnread } from '@/server/notifications/actions'
import { isMemberUsefulPath, memberShellProps } from '@/server/shell/member-shell'
import SiteDocument, { getBaseMetadata } from '@/components/layout/site-document'
import type { Metadata } from 'next'

/**
 * Every public page gets a self-referencing canonical resolved against metadataBase and the page's
 * own path ("./"), so query strings (filters, search, tracking) never become separate URLs. A page
 * that sets its own alternates overrides this. Resolved per request so SITE_URL applies at run time.
 */
export function generateMetadata(): Metadata {
  return { ...getBaseMetadata(), alternates: { canonical: './' } }
}

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  // Decides the chrome. Nothing on a public page is gated by it, and visitors (including search
  // engines, which are always signed out) get exactly the marketing header and footer as before.
  const user = await getSessionUser()

  // A signed-in member browsing programs, mentors or events stays inside the product shell.
  if (user && isMemberUsefulPath((await headers()).get('x-pathname'))) {
    const shell = await memberShellProps(user)
    return (
      <SiteDocument>
        <SkipLink />
        <AppShell user={user} {...shell}>
          {children}
        </AppShell>
      </SiteDocument>
    )
  }

  const unreadCount = user ? await countUnread(user.id) : 0
  return (
    <SiteDocument>
      <SkipLink />
      <SiteHeader signedIn={Boolean(user)} unreadCount={unreadCount} />
      <main id="main">{children}</main>
      <SiteFooter />
    </SiteDocument>
  )
}
