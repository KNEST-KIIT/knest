import type { TabItem } from '@/components/admin'

/** The three views of "People and access", shared so every one of them shows the same tabs in the same order. */
export function memberTabs(counts?: { accounts?: number; staff?: number }): TabItem[] {
  return [
    { href: '/admin/members', label: 'All accounts', count: counts?.accounts },
    { href: '/admin/members/staff', label: 'Staff and roles', count: counts?.staff },
    { href: '/admin/members/access', label: 'Student access' },
  ]
}
