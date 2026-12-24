import { listPrograms } from '@/server/content/programs'
import { listUpcomingEvents } from '@/server/content/events'
import { listResources } from '@/server/content/resources'
import type { OnboardingPreview } from './preview-types'

/**
 * What the last onboarding screen can point at: real programs, events and resources, nothing invented.
 * Stage matching happens in the browser, because the person picks their stage on this very screen flow.
 *
 * Onboarding must never fail because the CMS is slow or down, so every read falls back to empty and the
 * screen says honestly that content will appear as KNEST publishes it.
 */

export async function getOnboardingPreview(): Promise<OnboardingPreview> {
  const [programs, events, resources] = await Promise.all([
    listPrograms().catch(() => []),
    listUpcomingEvents().catch(() => []),
    listResources().catch(() => []),
  ])
  return {
    programs: programs.slice(0, 24).map((p) => ({
      slug: p.slug,
      title: p.title,
      tagline: p.tagline,
      stages: p.stage ?? [],
      open: p.applicationStatus === 'open',
    })),
    events: events.slice(0, 3).map((e) => ({ slug: e.slug, title: e.title, summary: e.summary, startsAt: e.startsAt })),
    resources: resources.slice(0, 40).map((r) => ({
      slug: r.slug,
      title: r.title,
      summary: r.summary,
      format: r.format,
      stages: r.stages ?? [],
      minutes: r.readingMinutes ?? null,
    })),
  }
}
