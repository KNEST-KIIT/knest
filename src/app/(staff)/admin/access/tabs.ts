import type { TabItem } from '@/components/admin'

/** The three views of room access, shared so every one shows the same tabs in the same order. */
export function accessTabs(counts?: { types?: number; rooms?: number; students?: number }): TabItem[] {
  return [
    { href: '/admin/access', label: 'Access types', count: counts?.types },
    { href: '/admin/access/rooms', label: 'Rooms', count: counts?.rooms },
    { href: '/admin/access/students', label: 'Students', count: counts?.students },
  ]
}
