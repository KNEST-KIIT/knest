import { formatEventTime } from '@/lib/dates'
import type { OnboardingPreview } from './preview-types'

export type StartHereItem = {
  kind: 'program' | 'event' | 'resource'
  href: string
  title: string
  blurb: string
  meta: string
}

const FORMAT_LABELS: Record<string, string> = {
  guide: 'Guide',
  template: 'Template',
  playbook: 'Playbook',
  video: 'Video',
  article: 'Article',
  worksheet: 'Worksheet',
}

const PEOPLE_ROLES = new Set(['mentor', 'investor', 'partner'])

/**
 * Up to three real things to do first, chosen from what KNEST has published.
 *
 * Rules, all visible to a reader of this file:
 *  - Founders, students, alumni and others: one open program that fits their stage, the next event, and one
 *    resource for their stage. A kind with no fitting item is left out, never filled with something that does
 *    not fit.
 *  - Mentors, investors and partners have no founder stage, so they get the next events and one resource.
 */
export function pickStartHere(preview: OnboardingPreview, stage: string | null, role: string | null): StartHereItem[] {
  const items: StartHereItem[] = []

  const eventItem = (index: number): StartHereItem | null => {
    const event = preview.events[index]
    if (!event) return null
    return { kind: 'event', href: `/events/${event.slug}`, title: event.title, blurb: event.summary, meta: formatEventTime(event.startsAt) }
  }

  const resourceMatching = (matches: (stages: string[]) => boolean): StartHereItem | null => {
    const resource = preview.resources.find((r) => matches(r.stages))
    if (!resource) return null
    const label = FORMAT_LABELS[resource.format] ?? 'Resource'
    return {
      kind: 'resource',
      href: `/resources/${resource.slug}`,
      title: resource.title,
      blurb: resource.summary,
      meta: resource.minutes ? `${label}, ${resource.minutes} min` : label,
    }
  }

  if (role && PEOPLE_ROLES.has(role)) {
    for (const index of [0, 1]) {
      const event = eventItem(index)
      if (event) items.push(event)
    }
    const resource = resourceMatching(() => true)
    if (resource) items.push(resource)
    return items
  }

  if (stage) {
    const program = preview.programs.find((p) => p.open && p.stages.includes(stage))
    if (program) {
      items.push({ kind: 'program', href: `/programs/${program.slug}`, title: program.title, blurb: program.tagline, meta: 'Applications open' })
    }
  }
  const event = eventItem(0)
  if (event) items.push(event)
  if (stage) {
    const resource = resourceMatching((stages) => stages.includes(stage))
    if (resource) items.push(resource)
  }
  return items
}
