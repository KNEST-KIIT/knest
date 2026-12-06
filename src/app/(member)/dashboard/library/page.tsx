import type { Metadata } from 'next'
import Link from 'next/link'
import { ButtonLink, Carousel, EmptyState, Heading, LibraryCard, Section } from '@/components/ui'
import { cn } from '@/lib/cn'
import { requireOnboardedUser } from '@/server/auth/guards'
import { buildLibrary, KIND_LABELS, type LibraryItem } from '@/server/library/items'
import { loadLibraryItems } from '@/server/library/load'
import { STAGE_LABELS } from '../../onboarding/copy'
import { Icon } from '@/components/ui/icon'

export const metadata: Metadata = { title: 'Library' }
export const dynamic = 'force-dynamic'

const FILTER_LABELS: Record<string, string> = { video: 'Videos', guide: 'Guides', playbook: 'Playbooks', template: 'Templates', worksheet: 'Worksheets', article: 'Articles' }

function Grid({ items }: { items: LibraryItem[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <li key={item.key} className="flex">
          <LibraryCard item={item} />
        </li>
      ))}
    </ul>
  )
}

function SectionTitle({ id, eyebrow, children }: { id: string; eyebrow?: string; children: React.ReactNode }) {
  return (
    <div className="mb-2">
      {eyebrow && <p className="font-mono text-[length:var(--text-micro)] uppercase tracking-widest text-[var(--color-ink-muted)]">{eyebrow}</p>}
      <Heading as="h2" size="heading" id={id}>
        {children}
      </Heading>
    </div>
  )
}

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ format?: string }> }) {
  const user = await requireOnboardedUser('/dashboard/library')
  const { format } = await searchParams
  const { resources, posts } = await loadLibraryItems()
  const stage = user.journeyStage ?? null
  const lib = buildLibrary({ resources, posts, stage, format })
  const stageLabel = stage ? STAGE_LABELS[stage as keyof typeof STAGE_LABELS] : null
  const activeFormat = lib.formats.find((f) => f.value === format)?.value ?? null

  return (
    <Section>
      <p className="text-[length:var(--text-small)]">
        <Link href="/dashboard" className="font-medium text-[var(--color-signal)] underline underline-offset-4">
          <Icon name="arrow-left" className="inline size-4 align-[-0.2em]" /> Dashboard
        </Link>
      </p>

      <header className="mt-3 max-w-3xl">
        <Heading as="h1" size="display">
          Library
        </Heading>
        <p className="mt-2 text-[length:var(--text-heading)] leading-snug text-[var(--color-ink-soft)]">
          Playbooks, videos and writing from KNEST{stageLabel ? `, starting with what fits where you are: ${stageLabel.toLowerCase()}.` : '.'}
        </p>
      </header>

      {lib.total === 0 ? (
        <div className="mt-6">
          <EmptyState
            heading="The library is being stocked."
            body="Playbooks, videos and posts from KNEST appear here as soon as they are published. While you wait, see what is on and meet the people building."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <ButtonLink href="/events">See what is on</ButtonLink>
                <ButtonLink href="/mentors" variant="secondary">
                  Meet the mentors
                </ButtonLink>
              </div>
            }
          />
        </div>
      ) : (
        <>
          {lib.featured.length > 0 && (
            <section aria-labelledby="featured" className="mt-6">
              <SectionTitle id="featured" eyebrow="Start here">
                Featured
              </SectionTitle>
              <Carousel label="Featured">
                {lib.featured.map((item) => (
                  <LibraryCard key={item.key} item={item} />
                ))}
              </Carousel>
            </section>
          )}

          {lib.forStage.length > 0 && stageLabel && (
            <section aria-labelledby="for-you" className="mt-6">
              <SectionTitle id="for-you" eyebrow={`Because you are ${stageLabel.toLowerCase()}`}>
                For where you are
              </SectionTitle>
              <Grid items={lib.forStage} />
            </section>
          )}

          <section aria-labelledby="browse" className="mt-6">
            <SectionTitle id="browse">Browse everything</SectionTitle>

            <nav aria-label="Filter by type" className="mb-2 flex flex-wrap gap-1">
              {[{ value: null, label: 'All', count: resources.length }, ...lib.formats.map((f) => ({ value: f.value as string | null, label: FILTER_LABELS[f.value] ?? KIND_LABELS[f.value], count: f.count }))].map((f) => {
                const on = (f.value ?? null) === activeFormat
                return (
                  <Link
                    key={f.value ?? 'all'}
                    href={f.value ? `/dashboard/library?format=${f.value}` : '/dashboard/library'}
                    aria-current={on ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-[var(--control-height-lg)] items-center gap-1 rounded-[var(--radius-md)] border px-2.5 text-[length:var(--text-small)] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)]',
                      on ? 'border-[var(--color-signal)] bg-[var(--color-paper-raised)] text-[var(--color-ink)] ring-1 ring-[var(--color-signal)]' : 'border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] text-[var(--color-ink-soft)] hover:border-[var(--color-ink-soft)]',
                    )}
                  >
                    {f.label}
                    <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{f.count}</span>
                  </Link>
                )
              })}
            </nav>

            {lib.browse.length > 0 ? (
              <Grid items={lib.browse} />
            ) : (
              <p className="text-[length:var(--text-body)] text-[var(--color-ink-soft)]">
                Nothing here yet. Playbooks, templates and videos will appear as KNEST publishes them.
              </p>
            )}
          </section>

          {lib.posts.length > 0 && (
            <section aria-labelledby="posts" className="mt-6">
              <SectionTitle id="posts" eyebrow="From the school">
                Latest from KNEST
              </SectionTitle>
              <ul className="flex flex-col gap-1">
                {lib.posts.map((post) => (
                  <li key={post.key}>
                    <Link href={post.href} className="group flex flex-wrap items-baseline justify-between gap-1 border-b border-[var(--color-line)] py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)]">
                      <span className="font-[family-name:var(--font-display)] text-lg text-[var(--color-ink)] group-hover:underline">{post.title}</span>
                      <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{post.meta}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Section>
  )
}
