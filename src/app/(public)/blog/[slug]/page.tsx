import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Heading, Tag } from '@/components/ui'
import { RichText } from '@/components/content/rich-text'
import { formatDate } from '@/lib/dates'
import { getArticleBySlug } from '@/server/content/articles'
import { breadcrumbs, jsonLd, organizationRef, pageUrls } from '@/lib/seo'
import { Icon } from '@/components/ui/icon'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const article = await getArticleBySlug(slug)
  if (!article) return {}
  const title = article.seo?.title || article.title
  const description = article.seo?.description || article.summary
  const urls = pageUrls(`/blog/${slug}`)
  return {
    title,
    description,
    alternates: urls.alternates,
    openGraph: {
      ...urls.openGraph,
      title,
      description,
      type: 'article',
      ...(article.publishedAt ? { publishedTime: article.publishedAt } : {}),
    },
  }
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const article = await getArticleBySlug(slug)
  if (!article) notFound()

  const structured = jsonLd({
    '@graph': [
      {
        '@type': 'Article',
        headline: article.title,
        description: article.summary,
        mainEntityOfPage: pageUrls(`/blog/${slug}`).alternates.canonical,
        ...(article.publishedAt ? { datePublished: article.publishedAt } : {}),
        ...(article.updatedAt ? { dateModified: article.updatedAt } : {}),
        author: article.author ? { '@type': 'Person', name: article.author } : organizationRef(),
        publisher: organizationRef(),
      },
      breadcrumbs([
        ['Blog', '/blog'],
        [article.title, `/blog/${slug}`],
      ]),
    ],
  })

  return (
    <article className="mx-auto w-full max-w-90 px-6 py-16 md:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <Link href="/blog" className="text-sm font-semibold text-[var(--color-signal)] underline underline-offset-4">
        <Icon name="arrow-left" className="inline size-4 align-[-0.2em]" /> All articles
      </Link>
      <div className="mt-6">
        <Tag tone="signal">Article</Tag>
      </div>
      <Heading as="h1" size="display" className="mt-4">
        {article.title}
      </Heading>
      <p className="mt-4 text-[length:var(--text-heading)] text-[var(--color-ink-soft)]">{article.summary}</p>
      <p className="mt-4 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
        {article.author ? `${article.author}` : 'KNEST Editorial'}
        {article.publishedAt ? ` · ${formatDate(article.publishedAt)}` : ''}
      </p>
      <RichText data={article.body} className="mt-10" />
    </article>
  )
}
