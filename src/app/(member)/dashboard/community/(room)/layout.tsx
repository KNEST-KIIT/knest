import { redirect } from 'next/navigation'
import { EmptyState } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { isSuspended } from '@/lib/community/rules'
import { CommunityNav } from '@/components/community/community-nav'
import { requireOnboardedUser } from '@/server/auth/guards'
import { getCommunityBadges } from '@/server/community/connections'
import { COMMUNITY_JOIN } from '@/server/community/page'
import { getMyState } from '@/server/community/service'

/**
 * Everything in the room needs a joined member in good standing. Someone who has not joined goes to the join
 * gate; someone suspended sees why and when it ends, instead of the room.
 */
export default async function RoomLayout({ children }: { children: React.ReactNode }) {
  const user = await requireOnboardedUser('/dashboard/community')
  const state = await getMyState(user.id)
  if (!state) redirect(COMMUNITY_JOIN)
  if (isSuspended(state, new Date()) && state.suspendedUntil) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-10 md:px-10 md:py-16">
        <EmptyState
          heading="Your community access is paused"
          body={`A moderator paused your access until ${formatDate(state.suspendedUntil)}. Check your notifications for the reason. If you think this is a mistake, write to us through the contact page.`}
        />
      </div>
    )
  }
  const badges = await getCommunityBadges(user.id)
  return (
    <>
      <CommunityNav newIntros={badges?.newIntros ?? 0} unreadMessages={badges?.unreadMessages ?? 0} />
      {children}
    </>
  )
}
