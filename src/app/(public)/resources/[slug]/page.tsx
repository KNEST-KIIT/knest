import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BackLink, ButtonLink, Heading, Tag } from '@/components/ui'
import { RichText } from '@/components/content/rich-text'
import { toVideoEmbed } from '@/lib/video-embed'
import { getResourceBySlug } from '@/server/content/resources'
import { trackPageView } from '@/server/analytics/track'

const FORMAT_LABELS: Record<string, string> = {
  guide: 'Guide',
  template: 'Template',
  playbook: 'Playbook',
  video: 'Video',
  article: 'Article',
  worksheet: 'Worksheet',
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const resource = await getResourceBySlug(slug)
  if (!resource) return {}
  return { title: resource.seo?.title || resource.title, description: resource.seo?.description || resource.summary }
}

export default async function ResourceDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const resource = await getResourceBySlug(slug)
  if (!resource) notFound()
  await trackPageView('resource_view', { resourceId: resource.id })
  // A video link pasted by a content editor plays here when it is a YouTube or Vimeo address; any other link
  // becomes a plain "Open" button, so a hosted resource is never a dead end.
  const embed = resource.format === 'video' ? toVideoEmbed(resource.externalUrl) : null

  return (
    <div className="mx-auto w-full max-w-90 px-3 py-8 sm:px-6 md:px-10 md:py-12">
      <div className="mb-6">
        <BackLink href="/resources">All resources</BackLink>
      </div>
      <Tag tone="archive">{FORMAT_LABELS[resource.format]}</Tag>
      <Heading as="h1" size="display" className="mt-4">
        {resource.title}
      </Heading>
      <p className="mt-4 text-[length:var(--text-heading)] text-[var(--color-ink-soft)]">{resource.summary}</p>
      {resource.readingMinutes && (
        <p className="mt-4 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          {resource.readingMinutes} min read
        </p>
      )}

      {embed && (
        <div className="mt-8 aspect-video w-full overflow-hidden border border-[var(--color-line-strong)] bg-[var(--color-ink)]">
          <iframe
            src={embed.src}
            title={`Video: ${resource.title}`}
            loading="lazy"
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
            className="size-full border-0"
          />
        </div>
      )}

      {resource.body && <RichText data={resource.body} className="mt-10" />}

      {resource.externalUrl && !embed && (
        <div className="mt-10">
          <ButtonLink href={resource.externalUrl} target="_blank" rel="noopener noreferrer">
            Open resource<span className="sr-only"> (opens in a new tab)</span>
          </ButtonLink>
          <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Opens another site in a new tab.</p>
        </div>
      )}

      {resource.file && typeof resource.file === 'object' && resource.file.url && (
        <div className="mt-10">
          <ButtonLink href={resource.file.url} target="_blank" rel="noopener noreferrer">
            Download template<span className="sr-only"> (opens in a new tab)</span>
          </ButtonLink>
        </div>
      )}
    </div>
  )
}
