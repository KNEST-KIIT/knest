import type { Metadata } from 'next'
import { absoluteUrl } from '@/lib/site-url'

/**
 * Shared search-metadata helpers. The single base URL comes from site-url (SITE_URL, then
 * NEXT_PUBLIC_SITE_URL), so no page hardcodes a host.
 */

export type MetadataImage = number | string | { url?: string | null; alt?: string | null; width?: number | null; height?: number | null } | null | undefined

/** Extracts a safe absolute or relative image string/descriptor for Open Graph / Twitter metadata. */
function resolveOgImage(image: MetadataImage) {
  if (!image || typeof image === 'number') return undefined
  if (typeof image === 'string') return image.trim() ? [{ url: image.trim() }] : undefined
  if (!image.url?.trim()) return undefined
  return [
    {
      url: image.url.trim(),
      ...(image.alt ? { alt: image.alt } : {}),
      ...(image.width ? { width: image.width } : {}),
      ...(image.height ? { height: image.height } : {}),
    },
  ]
}

/** Canonical + Open Graph URL fields for a path such as "/events/demo-day". */
export function pageUrls(path: string) {
  const url = absoluteUrl(path)
  return { alternates: { canonical: url }, openGraph: { url, siteName: 'KNEST', locale: 'en_IN' } }
}

/** Complete Next.js Metadata builder with canonical, Open Graph, Twitter cards, optional image, and robots. */
export function buildPageMetadata({
  title,
  description,
  path,
  type = 'website',
  image,
  publishedTime,
  noIndex = false,
}: {
  title: string
  description?: string | null
  path: string
  type?: 'website' | 'article' | 'profile'
  image?: MetadataImage
  publishedTime?: string | null
  noIndex?: boolean
}): Metadata {
  const urls = pageUrls(path)
  const ogImages = resolveOgImage(image)
  const cleanDescription = description?.trim() || undefined
  return {
    title,
    ...(cleanDescription ? { description: cleanDescription } : {}),
    alternates: urls.alternates,
    openGraph: {
      ...urls.openGraph,
      type,
      title,
      ...(cleanDescription ? { description: cleanDescription } : {}),
      ...(ogImages ? { images: ogImages } : {}),
      ...(type === 'article' && publishedTime ? { publishedTime } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      ...(cleanDescription ? { description: cleanDescription } : {}),
      ...(ogImages ? { images: ogImages.map((i) => i.url) } : {}),
    },
    ...(noIndex ? { robots: { index: false, follow: true } } : {}),
  }
}

/**
 * Serialises JSON-LD for an inline script. "<" is escaped so content from the CMS can never
 * close the script element early.
 */
export function jsonLd(data: Record<string, unknown>): string {
  return JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')
}

/** The publisher entity, limited to facts the site states about itself. */
export function organizationRef() {
  return { '@type': 'Organization', name: 'KNEST', url: absoluteUrl('/') }
}

/** BreadcrumbList for a trail of [name, path] pairs, first item being the section root. */
export function breadcrumbs(trail: Array<[name: string, path: string]>) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, path], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: absoluteUrl(path),
    })),
  }
}

/** Extracts plain text from a Payload Lexical node tree (for JSON-LD answers/abstracts). */
export function lexicalPlainText(node: unknown): string {
  if (!node || typeof node !== 'object') return ''
  const record = node as { text?: unknown; children?: unknown[]; root?: unknown }
  if (typeof record.text === 'string') return record.text
  if (record.root) return lexicalPlainText(record.root)
  if (!Array.isArray(record.children)) return ''
  return record.children.map(lexicalPlainText).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
}
