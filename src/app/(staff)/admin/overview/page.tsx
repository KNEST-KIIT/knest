import type { Metadata } from 'next'
import Link from 'next/link'
import { FunnelBars, PageHeader, Panel, StatCard, TONE_FILL } from '@/components/admin'
import { DownloadLink } from '@/components/staff/download-link'
import { ButtonLink, EmptyState } from '@/components/ui'
import { Avatar } from '@/components/ui/avatar'
import { Icon } from '@/components/ui/icon'
import type { StatusTone } from '@/components/ui/tag'
import { formatDate } from '@/lib/dates'
import { humanize } from '@/lib/humanize'
import { getInsights } from '@/server/admin/insights'
import { getOverview } from '@/server/admin/overview'
import { canAccessArea } from '@/server/auth/roles'
import { requireStaff } from '@/server/auth/guards'

export const metadata: Metadata = { title: 'Overview — Admin' }
export const dynamic = 'force-dynamic'

const DAY_MS = 86_400_000

function daysSince(date: Date): number {
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / DAY_MS))
}

type Queue = { label: string; value: number; href: string; hint?: string }

export default async function AdminOverviewPage() {
  const staff = await requireStaff()
  const [overview, insights] = await Promise.all([getOverview(staff.staffRole), getInsights(staff.staffRole)])
  const none = Object.keys(overview).length === 0 && Object.keys(insights).length === 0
  const firstName = staff.name?.split(' ')[0]

  // Work that waits on a person, biggest first. A queue with nothing in it is left out of the list and counted as clear.
  const queues: Queue[] = [
    overview.applicationsAwaitingReview !== undefined && {
      label: 'Applications awaiting a first look',
      value: overview.applicationsAwaitingReview,
      href: '/admin/applications?status=submitted',
      hint: insights.oldestWaitingSince ? `Oldest has waited ${daysSince(insights.oldestWaitingSince)} days` : undefined,
    },
    overview.newEnquiries !== undefined && { label: 'New enquiries', value: overview.newEnquiries, href: '/admin/enquiries?status=new' },
    overview.openCommunityReports !== undefined && { label: 'Open community reports', value: overview.openCommunityReports, href: '/admin/moderation?status=open' },
    insights.health && insights.health.documentsNeedingDecision > 0 && {
      label: 'Documents needing a decision',
      value: insights.health.documentsNeedingDecision,
      href: '/admin/documents',
      hint: 'Failed or could not be malware-checked',
    },
  ]
    .filter((q): q is Queue => q !== false && q !== undefined)
    .sort((a, b) => b.value - a.value)
  const waiting = queues.filter((q) => q.value > 0)

  const health = insights.health
  const healthRows: { label: string; value: string; tone: StatusTone; href?: string }[] = []
  if (health && canAccessArea(staff.staffRole, 'mail')) {
    healthRows.push({ label: 'Mail that could not be delivered', value: String(health.mailDead), tone: health.mailDead > 0 ? 'critical' : 'positive', href: '/admin/mail' })
    healthRows.push({ label: 'Mail waiting to send', value: String(health.mailPending), tone: health.mailPending > 20 ? 'caution' : 'positive', href: '/admin/mail' })
  }
  if (health && canAccessArea(staff.staffRole, 'documents')) {
    healthRows.push({ label: 'Documents needing a decision', value: String(health.documentsNeedingDecision), tone: health.documentsNeedingDecision > 0 ? 'caution' : 'positive', href: '/admin/documents' })
  }

  return (
    <div>
      <PageHeader
        title="Overview"
        description={`${firstName ? `Welcome back, ${firstName}. ` : ''}What needs attention, for your role. Every number is counted from the live records.`}
        actions={
          <>
            {canAccessArea(staff.staffRole, 'users') && <DownloadLink href="/api/admin/members/export">Export members</DownloadLink>}
            {canAccessArea(staff.staffRole, 'applications') && (
              <ButtonLink href="/admin/applications?status=submitted" size="sm" iconAfter="arrow-right">
                Review next application
              </ButtonLink>
            )}
          </>
        }
      />

      {none && staff.staffRole === 'lab_admin' && (
        <div className="mb-6 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 text-[var(--color-ink-soft)]">
          <p className="font-medium text-[var(--color-ink)]">Lab and room administration</p>
          <p className="mt-1 text-[length:var(--text-small)]">
            Manage labs, escalations, and student room access from the tools below.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <ButtonLink href="/admin/labs" size="sm">
              Open labs &amp; escalations
            </ButtonLink>
            <ButtonLink href="/admin/access" variant="secondary" size="sm">
              Incubation rooms &amp; access
            </ButtonLink>
          </div>
        </div>
      )}

      {none && staff.staffRole !== 'lab_admin' && (
        <div className="mb-6 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 text-[var(--color-ink-soft)]">
          Your role works in the content console. Use{' '}
          <Link href="/admin" className="inline-flex min-h-[2.75rem] items-center font-semibold text-[var(--color-signal)] underline">
            Full admin
          </Link>{' '}
          for programs, events, startups and mentors.
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-3">
        {/* The work queue leads: what is waiting on a person. */}
        <Panel
          title="Needs you"
          description={waiting.length === 0 && queues.length > 0 ? 'Nothing is waiting on you right now.' : `${waiting.reduce((n, q) => n + q.value, 0)} items waiting, biggest backlog first.`}
          className="border-t-4 border-t-[var(--color-signal)] lg:col-span-1"
        >
          {queues.length === 0 ? (
            <p className="text-[var(--color-ink-muted)]">No queues for your role.</p>
          ) : (
            <>
              {waiting.length === 0 && (
                <p className="mb-3 flex items-center gap-2 font-medium text-[var(--color-ink)]">
                  <Icon name="circle-check" className="size-[1.25rem] text-[var(--color-positive)]" /> All clear
                </p>
              )}
            <ul className="flex flex-col divide-y divide-[var(--color-line)]">
              {queues.map((q) => (
                <li key={q.label}>
                  <Link href={q.href} className="group flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block text-[length:var(--text-small)] font-medium text-[var(--color-ink)] group-hover:underline">{q.label}</span>
                      {q.hint && <span className="block text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{q.hint}</span>}
                    </span>
                    <span className={`font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-semibold tabular-nums ${q.value > 0 ? 'text-[var(--color-ink)]' : 'text-[var(--color-ink-muted)]'}`}>{q.value}</span>
                  </Link>
                </li>
              ))}
            </ul>
            </>
          )}
        </Panel>

        {insights.funnel && (
          <Panel
            title="Applications pipeline"
            description="Where every submitted application stands now."
            action={
              <Link href="/admin/applications" className="inline-flex min-h-[1.5rem] items-center font-semibold text-[var(--color-signal)] underline">
                Open queue
              </Link>
            }
            className="lg:col-span-2"
          >
            <FunnelBars steps={insights.funnel} />
          </Panel>
        )}
      </div>

      {/* Key figures: the last 30 days against the 30 before. */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {insights.signups && (
          <StatCard label="New accounts, 30 days" value={insights.signups.total} series={insights.signups.series} change={insights.signups.change} hint="vs previous 30 days" href="/admin/members" />
        )}
        {insights.submissions && (
          <StatCard label="Applications submitted, 30 days" value={insights.submissions.total} series={insights.submissions.series} change={insights.submissions.change} hint="vs previous 30 days" href="/admin/applications" tone="positive" />
        )}
        {overview.activeMembers !== undefined && (
          <StatCard label="Active accounts" value={overview.activeMembers} hint={overview.inactiveMembers ? `${overview.inactiveMembers} deactivated` : undefined} href="/admin/members" tone="archive" />
        )}
        {overview.applicationsInProgress !== undefined && (
          <StatCard label="Applications in progress" value={overview.applicationsInProgress} hint="Under review, shortlisted, interview, waitlisted" href="/admin/applications?status=in_progress" tone="signal" />
        )}
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
        {healthRows.length > 0 && (
          <Panel title="System health" description="Mail and document screening.">
            <ul className="flex flex-col divide-y divide-[var(--color-line)]">
              {healthRows.map((row) => (
                <li key={row.label} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 text-[length:var(--text-small)]">
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className={`size-[0.5rem] rounded-full ${TONE_FILL[row.tone]}`} />
                    {row.href ? (
                      <Link href={row.href} className="hover:underline">
                        {row.label}
                      </Link>
                    ) : (
                      row.label
                    )}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {row.value}
                    <span className="sr-only">{row.tone === 'positive' ? ', healthy' : row.tone === 'critical' ? ', needs action' : ', worth a look'}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {overview.recentActions && (
          <Panel
            title="Latest staff actions"
            description="The five most recent changes by the team."
            action={
              <Link href="/admin/audit" className="inline-flex min-h-[1.5rem] items-center font-semibold text-[var(--color-signal)] underline">
                Full audit trail
              </Link>
            }
            className={healthRows.length > 0 ? 'lg:col-span-2' : 'lg:col-span-3'}
          >
            {overview.recentActions.length === 0 ? (
              <EmptyState size="inline" headingLevel="h3" heading="No staff actions yet" body="Approvals, role changes and exports are recorded here as they happen." />
            ) : (
              <ul className="flex flex-col divide-y divide-[var(--color-line)]">
                {overview.recentActions.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 text-[length:var(--text-small)]">
                    <Avatar name={a.actorEmail} size="xs" />
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <strong className="font-semibold">{humanize(a.action)}</strong> <span className="text-[var(--color-ink-soft)]">on {a.entityType}</span>
                      <span className="block text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">by {a.actorEmail}</span>
                    </span>
                    <time dateTime={a.createdAt.toISOString()} className="shrink-0 text-[var(--color-ink-muted)]">
                      {formatDate(a.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>
    </div>
  )
}
