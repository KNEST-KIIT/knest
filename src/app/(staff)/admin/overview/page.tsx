import type { Metadata } from 'next'
import Link from 'next/link'
import { Heading } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { getOverview } from '@/server/admin/overview'
import { requireStaff } from '@/server/auth/guards'

export const metadata: Metadata = { title: 'Overview — Admin' }
export const dynamic = 'force-dynamic'

function Figure({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link href={href} className="flex flex-col rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white p-5 hover:border-[var(--color-signal)]">
      <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{label}</span>
      <span className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--color-ink-soft)]">{value}</span>
    </Link>
  )
}

export default async function AdminOverviewPage() {
  const staff = await requireStaff()
  const overview = await getOverview(staff.staffRole)
  const none = Object.keys(overview).length === 0

  // Work that waits on a person. The biggest backlog leads; the rest sit quietly beneath it.
  const queues = [
    overview.applicationsAwaitingReview !== undefined && { label: 'Applications awaiting a first look', value: overview.applicationsAwaitingReview, href: '/admin/applications?status=submitted' },
    overview.newEnquiries !== undefined && { label: 'New enquiries', value: overview.newEnquiries, href: '/admin/enquiries?status=new' },
    overview.openCommunityReports !== undefined && { label: 'Open community reports', value: overview.openCommunityReports, href: '/admin/moderation?status=open' },
  ].filter((q): q is { label: string; value: number; href: string } => q !== false)
  const lead = queues.reduce<(typeof queues)[number] | null>((top, q) => (q.value > 0 && (!top || q.value > top.value) ? q : top), null)

  return (
    <div>
      <Heading as="h1" size="title">
        Overview
      </Heading>
      <p className="mt-2 text-[var(--color-ink-soft)]">What needs attention, for your role. Every number is counted from the live records.</p>

      {lead ? (
        <Link
          href={lead.href}
          className="mt-8 flex flex-col gap-1 rounded-[var(--radius-md)] border border-[var(--color-signal)] bg-white p-6 shadow-[var(--shadow-raised)] hover:shadow-[var(--shadow-floating)] md:flex-row md:items-end md:justify-between"
        >
          <span>
            <span className="text-[length:var(--text-micro)] font-semibold uppercase tracking-widest text-[var(--color-signal)]">Needs attention first</span>
            <span className="mt-1 block text-[length:var(--text-body)] font-medium text-[var(--color-ink)]">{lead.label}</span>
          </span>
          <span className="font-[family-name:var(--font-display)] text-6xl font-bold leading-none text-[var(--color-ink)]">{lead.value}</span>
        </Link>
      ) : queues.length > 0 ? (
        <p className="mt-8 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white p-6 text-[var(--color-ink-soft)]">
          <strong className="text-[var(--color-ink)]">All clear.</strong> Nothing is waiting on you right now.
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {queues.filter((q) => q !== lead).map((q) => (
          <Figure key={q.label} label={q.label} value={q.value} href={q.href} />
        ))}
        {overview.applicationsInProgress !== undefined && (
          <Figure label="Applications in progress" value={overview.applicationsInProgress} href="/admin/applications?status=in_progress" />
        )}
        {overview.activeMembers !== undefined && <Figure label="Active accounts" value={overview.activeMembers} href="/admin/members" />}
        {overview.inactiveMembers !== undefined && <Figure label="Deactivated accounts" value={overview.inactiveMembers} href="/admin/members?inactive=1" />}
      </div>

      {none && (
        <p className="mt-8 text-[var(--color-ink-soft)]">
          Your role works in the content console. Use <Link href="/admin" className="font-semibold text-[var(--color-signal)] underline">Full admin</Link> for programs, events, startups and mentors.
        </p>
      )}

      {overview.recentActions && (
        <section className="mt-12" aria-labelledby="recent">
          <div className="flex items-baseline justify-between">
            <Heading as="h2" size="heading" id="recent">
              Latest staff actions
            </Heading>
            <Link href="/admin/audit" className="text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline">
              Full audit trail
            </Link>
          </div>
          {overview.recentActions.length === 0 ? (
            <p className="mt-4 text-[var(--color-ink-muted)]">No staff actions have been recorded yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--color-line)] rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white">
              {overview.recentActions.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[length:var(--text-small)]">
                  <span>
                    <strong>{a.action.replace(/_/g, ' ')}</strong> on {a.entityType} by {a.actorEmail}
                  </span>
                  <span className="text-[var(--color-ink-muted)]">{formatDate(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
