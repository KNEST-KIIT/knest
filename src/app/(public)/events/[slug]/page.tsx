import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Avatar, BackLink, Heading, Tag } from '@/components/ui'
import { RichText } from '@/components/content/rich-text'
import { formatEventTime, hasPassed } from '@/lib/dates'
import { getEventBySlug } from '@/server/content/events'
import { getRegistrationCount, getRegistrationStatus } from '@/server/events/actions'
import { getSessionUser } from '@/server/auth/guards'
import { RegisterButton } from './register-button'
import { breadcrumbs, buildPageMetadata, jsonLd, organizationRef, pageUrls } from '@/lib/seo'

const TYPE_LABELS: Record<string, string> = {
  workshop: 'Workshop',
  talk: 'Talk',
  ideation: 'Ideation session',
  demo_day: 'Demo day',
  networking: 'Networking',
  hackathon: 'Hackathon',
  office_hours: 'Office hours',
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const event = await getEventBySlug(slug)
  if (!event) return {}
  return buildPageMetadata({
    title: event.seo?.title || event.title,
    description: event.seo?.description || event.summary,
    path: `/events/${slug}`,
    image: event.seo?.image,
  })
}

export default async function EventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const event = await getEventBySlug(slug)
  if (!event) notFound()

  const [user, registeredCount] = await Promise.all([getSessionUser(), getRegistrationCount(event.id)])
  const initiallyRegistered = user ? await getRegistrationStatus(user.id, event.id) : false
  // Defend against legacy inverted date ranges: if endsAt is earlier than startsAt, use startsAt
  const startTime = new Date(event.startsAt).getTime()
  const endTime = event.endsAt ? new Date(event.endsAt).getTime() : NaN
  const validRange = isNaN(endTime) || endTime > startTime
  const effectiveEnd = validRange && event.endsAt ? event.endsAt : event.startsAt
  const finished = hasPassed(effectiveEnd)
  const full = Boolean(event.capacity && registeredCount >= event.capacity && !initiallyRegistered)
  let hasValidExternalRegistration = false
  if (event.registrationUrl) {
    try {
      const parsed = new URL(event.registrationUrl.trim())
      hasValidExternalRegistration = parsed.protocol === 'http:' || parsed.protocol === 'https:'
    } catch {
      hasValidExternalRegistration = false
    }
  }

  const mentorSpeakers = (event.mentorSpeakers ?? []).filter((m) => typeof m === 'object')
  const otherSpeakers = event.speakers ?? []

  const canonicalUrl = pageUrls(`/events/${slug}`).alternates.canonical
  const attendanceMode =
    event.format === 'online'
      ? 'https://schema.org/OnlineEventAttendanceMode'
      : event.format === 'hybrid'
        ? 'https://schema.org/MixedEventAttendanceMode'
        : 'https://schema.org/OfflineEventAttendanceMode'
  const eventLocation =
    event.format === 'online'
      ? { '@type': 'VirtualLocation', url: canonicalUrl }
      : event.format === 'hybrid'
        ? [
            ...(event.location ? [{ '@type': 'Place', name: event.location }] : []),
            { '@type': 'VirtualLocation', url: canonicalUrl },
          ]
        : event.location
          ? { '@type': 'Place', name: event.location }
          : undefined

  // Only fields the event record holds. No price, performer or availability is asserted.
  const structured = jsonLd({
    '@graph': [
      {
        '@type': 'Event',
        name: event.title,
        description: event.summary,
        url: canonicalUrl,
        eventAttendanceMode: attendanceMode,
        startDate: event.startsAt,
        ...(event.endsAt && validRange ? { endDate: event.endsAt } : {}),
        ...(eventLocation ? { location: eventLocation } : {}),
        organizer: organizationRef(),
      },
      breadcrumbs([
        ['Events', '/events'],
        [event.title, `/events/${slug}`],
      ]),
    ],
  })

  return (
    <div className="mx-auto w-full max-w-160 px-3 py-8 sm:px-6 md:px-10 md:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <BackLink href="/events" className="mb-6">All events</BackLink>
      <div className="max-w-[68ch]">
        <Tag tone="archive">{TYPE_LABELS[event.eventType ?? 'workshop']}</Tag>
        <Heading as="h1" size="display" className="mt-4">
          {event.title}
        </Heading>
        <p className="mt-4 text-[length:var(--text-heading)] text-[var(--color-ink-soft)]">{event.summary}</p>
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          <span>{formatEventTime(event.startsAt)}</span>
          {finished && <Tag tone="archive">Finished</Tag>}
          {event.location && <span>{event.location}</span>}
          {event.capacity && <span>{registeredCount} of {event.capacity} spots taken</span>}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-8 md:gap-10 [overflow-wrap:anywhere]">
          {event.description && (
            <section>
              <Heading as="h2" size="heading">
                About this event
              </Heading>
              <RichText data={event.description} className="mt-4" />
            </section>
          )}

          {(mentorSpeakers.length > 0 || otherSpeakers.length > 0) && (
            <section>
              <Heading as="h2" size="heading">
                Who&rsquo;s speaking
              </Heading>
              <div className="mt-4 flex flex-col gap-4">
                {mentorSpeakers.map((mentor) => (
                  <div key={mentor.id} className="flex items-center gap-3">
                    <Avatar name={mentor.name} src={typeof mentor.photo === 'object' ? mentor.photo?.url : null} />
                    <div>
                      <p className="font-medium">{mentor.name}</p>
                      <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                        {[mentor.title, mentor.organization].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </div>
                ))}
                {otherSpeakers.map((speaker, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Avatar name={speaker.name} src={typeof speaker.photo === 'object' ? speaker.photo?.url : null} />
                    <div>
                      <p className="font-medium">{speaker.name}</p>
                      <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                        {[speaker.title, speaker.organization].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside>
          <div className="sticky top-[6rem] rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 shadow-[var(--shadow-raised)]">
            {finished ? (
              <div>
                <p className="font-medium">This event has finished.</p>
                <Link href="/events" className="mt-3 inline-flex min-h-[2.75rem] items-center text-[var(--color-signal)] underline underline-offset-4">
                  See upcoming events
                </Link>
              </div>
            ) : (
              <>
                {hasValidExternalRegistration ? (
                  <a
                    href={event.registrationUrl!.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[var(--control-height-lg)] w-full items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-signal)] px-4 font-medium text-[var(--color-paper-raised)] transition-colors hover:bg-[var(--color-signal-deep)]"
                  >
                    Register<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <RegisterButton eventId={event.id} slug={slug} initiallyRegistered={initiallyRegistered} full={full} />
                )}
                <a
                  href={`/events/${slug}/calendar.ics`}
                  download
                  className="mt-3 inline-flex min-h-[2.75rem] w-full items-center justify-center text-[length:var(--text-small)] text-[var(--color-ink-soft)] underline underline-offset-4 hover:text-[var(--color-ink)]"
                >
                  Add to calendar
                </a>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
