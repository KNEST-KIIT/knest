import { Avatar, ButtonLink, Card, EmptyState, Heading, LinkCard, Tag } from '@/components/ui'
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
      {/* Requests from members: the reason a mentor opens this page */}
      <Card variant="panel" padding="md">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <Heading as="h2" size="heading" uppercase={false} id="mentor-requests-heading">
              Requests for you
            </Heading>
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              {openCount > 0 ? `${openCount} waiting for your answer` : 'Nothing waiting'}
            </p>
          </div>
          <ButtonLink href="/dashboard/mentor-requests" variant={openCount > 0 ? 'primary' : 'secondary'} size="sm">
            {openCount > 0 ? 'Answer requests' : 'Open requests'}
          </ButtonLink>
        </div>
        {recent.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            size="inline"
            heading={mentor ? 'No requests yet' : 'Requests start once your profile page is live'}
            body={mentor ? 'When a member asks you for an introduction you get a notification, and it appears here. Each request lapses after 14 days.' : 'You are approved. The team is preparing your public profile page; members can ask you for an introduction from there.'}
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {recent.slice(0, 3).map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)]/60 p-3 sm:p-4">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-[length:var(--text-small)] font-semibold text-[var(--color-ink)]">{r.otherName}</p>
                  <p className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{r.needLabel || 'No topic given'}</p>
                </div>
                <MentorRequestStatusBadge status={r.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Mentor Profile Overview */}
      <Card variant="panel" padding="md">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Heading as="h2" size="heading" uppercase={false}>
            Advisory Profile
          </Heading>
          <div className="flex flex-wrap items-center gap-2">
            {mentor && <Tag tone="positive">Published profile</Tag>}
            <ButtonLink href="/onboarding?step=mentor-profile&next=/dashboard" variant="secondary" size="sm">
              Update advisory details
            </ButtonLink>
          </div>
        </div>

        {!mentor ? (
          <EmptyState
            headingLevel="h3"
            size="inline"
            heading="Your public profile page is being prepared"
            body="You are approved. The team creates the public page that goes in the mentor directory. Contact us to change your advisory areas or bio."
            action={
              <ButtonLink href="/contact?topic=mentor" variant="secondary">
                Contact Advisory Team
              </ButtonLink>
            }
          />
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)]/50 p-4 sm:flex-row sm:items-center">
            <Avatar
              name={mentor.name}
              src={typeof mentor.photo === 'object' ? mentor.photo?.url : null}
              size="lg"
            />
            <div className="w-full min-w-0 flex-1 [overflow-wrap:anywhere]">
              <p className="text-base font-semibold text-[var(--color-ink)]">{mentor.name}</p>
              <p className="mt-0.5 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                {[mentor.title, mentor.organization].filter(Boolean).join(' · ')}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {mentor.expertise.map((area) => (
                  <Tag key={area} tone="archive" className="max-w-full">
                    {expertiseLabel(area)}
                  </Tag>
                ))}
              </div>
              <div className="mt-4 border-t border-[var(--color-line)] pt-3">
                <ButtonLink href={`/mentors/${mentor.slug}`} variant="secondary" size="sm" iconAfter="arrow-right">
                  View Public Profile Page
                </ButtonLink>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Cohorts & Programs Supported */}
      <Card variant="panel" padding="md">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Programs You Support
            </Heading>
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              Active incubation batches and grant tracks under your advisory
            </p>
          </div>
          <ButtonLink href="/programs" variant="secondary" size="sm">
            All Programs
          </ButtonLink>
        </div>

        {programs.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            size="inline"
            heading="No Program Assignments Yet"
            body="When you are paired with an active student batch or grant program, it will appear here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {programs.map((program) => (
              <LinkCard key={program.id} href={`/programs/${program.slug}`} label={`View ${program.title}`} variant="panel">
                <p className="font-semibold text-[length:var(--text-small)] text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
                  {program.title}
                </p>
                <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)] line-clamp-2">
                  {program.tagline}
                </p>
              </LinkCard>
            ))}
          </div>
        )}
      </Card>

      {/* Upcoming Events */}
      <Card variant="panel" padding="md">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Campus Events &amp; Demo Days
            </Heading>
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              Upcoming pitch sessions, workshops, and guest lectures
            </p>
          </div>
          <ButtonLink href="/events" variant="secondary" size="sm">
            Full Calendar
          </ButtonLink>
        </div>

        {events.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            size="inline"
            heading="No Upcoming Events Scheduled"
            body="Upcoming sessions, pitch reviews, and hackathons will be listed here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.slice(0, 3).map((event) => (
              <LinkCard key={event.id} href={`/events/${event.slug}`} label={`View ${event.title}`} variant="panel">
                <p className="font-semibold text-[length:var(--text-small)] text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
                  {event.title}
                </p>
                <p className="mt-1 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                  {formatEventTime(event.startsAt)}
                </p>
              </LinkCard>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
