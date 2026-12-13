import { absoluteUrl } from '@/lib/site-url'

/**
 * Shared search-metadata helpers. The single base URL comes from site-url (SITE_URL, then
 * NEXT_PUBLIC_SITE_URL), so no page hardcodes a host.
 */

/**
 * The site's social preview card (src/app/opengraph-image.tsx). The route exists, but with no root layout under
 * src/app nothing linked it, so it is referenced explicitly here and in the site document's metadata.
 */
export const SOCIAL_IMAGE = { url: '/opengraph-image', width: 1200, height: 630, alt: 'KNEST, the innovation and entrepreneurship ecosystem of KIIT' }

/** Canonical + Open Graph URL fields for a path such as "/events/demo-day". */
export function pageUrls(path: string) {
  const url = absoluteUrl(path)
  return { alternates: { canonical: url }, openGraph: { url, siteName: 'KNEST', locale: 'en_IN', images: [SOCIAL_IMAGE] } }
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
