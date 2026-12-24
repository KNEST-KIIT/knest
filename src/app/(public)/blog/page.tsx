import type { Metadata } from 'next'
import { EmptyState, Heading, LinkCard, Section, Tag } from '@/components/ui'
import { PageHeader } from '@/components/layout/page-header'
import { listArticles } from '@/server/content/articles'
import { ARTICLES_EMPTY } from '@/lib/empty-state-copy'
import { formatDateShort } from '@/lib/dates'
import { buildPageMetadata } from '@/lib/seo'

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: 'Blog',
    description: 'Dispatches, playbooks, and founder stories from the KNEST innovation ecosystem at KIIT.',
    path: '/blog',
  })
}

// Reads the CMS on every request. Without this the page was prerendered at build
// time, freezing whatever the CMS held (or, previously, invented) at that moment.
export const dynamic = 'force-dynamic'

export default async function BlogPage() {
  const articles = await listArticles(12)

  return (
    <>
      <PageHeader
        kicker="Dispatches & Playbooks"
        title="The KNEST Blog"
        description="Empirical frameworks, founder lessons, and ecosystem updates from student builders, mentors, and operators across KIIT."
      />

      <Section>
        {articles.length === 0 ? (
          <EmptyState {...ARTICLES_EMPTY} />
        ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <LinkCard
              key={article.id || article.slug}
              href={`/blog/${article.slug}`}
              label={`Read ${article.title}`}
              className="flex flex-col justify-between"
            >
              <div>
                <Tag tone="signal">Article</Tag>

                <Heading as="h2" size="heading" className="mt-4 leading-snug">
                  {article.title}
                </Heading>

                <p className="mt-2 text-sm text-[var(--color-ink-soft)] line-clamp-3 leading-relaxed">
                  {article.summary}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[var(--color-line)] flex items-center justify-between text-xs text-[var(--color-ink-muted)]">
                <span className="font-medium text-[var(--color-ink)]">
                  {article.author || 'KNEST Editorial'}
                </span>
                {article.publishedAt && (
                  <span>
                    {formatDateShort(article.publishedAt)}
                  </span>
                )}
              </div>
            </LinkCard>
          ))}
        </div>
        )}
      </Section>
    </>
  )
}
