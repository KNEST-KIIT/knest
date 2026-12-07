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
  faculty: 'Faculty',
  other: 'Member',
}

/** A staff role in words, e.g. "Program manager". */
export function staffRoleLabel(role: string): string {
  return STAFF_LABELS[role] ?? 'Team'
}

/** A stage in words, or null when the account has none. */
export function stageLabel(stage: string | null | undefined): string | null {
  return stage ? (STAGE_LABELS[stage] ?? null) : null
}

/** "Founder · Building an MVP": the line under the name. Only states what the account actually holds. */
export function identityLine(platformRole: string, journeyStage: string | null, staffRole?: string | null): string {
  // Staff are named by their staff role first: that, not "Member", is what they are here.
  if (staffRole) return `Staff · ${STAFF_LABELS[staffRole] ?? 'Team'}`
  const role = ROLE_LABELS[platformRole] ?? 'Member'
  const stage = journeyStage ? STAGE_LABELS[journeyStage] : null
  return stage ? `${role} · ${stage}` : role
}

/** What the staff console links to, already filtered to what this role may open. */
export type StaffLink = { href: string; label: string }

const STAFF_ICONS: Record<string, IconName> = {
  '/admin/overview': 'home',
  '/admin/applications': 'file',
  '/admin/events': 'calendar',
  '/admin/documents': 'shield',
  '/admin/interest': 'bell',
  '/admin/enquiries': 'help',
  '/admin/moderation': 'shield',
  '/admin/members': 'users',
  '/admin/labs': 'flask',
  '/admin/audit': 'book',
  '/admin/analytics': 'compass',
  '/admin/mail': 'bell',
  '/admin/settings': 'sliders',
  '/admin/access': 'lock',
  '/admin/hackathons': 'flask',
  '/admin/ventures': 'compass',
  '/admin/notices': 'bell',
}

/** The staff console as a shell nav. The first four items double as the phone tab bar. */
export function staffNav(links: StaffLink[], managesContent: boolean): ShellNavSection[] {
  const items: ShellNavItem[] = links.map((link, index) => ({
    href: link.href,
    label: link.label,
    icon: STAFF_ICONS[link.href] ?? 'file',
    exact: link.href === '/admin/overview',
    tab: index < 4,
  }))
  const elsewhere: ShellNavItem[] = [{ href: '/dashboard', label: 'My dashboard', icon: 'user' }]
  if (managesContent) elsewhere.unshift({ href: '/admin', label: 'Content management', icon: 'external', exact: true })
  return [
    { label: 'Console', items },
    { label: 'Elsewhere', items: elsewhere },
  ]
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
  workspace.push({ href: '/dashboard/ventures', label: 'My ventures', icon: 'compass' })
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
