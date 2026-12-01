import { formatDate } from '@/lib/dates'
import { listArticles } from '@/server/content/articles'
import { listResources } from '@/server/content/resources'
import { articleItem, resourceItem, type LibraryItem } from './items'

/**
 * Reads what KNEST has published and turns it into library items. Every read falls back to empty, so a slow
 * or failing CMS gives an honest empty library, never a broken page.
 */
export async function loadLibraryItems(): Promise<{ resources: LibraryItem[]; posts: LibraryItem[] }> {
  const [resources, articles] = await Promise.all([listResources().catch(() => []), listArticles(12).catch(() => [])])
  return {
    resources: resources.map((r) =>
      resourceItem({
        slug: r.slug,
        title: r.title,
        summary: r.summary,
        format: r.format,
        stages: r.stages,
        featured: r.featured,
        readingMinutes: r.readingMinutes,
        externalUrl: r.externalUrl,
        hasBody: Boolean(r.body),
        hasFile: Boolean(r.file && typeof r.file === 'object' && r.file.url),
      }),
    ),
    posts: articles.map((a) => articleItem({ slug: a.slug, title: a.title, summary: a.summary, publishedAt: a.publishedAt }, formatDate)),
  }
}
