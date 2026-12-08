import Link from 'next/link'
import { ArrowLeftIcon } from '@/components/community/icons'
import { Thread } from '@/components/community/thread'
import { Heading } from '@/components/ui'
import { requireOnboardedUser } from '@/server/auth/guards'
import { getThread } from '@/server/community/connections'
import { unwrap } from '@/server/community/page'

export const metadata = { title: 'Conversation' }
export const dynamic = 'force-dynamic'

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await requireOnboardedUser(`/dashboard/community/messages/${id}`)
  const data = unwrap(await getThread(id, null))
  return (
    <div className="mx-auto max-w-3xl px-6 py-10 md:px-10 md:py-16 space-y-6">
      <div>
        <Link href="/dashboard/community/messages" className="inline-flex min-h-[44px] items-center gap-1 text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4">
          <ArrowLeftIcon />
          Messages
        </Link>
        <Heading as="h1" size="title" className="mt-1 [overflow-wrap:anywhere]">
          {data.thread.other.name}
        </Heading>
        {data.thread.other.school && <p className="text-[var(--color-ink-soft)]">{data.thread.other.school}</p>}
      </div>
      <Thread
        id={data.thread.id}
        otherId={data.thread.other.id}
        otherName={data.thread.other.name}
        introNote={data.thread.introNote}
        introFromMe={data.thread.introFromMe}
        initialClosed={data.thread.closed}
        initialMessages={data.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }))}
        initialCursor={data.cursor}
      />
    </div>
  )
}
