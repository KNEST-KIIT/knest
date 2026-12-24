import { redirect } from 'next/navigation'
import { JoinFlow } from '@/components/community/join-flow'
import { requireOnboardedUser } from '@/server/auth/guards'
import { COMMUNITY_HOME } from '@/server/community/page'
import { getMyState } from '@/server/community/service'

export const metadata = { title: 'Join the community' }
export const dynamic = 'force-dynamic'

export default async function JoinCommunityPage() {
  const user = await requireOnboardedUser('/dashboard/community/join')
  if (await getMyState(user.id)) redirect(COMMUNITY_HOME)
  return (
    <div className="mx-auto min-h-[60vh] max-w-4xl px-6 py-10 md:px-10 md:py-16">
      <JoinFlow />
    </div>
  )
}
