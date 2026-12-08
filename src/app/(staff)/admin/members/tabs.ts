import type { TabItem } from '@/components/admin'

/**
 * The two views of "People and access", shared so both show the same tabs in the same order. Incubation rooms
 * has its own place in the sidebar, so it is not repeated here as a tab that leaves this section.
 */
export function memberTabs(counts?: { accounts?: number; staff?: number }): TabItem[] {
  return [
    { href: '/admin/members', label: 'All accounts', count: counts?.accounts },
    { href: '/admin/members/staff', label: 'Staff and roles', count: counts?.staff },
  ]
}
