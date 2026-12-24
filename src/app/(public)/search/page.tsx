import type { Metadata } from 'next'
import Link from 'next/link'
import { Button, EmptyState, Heading, Input, LinkCard, LiveRegion, Section, Tag } from '@/components/ui'
import { resultSummary } from '@/lib/result-summary'
import { searchEmpty } from '@/lib/empty-state-copy'
import { headers } from 'next/headers'
import { search, type SearchResultType } from '@/server/content/search'
import { checkRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'
import { clientIpFromHeaders } from '@/server/security/client-ip'
import { trackPageView } from '@/server/analytics/track'
import { toLoggedSearch } from '@/lib/search-query-log'
import { buildPageMetadata } from '@/lib/seo'

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: 'Search',
    description: 'Search programs, startups, mentors, events and resources.',
    path: '/search',
    // Result pages are unbounded query combinations; links through them are still worth following.
    noIndex: true,
  })
}

const TYPE_LABELS: Record<SearchResultType, string> = {
  program: 'Program',
  startup: 'Startup',
  mentor: 'Mentor',
  event: 'Event',
  resource: 'Resource',
}

async function SearchResults({ query }: { query: string }) {
  const requestHeaders = await headers()
  const allowed = await checkRateLimit(`search:${clientIpFromHeaders((name) => requestHeaders.get(name), process.env)}`, RATE_LIMITS.search)
  if (!allowed) {
    return (
      <p role="status" className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
        You have searched a lot in a short time. Wait a few minutes and try again.
      </p>
    )
  }
  const results = await search(query)
  await trackPageView('search_query', { ...toLoggedSearch(query, results.length) })
  const empty = searchEmpty(query)
  const summary = resultSummary(results.length, 'result', {
    hasFilters: true,
    emptyNoFilters: empty.heading,
    emptyWithFilters: empty.heading,
    qualifier: '',
  })

  if (results.length === 0) {
    return (
      <>
        <LiveRegion message={summary} />
        <EmptyState {...empty} />
      </>
    )
  }

  return (
    <>
      <LiveRegion message={summary} />
      <p className="mb-6 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{summary}</p>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {results.map((result) => (
          <LinkCard key={`${result.type}-${result.id}`} href={result.href} label={`${TYPE_LABELS[result.type]}: ${result.title}`}>
            <Tag tone="archive">{TYPE_LABELS[result.type]}</Tag>
            <Heading as="h2" size="heading" className="mt-4">
              {result.title}
            </Heading>
            <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{result.summary}</p>
          </LinkCard>
        ))}
      </div>
    </>
  )
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const { q } = await searchParams
  const query = q?.trim() ?? ''

  return (
    <Section>
      <Heading as="h1" size="page">
        Search.
      </Heading>
      <p className="mt-4 max-w-[52ch] text-[var(--color-ink-soft)]">
        Programs, startups, events and resources — one search across all of it.
      </p>

      <form action="/search" method="get" className="mt-10 flex w-full max-w-[36rem] flex-col gap-3 sm:flex-row">
        <Input
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Search KNEST"
          aria-label="Search"
          className="flex-1"
        />
        <Button type="submit">Search</Button>
      </form>

      <div className="mt-10">
        {query ? (
          <SearchResults query={query} />
        ) : (
          <div>
            <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              Start typing to search across the whole site, or browse directly:
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                { href: '/programs', label: 'Programs' },
                { href: '/startups', label: 'Startups' },
                { href: '/mentors', label: 'Mentors' },
                { href: '/events', label: 'Events' },
                { href: '/hackathons', label: 'Hackathons' },
                { href: '/resources', label: 'Resources' },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex min-h-[2.5rem] items-center rounded-full border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-4 text-[length:var(--text-small)] font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-signal)] hover:bg-[var(--color-paper-soft)]"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </Section>
  )
}
