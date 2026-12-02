import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { Avatar, EmptyState, Heading, LinkCard, LiveRegion, Section } from '@/components/ui'
import { resultSummary } from '@/lib/result-summary'
import { MENTORS_EMPTY } from '@/lib/empty-state-copy'
import { EXPERTISE_OPTIONS } from '@/payload/fields/taxonomy'
import { listMentors, type MentorFilters as Filters } from '@/server/content/mentors'
import { NeedSelect } from './need-select'
import { AvailabilityBadge } from './availability-badge'

export const metadata: Metadata = {
  title: 'Mentors',
  description: 'You already know what you need help with. Start there.',
}

function expertiseLabel(value: string): string {
  return EXPERTISE_OPTIONS.find((o) => o.value === value)?.label ?? value
}

async function MentorsList({ filters }: { filters: Filters }) {
  const mentors = await listMentors(filters)
  const label = filters.expertise ? expertiseLabel(filters.expertise) : undefined
  const summary = resultSummary(mentors.length, 'mentor', {
    hasFilters: Boolean(filters.expertise),
    emptyNoFilters: 'No mentors yet.',
    emptyWithFilters: label ? `No mentors listed for ${label} yet.` : undefined,
    qualifier: label ? `for ${label}` : undefined,
  })

  if (mentors.length === 0 && filters.expertise) {
    return (
      <>
        <LiveRegion message={summary} />
        <EmptyState
          heading="No matches yet"
          body={`Nobody in the directory covers ${expertiseLabel(filters.expertise)} yet. Try another area, or check back soon.`}
        />
      </>
    )
  }

  if (mentors.length === 0) {
    return (
      <>
        <LiveRegion message={summary} />
        <EmptyState {...MENTORS_EMPTY} />
      </>
    )
  }

  return (
    <>
      <LiveRegion message={summary} />
      <p className="mb-4 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{summary}</p>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {mentors.map((mentor) => (
          <LinkCard key={mentor.id} href={`/mentors/${mentor.slug}`} label={`View ${mentor.name}`}>
            <Avatar name={mentor.name} src={typeof mentor.photo === 'object' ? mentor.photo?.url : null} size="lg" />
            <Heading as="h2" size="heading" className="mt-4">
              {mentor.name}
            </Heading>
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
              {[mentor.title, mentor.organization].filter(Boolean).join(' · ')}
            </p>
            <div className="mt-4">
              <AvailabilityBadge availability={mentor.availability ?? 'limited'} />
            </div>
          </LinkCard>
        ))}
      </div>
    </>
  )
}

export default async function MentorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const params = await searchParams
  const filters: Filters = { expertise: params.expertise }

  return (
    <Section>
      <Heading as="h1" size="display">
        Find who can help.
      </Heading>
      <p className="mt-4 max-w-[52ch] text-[var(--color-ink-soft)]">
        You already know what you&rsquo;re stuck on. Start there, not with a directory of photos.
      </p>

      <div className="mt-6 max-w-120">
        <Suspense>
          <NeedSelect />
        </Suspense>
      </div>

      <div className="mt-6">
        <MentorsList filters={filters} />
      </div>

      <div
        id="become-a-mentor"
        className="mt-10 scroll-mt-24 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-6 md:p-8"
      >
        <Heading as="h2" size="heading">
          Are you a mentor?
        </Heading>
        <p className="mt-3 max-w-[52ch] text-[var(--color-ink-soft)]">
          Mentor profiles are added by KNEST, not self-serve — every mentor here is someone the
          team has vouched for. If you&rsquo;d like to be one,{' '}
          <Link href="/contact?topic=mentor" className="underline underline-offset-2">
            get in touch
          </Link>
          .
        </p>
      </div>
    </Section>
  )
}
