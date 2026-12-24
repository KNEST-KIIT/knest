import type { TabItem } from '@/components/admin'

/** The three views of room access, shared so every one shows the same tabs in the same order. */
export function accessTabs(counts?: { types?: number; rooms?: number; students?: number }): TabItem[] {
  return [
    { href: '/admin/access', label: 'Incubation rooms', count: counts?.types },
    { href: '/admin/access/rooms', label: 'Room spaces', count: counts?.rooms },
    { href: '/admin/access/students', label: 'Students', count: counts?.students },
  ]
}
