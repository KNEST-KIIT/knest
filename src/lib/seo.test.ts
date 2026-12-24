import { afterEach, describe, expect, it, vi } from 'vitest'
import { breadcrumbs, buildPageMetadata, jsonLd, pageUrls } from './seo'

afterEach(() => vi.unstubAllEnvs())

describe('seo helpers', () => {
  it('builds canonical and og url from the single configured host', () => {
    vi.stubEnv('SITE_URL', 'https://example.test/')
    const urls = pageUrls('/events/demo-day')
    expect(urls.alternates.canonical).toBe('https://example.test/events/demo-day')
    expect(urls.openGraph.url).toBe('https://example.test/events/demo-day')
  })

  it('escapes "<" so CMS text cannot close the script element', () => {
    const out = jsonLd({ '@type': 'Article', headline: '</script><b>x' })
    expect(out).not.toContain('</script>')
    expect(JSON.parse(out).headline).toBe('</script><b>x')
  })

  it('numbers breadcrumb items from 1 with absolute urls', () => {
    vi.stubEnv('SITE_URL', 'https://example.test')
    const list = breadcrumbs([['Blog', '/blog'], ['Post', '/blog/post']])
    expect(list.itemListElement.map((i) => i.position)).toEqual([1, 2])
    expect(list.itemListElement[1]?.item).toBe('https://example.test/blog/post')
  })

  it('builds complete page metadata with canonical, openGraph, twitter, and image', () => {
    vi.stubEnv('SITE_URL', 'https://kiitnest.com')
    const meta = buildPageMetadata({
      title: 'Founders Cohort',
      description: 'Apply now',
      path: '/programs/founders',
      image: { url: '/media/hero.jpg', alt: 'Cohort' },
    })
    expect(meta.alternates?.canonical).toBe('https://kiitnest.com/programs/founders')
    expect(meta.openGraph?.images).toEqual([{ url: '/media/hero.jpg', alt: 'Cohort' }])
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image', title: 'Founders Cohort' })
  })
})
