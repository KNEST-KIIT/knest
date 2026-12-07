import { CommandPalette } from '@/components/admin/command-palette'
import { SkipLink } from '@/components/layout/skip-link'
import { AppShell } from '@/components/shell/app-shell'
import { staffNav } from '@/components/shell/nav-config'
import { requireStaff } from '@/server/auth/guards'
import { canAccessArea, type AdminArea } from '@/server/auth/roles'
import { isCommunityEnabled, isLabBookingEnabled } from '@/server/features'
import { countUnread } from '@/server/notifications/actions'

/**
 * The staff console for operational views that don't fit inside Payload's own admin app
 * (applications live in the app schema, not cms — spec §32). It is the same product shell the
 * members use, tagged "Staff console", so there is one set of navigation habits. Payload keeps
 * its own chrome: pretending to be seamlessly integrated would be more misleading than an
 * honest link out to it.
 *
 * The navigation lists only what this role may open; a screen it cannot open is not shown.
 */
const NAV: { href: string; label: string; area: AdminArea | null }[] = [
  { href: '/admin/overview', label: 'Overview', area: null },
  { href: '/admin/applications', label: 'Applications', area: 'applications' },
  { href: '/admin/events', label: 'Events', area: 'events' },
  { href: '/admin/documents', label: 'Document screening', area: 'documents' },
  { href: '/admin/interest', label: 'Program interest', area: 'interest' },
  { href: '/admin/enquiries', label: 'Enquiries', area: 'enquiries' },
  { href: '/admin/moderation', label: 'Moderation', area: 'moderation' },
  { href: '/admin/members', label: 'People and access', area: 'users' },
  { href: '/admin/labs', label: 'Labs', area: 'infrastructure' },
  { href: '/admin/access', label: 'Incubation rooms', area: 'access' },
  { href: '/admin/hackathons', label: 'Hackathons', area: 'hackathons' },
  { href: '/admin/ventures', label: 'Student ventures', area: 'content' },
  { href: '/admin/notices', label: 'Notices', area: 'notices' },
  { href: '/admin/audit', label: 'Audit trail', area: 'audit' },
  { href: '/admin/analytics', label: 'Analytics', area: 'analytics' },
  { href: '/admin/mail', label: 'Mail', area: 'mail' },
  { href: '/admin/settings', label: 'Settings', area: 'settings' },
]

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff()
  const labs = isLabBookingEnabled()
  const items = NAV.filter((item) => (item.area === null || canAccessArea(staff.staffRole, item.area)) && (item.href !== '/admin/labs' || labs) && (item.href !== '/admin/moderation' || isCommunityEnabled()))
  const managesContent = (['content', 'programs', 'startups', 'mentors', 'infrastructure'] as const).some((area) => canAccessArea(staff.staffRole, area))
  const unreadCount = await countUnread(staff.id)

  return (
    <>
      <SkipLink />
      <AppShell
        user={staff}
        unreadCount={unreadCount}
        sections={staffNav(items.map(({ href, label }) => ({ href, label })), managesContent)}
        homeHref="/admin/overview"
        areaLabel="Staff console"
        navLabel="Admin"
        headerExtra={<CommandPalette links={items.map(({ href, label }) => ({ href, label }))} />}
      >
        <div className="mx-auto w-full max-w-7xl px-3 py-6 sm:px-5 lg:py-8">{children}</div>
      </AppShell>
    </>
  )
}
