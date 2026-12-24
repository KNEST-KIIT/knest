import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeader, Panel, StatCard, Tabs } from '@/components/admin'
import { ButtonLink, Table, Tag } from '@/components/ui'
import type { StatusTone } from '@/components/ui/tag'
import { formatDate } from '@/lib/dates'
import { humanize } from '@/lib/humanize'
import { isAiReviewAvailable, listAiReviews } from '@/server/hackathons/ai'
import { weightedTotal } from '@/server/hackathons/ai-review-format'
import { getHackathonConsole, getRanking, PARTICIPANTS_LIMIT } from '@/server/hackathons/console'
import { canAccessArea } from '@/server/auth/roles'
import { requireStaff } from '@/server/auth/guards'
import { AiReviewAll, AiReviewButton, AssignJudge, DisqualifyControl, RemoveJudge, SyncJudges } from './controls'
import { BroadcastAnnouncement } from './announcement-form'

export const metadata: Metadata = { title: 'Hackathon — Admin' }
export const dynamic = 'force-dynamic'

const STATUS_TONE: Record<string, StatusTone> = { draft: 'neutral', open: 'positive', building: 'signal', judging: 'caution', completed: 'archive', archived: 'neutral' }
const TABS = ['overview', 'participants', 'submissions', 'judging'] as const
type TabKey = (typeof TABS)[number]

