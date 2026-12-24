import { Inbox, type InboxItem } from '@/components/community/inbox'
import { ButtonLink, EmptyState, Heading } from '@/components/ui'
import { requireOnboardedUser } from '@/server/auth/guards'
import { listConversations } from '@/server/community/connections'
import { unwrap } from '@/server/community/page'

export const metadata = { title: 'Messages' }
export const dynamic = 'force-dynamic'

export default async function MessagesPage() {
  await requireOnboardedUser('/dashboard/community/messages')
  const { conversations } = unwrap(await listConversations())
  const items: InboxItem[] = conversations.map((c) => ({
    id: c.id,
    otherName: c.other.name,
    preview: c.lastMessage?.preview ?? null,
    mine: c.lastMessage?.mine ?? false,
    at: (c.lastMessage?.at ?? c.activityAt).toISOString(),
    unread: c.unread,
    closed: c.closed,
  }))
  return (
    <div className="mx-auto max-w-4xl px-6 py-10 md:px-10 md:py-16 space-y-8">
      <div>
        <Heading as="h1" size="title">
          Messages
        </Heading>
        <p className="mt-2 max-w-[56ch] text-[var(--color-ink-soft)]">Private conversations with members who accepted your intro, or whose intro you accepted.</p>
      </div>
      {items.length === 0 ? (
        <EmptyState
          heading="No conversations yet"
          body="You can message someone once an intro between you is accepted. Browse members, send one short intro, and the conversation opens here."
          action={<ButtonLink href="/dashboard/community/members">Find a co-founder</ButtonLink>}
          className="min-h-[40vh]"
        />
      ) : (
        <Inbox initial={items} />
      )}
    </div>
  )
}
