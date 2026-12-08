import Link from 'next/link'
import { Composer } from '@/components/community/composer'
import { ArrowLeftIcon } from '@/components/community/icons'
import { PostSummary } from '@/components/community/post-card'
import { ButtonLink, EmptyState, Heading } from '@/components/ui'
import { nowMs } from '@/lib/clock'
import { unwrap } from '@/server/community/page'
import { listPosts } from '@/server/community/service'

export const dynamic = 'force-dynamic'

const STARTERS: Record<string, { heading: string; body: string; placeholder?: string }> = {
  introductions: { heading: 'No introductions yet', body: 'Introductions are how a room of strangers becomes a room of builders. Say who you are, what you are building and what you need.', placeholder: 'I am building ___. I need ___. Ask me about ___.' },
  'ask-the-community': { heading: 'No questions yet', body: 'Ask anything about building: a tool choice, a stuck bug, how to talk to a first customer. Say what you have already tried, and you will get better answers.' },
  'show-and-tell': { heading: 'Nothing shown yet', body: 'Share something you made or shipped, however small. A screenshot description, a link, and what you learned is plenty.' },
  'cofounders-and-teammates': { heading: 'No one is looking yet', body: 'Looking for a cofounder, or offering your skills to a team? Say what you can do and what kind of project you want.' },
  'opportunities-and-events': { heading: 'No opportunities posted yet', body: 'Know a hackathon, grant, programme or meetup worth sharing? Post the link and who it is for.' },
  meta: { heading: 'No notes about the community yet', body: 'Suggestions, bugs and questions about how this community works go here.' },
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return { title: `Community: ${slug.replace(/-/g, ' ')}` }
}

export default async function ChannelPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ before?: string }> }) {
  const { slug } = await params
  const { before } = await searchParams
  const data = unwrap(await listPosts(slug, before ?? null))
  const now = nowMs()
  const starter = STARTERS[slug] ?? { heading: 'No threads yet', body: 'Be the first to start one.' }

  return (
    <div className="mx-auto max-w-4xl px-6 py-10 md:px-10 md:py-16 space-y-8">
      <div>
        <Link href="/dashboard/community" className="inline-flex min-h-[44px] items-center gap-1 text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4">
          <ArrowLeftIcon />
          Community
        </Link>
        <Heading as="h1" size="title" className="mt-1">
          {data.channel.name}
        </Heading>
        <p className="mt-2 max-w-[56ch] text-[var(--color-ink-soft)]">{data.channel.description}</p>
      </div>

      {data.channel.archived ? (
        <p className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-3">This channel is closed to new posts. You can still read it.</p>
      ) : (
        <Composer mode="post" channelSlug={data.channel.slug} channelName={data.channel.name} collapsed={data.posts.length > 0} placeholder={starter.placeholder} />
      )}

      {data.posts.length === 0 ? (
        <EmptyState heading={starter.heading} body={starter.body} className="min-h-[50vh]" />
      ) : (
        <section aria-label={`Threads in ${data.channel.name}`}>
          <ul className="flex flex-col gap-3">
            {data.posts.map((post) => (
              <li key={post.id}>
                <PostSummary post={post} now={now} />
              </li>
            ))}
          </ul>
          {data.nextCursor && (
            <div className="mt-6">
              <ButtonLink href={`/dashboard/community/c/${data.channel.slug}?before=${encodeURIComponent(data.nextCursor)}`} variant="secondary">
                Older threads
              </ButtonLink>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
