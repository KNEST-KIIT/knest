import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader } from '@/components/admin'
import { ButtonLink, EmptyState, Table, Tag } from '@/components/ui'
import { Pagination } from '@/components/ui/pagination'
import { formatDate } from '@/lib/dates'
import { pageInfo, parsePage } from '@/lib/pagination'
import { listNotices, NOTICES_PAGE_SIZE } from '@/server/notices/service'

export const metadata: Metadata = { title: 'Notices — Admin' }
export const dynamic = 'force-dynamic'

const AUDIENCE_LABELS: Record<string, string> = {
  all_students: 'All students',
  everyone: 'Everyone on KNEST',
  roles: 'Chosen kinds of member',
  program_applicants: 'Applicants to a program',
  room: 'An incubation room',
  selected: 'Chosen people',
  event: 'An event',
  hackathon: 'A hackathon',
}

export default async function NoticesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const params = await searchParams
  const result = await listNotices(parsePage(params.page))
  const info = pageInfo(result.total, result.page, NOTICES_PAGE_SIZE)

  return (
    <div>
      <PageHeader
        title="Notices"
        description="Write to students: an in-app notice and, by default, an email. You see exactly who it reaches before it goes, and every notice stays on record."
        actions={<ButtonLink href="/admin/notices/new">New notice</ButtonLink>}
      />

      {result.rows.length === 0 ? (
        <EmptyState heading="No notices yet" body="Write the first one. You can send it to every student, to one incubation room, to the people registered for an event, or to chosen people." size="compact" action={<ButtonLink href="/admin/notices/new" size="sm">Write a notice</ButtonLink>} />
      ) : (
        <>
          <Table
            label="Notices"
            rows={result.rows}
            rowKey={(n) => n.id}
            columns={[
              {
                header: 'Notice',
                cell: (n) => (
                  <Link href={`/admin/notices/${n.id}`} className="font-semibold text-[var(--color-signal)] underline-offset-4 hover:underline [overflow-wrap:anywhere]">
                    {n.title}
                  </Link>
                ),
              },
              { header: 'For', cell: (n) => AUDIENCE_LABELS[n.audience] ?? n.audience },
              { header: 'Status', cell: (n) => (n.status === 'sent' ? <Tag tone="positive">Sent</Tag> : <Tag tone="caution">Draft</Tag>) },
              { header: 'Reached', cell: (n) => (n.status === 'sent' ? <span className="tabular-nums">{n.recipientCount}</span> : <span className="text-[var(--color-ink-muted)]">—</span>) },
              { header: 'When', cell: (n) => formatDate(n.sentAt ?? n.createdAt) },
              { header: 'By', cell: (n) => <span className="text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{n.createdByEmail ?? '—'}</span> },
            ]}
            renderCard={(n) => (
              <div className="flex flex-col gap-1">
                <Link href={`/admin/notices/${n.id}`} className="font-semibold text-[var(--color-signal)] [overflow-wrap:anywhere]">
                  {n.title}
                </Link>
                <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                  {AUDIENCE_LABELS[n.audience] ?? n.audience} · {n.status === 'sent' ? `Sent to ${n.recipientCount}` : 'Draft'} · {formatDate(n.sentAt ?? n.createdAt)}
                </p>
              </div>
            )}
          />
          <Pagination info={info} hrefFor={(page) => `/admin/notices${page > 1 ? `?page=${page}` : ''}`} />
        </>
      )}
    </div>
  )
}
