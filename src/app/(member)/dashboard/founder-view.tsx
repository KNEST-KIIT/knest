import { ButtonLink, Card, EmptyState, Heading, LinkCard, Tag } from '@/components/ui'
import { stageLabel } from '@/components/shell/nav-config'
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
      {/* Top Row: Next Milestone & Startup Identity */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className={startup ? 'lg:col-span-6' : 'lg:col-span-7'}>
          <NextStepCard
            eyebrow={accepted ? `${program?.title ?? 'Cohort'} · Accepted` : 'Next milestone'}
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
            secondaryAction={
              isLabBookingEnabled()
                ? { label: 'Book a lab', href: '/dashboard/lab-booking' }
                : { label: 'My ventures', href: '/dashboard/ventures' }
            }
          />
        </div>

        {startup ? (
          <Card variant="panel" padding="md" className="lg:col-span-6 flex flex-col justify-between">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-signal)]">
                  Your venture
                </span>
                {startup.stage && (
                  <Tag tone="neutral">{stageLabel(startup.stage) ?? startup.stage}</Tag>
                )}
              </div>
              <Heading as="h2" size="heading" uppercase={false} className="mt-1">
                {startup.name}
              </Heading>
              <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)] line-clamp-2">
                {startup.tagline}
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-line)] pt-4">
              <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                KNEST Showcase Profile
              </span>
              <ButtonLink href={`/startups/${startup.slug}`} size="sm" variant="secondary" iconAfter="arrow-right">
                View Startup Page
              </ButtonLink>
            </div>
          </Card>
        ) : (
          <Card variant="panel" padding="md" className="lg:col-span-5 flex flex-col justify-between border-dashed bg-[var(--color-paper-soft)]/50">
            <div>
              <span className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                Startup directory
              </span>
              <Heading as="h2" size="heading" uppercase={false} className="mt-2">
                Tell us about your startup
              </Heading>
              <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)] leading-relaxed">
                Send the KNEST team a few lines about what you are building. They review it and, if it fits, add it to the public startup directory.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <ButtonLink href="/contact?topic=general" variant="secondary" size="sm">
                Tell the team
              </ButtonLink>
              <ButtonLink href="/dashboard/ventures" variant="ghost" size="sm">
                Draft a venture page
              </ButtonLink>
            </div>
          </Card>
        )}
      </section>

      {/* Replies and decisions come first under the primary action hero, matching the student urgency order. */}
      {notificationsSlot}

      {/* Mentor requests: who you asked, and where each stands */}
      <MentorRequestsCard userId={user.id} />

      {/* Middle Row: Applications Pipeline */}
      <Card variant="panel" padding="md">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Application Pipeline
            </Heading>
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              Every application you have started, and where each one stands
            </p>
          </div>
          <ButtonLink href="/programs" variant="secondary" size="sm">
            New application
          </ButtonLink>
        </div>

        {applications.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            size="inline"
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
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)]/60 p-3 sm:p-4 hover:border-[var(--color-line-strong)] transition-colors"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-[length:var(--text-small)] text-[var(--color-ink)] line-clamp-1">
                      {programTitle}
                    </p>
                    <ApplicationStatusBadge status={application.status} />
                  </div>
                  <p className="mt-1 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                    {application.submittedAt
                      ? `Submitted on ${formatDate(application.submittedAt)}`
                      : 'Draft · Not yet submitted'}
                  </p>
                </div>
                <div className="flex justify-end border-t border-[var(--color-line)]/60 pt-2">
                  <ButtonLink
                    href={
                      application.status === 'draft' && programSlug
                        ? `/apply/${programSlug}`
                        : `/dashboard/applications/${application.id}`
                    }
                    variant="secondary"
                    size="sm"
                    iconAfter="arrow-right"
                  >
                    {application.status === 'draft' ? 'Resume application' : 'View submission'}
                  </ButtonLink>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Bottom Row: Stage Resources & Toolkits */}
      <Card variant="panel" padding="md">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Founder Resources &amp; Guides
            </Heading>
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              Curated frameworks for validation, equity splits, and venture building
            </p>
          </div>
          <ButtonLink href="/dashboard/library" variant="secondary" size="sm">
            Browse All Resources
          </ButtonLink>
        </div>

        {resources.length === 0 ? (
          <EmptyState headingLevel="h3" size="inline" {...RESOURCES_EMPTY} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {resources.map((resource) => {
              const dest = resourceDestination(resource)
              return (
                <LinkCard key={resource.id} href={dest.href} label={dest.label} variant="panel">
                  <p className="font-medium text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
                    {resource.title}
                  </p>
                  <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)] line-clamp-2">
                    {resource.summary}
                  </p>
                </LinkCard>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
