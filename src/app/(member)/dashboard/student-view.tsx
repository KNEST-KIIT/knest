import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { users } from '@/db/schema'
import { ButtonLink, EmptyState, Heading, LinkCard } from '@/components/ui'
import { formatDate, formatEventTime, monthAndDay } from '@/lib/dates'
import { RESOURCES_EMPTY } from '@/lib/empty-state-copy'
import { resourceDestination } from '@/lib/resource-url'
import { isLabBookingEnabled } from '@/server/features'
import { pathHref } from '@/server/onboarding/destination'
import { recommend } from '@/server/onboarding/recommend'
import { listRecommendedEvents } from '@/server/content/events'
import { listRecommendedResources } from '@/server/content/resources'
import { listApplicationsForUser } from '@/server/applications/actions'
import type { SessionUser } from '@/server/auth/guards'
import { ApplicationStatusBadge } from './applications/status-badge'
import { NextStepCard } from './next-step-card'

const ROADMAP_STAGES = [
  { id: 'exploring', label: 'Exploring', subtitle: 'Problem Hunt' },
  { id: 'idea', label: 'Idea Validation', subtitle: 'Problem Validation' },
  { id: 'mvp', label: 'MVP Prototype', subtitle: 'Code & Hardware' },
  { id: 'early_revenue', label: 'Early Traction', subtitle: 'Pilot & Users' },
  { id: 'scaling', label: 'Incubated Venture', subtitle: 'KNEST Cohort' },
]

