import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader } from '@/components/layout/page-header'
import { ButtonLink, Heading, Section } from '@/components/ui'
import { buildPageMetadata } from '@/lib/seo'

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: 'Get involved',
    description: 'Ways to take part in KNEST: apply, join an event, mentor, or partner.',
    path: '/get-involved',
  })
}

/** Every route below exists; there are no claims here, only ways in. */
const LEAD = { title: 'Apply to a program', body: 'See the programs that are open and what each one asks of you. Applications save as you go, so you can come back to them.', href: '/programs', cta: 'Browse programs' }

const WAYS = [
  { title: 'Join an event', body: 'Workshops, talks and sessions you can register for.', href: '/events', cta: 'See events' },
  { title: 'Meet the mentors', body: 'The people who work with founders in the ecosystem.', href: '/mentors', cta: 'See mentors' },
  { title: 'Explore the startups', body: 'Ventures that are part of KNEST.', href: '/startups', cta: 'See startups' },
  { title: 'Offer to mentor or partner', body: 'Tell us how you would like to help and the team will reply.', href: '/contact?topic=mentor', cta: 'Send a message' },
  { title: 'Invest or collaborate', body: 'How investors and partners work with KNEST.', href: '/invest', cta: 'Read more' },
]

export default function GetInvolvedPage() {
  return (
    <>
      <PageHeader kicker="Get involved" title="Find your way in" description="Whether you are a student with an idea, a mentor, or a partner, here is where to start." />
      <Section>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 md:gap-5">
          {/* One thing leads: most people arrive wanting to apply. */}
          <div className="min-w-0 md:col-span-2 flex flex-col gap-4 rounded-[var(--radius-md)] bg-[var(--color-ink)] p-5 text-[var(--color-paper)] md:flex-row md:items-center md:justify-between md:p-6">
            <div className="max-w-[52ch]">
              <Heading as="h2" size="title" className="text-[var(--color-paper)]">
                {LEAD.title}
              </Heading>
              <p className="mt-3 text-[var(--color-paper)]/85">{LEAD.body}</p>
            </div>
            <ButtonLink href={LEAD.href} size="lg" className="md:shrink-0">
              {LEAD.cta}
            </ButtonLink>
          </div>
          <ul className="contents">
            {WAYS.map((way, idx) => (
              <li
                key={way.href + way.title}
                className={`min-w-0 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-[var(--shadow-raised)] transition-colors duration-200 motion-reduce:transition-none hover:border-[var(--color-line-strong)] md:p-5${WAYS.length % 2 === 1 && idx === WAYS.length - 1 ? ' md:col-span-2' : ''}`}
              >
                <Heading as="h2" size="heading">
                  {way.title}
                </Heading>
                <p className="mt-2 text-[var(--color-ink-soft)]">{way.body}</p>
                <Link
                  href={way.href}
                  className="mt-3 inline-flex min-h-[2.75rem] items-center font-semibold text-[var(--color-signal)] underline underline-offset-4"
                >
                  {way.cta}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Section>
    </>
  )
}
