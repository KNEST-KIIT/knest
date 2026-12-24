import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { Avatar, ButtonLink, Card, EmptyState, Heading, LinkCard, LiveRegion, Section } from '@/components/ui'
import { PageHeader } from '@/components/layout/page-header'
import { resultSummary } from '@/lib/result-summary'
import { MENTORS_EMPTY } from '@/lib/empty-state-copy'
import { EXPERTISE_OPTIONS } from '@/payload/fields/taxonomy'
import { listMentors, type MentorFilters as Filters } from '@/server/content/mentors'
import { NeedSelect } from './need-select'
import { AvailabilityBadge } from './availability-badge'
import { buildPageMetadata } from '@/lib/seo'

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: 'Mentors',
    description: 'You already know what you need help with. Start there.',
    path: '/mentors',
  })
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
          action={<ButtonLink href="/mentors" variant="secondary">Show all areas</ButtonLink>}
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
    <div>
      <PageHeader
        kicker="Advisory Network"
        title="Find who can help."
        description="You already know what you’re stuck on. Start with what you need help with, not a wall of profiles."
      />

      <Section className="py-8 md:py-10">
        <div className="max-w-120">
          <Suspense>
            <NeedSelect />
          </Suspense>
        </div>

        <div className="mt-6">
          <MentorsList filters={filters} />
        </div>

        <Card id="become-a-mentor" variant="flat" padding="lg" className="mt-10 scroll-mt-[6rem] bg-[var(--color-paper-soft)]">
          <Heading as="h2" size="heading">
            Are you a mentor?
          </Heading>
          <p className="mt-3 max-w-[56ch] text-[var(--color-ink-soft)]">
            Every mentor profile in the directory is reviewed by the KNEST team before it goes live. Sign up and choose Mentor during onboarding, or{' '}
            <Link href="/contact?topic=mentor" className="font-medium text-[var(--color-signal)] underline underline-offset-4">
              get in touch
            </Link>
            .
          </p>
        </Card>
      </Section>
    </div>
  )
}
