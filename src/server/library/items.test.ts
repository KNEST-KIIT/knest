import { describe, expect, it } from 'vitest'
import { articleItem, buildLibrary, isResourceFormat, resourceItem } from './items'

const res = (over: Partial<Parameters<typeof resourceItem>[0]> & { slug: string }) =>
  resourceItem({ title: over.slug, summary: 's', format: 'guide', hasBody: true, hasFile: false, ...over })

const date = () => '1 Dec 2026'

describe('resourceItem', () => {
  it('opens a normal resource on its own page', () => {
    const item = res({ slug: 'a', readingMinutes: 7 })
    expect(item.href).toBe('/resources/a')
    expect(item.external).toBe(false)
    expect(item.meta).toBe('Guide, 7 min')
  })

  it('sends a purely external resource straight to the outside address, and says it is external', () => {
    const item = res({ slug: 'ext', hasBody: false, externalUrl: 'https://example.org/x' })
    expect(item.external).toBe(true)
    expect(item.href).toBe('https://example.org/x')
  })

  it('keeps an embeddable video on KNEST so it plays in the page', () => {
    const item = res({ slug: 'v', format: 'video', hasBody: false, externalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })
    expect(item.external).toBe(false)
    expect(item.href).toBe('/resources/v')
    expect(item.kind).toBe('video')
  })

  it('sends a video that cannot be embedded to its outside address', () => {
    const item = res({ slug: 'v2', format: 'video', hasBody: false, externalUrl: 'https://dailymotion.com/video/x7tgad0' })
    expect(item.external).toBe(true)
  })

  it('treats an unknown format as a guide, never crashing', () => {
    expect(res({ slug: 'odd', format: 'hologram' }).kind).toBe('guide')
  })
})

describe('buildLibrary', () => {
  const resources = [
    res({ slug: 'f1', featured: true, stages: ['idea'] }),
    res({ slug: 'idea-guide', stages: ['idea'], format: 'guide' }),
    res({ slug: 'scale-video', stages: ['scaling'], format: 'video', hasBody: false, externalUrl: 'https://youtu.be/dQw4w9WgXcQ' }),
    res({ slug: 'idea-template', stages: ['idea', 'validation'], format: 'template' }),
  ]
  const posts = [articleItem({ slug: 'p1', title: 'P1', summary: 's', publishedAt: '2026-12-01' }, date), articleItem({ slug: 'p2', title: 'P2', summary: 's' }, date)]

  it('puts featured resources first in the slider, then newest posts', () => {
    const lib = buildLibrary({ resources, posts, stage: null })
    expect(lib.featured.map((i) => i.key)).toEqual(['resource-f1', 'post-p1', 'post-p2'])
  })

  it('offers the reader their own stage without repeating what the slider already shows', () => {
    const lib = buildLibrary({ resources, posts, stage: 'idea' })
    expect(lib.forStage.map((i) => i.key)).toEqual(['resource-idea-guide', 'resource-idea-template'])
  })

  it('orders browse with the reader stage first and keeps the rest in order', () => {
    const lib = buildLibrary({ resources, posts, stage: 'idea' })
    expect(lib.browse.map((i) => i.key)).toEqual(['resource-f1', 'resource-idea-guide', 'resource-idea-template', 'resource-scale-video'])
  })

  it('filters by format and ignores a format it does not know', () => {
    expect(buildLibrary({ resources, posts, stage: null, format: 'video' }).browse.map((i) => i.key)).toEqual(['resource-scale-video'])
    expect(buildLibrary({ resources, posts, stage: null, format: 'nonsense' }).browse).toHaveLength(4)
  })

  it('counts only the formats that exist, so a filter never leads to an empty page', () => {
    const lib = buildLibrary({ resources, posts, stage: null })
    expect(lib.formats).toEqual([
      { value: 'video', count: 1 },
      { value: 'guide', count: 2 },
      { value: 'template', count: 1 },
    ])
  })

  it('says there is nothing when KNEST has published nothing', () => {
    const lib = buildLibrary({ resources: [], posts: [], stage: 'idea' })
    expect(lib.total).toBe(0)
    expect(lib.featured).toEqual([])
    expect(lib.forStage).toEqual([])
  })
})

describe('isResourceFormat', () => {
  it('accepts only the formats the library offers', () => {
    expect(isResourceFormat('video')).toBe(true)
    expect(isResourceFormat('post')).toBe(false)
    expect(isResourceFormat(undefined)).toBe(false)
  })
})
