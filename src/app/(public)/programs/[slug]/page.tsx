import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BackLink, Heading, LinkCard, Tag } from '@/components/ui'
import { RichText } from '@/components/content/rich-text'
import { formatDate } from '@/lib/dates'
import { getProgramBySlug, listProgramCohortsWithStartups } from '@/server/content/programs'
import { trackPageView } from '@/server/analytics/track'
import { deadlineInstant } from '@/server/applications/availability'
import { ApplyCta } from './apply-cta'
import { ProgramStatusBadge } from '../program-status-badge'
import { breadcrumbs, buildPageMetadata, jsonLd, lexicalPlainText, organizationRef, pageUrls } from '@/lib/seo'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const program = await getProgramBySlug(slug)
  if (!program) return {}

  return buildPageMetadata({
    title: program.seo?.title || program.title,
    description: program.seo?.description || program.tagline,
    path: `/programs/${slug}`,
    image: program.seo?.image,
  })
}

export default async function ProgramDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const program = await getProgramBySlug(slug)
  if (!program) notFound()
  await trackPageView('program_view', { programId: program.id })

  const cohortsWithStartups = await listProgramCohortsWithStartups(program.id)
  const allStartups = cohortsWithStartups.flatMap((c) => c.startups)
  const mentors = (program.mentors ?? []).filter((m) => typeof m === 'object')
  const faqs = program.faqs ?? []
  const faqEntries = faqs
    .map((f) => ({ q: f.question?.trim(), a: lexicalPlainText(f.answer) }))
    .filter((f): f is { q: string; a: string } => Boolean(f.q && f.a))

  const structured = jsonLd({
    '@graph': [
      {
        '@type': 'Course',
        name: program.title,
        description: program.tagline,
        url: pageUrls(`/programs/${slug}`).alternates.canonical,
        provider: organizationRef(),
      },
      ...(faqEntries.length > 0
        ? [
            {
              '@type': 'FAQPage',
              mainEntity: faqEntries.map((item) => ({
                '@type': 'Question',
                name: item.q,
                acceptedAnswer: { '@type': 'Answer', text: item.a },
              })),
            },
          ]
        : []),
      breadcrumbs([
        ['Programs', '/programs'],
        [program.title, `/programs/${slug}`],
      ]),
    ],
  })

  return (
    <div className="mx-auto w-full max-w-160 px-3 py-8 sm:px-6 md:px-10 md:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <BackLink href="/programs" className="mb-6">All programs</BackLink>
      <div className="max-w-[68ch]">
        <div className="flex items-center gap-3">
          <ProgramStatusBadge status={program.applicationStatus} deadline={program.applicationDeadline} />
          {program.applicationDeadline && program.applicationStatus === 'open' && (
            <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              {deadlineInstant(program.applicationDeadline) < new Date() ? 'Closed ' : 'Closes '}
              {formatDate(program.applicationDeadline)}
            </span>
          )}
        </div>

        <Heading as="h1" size="display" className="mt-4">
          {program.title}
        </Heading>
        <p className="mt-4 text-[length:var(--text-heading)] text-[var(--color-ink-soft)]">{program.tagline}</p>

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          {program.duration && <span>{program.duration}</span>}
          {program.cohortSize && <span>Cohort of {program.cohortSize}</span>}
          {program.nextCohortStart && <span>Starts {formatDate(program.nextCohortStart)}</span>}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-8 md:gap-10 [overflow-wrap:anywhere]">
          <section>
            <Heading as="h2" size="heading">
              Who this is for
            </Heading>
            <RichText data={program.whoItsFor} className="mt-4" />
          </section>

          {program.whatYoullBuild && (
            <section>
              <Heading as="h2" size="heading">
                What you&rsquo;ll build
              </Heading>
              <RichText data={program.whatYoullBuild} className="mt-4" />
            </section>
          )}

          {program.whatYoullGet && (
            <section>
              <Heading as="h2" size="heading">
                What you&rsquo;ll get
              </Heading>
              <RichText data={program.whatYoullGet} className="mt-4" />
            </section>
          )}

          {program.timeline && program.timeline.length > 0 && (
            <section>
              <Heading as="h2" size="heading">
                How it runs
              </Heading>
              <ol className="mt-4 flex flex-col gap-4">
                {program.timeline.map((phase, i) => (
                  <li key={i} className="border-l-2 border-[var(--color-signal)] pl-4">
                    <p className="font-medium">
                      {phase.label}
                      {phase.duration && (
                        <span className="ml-2 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                          {phase.duration}
                        </span>
                      )}
                    </p>
                    {phase.description && (
                      <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                        {phase.description}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {mentors.length > 0 && (
            <section>
              <Heading as="h2" size="heading">
                Who you&rsquo;ll meet
              </Heading>
              <div className="mt-4 flex flex-wrap gap-3">
                {mentors.map((mentor) => (
                  <Tag key={mentor.id} tone="archive">
                    {mentor.name}
                  </Tag>
                ))}
              </div>
            </section>
          )}

          {allStartups.length > 0 && (
            <section>
              <Heading as="h2" size="heading">
                Startups from this program
              </Heading>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {allStartups.map((startup) => (
                  <LinkCard key={startup.id} href={`/startups/${startup.slug}`} label={`View ${startup.name}`}>
                    <p className="font-medium">{startup.name}</p>
                    <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                      {startup.tagline}
                    </p>
                  </LinkCard>
                ))}
              </div>
            </section>
          )}

          {program.requirements && (
            <section>
              <Heading as="h2" size="heading">
                What we ask of you
              </Heading>
              <RichText data={program.requirements} className="mt-4" />
            </section>
          )}

          {faqs.length > 0 && (
            <section>
              <Heading as="h2" size="heading">
                Questions
              </Heading>
              <div className="mt-4 flex flex-col divide-y divide-[var(--color-line)] border-y border-[var(--color-line)]">
                {faqs.map((faq, i) => (
                  <details key={i} className="group py-4">
                    <summary className="cursor-pointer list-none font-medium marker:content-none">
                      {faq.question}
                    </summary>
                    <RichText data={faq.answer} className="mt-3 text-[length:var(--text-small)]" />
                  </details>
                ))}
              </div>
            </section>
          )}

          <section>
            <Heading as="h2" size="title">
              Ready?
            </Heading>
            <div className="mt-4 max-w-45 lg:hidden">
              <ApplyCta program={program} />
            </div>
          </section>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-[6rem] rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 shadow-[var(--shadow-raised)]">
            <ApplyCta program={program} />
          </div>
        </aside>
      </div>
    </div>
  )
}
