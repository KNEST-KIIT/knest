import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { BackLink, ButtonLink, Heading, Section, Tag } from '@/components/ui'
import { getSessionUser } from '@/server/auth/guards'
import { isLabBookingEnabled } from '@/server/features'
import {
  countRegistrations,
  getHackathonBySlug,
  getMyRegistration,
  getMyTeam,
  getTeamSubmission,
  listAnnouncements,
  listOpenTeams,
} from '@/server/hackathons/actions'
import { HackathonCountdown } from '../countdown'
import { HackathonTeamActions } from './team-actions'
import { HackathonSubmissionForm } from './submission-form'
import { breadcrumbs, buildPageMetadata, jsonLd, organizationRef, pageUrls } from '@/lib/seo'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const hackathon = await getHackathonBySlug(slug)
  if (!hackathon) return { title: 'Hackathon Not Found' }

  return buildPageMetadata({
    title: hackathon.title,
    description: hackathon.tagline || hackathon.description?.slice(0, 160),
    path: `/hackathons/${slug}`,
  })
}

export default async function HackathonDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const { slug } = await params
  const { tab = 'overview' } = await searchParams
  const hackathon = await getHackathonBySlug(slug)

  if (!hackathon) notFound()

  const user = await getSessionUser()
  const [participantCount, openTeams, announcements] = await Promise.all([
    countRegistrations(hackathon.id),
    listOpenTeams(hackathon.id),
    listAnnouncements(hackathon.id),
  ])

  let registration = null
  let myTeam = null
  let teamSubmission = null

  if (user) {
    const [reg, team] = await Promise.all([
      getMyRegistration(hackathon.id),
      getMyTeam(hackathon.id),
    ])
    registration = reg
    myTeam = team
    if (myTeam) {
      teamSubmission = await getTeamSubmission(myTeam.id)
    }
  }

  const labsOn = isLabBookingEnabled()
  const winners = announcements.filter((a) => a.type === 'winner')
  const isFinished = hackathon.status === 'completed' || hackathon.status === 'archived'
  const isSubmissionsOpen = hackathon.status === 'building'
  const isRegistrationsOpen = hackathon.status === 'open'
  const deadline =
    hackathon.status === 'open'
      ? hackathon.registrationsCloseAt
      : hackathon.submissionsCloseAt
  const deadlineLabel =
    hackathon.status === 'open' ? 'Registrations Close' : 'Submission Deadline'
  const structured = jsonLd({
    '@graph': [
      {
        '@type': 'Event',
        name: hackathon.title,
        description: hackathon.tagline || hackathon.description?.slice(0, 200) || hackathon.title,
        url: pageUrls(`/hackathons/${slug}`).alternates.canonical,
        ...(hackathon.registrationsOpenAt ? { startDate: hackathon.registrationsOpenAt.toISOString() } : {}),
        ...(hackathon.submissionsCloseAt ? { endDate: hackathon.submissionsCloseAt.toISOString() } : {}),
        organizer: organizationRef(),
      },
      breadcrumbs([
        ['Hackathons', '/hackathons'],
        [hackathon.title, `/hackathons/${slug}`],
      ]),
    ],
  })

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
    <Section>
      <BackLink href="/hackathons" className="mb-4">All hackathons</BackLink>

      {/* Hero Banner Card */}
      <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-[var(--shadow-raised)] sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Tag tone={isFinished ? 'neutral' : 'positive'}>
                {hackathon.status.toUpperCase()}
              </Tag>

              {hackathon.prizePoolSummary && (
                <Tag tone="signal">
                  {hackathon.prizePoolSummary}
                </Tag>
              )}

              <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                · {participantCount} {participantCount === 1 ? 'hacker' : 'hackers'} registered
              </span>
            </div>

            <Heading as="h1" size="display" className="mt-3">
              {hackathon.title}
            </Heading>

            {hackathon.tagline && (
              <p className="mt-2 text-[var(--text-body)] font-medium text-[var(--color-ink-soft)] leading-relaxed">
                {hackathon.tagline}
              </p>
            )}

            {/* Quick stats pills */}
            <div className="mt-5 flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white px-3 py-1.5 font-medium text-[var(--color-ink)]">
                <span>Team Size:</span>
                <span className="font-bold">
                  {hackathon.minTeamSize === hackathon.maxTeamSize
                    ? `${hackathon.minTeamSize} members`
                    : `${hackathon.minTeamSize}–${hackathon.maxTeamSize} hackers`}
                </span>
              </div>

              {hackathon.galleryPublic && (
                <ButtonLink
                  href={`/hackathons/${hackathon.slug}/gallery`}
                  variant="secondary"
                  size="sm"
                >
                  View Public Gallery
                </ButtonLink>
              )}
            </div>
          </div>

          <div className="flex flex-col items-start md:items-end gap-4">
            {deadline && (
              <HackathonCountdown targetDate={deadline} label={deadlineLabel} />
            )}

            {/* Offered only when lab booking is on; booking is a separate request the lab head approves. */}
            {labsOn && (
              <ButtonLink href="/dashboard/lab-booking" variant="secondary" size="sm" className="text-xs">
                Book a lab for your build
              </ButtonLink>
            )}
          </div>
        </div>

        {/* User Status Bar */}
        <div className="mt-8 border-t border-[var(--color-line)]/70 pt-6">
          {!user ? (
            <div className="flex flex-col gap-3">
              <p className="max-w-[60ch] text-sm text-[var(--color-ink-soft)]">
                {isRegistrationsOpen
                  ? 'Reading is open to everyone. Sign in to register, create or join a team, and submit your project.'
                  : isSubmissionsOpen
                    ? 'Submissions are open. Sign in to open your team workspace.'
                    : isFinished
                      ? 'This hackathon has finished. The results and the gallery below are open to everyone.'
                      : 'Registration for this hackathon is not open right now. Check back, or see the other hackathons.'}
              </p>
              <div className="flex flex-wrap gap-3">
                {(isRegistrationsOpen || isSubmissionsOpen) && (
                  <>
                    <ButtonLink href={`/login?next=${encodeURIComponent(`/hackathons/${hackathon.slug}`)}`} size="sm">
                      Sign in
                    </ButtonLink>
                    <ButtonLink href={`/signup?next=${encodeURIComponent(`/hackathons/${hackathon.slug}`)}`} size="sm" variant="secondary">
                      Create an account
                    </ButtonLink>
                  </>
                )}
                {!isRegistrationsOpen && !isSubmissionsOpen && (
                  <ButtonLink href="/hackathons" size="sm" variant="secondary">
                    All hackathons
                  </ButtonLink>
                )}
              </div>
            </div>
          ) : !registration && !isRegistrationsOpen ? (
            <div className="flex flex-col gap-3">
              <p className="max-w-[60ch] text-sm text-[var(--color-ink-soft)]">
                {isFinished ? 'This hackathon has finished.' : 'Registration for this hackathon is closed.'} You can still read the details{hackathon.galleryPublic ? ' and the gallery' : ''}, or look at what is coming next.
              </p>
              <div className="flex flex-wrap gap-3">
                <ButtonLink href="/hackathons" size="sm" variant="secondary">
                  All hackathons
                </ButtonLink>
                <ButtonLink href="/events" size="sm" variant="secondary">
                  See events
                </ButtonLink>
              </div>
            </div>
          ) : (
          <HackathonTeamActions
            hackathonId={hackathon.id}
            isRegistered={Boolean(registration)}
            myTeam={myTeam}
            currentUserId={user?.id}
            availableTracks={hackathon.tracks}
            canCreateTeam={isRegistrationsOpen || isSubmissionsOpen}
          />
          )}
        </div>
      </div>

      {/* Navigation Tabs Bar */}
      <nav aria-label="Hackathon sections" className="mt-8 flex overflow-x-auto border-b border-[var(--color-line)]">
        <Link
          href={`/hackathons/${hackathon.slug}?tab=overview`}
          aria-current={tab === 'overview' ? 'page' : undefined}
          className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap border-b-2 px-4 py-2 text-[length:var(--text-micro)] font-bold uppercase tracking-wider transition-colors ${
            tab === 'overview'
              ? 'border-[var(--color-signal)] text-[var(--color-signal)]'
              : 'border-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          Overview &amp; Tracks
        </Link>

        <Link
          href={`/hackathons/${hackathon.slug}?tab=teams`}
          aria-current={tab === 'teams' ? 'page' : undefined}
          className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap border-b-2 px-4 py-2 text-[length:var(--text-micro)] font-bold uppercase tracking-wider transition-colors ${
            tab === 'teams'
              ? 'border-[var(--color-signal)] text-[var(--color-signal)]'
              : 'border-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          Squads &amp; Teams ({openTeams.length} Open)
        </Link>

        <Link
          href={`/hackathons/${hackathon.slug}?tab=workspace`}
          aria-current={tab === 'workspace' ? 'page' : undefined}
          className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap border-b-2 px-4 py-2 text-[length:var(--text-micro)] font-bold uppercase tracking-wider transition-colors ${
            tab === 'workspace'
              ? 'border-[var(--color-signal)] text-[var(--color-signal)]'
              : 'border-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          Submission Workspace
        </Link>

        <Link
          href={`/hackathons/${hackathon.slug}?tab=announcements`}
          aria-current={tab === 'announcements' ? 'page' : undefined}
          className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap border-b-2 px-4 py-2 text-[length:var(--text-micro)] font-bold uppercase tracking-wider transition-colors ${
            tab === 'announcements'
              ? 'border-[var(--color-signal)] text-[var(--color-signal)]'
              : 'border-transparent text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          Broadcasts ({announcements.length})
        </Link>
      </nav>

      {/* Tab 1: Overview */}
      {tab === 'overview' && (
        <div className="mt-8 flex flex-col gap-10">
          {(isFinished || hackathon.status === 'judging') && (
            <section aria-labelledby="results-heading" className="rounded-[var(--radius-lg)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-5 shadow-[var(--shadow-raised)]">
              <Heading as="h2" size="heading" uppercase={false} id="results-heading">
                Results
              </Heading>
              {winners.length > 0 ? (
                <ul className="mt-4 flex flex-col gap-4">
                  {winners.map((w) => (
                    <li key={w.id}>
                      <p className="font-semibold text-[var(--color-ink)]">{w.title}</p>
                      <p className="mt-1 whitespace-pre-line text-sm text-[var(--color-ink-soft)]">{w.body}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 max-w-[60ch] text-sm text-[var(--color-ink-soft)]">
                  {hackathon.status === 'judging' ? 'Judging is under way. The organizers announce the results here when it ends.' : 'The organizers have not posted the results yet. They appear here and in the broadcasts tab when they do.'}
                </p>
              )}
              {hackathon.galleryPublic && (
                <p className="mt-4">
                  <ButtonLink href={`/hackathons/${hackathon.slug}/gallery`} variant="secondary" size="sm">
                    See the submissions
                  </ButtonLink>
                </p>
              )}
            </section>
          )}
          {hackathon.description && (
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 shadow-[var(--shadow-raised)]">
              <Heading as="h2" size="heading" uppercase={false}>
                About this Sprint
              </Heading>
              <div className="mt-3 text-xs text-[var(--color-ink-soft)] leading-relaxed whitespace-pre-line">
                {hackathon.description}
              </div>
            </div>
          )}

          {/* Tracks & Bounties Grid */}
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Prize Tracks &amp; Bounties
            </Heading>
            <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
              Choose one or more tracks when building your submission.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {hackathon.tracks.map((track) => (
                <div
                  key={track.id}
                  className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[var(--color-signal)]">
                      TRACK
                    </span>
                    {track.prize && (
                      <span className="font-mono text-xs font-bold text-[var(--color-positive)]">
                        {track.prize}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
                    {track.name}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--color-ink-soft)] leading-relaxed">
                    {track.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Judging Criteria Rubric */}
          {hackathon.judgingCriteria.length > 0 && (
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 shadow-[var(--shadow-raised)]">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <Heading as="h2" size="heading" uppercase={false}>
                    Evaluation Rubric &amp; Weighting
                  </Heading>
                  <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                    How the judges score a submission. Each criterion carries the weight shown.
                  </p>
                </div>
                <span className="rounded-full bg-[var(--color-paper-soft)] px-3 py-1 font-mono text-xs font-bold text-[var(--color-ink-muted)]">
                  100% Total
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {hackathon.judgingCriteria.map((crit) => (
                  <div
                    key={crit.id}
                    className="flex flex-col justify-between rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-soft)]/40 p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-[var(--color-ink)]">
                          {crit.name}
                        </span>
                        <span className="font-mono text-xs font-bold text-[var(--color-signal)]">
                          {crit.weight}%
                        </span>
                      </div>
                      <p className="mt-2 text-[length:var(--text-micro)] text-[var(--color-ink-muted)] leading-relaxed">
                        {crit.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Teams & Teams */}
      {tab === 'teams' && (
        <div className="mt-8 flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <div>
              <Heading as="h2" size="heading" uppercase={false}>
                Recruiting Squads &amp; Teams
              </Heading>
              <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                Teams looking for frontend developers, AI researchers, or hardware builders.
              </p>
            </div>
          </div>

          {openTeams.length === 0 ? (
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 text-center">
              <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                No squads currently recruiting. Create a squad or join using a join code above!
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {openTeams.map((team) => (
                <div
                  key={team.id}
                  className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
                      {team.name}
                    </h3>
                    <span className="rounded-full bg-[var(--color-positive-wash)] px-2 py-0.5 text-[length:var(--text-micro)] font-bold text-[var(--color-positive)]">
                      {team.members.length} member{team.members.length > 1 ? 's' : ''}
                    </span>
                  </div>

                  {team.recruitmentPitch && (
                    <p className="mt-2 text-xs text-[var(--color-ink-soft)] line-clamp-2">
                      &quot;{team.recruitmentPitch}&quot;
                    </p>
                  )}

                  {team.techStack && team.techStack.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1">
                      {team.techStack.map((stack) => (
                        <span
                          key={stack}
                          className="rounded bg-[var(--color-paper-soft)] px-2 py-0.5 text-[length:var(--text-micro)] font-mono text-[var(--color-ink-muted)]"
                        >
                          {stack}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 border-t border-[var(--color-line)]/60 pt-3 flex items-center justify-between text-xs">
                    <span className="text-[var(--color-ink-muted)]">
                      Lead: <strong>{team.leader?.name || 'Hacker'}</strong>
                    </span>
                    {/* The join code is an invitation: only the team sees it. Everyone else asks the lead. */}
                    {myTeam?.id === team.id ? (
                      <span className="font-mono text-[length:var(--text-micro)] text-[var(--color-signal)]">
                        Code: {myTeam.joinCode}
                      </span>
                    ) : (
                      <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                        Ask the lead for the code
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Submission Workspace */}
      {tab === 'workspace' && (
        <div className="mt-8 flex flex-col gap-6">
          {!user ? (
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 text-center">
              <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
                Sign In to Access Your Team Workspace
              </h3>
              <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                You must be logged in and part of a registered team to edit or submit a project.
              </p>
              <div className="mt-4">
                <ButtonLink href={`/login?next=${encodeURIComponent(`/hackathons/${hackathon.slug}?tab=workspace`)}`} size="sm" iconAfter="arrow-right">
                  Sign In
                </ButtonLink>
              </div>
            </div>
          ) : !myTeam ? (
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 sm:p-8 text-center">
              <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
                No Team Found
              </h3>
              <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                {isRegistrationsOpen || isSubmissionsOpen
                  ? 'Create or join a team in the Squads & Teams tab to unlock the project submission workspace.'
                  : 'Team registration and submissions are closed for this hackathon.'}
              </p>
              {(isRegistrationsOpen || isSubmissionsOpen) && (
                <div className="mt-4">
                  <ButtonLink href={`/hackathons/${hackathon.slug}?tab=teams`} variant="secondary" size="sm">
                    Go to Squads &amp; Teams
                  </ButtonLink>
                </div>
              )}
            </div>
          ) : (
            <HackathonSubmissionForm
              hackathonId={hackathon.id}
              teamId={myTeam.id}
              initialSubmission={teamSubmission ?? null}
              availableTracks={hackathon.tracks}
              isSubmissionsOpen={isSubmissionsOpen}
            />
          )}
        </div>
      )}

      {/* Tab 4: Live Announcements Feed */}
      {tab === 'announcements' && (
        <div className="mt-8 flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <div>
              <Heading as="h2" size="heading" uppercase={false}>
                Official Broadcast Feed
              </Heading>
              <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                Updates from the organizers. Registered participants are also notified in the app.
              </p>
            </div>
          </div>

          {announcements.length === 0 ? (
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 text-center">
              <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                No broadcasts published yet. Organizers will post key updates, checkpoints, and deadlines here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[length:var(--text-micro)] font-bold uppercase tracking-wider ${
                          ann.type === 'deadline'
                            ? 'bg-[var(--color-critical)]/10 text-[var(--color-critical)]'
                            : ann.type === 'warning'
                              ? 'bg-[var(--color-caution)]/10 text-[var(--color-caution)]'
                              : ann.type === 'winner'
                                ? 'bg-[var(--color-archive)]/10 text-[var(--color-archive)]'
                                : 'bg-[var(--color-paper-soft)] text-[var(--color-ink)]'
                        }`}
                      >
                        {ann.type}
                      </span>
                      <h3 className="font-semibold text-sm text-[var(--color-ink)]">
                        {ann.title}
                      </h3>
                    </div>

                    <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                      {new Date(ann.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-[var(--color-ink-soft)] leading-relaxed whitespace-pre-line">
                    {ann.body}
                  </p>

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--color-line)]/50 pt-2 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                    <span>Broadcast by {ann.author?.name || 'Organizing Committee'}</span>
                    {null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Section>
    </>
  )
}
