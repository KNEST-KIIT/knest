import type { IconName } from './icons'

/** One destination in the signed-in shell. Plain data, so it crosses the server/client boundary. */
export type ShellNavItem = {
  href: string
  label: string
  /** Optional compact label for the phone bottom bar when the full label would truncate cleanly. */
  shortLabel?: string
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

/** Where each staff screen sits in the rail. A screen not listed here goes under Work. */
const STAFF_GROUPS: { label: string; hrefs: string[] }[] = [
  { label: 'Work', hrefs: ['/admin/overview', '/admin/applications', '/admin/hackathons', '/admin/events', '/admin/enquiries', '/admin/documents', '/admin/interest', '/admin/moderation'] },
  { label: 'People', hrefs: ['/admin/members', '/admin/access', '/admin/labs'] },
  { label: 'Communicate', hrefs: ['/admin/notices', '/admin/mail'] },
  { label: 'Content', hrefs: ['/admin/ventures'] },
  { label: 'Insight and system', hrefs: ['/admin/analytics', '/admin/audit', '/admin/settings'] },
]

/** The everyday screens, in order, that become the phone tab bar (the first four this role can open). */
const STAFF_TAB_PRIORITY = ['/admin/overview', '/admin/applications', '/admin/members', '/admin/notices', '/admin/enquiries', '/admin/hackathons', '/admin/access']

/**
 * The staff console as a shell nav, grouped by what the work is so seventeen screens read as five short lists.
 * A role sees only the screens it may open, so a group with nothing in it is left out. The content manager
 * sits in the Content group beside the other public-content screen, not under "Elsewhere".
 */
const STAFF_SHORT_LABELS: Record<string, string> = {
  '/admin/members': 'People',
}

export function staffNav(links: StaffLink[], managesContent: boolean): ShellNavSection[] {
  const allowed = new Set(links.map((l) => l.href))
  const tabs = new Set(STAFF_TAB_PRIORITY.filter((href) => allowed.has(href)).slice(0, 4))
  const toItem = (link: StaffLink): ShellNavItem => ({
    href: link.href,
    label: link.label,
    shortLabel: STAFF_SHORT_LABELS[link.href],
    icon: STAFF_ICONS[link.href] ?? 'file',
    exact: link.href === '/admin/overview',
    tab: tabs.has(link.href),
  })
  const placed = new Set(STAFF_GROUPS.flatMap((g) => g.hrefs))
  const sections: ShellNavSection[] = STAFF_GROUPS.map((group) => ({
    label: group.label,
    items: [
      ...links.filter((l) => group.hrefs.includes(l.href)).sort((a, b) => group.hrefs.indexOf(a.href) - group.hrefs.indexOf(b.href)).map(toItem),
      ...(group.label === 'Work' ? links.filter((l) => !placed.has(l.href)).map(toItem) : []),
      ...(group.label === 'Content' && managesContent ? [{ href: '/admin', label: 'Content management', icon: 'external' as const, exact: true }] : []),
    ],
  })).filter((section) => section.items.length > 0)
  sections.push({ label: 'Elsewhere', items: [{ href: '/dashboard', label: 'My dashboard', icon: 'user' }] })
  return sections
}

/**
 * The member's destinations. Feature flags decide whether Labs and Community exist at all, so a switched-off
 * module never shows as a dead link. "Explore" points at the public catalogue, which is still one click away
 * but no longer the chrome around everything the member does.
 */
export function memberNav(flags: { labs: boolean; community: boolean; runsLabs?: boolean; staff?: boolean; judges?: boolean; platformRole?: string }): ShellNavSection[] {
  // Only the roles that apply to programs, or build ventures, see those entries; investors and mentors are not asked to.
  const role = flags.platformRole ?? 'student'
  const applies = role === 'student' || role === 'founder' || role === 'other'
  const builds = applies || role === 'alumni'
  const workspace: ShellNavItem[] = [
    { href: '/dashboard', label: 'Home', icon: 'home', exact: true, tab: true },
    ...(applies ? [{ href: '/dashboard/applications', label: 'Applications', icon: 'file' as const, tab: true }] : []),
    ...(applies ? [{ href: '/dashboard/mentor-requests', label: 'Mentor requests', icon: 'users' as const }] : []),
    ...(role === 'mentor' ? [{ href: '/dashboard/mentor-requests', label: 'Mentoring requests', icon: 'users' as const, tab: true }] : []),
    { href: '/dashboard/library', label: 'Library', icon: 'book', tab: true },
    { href: '/dashboard/events', label: 'My events', icon: 'calendar', tab: true },
  ]
  if (builds) {
    workspace.push({ href: '/dashboard/ventures', label: 'My ventures', icon: 'compass' })
    workspace.push({ href: '/dashboard/public-profile', label: 'Public profile', icon: 'user' })
  }
  if (flags.judges) workspace.push({ href: '/dashboard/judging', label: 'Judging', icon: 'check' })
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
