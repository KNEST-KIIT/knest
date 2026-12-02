import { toVideoEmbed } from '@/lib/video-embed'

/**
 * What the member library shows, and in what order. Plain data in, plain data out: the page only draws it.
 * Nothing here invents content. Whatever KNEST has published is what appears.
 */

export type LibraryKind = 'video' | 'guide' | 'template' | 'playbook' | 'article' | 'worksheet' | 'post' | 'event' | 'program'

export type LibraryItem = {
  key: string
  kind: LibraryKind
  title: string
  summary: string
  /** One short line: format and length, or a date. */
  meta: string
  href: string
  /** True when the link leaves KNEST, so it opens in a new tab and says so. */
  external: boolean
  stages: string[]
  featured: boolean
}

export const KIND_LABELS: Record<LibraryKind, string> = {
  video: 'Video',
  guide: 'Guide',
  template: 'Template',
  playbook: 'Playbook',
  article: 'Article',
  worksheet: 'Worksheet',
  post: 'From KNEST',
  event: 'Event',
  program: 'Program',
}

/** The resource formats a person can filter by, in the order they appear. */
export const RESOURCE_FORMATS = ['video', 'guide', 'playbook', 'template', 'worksheet', 'article'] as const
export type ResourceFormat = (typeof RESOURCE_FORMATS)[number]

export function isResourceFormat(value: string | undefined): value is ResourceFormat {
  return Boolean(value) && (RESOURCE_FORMATS as readonly string[]).includes(value as string)
}

type ResourceInput = {
  slug: string
  title: string
  summary: string
  format: string
  stages?: string[] | null
  featured?: boolean | null
  readingMinutes?: number | null
  externalUrl?: string | null
  hasBody: boolean
  hasFile: boolean
}

type ArticleInput = { slug: string; title: string; summary: string; publishedAt?: string | null; featured?: boolean | null }

export function resourceItem(r: ResourceInput): LibraryItem {
  const kind = (RESOURCE_FORMATS as readonly string[]).includes(r.format) ? (r.format as LibraryKind) : 'guide'
  const label = KIND_LABELS[kind]
  const external = Boolean(r.externalUrl) && !r.hasBody && !r.hasFile && !(kind === 'video' && toVideoEmbed(r.externalUrl))
  return {
    key: `resource-${r.slug}`,
    kind,
    title: r.title,
    summary: r.summary,
    meta: r.readingMinutes ? `${label}, ${r.readingMinutes} min` : label,
    href: external ? (r.externalUrl as string) : `/resources/${r.slug}`,
    external,
    stages: r.stages ?? [],
    featured: Boolean(r.featured),
  }
}

export function articleItem(a: ArticleInput, formatDate: (iso: string) => string): LibraryItem {
  return {
    key: `post-${a.slug}`,
    kind: 'post',
    title: a.title,
    summary: a.summary,
    meta: a.publishedAt ? formatDate(a.publishedAt) : KIND_LABELS.post,
    href: `/blog/${a.slug}`,
    external: false,
    stages: [],
    featured: Boolean(a.featured),
  }
}

export type Library = {
  /** The slider: featured resources first, then the newest posts, up to six. */
  featured: LibraryItem[]
  /** Items for the reader's own stage that are not already in the slider. */
  forStage: LibraryItem[]
  /** Every resource for the chosen filter, the reader's stage first. */
  browse: LibraryItem[]
  formats: { value: ResourceFormat; count: number }[]
  /** Newest posts from KNEST, for the "from the school" strip. */
  posts: LibraryItem[]
  total: number
}

export function buildLibrary(input: { resources: LibraryItem[]; posts: LibraryItem[]; stage: string | null; format?: string }): Library {
  const { resources, posts, stage } = input
  const format = isResourceFormat(input.format) ? input.format : null

  const featuredResources = resources.filter((r) => r.featured).slice(0, 4)
  const featured = [...featuredResources, ...posts].slice(0, 6)
  const inSlider = new Set(featured.map((i) => i.key))

  const forStage = stage ? resources.filter((r) => r.stages.includes(stage) && !inSlider.has(r.key)).slice(0, 6) : []

  const filtered = format ? resources.filter((r) => r.kind === format) : resources
  // Stable: the reader's stage first, everything else keeps the order the CMS gave (newest first).
  const browse = stage ? [...filtered.filter((r) => r.stages.includes(stage)), ...filtered.filter((r) => !r.stages.includes(stage))] : filtered

  const formats = RESOURCE_FORMATS.map((value) => ({ value, count: resources.filter((r) => r.kind === value).length })).filter((f) => f.count > 0)

  return { featured, forStage, browse, formats, posts: posts.slice(0, 3), total: resources.length + posts.length }
}
