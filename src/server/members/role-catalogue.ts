import { ADMIN_AREAS, canAccessArea, type AdminArea, type StaffRole } from '@/server/auth/roles'

/** What each staff role is for, in plain words, shown beside the role wherever one is chosen. */
export const ROLE_CATALOGUE: { role: StaffRole; label: string; summary: string }[] = [
  { role: 'super_admin', label: 'Super admin', summary: 'Everything: people and roles, analytics, mail, audit trail and settings. Keep at least two.' },
  { role: 'program_manager', label: 'Program manager', summary: 'Runs programs and decides on applications, event headcount and flagged documents.' },
  { role: 'reviewer', label: 'Reviewer', summary: 'Reads and scores applications. Cannot export applicant data.' },
  { role: 'content_admin', label: 'Content admin', summary: 'Publishes pages, articles and events; answers enquiries and handles community reports.' },
  { role: 'startup_manager', label: 'Startup manager', summary: 'Maintains startup profiles in the content console.' },
  { role: 'mentor_manager', label: 'Mentor manager', summary: 'Maintains mentor profiles and vetting.' },
  { role: 'lab_admin', label: 'Lab admin', summary: 'Runs labs, hours and bookings, and the infrastructure content.' },
]

export const AREA_LABELS: Record<AdminArea, string> = {
  content: 'Content',
  programs: 'Programs',
  applications: 'Applications',
  startups: 'Startups',
  mentors: 'Mentors',
  infrastructure: 'Labs and infrastructure',
  users: 'People and roles',
  enquiries: 'Enquiries',
  audit: 'Audit trail',
  settings: 'Settings',
  analytics: 'Analytics',
  mail: 'Mail',
  moderation: 'Community moderation',
  events: 'Events',
  interest: 'Program interest',
  documents: 'Document screening',
  access: 'Incubation rooms',
  notices: 'Notices',
  hackathons: 'Hackathons',
}

/** The areas a role can open, in a stable order, derived from the one access table so the two cannot drift. */
export function areasFor(role: StaffRole): AdminArea[] {
  return (Object.keys(ADMIN_AREAS) as AdminArea[]).filter((area) => canAccessArea(role, area))
}

export function roleLabel(role: string): string {
  return ROLE_CATALOGUE.find((r) => r.role === role)?.label ?? role
}
