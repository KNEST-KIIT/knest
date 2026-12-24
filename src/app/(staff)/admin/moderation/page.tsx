import { PageHeader } from '@/components/admin'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ButtonLink, EmptyState, Table, Tag, type Column } from '@/components/ui'
import { formatEventTime } from '@/lib/dates'
import { REPORT_REASON_LABELS, type ReportReason } from '@/lib/community/rules'
import { requireAdminArea } from '@/server/auth/guards'
import { isCommunityEnabled } from '@/server/features'
import { listReports, parseReportStatus, reportCounts } from '@/server/community/moderation'
import { StatusTabs } from './status-tabs'

export const metadata: Metadata = { title: 'Moderation — Admin' }
export const dynamic = 'force-dynamic'

type Row = Awaited<ReturnType<typeof listReports>>['rows'][number]

function describe(row: Row): string {
  const s = row.snapshot as { kind?: string; body?: string; title?: string | null; name?: string | null; authorName?: string | null }
  if (s.kind === 'user') return `Profile of ${s.name ?? 'a member'}`
  if (s.kind === 'message') return `Private message from ${(s as { senderName?: string | null }).senderName ?? 'a former member'}`
  const text = (s.title ?? s.body ?? '').replace(/\s+/g, ' ').trim()
  return `${s.authorName ?? 'Former member'}: ${text.length > 90 ? `${text.slice(0, 89)}…` : text}`
}

const RESOLUTION_LABELS: Record<string, string> = { hide: 'Post hidden', remove: 'Post removed', warn: 'Member warned', mute: 'Member muted', suspend: 'Member suspended', dismiss: 'Dismissed' }

export default async function ModerationQueuePage({ searchParams }: { searchParams: Promise<{ status?: string; before?: string }> }) {
  await requireAdminArea('moderation')
  if (!isCommunityEnabled()) notFound()
  const params = await searchParams
  const status = parseReportStatus(params.status) ?? 'open'
  const [counts, list] = await Promise.all([reportCounts(), listReports(status, params.before ?? null)])

  const columns: Column<Row>[] = [
    {
      header: 'Reported',
      cell: (r) => (
        <Link href={`/admin/moderation/${r.id}`} className="font-medium text-[var(--color-signal)] underline underline-offset-4 [overflow-wrap:anywhere]">
          {describe(r)}
        </Link>
      ),
    },
    { header: 'Reason', cell: (r) => <Tag>{REPORT_REASON_LABELS[r.reason as ReportReason] ?? r.reason}</Tag> },
    { header: 'Reported by', cell: (r) => r.reporterName ?? 'Former member' },
    { header: status === 'open' ? 'Waiting since' : 'Decided', cell: (r) => formatEventTime(status === 'open' ? r.createdAt : (r.handledAt ?? r.createdAt)) },
    ...(status === 'open' ? [] : [{ header: 'Outcome', cell: (r: Row) => RESOLUTION_LABELS[r.resolution ?? ''] ?? 'Closed' }]),
  ]

  return (
    <div>
      <PageHeader title="Moderation" description="Reports from community members. The oldest open report is first. Every decision needs a reason and is recorded in the audit trail." />

      <div className="mt-6">
        <StatusTabs
          label="Report status"
          active={status}
          hrefFor={(v) => `/admin/moderation?status=${v}`}
          tabs={[
            { value: 'open', label: 'Open', count: counts.open },
            { value: 'actioned', label: 'Actioned', count: counts.actioned },
            { value: 'dismissed', label: 'Dismissed', count: counts.dismissed },
          ]}
        />
      </div>

      {list.rows.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            heading={status === 'open' ? 'No open reports' : `No ${status} reports yet`}
            body={status === 'open' ? 'When a member reports a post or a profile it appears here, oldest first. An empty queue is the goal.' : 'Reports you have already decided appear here, newest first.'}
            action={status === 'open' ? undefined : <ButtonLink href="/admin/moderation?status=open" variant="secondary">See open reports</ButtonLink>}
            size="compact"
          />
        </div>
      ) : (
        <>
          <Table
            className="mt-6"
            rows={list.rows}
            columns={columns}
            rowKey={(r) => r.id}
            renderCard={(r) => (
              <div className="flex flex-col gap-1">
                <Link href={`/admin/moderation/${r.id}`} className="font-medium text-[var(--color-signal)] underline underline-offset-4 [overflow-wrap:anywhere]">
                  {describe(r)}
                </Link>
                <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                  {REPORT_REASON_LABELS[r.reason as ReportReason] ?? r.reason} · {formatEventTime(r.createdAt)}
                </span>
              </div>
            )}
          />
          {list.nextCursor && (
            <div className="mt-6">
              <ButtonLink href={`/admin/moderation?status=${status}&before=${encodeURIComponent(list.nextCursor)}`} variant="secondary">
                Next reports
              </ButtonLink>
            </div>
          )}
        </>
      )}
    </div>
  )
}
