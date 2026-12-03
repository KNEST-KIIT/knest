import Link from 'next/link'
import { ArrowLeftIcon } from '@/components/community/icons'
import { ProfileEditor } from '@/components/community/profile-editor'
import { Heading } from '@/components/ui'
import { requireOnboardedUser } from '@/server/auth/guards'
import { getMyCard } from '@/server/community/directory'
import { unwrap } from '@/server/community/page'

export const metadata = { title: 'Your co-founder card' }
export const dynamic = 'force-dynamic'

export default async function ProfilePage() {
  await requireOnboardedUser('/dashboard/community/profile')
  const { card } = unwrap(await getMyCard())
  return (
    <div className="mx-auto max-w-5xl px-6 py-10 md:px-10 md:py-16 space-y-8">
      <div>
        <Link href="/dashboard/community/members" className="inline-flex min-h-[44px] items-center gap-1 text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4">
          <ArrowLeftIcon />
          Members
        </Link>
        <Heading as="h1" size="title" className="mt-1">
          Your co-founder card
        </Heading>
        <p className="mt-2 max-w-[56ch] text-[var(--color-ink-soft)]">Say what you are building and who you want beside you. A clear card gets better intros.</p>
      </div>
      <ProfileEditor initial={card} />
    </div>
  )
}
