import { Avatar, ButtonLink, EmptyState, Heading, LinkCard, Tag } from '@/components/ui'
import { formatEventTime } from '@/lib/dates'
import { EXPERTISE_OPTIONS } from '@/payload/fields/taxonomy'
import { getMentorByUserId } from '@/server/content/mentors'
import { listProgramsByMentor } from '@/server/content/programs'
import { listUpcomingEvents } from '@/server/content/events'
import type { SessionUser } from '@/server/auth/guards'
import { getMentorStanding } from '@/server/mentors/standing'
import { countOpenReceived, listReceivedRequests } from '@/server/mentors/requests'
import { MentorPending } from './mentor-pending'
import { MentorRequestStatusBadge } from './mentor-requests/status-badge'
import { Icon } from '@/components/ui/icon'

function expertiseLabel(value: string): string {
  return EXPERTISE_OPTIONS.find((o) => o.value === value)?.label ?? value
}

export async function MentorDashboard({ user }: { user: SessionUser }) {
  const mentor = await getMentorByUserId(user.id)
  // Mentor chrome is for vetted mentors only (PM-17). Until the team approves, the mentor sees an honest status.
  const standing = await getMentorStanding(user.id, mentor)
  if (!standing.vetted) return <MentorPending user={user} status={standing.status === 'declined' ? 'declined' : 'pending'} />
  const [openCount, recent] = await Promise.all([countOpenReceived(user.id), listReceivedRequests(user.id)])
  const [programs, events] = await Promise.all([
    mentor ? listProgramsByMentor(mentor.id) : Promise.resolve([]),
    listUpcomingEvents(),
  ])

  return (
    <div className="flex flex-col gap-8">
      {/* Mentor Quick Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-sm sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-signal)]/10 text-[var(--color-signal)] font-bold text-lg">
            <span aria-hidden="true">M</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--color-ink)]">Mentor hub</span>
            </div>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Support for student founders and KIIT ventures
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href="/contact?topic=mentor" variant="secondary" size="sm" className="text-xs">
            Contact the team
          </ButtonLink>
          <ButtonLink href="/events" variant="secondary" size="sm" className="text-xs">
            Community Events
          </ButtonLink>
          <ButtonLink href="/dashboard/account" variant="secondary" size="sm" className="text-xs">
            Edit Profile
          </ButtonLink>
        </div>
      </div>

      {/* Requests from members: the reason a mentor opens this page */}
      <section aria-labelledby="mentor-requests-heading" className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <Heading as="h2" size="heading" uppercase={false} id="mentor-requests-heading">
              Requests for you
            </Heading>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{openCount > 0 ? `${openCount} waiting for your answer` : 'Nothing waiting'}</p>
          </div>
          <ButtonLink href="/dashboard/mentor-requests" variant={openCount > 0 ? 'primary' : 'secondary'} size="sm" className="text-xs">
            {openCount > 0 ? 'Answer requests' : 'Open requests'}
          </ButtonLink>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            className="border-none shadow-none"
            heading={mentor ? 'No requests yet' : 'Requests start once your profile page is live'}
            body={mentor ? 'When a member asks you for an introduction you get a notification, and it appears here. Each request lapses after 14 days.' : 'You are approved. The team is preparing your public profile page; members can ask you for an introduction from there.'}
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {recent.slice(0, 3).map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-4">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-sm font-semibold text-[var(--color-ink)]">{r.otherName}</p>
                  <p className="text-xs text-[var(--color-ink-muted)]">{r.needLabel || 'No topic given'}</p>
                </div>
                <MentorRequestStatusBadge status={r.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Mentor Profile Overview */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-4">
          <Heading as="h2" size="heading" uppercase={false}>
            Advisory Profile
          </Heading>
          {mentor && (
            <span className="rounded-full bg-[var(--color-positive-wash)] px-2.5 py-0.5 text-[length:var(--text-micro)] font-medium text-[var(--color-positive)] border border-[var(--color-positive)]/30">
              Published profile
            </span>
          )}
        </div>

        {!mentor ? (
          <EmptyState
            headingLevel="h3"
            className="border-none shadow-none"
            heading="Your public profile page is being prepared"
            body="You are approved. The team creates the public page that goes in the mentor directory. Contact us to change your advisory areas or bio."
            action={
              <ButtonLink href="/contact?topic=mentor" variant="secondary">
                Contact Advisory Team
              </ButtonLink>
            }
          />
        ) : (
          <div className="flex flex-col items-start gap-5 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-5 sm:flex-row sm:items-center">
            <Avatar
              name={mentor.name}
              src={typeof mentor.photo === 'object' ? mentor.photo?.url : null}
              size="lg"
            />
            <div className="w-full min-w-0 flex-1 [overflow-wrap:anywhere]">
              <div className="flex items-center gap-2">
                <p className="text-base font-semibold text-[var(--color-ink)]">{mentor.name}</p>
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                {[mentor.title, mentor.organization].filter(Boolean).join(' · ')}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {mentor.expertise.map((area) => (
                  <Tag key={area} tone="archive" className="max-w-full text-xs">
                    {expertiseLabel(area)}
                  </Tag>
                ))}
              </div>
              <div className="mt-4 pt-3 border-t border-[var(--color-line)]/50">
                <ButtonLink href={`/mentors/${mentor.slug}`} variant="secondary" size="sm" className="text-xs">
                  View Public Profile Page <Icon name="arrow-right" className="inline size-4 align-[-0.2em]" />
                </ButtonLink>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Cohorts & Programs Supported */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Programs You Support
            </Heading>
            <p className="text-xs text-[var(--color-ink-muted)] mt-1">
              Active incubation batches and grant tracks under your advisory
            </p>
          </div>
          <ButtonLink href="/programs" variant="secondary" size="sm" className="text-xs">
            All Programs
          </ButtonLink>
        </div>

        {programs.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            className="border-none shadow-none"
            heading="No Program Assignments Yet"
            body="When you are paired with an active student batch or grant program, it will appear here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {programs.map((program) => (
              <LinkCard
                key={program.id}
                href={`/programs/${program.slug}`}
                label={`View ${program.title}`}
                className="group hover:border-[var(--color-signal)]/50 transition-all"
              >
                <p className="font-semibold text-sm text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
                  {program.title}
                </p>
                <p className="mt-1 text-xs text-[var(--color-ink-soft)] line-clamp-2">
                  {program.tagline}
                </p>
              </LinkCard>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Events */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Campus Events & Demo Days
            </Heading>
            <p className="text-xs text-[var(--color-ink-muted)] mt-1">
              Upcoming pitch sessions, workshops, and guest lectures
            </p>
          </div>
          <ButtonLink href="/events" variant="secondary" size="sm" className="text-xs">
            Full Calendar
          </ButtonLink>
        </div>

        {events.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            className="border-none shadow-none"
            heading="No Upcoming Events Scheduled"
            body="Upcoming sessions, pitch reviews, and hackathons will be listed here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.slice(0, 3).map((event) => (
              <LinkCard
                key={event.id}
                href={`/events/${event.slug}`}
                label={`View ${event.title}`}
                className="group hover:border-[var(--color-signal)]/50 transition-all"
              >
                <p className="font-semibold text-sm text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
                  {event.title}
                </p>
                <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                  {formatEventTime(event.startsAt)}
                </p>
              </LinkCard>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