export async function StudentDashboard({
  user,
  notificationsSlot,
}: {
  user: SessionUser
  notificationsSlot?: React.ReactNode
}) {
  const [events, resources, applications, profileRow] = await Promise.all([
    listRecommendedEvents(user.journeyStage),
    listRecommendedResources(user.journeyStage),
    listApplicationsForUser(user.id),
    db.query.users.findFirst({
      where: eq(users.id, user.id),
      columns: { school: true, skills: true, graduationYear: true },
    }),
  ])

  const labBookingOn = isLabBookingEnabled()
  const result = recommend(user.platformRole, user.journeyStage)

  // Derive the most actionable next step based on actual application status
  const acceptedApp = applications.find((a) => a.application.status === 'accepted')
  const draftApp = applications.find((a) => a.application.status === 'draft')
  const submittedApp = applications.find(
    (a) =>
      a.application.status === 'submitted' ||
      a.application.status === 'under_review' ||
      a.application.status === 'shortlisted' ||
      a.application.status === 'interview',
  )

  let nextStep: { eyebrow: string; heading: string; body: string; actionLabel: string; actionHref: string }

  if (acceptedApp) {
    nextStep = {
      eyebrow: 'Accepted Application',
      heading: `Welcome to ${acceptedApp.programTitle}`,
      body: 'Your application has been accepted into the cohort. Check your onboarding schedule and lab resources.',
      actionLabel: 'View acceptance',
      actionHref: `/dashboard/applications/${acceptedApp.application.id}`,
    }
  } else if (draftApp && draftApp.programSlug) {
    nextStep = {
      eyebrow: 'Draft in progress',
      heading: `Continue ${draftApp.programTitle}`,
      body: 'You have an unfinished application draft. Complete your submission to be evaluated by the incubation committee.',
      actionLabel: 'Continue application',
      actionHref: `/apply/${draftApp.programSlug}`,
    }
  } else if (submittedApp) {
    nextStep = {
      eyebrow: 'Application under review',
      heading: `${submittedApp.programTitle}`,
      body: 'Your application is actively being evaluated by KNEST mentors and committee members. Track its progress here.',
      actionLabel: 'View status',
      actionHref: `/dashboard/applications/${submittedApp.application.id}`,
    }
  } else {
    nextStep = {
      eyebrow: 'Your next step',
      heading: result.headline || result.body,
      body: result.reason,
      actionLabel: result.cta,
      actionHref: pathHref(result.path, user.journeyStage),
    }
  }

  // Determine current stage index for roadmap
  const currentStageIndex = ROADMAP_STAGES.findIndex(
    (s) => s.id === (user.journeyStage || 'exploring'),
  )
  const activeIndex = currentStageIndex >= 0 ? currentStageIndex : 0

  return (
    <div className="flex flex-col gap-10">
      {/* One thing leads: the next step, with the journey as a thin line beneath it. */}
      <section aria-labelledby="journey-progress">
        <NextStepCard
          eyebrow={nextStep.eyebrow}
          heading={nextStep.heading}
          body={nextStep.body}
          actionLabel={nextStep.actionLabel}
          actionHref={nextStep.actionHref}
        />
        {user.journeyStage && (
          <div className="mt-4 flex flex-col gap-2 px-1 sm:flex-row sm:items-center sm:justify-between">
            <p id="journey-progress" className="text-sm text-[var(--color-ink-soft)]">
              Stage {activeIndex + 1} of {ROADMAP_STAGES.length}:{' '}
              <span className="font-medium text-[var(--color-ink)]">{ROADMAP_STAGES[activeIndex]?.label}</span>
              {profileRow?.school ? <span className="text-[var(--color-ink-muted)]"> &middot; {profileRow.school}</span> : null}
            </p>
            <ol className="flex items-center gap-1.5" aria-label="Journey stages">
              {ROADMAP_STAGES.map((stage, idx) => (
                <li
                  key={stage.id}
                  aria-current={idx === activeIndex ? 'step' : undefined}
                  title={stage.label}
                  className={`h-1.5 w-8 rounded-full ${
                    idx < activeIndex
                      ? 'bg-[var(--color-positive)]'
                      : idx === activeIndex
                        ? 'bg-[var(--color-signal)]'
                        : 'bg-[var(--color-line)]'
                  }`}
                >
                  <span className="sr-only">
                    {stage.label}
                    {idx < activeIndex ? ', done' : idx === activeIndex ? ', current' : ''}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* Applications / Active Drafts */}
      {applications.length > 0 && (
        <section className="rounded-2xl border border-[var(--color-line)] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <Heading as="h2" size="heading" uppercase={false}>
                Your applications
              </Heading>
              <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                Submitted applications are reviewed by the KNEST faculty and EIR committee.
              </p>
            </div>
            <ButtonLink href="/dashboard/applications" variant="secondary" size="sm">
              View all ({applications.length})
            </ButtonLink>
          </div>
          <div className="flex flex-col gap-3">
            {applications.slice(0, 4).map(({ application, programTitle, programSlug }) => (
              <div
                key={application.id}
                className="group flex flex-col gap-3 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper-soft)]/50 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-signal)]/50 hover:bg-white hover:shadow-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <p className="font-semibold text-[var(--color-ink)]">{programTitle}</p>
                    <ApplicationStatusBadge status={application.status} />
                  </div>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                    {application.status === 'draft'
                      ? 'Draft in progress'
                      : application.submittedAt
                        ? `Submitted ${formatDate(application.submittedAt)}`
                        : 'Not submitted'}
                  </p>
                </div>
                <ButtonLink
                  href={
                    application.status === 'draft' && programSlug
                      ? `/apply/${programSlug}`
                      : `/dashboard/applications/${application.id}`
                  }
                  size="sm"
                  variant={application.status === 'accepted' ? 'primary' : 'secondary'}
                >
                  {application.status === 'draft' ? 'Continue application' : 'View status'}
                </ButtonLink>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quiet shortcuts. Labs only when booking is actually switched on. */}
      <section aria-labelledby="explore-heading">
        <Heading as="h2" size="heading" uppercase={false}>
          <span id="explore-heading">Explore</span>
        </Heading>
        <ul className={`mt-4 grid gap-4 ${labBookingOn ? 'sm:grid-cols-2' : ''}`}>
          {labBookingOn && (
            <li>
              <LinkCard href="/dashboard/lab-booking" label="Book a lab" className="!p-5">
                <p className="font-semibold text-[var(--color-ink)]">Book a lab</p>
                <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
                  Reserve time in a maker space or lab. The lab head approves each request.
                </p>
              </LinkCard>
            </li>
          )}
          <li>
            <LinkCard href="/hackathons" label="Hackathons" className="!p-5">
              <p className="font-semibold text-[var(--color-ink)]">Hackathons</p>
              <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
                Form a squad, build over a weekend, and present to judges.
              </p>
            </LinkCard>
          </li>
        </ul>
      </section>

      {/* Notifications Slot */}
      {notificationsSlot}

      {/* Events & Masterclasses */}
      <section className="rounded-2xl border border-[var(--color-line)] bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Upcoming events
            </Heading>
            <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
              Workshops, pitch clinics, and founder firesides matching your journey stage.
            </p>
          </div>
          <ButtonLink href="/events" variant="secondary" size="sm" className="max-w-full whitespace-normal">
            Browse all events
          </ButtonLink>
        </div>

        {events.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            className="border-none shadow-none"
            heading="No events match your stage yet."
            body="Browse all campus events to see what is coming up next."
            action={
              <ButtonLink href="/events" variant="secondary">
                Browse all events
              </ButtonLink>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.slice(0, 3).map((event) => {
              const { month, day } = monthAndDay(event.startsAt)
              return (
                <LinkCard
                  key={event.id}
                  href={`/events/${event.slug}`}
                  label={`View ${event.title}`}
                  className="group !p-4 hover:border-[var(--color-signal)]/60 hover:shadow-xs transition-all"
                >
                  <div className="flex items-start gap-4">
                    <div className="flex min-w-[3.25rem] flex-col items-center justify-center rounded-xl border border-[var(--color-line)] bg-[var(--color-paper-soft)] px-2.5 py-2 text-center">
                      <span className="text-[length:var(--text-micro)] font-bold uppercase text-[var(--color-signal)] leading-none">
                        {month}
                      </span>
                      <span className="text-lg font-bold leading-none mt-1 text-[var(--color-ink)] font-[family-name:var(--font-display)]">
                        {day}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-[var(--color-ink)] line-clamp-1 group-hover:text-[var(--color-signal)] transition-colors">
                        {event.title}
                      </p>
                      <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                        {formatEventTime(event.startsAt)}
                      </p>
                    </div>
                  </div>
                </LinkCard>
              )
            })}
          </div>
        )}
      </section>

      {/* Venture Guides & Knowledge Base */}
      <section className="rounded-2xl border border-[var(--color-line)] bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              From the library
            </Heading>
            <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
              Curated frameworks for user interviews, pitch decks, and legal foundations.
            </p>
          </div>
          <ButtonLink href="/dashboard/library" variant="secondary" size="sm">
            Open the library
          </ButtonLink>
        </div>

        {resources.length === 0 ? (
          <EmptyState headingLevel="h3" className="border-none shadow-none" {...RESOURCES_EMPTY} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {resources.slice(0, 3).map((resource) => {
              const dest = resourceDestination(resource)
              return (
                <LinkCard
                  key={resource.id}
                  href={dest.href}
                  label={dest.label}
                  className="group !p-5 hover:border-[var(--color-signal)]/60 hover:shadow-xs transition-all"
                >
                  <p className="font-semibold text-sm text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
                    {resource.title}
                  </p>
                  <p className="mt-2 text-xs text-[var(--color-ink-soft)] line-clamp-2 leading-relaxed">
                    {resource.summary}
                  </p>
                </LinkCard>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
