import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ButtonLink, Heading, Section } from '@/components/ui'
import { Reveal } from '@/components/ui/reveal'
import { RevealHeading } from '@/components/ui/reveal-heading'
import { getSessionUser } from '@/server/auth/guards'
import { enabledSections, getHomepage } from '@/server/content/homepage'
import { listPrograms } from '@/server/content/programs'
import { trackPageView } from '@/server/analytics/track'
import { isCommunityEnabled } from '@/server/features'
import { getEcosystemCounts } from '@/server/content/ecosystem-counts'
import { buildEcosystemGroups } from '@/server/content/ecosystem-groups'
import { EcosystemSection } from './ecosystem-section'
import { Hero } from './hero'
import { JourneySelector } from './journey-selector'
import { TheJourney } from './the-journey'
import { Narrative } from './narrative'
import { absoluteUrl } from '@/lib/site-url'
import { buildPageMetadata, jsonLd } from '@/lib/seo'
import { Icon } from '@/components/ui/icon'

const HOME_DESCRIPTION =
  "KIIT's university-wide innovation and entrepreneurship ecosystem. Programs, mentors, space and a community of people building things, at every stage."

export function generateMetadata(): Metadata {
  const meta = buildPageMetadata({
    title: 'KNEST — What if you actually built it?',
    description: HOME_DESCRIPTION,
    path: '/',
  })
  return {
    ...meta,
    // Absolute: the layout template would otherwise append a second "KNEST" to this title.
    title: { absolute: 'KNEST — What if you actually built it?' },
  }
}

const OFFER_ITEMS = [
  { label: 'Programs', body: 'Structured paths from idea to venture, run in cohorts.', href: '/programs' },
  { label: 'Mentors', body: 'People who’ve built things, made mistakes, and will tell you about both.', href: '/mentors' },
  { label: 'Space', body: 'Labs, studios and desks. Somewhere to build that isn’t your hostel room.', href: '/ecosystem#infrastructure' },
  { label: 'Industry', body: 'Introductions to companies, customers and partners you couldn’t reach alone.', href: '/ecosystem#partners' },
  { label: 'Community', body: 'Other people building things. This turns out to matter more than anyone expects.', href: '/about' },
]

