import { notFound } from 'next/navigation'
import { requireAdminArea } from '@/server/auth/guards'
import { isCommunityEnabled } from '@/server/features'

/** The permission and feature checks live in a layout so a role without access gets a real 404 status. */
export default async function ModerationLayout({ children }: { children: React.ReactNode }) {
  if (!isCommunityEnabled()) notFound()
  await requireAdminArea('moderation')
  return children
}
