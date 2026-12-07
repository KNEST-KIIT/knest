import { ButtonLink, EmptyState, Heading, LinkCard } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { RESOURCES_EMPTY } from '@/lib/empty-state-copy'
import { resourceDestination } from '@/lib/resource-url'
import { listApplicationsForUser } from '@/server/applications/actions'
import { getProgramById } from '@/server/content/programs'
import { getStartupForUser } from '@/server/content/startups'
import { isLabBookingEnabled } from '@/server/features'
import { listRecommendedResources } from '@/server/content/resources'
import type { SessionUser } from '@/server/auth/guards'
import { ApplicationStatusBadge } from './applications/status-badge'
import { NextStepCard } from './next-step-card'
import { MentorRequestsCard } from './mentor-requests-card'
import { Icon } from '@/components/ui/icon'

export async function FounderDashboard({
  user,
  notificationsSlot,
}: {
  user: SessionUser
  notificationsSlot?: React.ReactNode
}) {
  const [applications, startup, resources] = await Promise.all([
    listApplicationsForUser(user.id),
    getStartupForUser(user.id),
    listRecommendedResources(user.journeyStage),
  ])
  const accepted = applications.find((row) => row.application.status === 'accepted')
  const program = accepted ? await getProgramById(accepted.application.programId) : null

  const nextMilestone = program?.timeline?.[0]
  // A founder who has applied and is waiting should be pointed at that application, not told to start one.
  const pending = !accepted ? applications.find((row) => row.application.status !== 'draft' && row.application.status !== 'rejected') : undefined
  const draft = !accepted && !pending ? applications.find((row) => row.application.status === 'draft') : undefined

  return (
    <div className="flex flex-col gap-8">
      {/* Founder Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-sm sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-signal)]/10 text-[var(--color-signal)] font-bold text-lg">
            <span aria-hidden="true">F</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--color-ink)]">Founder hub</span>
              {/* Only a founder with an accepted application is in a cohort; the badge must not claim it for everyone. */}
              {accepted && (
                <span className="rounded-full bg-[var(--color-positive-wash)] px-2 py-0.5 text-[length:var(--text-micro)] font-semibold tracking-wide uppercase text-[var(--color-positive)] border border-[var(--color-positive)]/30">
                  Accepted
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--color-ink-muted)]">
              {program ? program.title : 'Apply to a program to join a cohort'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href="/hackathons" variant="secondary" size="sm" className="text-xs">
            Hackathons
          </ButtonLink>
          {isLabBookingEnabled() && (
            <ButtonLink href="/dashboard/lab-booking" variant="secondary" size="sm" className="text-xs">
              Book a lab
            </ButtonLink>
          )}
          <ButtonLink href="/programs" variant="secondary" size="sm" className="text-xs">
            Programs
          </ButtonLink>
          <ButtonLink href="/dashboard/account" variant="secondary" size="sm" className="text-xs">
            Your profile
          </ButtonLink>
        </div>
      </div>

      {/* Top Row: Next Milestone & Startup Identity */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className={startup ? 'lg:col-span-6' : 'lg:col-span-7'}>
          <NextStepCard
            eyebrow="Next milestone"
            heading={nextMilestone?.label ?? program?.title ?? (pending ? 'Your application is with the team' : draft ? 'Finish your application' : 'Apply to a program')}
            body={
              nextMilestone?.description ||
              (program
                ? `You're in ${program.title}. The program page has the timeline and what is expected of you.`
                : pending
                  ? 'The team is reading it. You will get an email and a notice here when anything changes.'
                  : draft
                    ? 'Your draft is saved. Finish it and submit before the program closes.'
                    : 'See which programs are open and apply to one. The team reads every application.')
            }
            actionLabel={program ? 'View the program' : pending ? 'Track your application' : draft ? 'Continue your application' : 'Browse programs'}
            actionHref={program ? `/programs/${program.slug}` : pending || draft ? '/dashboard/applications' : '/programs'}
          />
        </div>

        {startup ? (
          <div className="lg:col-span-6 flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[length:var(--text-micro)] font-bold uppercase tracking-wider text-[var(--color-signal)]">
                  Your venture
                </span>
                {startup.stage && (
                  <span className="rounded-md bg-[var(--color-paper-soft)] px-2.5 py-1 font-mono text-xs uppercase tracking-wider text-[var(--color-ink-muted)] font-semibold border border-[var(--color-line)]">
                    {startup.stage}
                  </span>
                )}
              </div>
              <Heading as="h2" size="heading" uppercase={false} className="mt-1">
                {startup.name}
              </Heading>
              <p className="mt-2 text-sm text-[var(--color-ink-soft)] line-clamp-2">
                {startup.tagline}
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-[var(--color-line)]/60 pt-4">
              <span className="text-xs text-[var(--color-ink-muted)]">
                KNEST Showcase Profile
              </span>
              <ButtonLink href={`/startups/${startup.slug}`} size="sm" variant="secondary">
                View Startup Page <Icon name="arrow-right" className="inline size-4 align-[-0.2em]" />
              </ButtonLink>
            </div>
          </div>
        ) : (
          <div className="lg:col-span-5 flex flex-col justify-between rounded-[var(--radius-lg)] border border-dashed border-[var(--color-line)] bg-stone-50/60 p-6">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Startup directory
              </span>
              <h3 className="mt-2 text-lg font-bold text-[var(--color-ink)]">
                Tell us about your startup
              </h3>
              <p className="mt-1 text-xs text-[var(--color-ink-soft)] leading-relaxed">
                Send the KNEST team a few lines about what you are building. They review it and, if it fits, add it to the public startup directory.
              </p>
            </div>
            <div className="mt-4">
              <ButtonLink href="/contact?topic=general" variant="secondary" size="sm" className="w-full justify-center">
                Tell the team
              </ButtonLink>
            </div>
          </div>
        )}
      </section>

      {/* Mentor requests: who you asked, and where each stands */}
      <MentorRequestsCard userId={user.id} />

      {/* Middle Row: Applications Pipeline */}
      <section className="flex flex-col rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Application Pipeline
            </Heading>
            <p className="text-xs text-[var(--color-ink-muted)] mt-1">
              Every application you have started, and where each one stands
            </p>
          </div>
          <ButtonLink href="/programs" variant="secondary" size="sm" className="text-xs">
            + New Application
          </ButtonLink>
        </div>

        {applications.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            className="mt-2 border-none shadow-none"
            heading="No Active Applications"
            body="You have not submitted any cohort or grant applications yet. Check open programs to get started."
            action={
              <ButtonLink href="/programs" variant="secondary">
                Browse Open Programs
              </ButtonLink>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {applications.slice(0, 4).map(({ application, programTitle, programSlug }) => (
              <div
                key={application.id}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-4 hover:border-[var(--color-signal)]/60 transition-all hover:shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <p className="font-semibold text-sm text-[var(--color-ink)] line-clamp-1">
                      {programTitle}
                    </p>
                    <ApplicationStatusBadge status={application.status} />
                  </div>
                  <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                    {application.submittedAt
                      ? `Submitted on ${formatDate(application.submittedAt)}`
                      : 'Draft · Not yet submitted'}
                  </p>
                </div>
                <div className="pt-2 border-t border-[var(--color-line)]/40 flex justify-end">
                  <ButtonLink
                    href={
                      application.status === 'draft' && programSlug
                        ? `/apply/${programSlug}`
                        : `/dashboard/applications/${application.id}`
                    }
                    variant="secondary"
                    size="sm"
                    className="text-xs font-medium"
                  >
                    {application.status === 'draft' ? 'Resume application' : 'View submission'} <Icon name="arrow-right" className="inline size-4 align-[-0.2em]" />
                  </ButtonLink>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Notification history */}
      {notificationsSlot}

      {/* Bottom Row: Stage Resources & Toolkits */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Founder Resources &amp; Guides
            </Heading>
            <p className="text-xs text-[var(--color-ink-muted)] mt-1">
              Curated frameworks for validation, equity splits, and venture building
            </p>
          </div>
          <ButtonLink href="/dashboard/library" variant="secondary" size="sm" className="text-xs">
            Browse All Resources
          </ButtonLink>
        </div>

        {resources.length === 0 ? (
          <EmptyState headingLevel="h3" className="mt-2 border-none shadow-none" {...RESOURCES_EMPTY} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {resources.map((resource) => {
              const dest = resourceDestination(resource)
              return (
                <LinkCard
                  key={resource.id}
                  href={dest.href}
                  label={dest.label}
                  className="group hover:border-[var(--color-signal)]/50 transition-all"
                >
                  <p className="font-medium text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
                    {resource.title}
                  </p>
                  <p className="mt-2 text-xs text-[var(--color-ink-soft)] line-clamp-2">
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
