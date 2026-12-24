import { safeHttpUrl } from '@/lib/safe-http-url'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Avatar, BackLink, Heading, Tag, Timeline } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { getStartupBySlug } from '@/server/content/startups'
import { trackPageView } from '@/server/analytics/track'
import { StoryArc } from './story-arc'
import { Icon } from '@/components/ui/icon'
import { breadcrumbs, buildPageMetadata, jsonLd, pageUrls } from '@/lib/seo'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const startup = await getStartupBySlug(slug)
  if (!startup) return {}

  return buildPageMetadata({
    title: startup.seo?.title || startup.name,
    description: startup.seo?.description || startup.tagline,
    path: `/startups/${slug}`,
    image: startup.seo?.image ?? (typeof startup.logo === 'object' ? startup.logo : undefined),
  })
}

export default async function StartupDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const startup = await getStartupBySlug(slug)
  if (!startup) notFound()
  await trackPageView('startup_view', { startupId: startup.id })

  const founders = (startup.founders ?? []).filter((f) => typeof f === 'object')
  const cohort = typeof startup.cohort === 'object' ? startup.cohort : null
  const program = cohort && typeof cohort.program === 'object' ? cohort.program : null
  const sectors = startup.sectors ?? []
  const achievements = (startup.achievements ?? []).map((a) => ({
    label: a.label,
    date: a.date ? formatDate(a.date) : undefined,
  }))
  const websiteHref = safeHttpUrl(startup.websiteUrl)
  const structured = jsonLd({
    '@graph': [
      {
        '@type': 'Organization',
        name: startup.name,
        description: startup.tagline,
        url: pageUrls(`/startups/${slug}`).alternates.canonical,
        ...(websiteHref ? { sameAs: [websiteHref] } : {}),
        ...(startup.foundedYear ? { foundingDate: String(startup.foundedYear) } : {}),
      },
      breadcrumbs([
        ['Startups', '/startups'],
        [startup.name, `/startups/${slug}`],
      ]),
    ],
  })

  return (
    <div className="mx-auto w-full max-w-160 px-3 py-8 sm:px-6 md:px-10 md:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <BackLink href="/startups" className="mb-6">All startups</BackLink>
      <div className="max-w-[68ch]">
        <div className="flex flex-wrap items-center gap-3">
          {startup.stage && <Tag tone="signal">{startup.stage}</Tag>}
          {sectors.map((sector) => (
            <Tag key={sector} tone="archive">
              {sector}
            </Tag>
          ))}
        </div>

        <Heading as="h1" size="display" className="mt-4">
          {startup.name}
        </Heading>
        <p className="mt-4 text-[length:var(--text-heading)] text-[var(--color-ink-soft)]">{startup.tagline}</p>

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          {startup.school && <span>{startup.school}</span>}
          {startup.foundedYear && <span>Founded {startup.foundedYear}</span>}
          {program && cohort && (
            <span>
              Built through{' '}
              <Link href={`/programs/${program.slug}`} className="underline underline-offset-2">
                {program.title}
              </Link>{' '}
              ({cohort.name})
            </span>
          )}
          {safeHttpUrl(startup.websiteUrl) && (
            <a href={safeHttpUrl(startup.websiteUrl) ?? undefined} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
              Website<span className="sr-only"> (opens in a new tab)</span> <Icon name="arrow-up-right" className="inline size-[1rem]" />
            </a>
          )}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-8 md:gap-10 [overflow-wrap:anywhere]">
          <StoryArc story={startup.story} />

          {achievements.length > 0 && (
            <section>
              <Heading as="h2" size="heading">
                Achievements
              </Heading>
              <Timeline entries={achievements} className="mt-4" />
            </section>
          )}
        </div>

        {founders.length > 0 && (
          <aside>
            <div className="sticky top-[6rem] rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 shadow-[var(--shadow-raised)]">
              <Heading as="h2" size="heading">
                Founders
              </Heading>
              <div className="mt-4 flex flex-col gap-4">
                {founders.map((founder) => (
                  <div key={founder.id} className="flex items-center gap-3">
                    <Avatar
                      name={founder.name}
                      src={typeof founder.photo === 'object' ? founder.photo?.url : null}
                    />
                    <div>
                      <p className="font-medium">{founder.name}</p>
                      {founder.headline && (
                        <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                          {founder.headline}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