export default async function HomePage({ searchParams }: { searchParams: Promise<{ public?: string }> }) {
  // A signed-in member belongs in the product, not on the front door. `?public=1` (the account menu's
  // "View public site") is the way to see the landing page while signed in.
  const [{ public: viewPublic }, user] = await Promise.all([searchParams, getSessionUser()])
  if (user && viewPublic !== '1') redirect('/dashboard')

  const [homepage, programsResult, counts] = await Promise.all([
    getHomepage(),
    // The front door must survive a CMS outage, and say so honestly: the journey
    // section shows "unavailable", never an empty or invented programs list.
    listPrograms({}).then(
      (programs) => ({ programs, unavailable: false as const }),
      (error) => {
        console.error('Homepage: could not load programs', error)
        return { programs: [], unavailable: true as const }
      },
    ),
    getEcosystemCounts(),
    trackPageView('landing_view'),
  ])
  const sections = enabledSections(homepage)
  const hasProblem = sections.includes('problem')
  const hasPerson = sections.includes('person')
  const hasKnest = sections.includes('knest')
  const firstNarrativeKey = sections.find((k) => k === 'problem' || k === 'person' || k === 'knest')

  // Only facts the site states about itself. No address, rating, contact point or social profile is asserted.
  const structured = jsonLd({
    '@graph': [
      {
        '@type': 'Organization',
        '@id': absoluteUrl('/#organization'),
        name: 'KNEST',
        url: absoluteUrl('/'),
        logo: absoluteUrl('/logo.png'),
        description: HOME_DESCRIPTION,
      },
      {
        '@type': 'WebSite',
        '@id': absoluteUrl('/#website'),
        name: 'KNEST',
        url: absoluteUrl('/'),
        publisher: { '@id': absoluteUrl('/#organization') },
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${absoluteUrl('/search')}?q={search_term_string}` },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  })

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      {sections.map((key) => {
        switch (key) {
          case 'hero':
            return <Hero key={key} homepage={homepage} />

          case 'problem':
          case 'person':
          case 'knest':
            return key === firstNarrativeKey ? (
              <Narrative
                key="narrative"
                homepage={homepage}
                showProblem={hasProblem}
                showPerson={hasPerson}
                showKnest={hasKnest}
              />
            ) : null

          case 'journey_selector':
            return (
              <Section id="where-are-you" key={key} className="scroll-mt-24 !py-6 md:!py-8">
                <JourneySelector signedIn={Boolean(user)} />
              </Section>
            )

          case 'journey':
            return <TheJourney key={key} allPrograms={programsResult.programs} programsUnavailable={programsResult.unavailable} />

          case 'offer':
            return (
              <Section key={key} className="py-10 md:py-14 relative bg-[var(--color-paper-soft)]">
                <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 pb-6 border-b border-[var(--color-line)] relative">
                  <div>
                    <Reveal delay={0.1}>
                      <p className="text-xs uppercase tracking-[0.25em] font-bold text-[var(--color-signal)] mb-3">
                        What KNEST offers
                      </p>
                    </Reveal>
                    <RevealHeading as="h2" size="title" className="tracking-tight text-[var(--color-ink)]">
                      What KNEST actually gives you.
                    </RevealHeading>
                  </div>
                </div>
                
                <div className="border border-[var(--color-line)] bg-white/80 divide-y divide-[var(--color-line)] shadow-[0_4px_24px_rgba(13,19,33,0.02)] backdrop-blur-sm">
                  {OFFER_ITEMS.map((item, i) => (
                    <Reveal key={item.label} delay={i * 0.05}>
                      <Link
                        href={item.label === 'Community' && isCommunityEnabled() ? '/dashboard/community' : item.href}
                        className="group relative flex flex-col md:flex-row md:items-center py-5 sm:py-7 px-6 sm:px-8 overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] hover:bg-[var(--color-paper)]/50"
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-signal)]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 ease-[cubic-bezier(0.19,1,0.22,1)]" />
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-[var(--color-signal)] scale-y-0 group-hover:scale-y-100 transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] origin-top" />
                        
                        <div className="relative w-14 shrink-0 font-mono text-lg sm:text-xl font-bold text-[var(--color-ink-muted)] group-hover:text-[var(--color-signal)] group-hover:translate-x-2 transition-all duration-300 ease-[cubic-bezier(0.19,1,0.22,1)]">
                          {String(i + 1).padStart(2, '0')}
                        </div>
                        
                        <div className="relative md:w-1/4 pr-4">
                          <h3 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-bold text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors duration-300">
                            {item.label}
                          </h3>
                        </div>
                        
                        <div className="relative flex-1 mt-2 md:mt-0">
                          <p className="text-[var(--color-ink-soft)] text-sm sm:text-base font-light leading-relaxed group-hover:text-[var(--color-ink)] transition-colors duration-300">
                            {item.body}
                          </p>
                        </div>

                        <div className="relative shrink-0 pl-4 text-right hidden md:block">
                          <span className="font-mono text-xl font-bold text-[var(--color-signal)] opacity-0 -translate-x-4 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] inline-block">
                            <Icon name="arrow-right" className="inline size-4 align-[-0.2em]" />
                          </span>
                        </div>
                      </Link>
                    </Reveal>
                  ))}
                </div>
              </Section>
            )

          case 'ecosystem':
            return (
              <EcosystemSection
                key={key}
                groups={buildEcosystemGroups(counts)}
                metrics={homepage.metrics}
                testimonials={homepage.testimonials}
              />
            )

          case 'startups':
            return null

          case 'closing':
            return (
              <div key={key} className="bg-[var(--color-ink)] py-10 md:py-14 border-t border-[var(--color-signal)] relative overflow-hidden">
                <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_center,_var(--color-signal)_0%,_transparent_70%)] mix-blend-screen pointer-events-none"></div>
                <Section inverted className="text-center relative z-10 !py-0">
                <Heading as="h2" size="display" className="text-white text-[length:var(--text-display)] leading-[1.05]">
                  {homepage.closingHeading}
                </Heading>
                {homepage.closingBody && (
                  <p className="mt-4 text-lg text-[var(--color-paper)]/85 max-w-2xl mx-auto">
                    {homepage.closingBody}
                  </p>
                )}
                <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-6">
                  <ButtonLink href="/signup" size="lg" variant="secondary">
                    {homepage.closingCta ?? 'Start your journey'}
                  </ButtonLink>
                  <Link
                    href="/programs"
                    className="inline-flex min-h-[44px] items-center text-base font-medium text-[var(--color-paper)]/85 underline underline-offset-4 decoration-[var(--color-paper)]/40 hover:text-white hover:decoration-white transition-colors"
                  >
                    Browse programs
                  </Link>
                </div>
              </Section>
              </div>
            )

          default:
            return null
        }
      })}
    </>
  )
}
