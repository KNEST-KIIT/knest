import Link from 'next/link'
import { Avatar, Tag } from '@/components/ui'
import { timeAgo } from '@/lib/community/time'
import type { PostView } from '@/server/community/service'
import { MessageIcon } from './icons'
import { PostBody } from './post-body'
import { Reactions } from './reactions'
import { SafetyMenu } from './safety-menu'

/** The byline: who, when, and the quiet badges. Used above a post and above each reply. */
export function Byline({ post, now }: { post: PostView; now: number }) {
  return (
    <div className="flex items-center gap-2">
      <Avatar name={post.authorName} size="sm" />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[length:var(--text-small)]">
          <span className="font-semibold text-[var(--color-ink)]">{post.authorName}</span>
          {post.newHere && <Tag tone="signal">New here</Tag>}
        </p>
        <p className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
          {post.authorSchool ? `${post.authorSchool} · ` : ''}
          <time dateTime={post.createdAt.toISOString()}>{timeAgo(post.createdAt, now)}</time>
          {post.editedAt ? ' · edited' : ''}
        </p>
      </div>
    </div>
  )
}

/** A thread in a list: title, a short excerpt, reply count and the byline. The whole card leads to the thread. */
export function PostSummary({ post, now, showChannel = false }: { post: PostView; now: number; showChannel?: boolean }) {
  const href = `/dashboard/community/p/${post.id}`
  const excerpt = post.body.length > 240 ? `${post.body.slice(0, 239).trimEnd()}…` : post.body
  return (
    <article className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white p-3">
      <Byline post={post} now={now} />
      <h3 className="mt-2 font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-medium leading-snug">
        <Link href={href} className="underline-offset-4 hover:underline focus-visible:outline-none focus-visible:underline focus-visible:decoration-2">
          {post.title ?? (excerpt.split('\n')[0] || 'Untitled thread')}
        </Link>
      </h3>
      {post.title && <p className="mt-1 text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{excerpt.replace(/\s+/g, ' ')}</p>}
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
        <span className="inline-flex items-center gap-1">
          <MessageIcon />
          {post.replyCount === 0 ? 'No replies yet' : post.replyCount === 1 ? '1 reply' : `${post.replyCount} replies`}
        </span>
        {showChannel && <span>in {post.channelName}</span>}
      </p>
    </article>
  )
}

/** A full post or reply: byline, body, reactions and the report, block or delete menu. */
export function PostFull({ post, now, as = 'article', heading }: { post: PostView; now: number; as?: 'article' | 'li'; heading?: boolean }) {
  const Wrapper = as
  return (
    <Wrapper className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <Byline post={post} now={now} />
        <SafetyMenu targetType="post" targetId={post.id} memberId={post.authorId} memberName={post.authorName} mine={post.mine} />
      </div>
      {heading && post.title && (
        <h1 className="mt-3 font-[family-name:var(--font-display)] text-[length:var(--text-title)] font-medium leading-tight">{post.title}</h1>
      )}
      <PostBody body={post.body} className="mt-3" />
      <div className="mt-3">
        <Reactions postId={post.id} initial={post.reactions} />
      </div>
    </Wrapper>
  )
}
