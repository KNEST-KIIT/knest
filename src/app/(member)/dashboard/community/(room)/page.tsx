import Link from 'next/link'
import { Composer } from '@/components/community/composer'
import { PostSummary } from '@/components/community/post-card'
import { PostBody } from '@/components/community/post-body'
import { ButtonLink, Heading } from '@/components/ui'
import { nowMs } from '@/lib/clock'
import { timeAgo } from '@/lib/community/time'
import { unwrap } from '@/server/community/page'
import { getHome } from '@/server/community/service'

export const metadata = { title: 'Community' }
export const dynamic = 'force-dynamic'

const INTRO_TEMPLATE = 'I am building ___. I need ___. Ask me about ___.'

export default async function CommunityHomePage() {
  const home = unwrap(await getHome())
  const now = nowMs()
  const lead = home.lead

  return (
    <div className="mx-auto max-w-4xl px-6 py-10 md:px-10 md:py-16 space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Heading as="h1" size="title">
            Community
          </Heading>
          <p className="mt-2 max-w-[56ch] text-[var(--color-ink-soft)]">A small room for KIIT builders. Ask, show what you made, and find people to build with.</p>
        </div>
        <ButtonLink href="/dashboard/community/members" variant="secondary">
          Browse members
        </ButtonLink>
      </div>

      {/* The one thing that leads: this week's prompt, else the newest introduction, else an invitation to be first. */}
      <section aria-labelledby="lead" className="rounded-[var(--radius-lg)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-6 md:p-10 shadow-[var(--shadow-raised)]">
        <p className="text-[length:var(--text-micro)] font-bold uppercase tracking-[0.2em] text-[var(--color-signal)]">
          {lead?.kind === 'prompt' ? 'This week’s prompt' : lead ? 'Newest introduction' : 'Start here'}
        </p>
        {lead ? (
          <>
            <Heading as="h2" size="display" className="mt-2">
              <span id="lead">{lead.post.title ?? `${lead.post.authorName} says hello`}</span>
            </Heading>
            <PostBody body={lead.post.body.length > 400 ? `${lead.post.body.slice(0, 399).trimEnd()}…` : lead.post.body} className="mt-3 max-w-[60ch] text-lg" />
            <p className="mt-3 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              {lead.post.authorName} · {timeAgo(lead.post.createdAt, now)} · {lead.post.replyCount === 0 ? 'No replies yet' : `${lead.post.replyCount} ${lead.post.replyCount === 1 ? 'reply' : 'replies'}`}
            </p>
            <ButtonLink href={`/dashboard/community/p/${lead.post.id}`} className="mt-6">
              {lead.post.replyCount === 0 ? 'Be the first to reply' : 'Join the conversation'}
            </ButtonLink>
          </>
        ) : (
          <>
            <Heading as="h2" size="display" className="mt-2">
              <span id="lead">Be the first to say hello</span>
            </Heading>
            <p className="mt-3 max-w-[60ch] text-lg text-[var(--color-ink-soft)]">No one has introduced themselves yet. A good introduction fits in three lines:</p>
            <p className="mt-3 max-w-[60ch] rounded-[var(--radius-md)] bg-[var(--color-paper-soft)] p-3 font-[family-name:var(--font-mono)] text-[length:var(--text-small)]">{INTRO_TEMPLATE}</p>
            <div className="mt-6">
              <Composer mode="post" channelSlug="introductions" channelName="Introductions" collapsed hint="Say who you are, what you are building and what you need." placeholder={INTRO_TEMPLATE} />
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="channels">
        <Heading as="h2" size="heading">
          <span id="channels">Channels</span>
        </Heading>
        <ul className="mt-4 divide-y divide-[var(--color-line)] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)]">
          {home.channels.map((c) => (
            <li key={c.id}>
              <Link href={`/dashboard/community/c/${c.slug}`} className="flex min-h-[44px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 hover:bg-[var(--color-paper-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-signal)]">
                <span>
                  <span className="block font-semibold">{c.name}</span>
                  <span className="block text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{c.description}</span>
                </span>
                <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                  {c.lastActivityAt ? `Last activity ${timeAgo(c.lastActivityAt, now)}` : 'No posts yet. Start it.'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {home.needsAnswer.length > 0 && (
        <section aria-labelledby="needs">
          <Heading as="h2" size="heading">
            <span id="needs">Needs an answer</span>
          </Heading>
          <p className="mt-1 text-[var(--color-ink-soft)]">Questions still waiting for a first reply. You may know this one.</p>
          <ul className="mt-4 flex flex-col gap-3">
            {home.needsAnswer.map((post) => (
              <li key={post.id}>
                <PostSummary post={post} now={now} showChannel />
              </li>
            ))}
          </ul>
        </section>
      )}

      {home.recent.length > 0 && (
        <section aria-labelledby="recent">
          <Heading as="h2" size="heading">
            <span id="recent">Recent threads</span>
          </Heading>
          <ul className="mt-4 flex flex-col gap-3">
            {home.recent.map((post) => (
              <li key={post.id}>
                <PostSummary post={post} now={now} showChannel />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="start" className="rounded-[var(--radius-lg)] border border-dashed border-[var(--color-line-strong)] bg-[var(--color-paper-soft)] p-6 text-center">
        <Heading as="h2" size="heading">
          <span id="start">Start a conversation</span>
        </Heading>
        <p className="mx-auto mt-2 max-w-[48ch] text-[var(--color-ink-soft)]">Stuck on something, or built something small? Post it. A first reply is usually quick.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <ButtonLink href="/dashboard/community/c/ask-the-community">Ask the community</ButtonLink>
          <ButtonLink href="/dashboard/community/c/show-and-tell" variant="secondary">
            Show and tell
          </ButtonLink>
        </div>
      </section>
    </div>
  )
}
