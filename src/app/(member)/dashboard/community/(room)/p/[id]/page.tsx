import Link from 'next/link'
import { Composer } from '@/components/community/composer'
import { ArrowLeftIcon } from '@/components/community/icons'
import { PostFull } from '@/components/community/post-card'
import { ButtonLink, Heading } from '@/components/ui'
import { nowMs } from '@/lib/clock'
import { unwrap } from '@/server/community/page'
import { getThread } from '@/server/community/service'

export const metadata = { title: 'Community thread' }
export const dynamic = 'force-dynamic'

export default async function ThreadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ after?: string }> }) {
  const { id } = await params
  const { after } = await searchParams
  const thread = unwrap(await getThread(id, after ?? null))
  const now = nowMs()
  const { post, replies } = thread

  return (
    <div className="mx-auto max-w-4xl px-6 py-10 md:px-10 md:py-16 space-y-8">
      <div>
        <Link href={`/dashboard/community/c/${post.channelSlug}`} className="inline-flex min-h-[44px] items-center gap-1 text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4">
          <ArrowLeftIcon />
          {post.channelName}
        </Link>
      </div>

      {!post.title && <h1 className="sr-only">Thread by {post.authorName} in {post.channelName}</h1>}
      <PostFull post={post} now={now} heading />

      <section aria-labelledby="replies" className="space-y-4">
        <Heading as="h2" size="heading">
          <span id="replies">{post.replyCount === 0 ? 'Replies' : post.replyCount === 1 ? '1 reply' : `${post.replyCount} replies`}</span>
        </Heading>
        {replies.length === 0 ? (
          <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-line-strong)] bg-[var(--color-paper-soft)] p-3 text-[var(--color-ink-soft)]">
            No replies yet. If you know something that would help, you can be the first. Say what worked for you, or ask what they have tried.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {replies.map((reply) => (
              <PostFull key={reply.id} post={reply} now={now} as="li" />
            ))}
          </ul>
        )}
        {thread.nextCursor && (
          <ButtonLink href={`/dashboard/community/p/${post.id}?after=${encodeURIComponent(thread.nextCursor)}`} variant="secondary">
            More replies
          </ButtonLink>
        )}
      </section>

      {thread.channelArchived ? (
        <p className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-3">This channel is closed to new replies.</p>
      ) : (
        <section aria-labelledby="reply-heading">
          <Heading as="h2" size="heading" className="mb-3">
            <span id="reply-heading">Write a reply</span>
          </Heading>
          <Composer mode="reply" postId={post.id} />
        </section>
      )}
    </div>
  )
}
