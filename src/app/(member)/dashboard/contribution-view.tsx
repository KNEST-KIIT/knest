import { ButtonLink, Card, EmptyState, Heading, LinkCard, Tag } from '@/components/ui'
import { stageLabel } from '@/components/shell/nav-config'
import { listFeaturedStartups } from '@/server/content/startups'
import { NextStepCard } from './next-step-card'

const journeys = {
  investor: {
    heading: 'Meet the ventures taking shape.',
    body: 'Browse the startups KNEST has published and see upcoming events. Ask the incubation desk for an introduction.',
    actionLabel: 'Explore the ecosystem',
    actionHref: '/invest',
    contact: 'Request Founder Introduction',
    topic: 'partnership',
  },
  alumni: {
    heading: 'Bring your experience back to the community.',
    body: 'Offer 1-on-1 mentoring, host a technical masterclass, or share what you are building in Ventures.',
    actionLabel: 'Offer your support',
    actionHref: '/contact?topic=mentor',
    contact: 'Discuss another way to help',
    topic: 'partnership',
  },
  partner: {
    heading: 'Build a partnership with KNEST.',
    body: 'Sponsor maker space equipment, run corporate innovation challenges, or access top-tier engineering talent directly from KIIT.',
    actionLabel: 'Start a partnership conversation',
    actionHref: '/contact?topic=partnership',
    contact: 'Ask a general question',
    topic: 'general',
  },
} as const

export async function ContributionDashboard({ role }: { role: keyof typeof journeys }) {
  const journey = journeys[role]
  const featuredStartups = role === 'investor' ? await listFeaturedStartups(6).catch(() => []) : []

  return (
    <div className="flex flex-col gap-8">
      {/* Hero Command Next Step */}
      <NextStepCard
        eyebrow={role === 'investor' ? 'Investor access' : 'Community Pathway'}
        heading={journey.heading}
        body={journey.body}
        actionLabel={journey.actionLabel}
        actionHref={journey.actionHref}
        secondaryAction={role === 'alumni' ? { label: 'My ventures', href: '/dashboard/ventures' } : undefined}
      />

      {/* Investor Startups Section */}
      {role === 'investor' && (
        <Card variant="panel" padding="md">
          <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Tag tone="signal">Published startups</Tag>
              <Heading as="h2" size="heading" uppercase={false} className="mt-2">
                Incubated Campus Ventures
              </Heading>
              <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                Browse student and faculty-led ventures across campus cohorts.
              </p>
            </div>
            <ButtonLink href="/startups" variant="secondary" size="sm" iconAfter="arrow-right">
              View all startups
            </ButtonLink>
          </div>

          {featuredStartups.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featuredStartups.map((startup) => (
                <LinkCard key={startup.id} href={`/startups/${startup.slug}`} label={`View ${startup.name}`} variant="panel">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-signal)]">
                      {(startup.stage && (stageLabel(startup.stage) ?? startup.stage)) || 'Incubation'}
                    </span>
                    {startup.sectors?.[0] && (
                      <Tag tone="neutral">{startup.sectors[0]}</Tag>
                    )}
                  </div>
                  <h3 className="mt-2 font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
                    {startup.name}
                  </h3>
                  <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)] line-clamp-2 leading-relaxed">
                    {startup.tagline}
                  </p>
                </LinkCard>
              ))}
            </div>
          ) : (
            <EmptyState
              headingLevel="h3"
              size="inline"
              heading="Startups are not published yet"
              body="Published startups appear here as cohorts graduate through review."
              action={
                <ButtonLink href="/startups" variant="secondary" size="sm">
                  Explore Startup Directory
                </ButtonLink>
              }
            />
          )}
        </Card>
      )}

      {/* Community & Ecosystem Links */}
      <Card variant="panel" padding="md">
        <Heading as="h2" size="heading" uppercase={false} className="mb-4">
          Ecosystem Access &amp; Engagement
        </Heading>
        <div className="grid gap-4 sm:grid-cols-2">
          <LinkCard href="/events" label="Browse upcoming events" variant="panel">
            <p className="font-semibold text-[length:var(--text-small)] text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
              Upcoming Demo Days &amp; Firesides
            </p>
            <p className="mt-1.5 text-[length:var(--text-small)] text-[var(--color-ink-soft)] leading-relaxed">
              Attend student pitch clinics, demo days, and ecosystem networking events.
            </p>
          </LinkCard>

          <LinkCard href="/startups" label="Meet the startups" variant="panel">
            <p className="font-semibold text-[length:var(--text-small)] text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
              Public Startup Directory
            </p>
            <p className="mt-1.5 text-[length:var(--text-small)] text-[var(--color-ink-soft)] leading-relaxed">
              Explore founding stories and milestones shared by KIIT teams.
            </p>
          </LinkCard>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)] pt-4">
          <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
            Need direct assistance from the KNEST leadership desk?
          </span>
          <ButtonLink href={`/contact?topic=${journey.topic}`} variant="primary" size="sm" iconAfter="arrow-right" className="max-w-full whitespace-normal">
            {journey.contact}
          </ButtonLink>
        </div>
      </Card>
    </div>
  )
}
