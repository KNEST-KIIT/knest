import type { IconName } from './icons'

/** One destination in the signed-in shell. Plain data, so it crosses the server/client boundary. */
export type ShellNavItem = {
  href: string
  label: string
  icon: IconName
  /** Match the path exactly (Home), rather than as a prefix. */
  exact?: boolean
  /** Appears in the mobile tab bar. At most four items carry this; the rest live behind "More". */
  tab?: boolean
}

export type ShellNavSection = { label: string; items: ShellNavItem[] }

const STAGE_LABELS: Record<string, string> = {
  exploring: 'Exploring',
  idea: 'Idea stage',
  validation: 'Validating',
  mvp: 'Building an MVP',
  early_revenue: 'Early revenue',
  scaling: 'Scaling',
  established: 'Established',
}

const STAFF_LABELS: Record<string, string> = {
  reviewer: 'Reviewer',
  content_admin: 'Content admin',
  program_manager: 'Program manager',
  startup_manager: 'Startup manager',
  mentor_manager: 'Mentor manager',
  lab_admin: 'Lab admin',
  super_admin: 'Super admin',
}

const ROLE_LABELS: Record<string, string> = {
  student: 'Student',
  founder: 'Founder',
  mentor: 'Mentor',
  investor: 'Investor',
  alumni: 'Alumni',
  partner: 'Partner',
  other: 'Member',
}

/** "Founder · Building an MVP": the line under the name. Only states what the account actually holds. */
export function identityLine(platformRole: string, journeyStage: string | null, staffRole?: string | null): string {
  // Staff are named by their staff role first: that, not "Member", is what they are here.
  if (staffRole) return `Staff · ${STAFF_LABELS[staffRole] ?? 'Team'}`
  const role = ROLE_LABELS[platformRole] ?? 'Member'
  const stage = journeyStage ? STAGE_LABELS[journeyStage] : null
  return stage ? `${role} · ${stage}` : role
}

/**
 * The member's destinations. Feature flags decide whether Labs and Community exist at all, so a switched-off
 * module never shows as a dead link. "Explore" points at the public catalogue, which is still one click away
 * but no longer the chrome around everything the member does.
 */
export function memberNav(flags: { labs: boolean; community: boolean; runsLabs?: boolean; staff?: boolean }): ShellNavSection[] {
  const workspace: ShellNavItem[] = [
    { href: '/dashboard', label: 'Home', icon: 'home', exact: true, tab: true },
    { href: '/dashboard/applications', label: 'Applications', icon: 'file', tab: true },
    { href: '/dashboard/library', label: 'Library', icon: 'book', tab: true },
    { href: '/dashboard/events', label: 'My events', icon: 'calendar', tab: true },
  ]
  if (flags.labs) workspace.push({ href: '/dashboard/lab-booking', label: 'Labs', icon: 'flask' })
  if (flags.runsLabs) workspace.push({ href: '/dashboard/lab-staff', label: 'Lab console', icon: 'flask' })
  if (flags.community) workspace.push({ href: '/dashboard/community', label: 'Community', icon: 'users' })

  const explore: ShellNavItem[] = [
    { href: '/programs', label: 'Programs', icon: 'compass' },
    { href: '/mentors', label: 'Mentors', icon: 'mic' },
    { href: '/events', label: 'Browse events', icon: 'calendar' },
    { href: '/hackathons', label: 'Hackathons', icon: 'flask' },
  ]

  const sections: ShellNavSection[] = [
    { label: 'Workspace', items: workspace },
    { label: 'Explore', items: explore },
  ]
  // Staff reach the console from the rail, not only from the account menu.
  if (flags.staff) sections.push({ label: 'Staff', items: [{ href: '/admin/overview', label: 'Staff console', icon: 'shield' }] })
  return sections
}
