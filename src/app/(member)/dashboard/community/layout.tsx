import { notFound } from 'next/navigation'
import { requireOnboardedUser } from '@/server/auth/guards'
import { isCommunityEnabled } from '@/server/features'

/**
 * The flag check lives in a layout, not in each page: a layout runs before any page streams, so while the
 * community is off every route under it answers with a real 404 status, not a 200 with a not-found body.
 */
export default async function CommunityLayout({ children }: { children: React.ReactNode }) {
  if (!isCommunityEnabled()) notFound()
  await requireOnboardedUser('/dashboard/community')
  return children
}