function ExternalLinks({ repo, demo, video }: { repo: string | null; demo: string | null; video: string | null }) {
  const items = [
    ['Code', repo],
    ['Demo', demo],
    ['Video', video],
  ].filter((i): i is [string, string] => Boolean(i[1]))
  if (items.length === 0) return <span className="text-[var(--color-ink-muted)]">None</span>
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      {items.map(([label, href]) => (
        <a key={label} href={href} target="_blank" rel="noreferrer noopener" className="font-medium text-[var(--color-signal)] underline underline-offset-4">
          {label}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
    </span>
  )
}

export default async function HackathonConsolePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params
  const { tab: tabParam } = await searchParams
  const tab: TabKey = (TABS as readonly string[]).includes(tabParam ?? '') ? (tabParam as TabKey) : 'overview'
  const data = await getHackathonConsole(id)
  if (!data) notFound()
  const { event, participants, registrationTotal, submissions, judges } = data
  const submitted = submissions.filter((s) => s.status === 'submitted')
  const staff = await requireStaff()
  const ranking = tab === 'judging' ? await getRanking(id) : []
  const [aiOn, aiRows] = tab === 'judging' ? await Promise.all([isAiReviewAvailable(), listAiReviews(id)]) : [false, []]
  const aiBySubmission = new Map(aiRows.map((r) => [r.submissionId, r]))
  const href = (key: TabKey) => (key === 'overview' ? `/admin/hackathons/${id}` : `/admin/hackathons/${id}?tab=${key}`)

  return (
    <div>
      <PageHeader
        crumbs={[{ label: 'Hackathons', href: '/admin/hackathons' }, { label: event.title }]}
        title={event.title}
        meta={<Tag tone={STATUS_TONE[event.status] ?? 'neutral'}>{humanize(event.status)}</Tag>}
        description={event.tagline ?? undefined}
        actions={
          <>
            <ButtonLink href={`/admin/notices/new?audience=hackathon&ref=${id}`} variant="secondary">
              Email participants
            </ButtonLink>
            <ButtonLink href={`/admin/hackathons/${id}/edit`} variant="secondary">
              Edit
            </ButtonLink>
          </>
        }
      />
      <Tabs
        label="Hackathon"
        current={href(tab)}
        items={[
          { href: href('overview'), label: 'Overview' },
          { href: href('participants'), label: 'Participants', count: registrationTotal },
          { href: href('submissions'), label: 'Submissions', count: submitted.length },
          { href: href('judging'), label: 'Judging and ranking' },
        ]}
      />

      {tab === 'overview' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Registered" value={registrationTotal} tone="signal" />
            <StatCard label="Projects submitted" value={submitted.length} hint={submissions.length > submitted.length ? `${submissions.length - submitted.length} drafts or disqualified` : undefined} tone="positive" />
            <StatCard label="Judges" value={judges.length} tone="archive" />
            <StatCard label="Judging criteria" value={event.judgingCriteria.length} hint={event.judgingCriteria.length === 0 ? 'Add a rubric before judging' : undefined} tone="caution" />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Panel title="Schedule">
              <dl className="grid gap-3 text-[length:var(--text-small)]">
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--color-ink-muted)]">Registrations close</dt>
                  <dd>{event.registrationsCloseAt ? formatDate(event.registrationsCloseAt) : 'Not set'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--color-ink-muted)]">Submissions close</dt>
                  <dd>{event.submissionsCloseAt ? formatDate(event.submissionsCloseAt) : 'Not set'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--color-ink-muted)]">Public page</dt>
                  <dd>
                    <Link href={`/hackathons/${event.slug}`} className="font-medium text-[var(--color-signal)] underline underline-offset-4">
                      /hackathons/{event.slug}
                    </Link>
                  </dd>
                </div>
              </dl>
            </Panel>
            <Panel title="Judging rubric" description="Weights add up to 100.">
              {event.judgingCriteria.length === 0 ? (
                <p className="text-[var(--color-ink-muted)]">
                  No rubric yet.{' '}
                  <Link href={`/admin/hackathons/${id}/edit`} className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
                    Add criteria
                  </Link>{' '}
                  so judges know what to mark.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--color-line)]">
                  {event.judgingCriteria.map((c) => (
                    <li key={c.id} className="flex items-baseline justify-between gap-3 py-2 text-[length:var(--text-small)] first:pt-0 last:pb-0">
                      <span>{c.name}</span>
                      <span className="font-semibold tabular-nums">{c.weight}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          <Panel
            title="Broadcast announcement"
            description="Appears on the public Broadcasts tab, notifies registered participants, and dispatches webhooks."
            className="mt-6"
          >
            <BroadcastAnnouncement hackathonId={id} />
          </Panel>
        </>
      )}

      {tab === 'participants' && (
        <Panel title="Participants" description={registrationTotal > participants.length ? `The ${PARTICIPANTS_LIMIT} most recent of ${registrationTotal}.` : `${registrationTotal} registered.`} bodyClassName="p-0">
          {participants.length === 0 ? (
            <p className="p-4 text-[var(--color-ink-muted)]">Nobody has registered yet.</p>
          ) : (
            <Table
              label="Participants"
              rows={participants}
              rowKey={(p) => p.userId}
              columns={[
                {
                  header: 'Participant',
                  cell: (p) => (
                    <div className="min-w-[12rem] max-w-[16rem] [overflow-wrap:anywhere]">
                      <p className="font-semibold">
                        <Link href={`/admin/members/${p.userId}`} className="hover:text-[var(--color-signal)] hover:underline">
                          {p.name ?? '(no name)'}
                        </Link>
                      </p>
                      <p className="text-[var(--color-ink-muted)]">{p.email}</p>
                    </div>
                  ),
                },
                { header: 'School', cell: (p) => (p.school ? `${p.school}${p.graduationYear ? `, ${p.graduationYear}` : ''}` : <span className="text-[var(--color-ink-muted)]">Not given</span>) },
                { header: 'Team', cell: (p) => p.teamName ?? <span className="text-[var(--color-ink-muted)]">{p.lookingForTeam ? 'Looking for a team' : 'No team yet'}</span> },
                { header: 'Skills', cell: (p) => (p.skills.length ? p.skills.slice(0, 4).join(', ') : <span className="text-[var(--color-ink-muted)]">—</span>) },
                { header: 'Registered', cell: (p) => formatDate(p.registeredAt) },
              ]}
              renderCard={(p) => (
                <div className="flex flex-col gap-1 [overflow-wrap:anywhere]">
                  <p className="font-semibold">{p.name ?? p.email}</p>
                  <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{p.email}</p>
                  <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{p.teamName ?? (p.lookingForTeam ? 'Looking for a team' : 'No team yet')}</p>
                </div>
              )}
            />
          )}
        </Panel>
      )}

      {tab === 'submissions' && (
        <Panel title="Submissions" description={`${submitted.length} submitted, ${submissions.length - submitted.length} not counted.`} bodyClassName="p-0">
          {submissions.length === 0 ? (
            <p className="p-4 text-[var(--color-ink-muted)]">No team has started a submission yet.</p>
          ) : (
            <Table
              label="Submissions"
              rows={submissions}
              rowKey={(s) => s.id}
              columns={[
                {
                  header: 'Project',
                  cell: (s) => (
                    <div className="min-w-[12rem] max-w-[18rem] [overflow-wrap:anywhere]">
                      <p className="font-semibold">{s.title || '(untitled)'}</p>
                      {s.tagline && <p className="text-[var(--color-ink-soft)]">{s.tagline}</p>}
                    </div>
                  ),
                },
                { header: 'Team', cell: (s) => s.teamName },
                { header: 'Status', cell: (s) => <Tag tone={s.status === 'submitted' ? 'positive' : s.status === 'disqualified' ? 'critical' : 'neutral'}>{s.status === 'submitted' ? 'Submitted' : s.status === 'disqualified' ? 'Disqualified' : 'Draft'}</Tag> },
                { header: 'Links', cell: (s) => <ExternalLinks repo={s.repoUrl} demo={s.demoUrl} video={s.videoUrl} /> },
                { header: 'Submitted', cell: (s) => (s.submittedAt ? formatDate(s.submittedAt) : '—') },
                { header: 'Action', cell: (s) => (s.status === 'draft' ? null : <DisqualifyControl submissionId={s.id} title={s.title || 'this project'} disqualified={s.status === 'disqualified'} />) },
              ]}
              renderCard={(s) => (
                <div className="flex flex-col gap-2 [overflow-wrap:anywhere]">
                  <p className="font-semibold">{s.title || '(untitled)'}</p>
                  <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                    {s.teamName} · {s.status}
                  </p>
                  <ExternalLinks repo={s.repoUrl} demo={s.demoUrl} video={s.videoUrl} />
                  {s.status !== 'draft' && <DisqualifyControl submissionId={s.id} title={s.title || 'this project'} disqualified={s.status === 'disqualified'} />}
                </div>
              )}
            />
          )}
        </Panel>
      )}

      {tab === 'judging' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Panel title="Ranking" description="The weighted average of the judges' marks. Ties go to community votes." className="lg:col-span-2" bodyClassName="p-0">
            {ranking.length === 0 ? (
              <p className="p-4 text-[var(--color-ink-muted)]">Nothing to rank yet. Rankings appear once projects are submitted and judges have marked them.</p>
            ) : (
              <Table
                label="Ranking"
                rows={ranking.map((r, index) => ({ ...r, rank: index + 1 }))}
                rowKey={(r) => r.submissionId}
                columns={[
                  { header: '#', cell: (r) => <span className="font-semibold tabular-nums">{r.rank}</span> },
                  {
                    header: 'Project',
                    cell: (r) => (
                      <div className="min-w-[12rem] max-w-[16rem] [overflow-wrap:anywhere]">
                        <p className="font-semibold">{r.projectTitle || '(untitled)'}</p>
                        <p className="text-[var(--color-ink-muted)]">{r.teamName}</p>
                      </div>
                    ),
                  },
                  { header: 'Total', cell: (r) => <span className="font-semibold tabular-nums">{r.totalWeightedScore}</span> },
                  { header: 'Judges', cell: (r) => <span className="tabular-nums">{r.judgesCount}</span> },
                  { header: 'Votes', cell: (r) => <span className="tabular-nums">{r.communityVoteCount}</span> },
                  {
                    header: 'AI suggestion',
                    cell: (r) => {
                      const review = aiBySubmission.get(r.submissionId)
                      if (!review) return aiOn ? <AiReviewButton submissionId={r.submissionId} /> : <span className="text-[var(--color-ink-muted)]">—</span>
                      return (
                        <details className="max-w-[18rem] text-[length:var(--text-small)]">
                          <summary className="cursor-pointer font-semibold tabular-nums">
                            {weightedTotal(review.scores, event.judgingCriteria)} <span className="font-normal text-[var(--color-ink-muted)]">AI, advisory</span>
                          </summary>
                          <p className="mt-1 text-[var(--color-ink-soft)]">{review.summary}</p>
                          <ul className="mt-1 flex flex-col gap-1 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                            {event.judgingCriteria.map((c) => (
                              <li key={c.id}>
                                <strong className="text-[var(--color-ink-soft)]">{c.name} {review.scores[c.id]?.score}</strong>: {review.scores[c.id]?.comment}
                              </li>
                            ))}
                          </ul>
                          {aiOn && <div className="mt-2"><AiReviewButton submissionId={r.submissionId} again /></div>}
                        </details>
                      )
                    },
                  },
                  {
                    header: 'By criterion',
                    cell: (r) => (
                      <span className="text-[length:var(--text-micro)] text-[var(--color-ink-soft)]">
                        {r.criteriaBreakdown
                          .map((b) => `${event.judgingCriteria.find((c) => c.id === b.criterionId)?.name ?? b.criterionId} ${b.avgScore}`)
                          .join(' · ')}
                      </span>
                    ),
                  },
                ]}
                renderCard={(r) => (
                  <div className="flex flex-col gap-1 [overflow-wrap:anywhere]">
                    <p className="font-semibold">
                      {r.rank}. {r.projectTitle || '(untitled)'}
                    </p>
                    <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                      {r.teamName} · total {r.totalWeightedScore} · {r.judgesCount} judges
                    </p>
                  </div>
                )}
              />
            )}
          </Panel>

          <div className="flex flex-col gap-6">
            <Panel title="Judges" description={judges.length === 0 ? 'None assigned yet.' : 'Marks come from each judge’s own dashboard.'} bodyClassName="p-0">
              {judges.length > 0 && (
                <ul className="divide-y divide-[var(--color-line)]">
                  {judges.map((j) => (
                    <li key={j.judgeId} className="flex items-center justify-between gap-3 px-4 py-3 text-[length:var(--text-small)]">
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="block font-medium">{j.name ?? j.email}</span>
                        <span className="block text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                          Marked {j.scored} of {j.assigned}
                        </span>
                      </span>
                      <RemoveJudge hackathonId={id} judgeUserId={j.judgeId} label={j.name ?? j.email} />
                    </li>
                  ))}
                </ul>
              )}
              {judges.length > 0 && <SyncJudges hackathonId={id} />}
            </Panel>
            <Panel title="Add a judge">
              <AssignJudge hackathonId={id} />
            </Panel>
            <Panel title="AI review" description="Optional. A second opinion, never the ranking.">
              {aiOn ? (
                <AiReviewAll hackathonId={id} />
              ) : (
                <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                  AI review is off.{' '}
                  {canAccessArea(staff.staffRole, 'settings') ? (
                    <Link href="/admin/settings" className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
                      Turn it on in Settings
                    </Link>
                  ) : (
                    'A super admin can turn it on in Settings.'
                  )}
                </p>
              )}
            </Panel>
          </div>
        </div>
      )}
    </div>
  )
}
