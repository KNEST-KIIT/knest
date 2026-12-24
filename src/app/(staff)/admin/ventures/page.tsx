import type { Metadata } from 'next'
import { PageHeader } from '@/components/admin'
import { EmptyState, Table, Tag } from '@/components/ui'
import type { StatusTone } from '@/components/ui/tag'
import { Pagination } from '@/components/ui/pagination'
import { formatDate } from '@/lib/dates'
import { pageInfo, parsePage } from '@/lib/pagination'
import { listVenturesForStaff, STAFF_VENTURES_PAGE, TEMPLATE_LABELS } from '@/server/ventures/service'
import { ModerateVenture } from './moderate-venture'

export const metadata: Metadata = { title: 'Student ventures — Admin' }
export const dynamic = 'force-dynamic'

const STATUS: Record<string, { tone: StatusTone; label: string }> = {
  draft: { tone: 'neutral', label: 'Draft' },
  published: { tone: 'positive', label: 'Public' },
  unpublished: { tone: 'critical', label: 'Taken down' },
}

export default async function AdminVenturesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const params = await searchParams
  const result = await listVenturesForStaff(parsePage(params.page))
  const info = pageInfo(result.total, result.page, STAFF_VENTURES_PAGE)

  return (
    <div>
      <PageHeader title="Student ventures" description="Pages students have made for their ideas and projects. They go public as soon as the student publishes, so this is where you take one down, with a reason the student sees." />
      {result.rows.length === 0 ? (
        <EmptyState heading="No ventures yet" body="Student ventures appear here as they are created." size="compact" />
      ) : (
        <>
          <Table
            label="Student ventures"
            rows={result.rows}
            rowKey={(v) => v.id}
            columns={[
              {
                header: 'Venture',
                cell: (v) => (
                  <div className="min-w-[12rem] max-w-[20rem] [overflow-wrap:anywhere]">
                    <p className="font-semibold">
                      {v.status === 'published' ? (
                        <a href={`/v/${v.slug}`} target="_blank" rel="noreferrer" className="text-[var(--color-signal)] underline-offset-4 hover:underline">
                          {v.name}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      ) : (
                        v.name
                      )}
                    </p>
                    {v.tagline && <p className="text-[var(--color-ink-soft)]">{v.tagline}</p>}
                    {v.moderationReason && <p className="text-[length:var(--text-micro)] text-[var(--color-critical)]">Taken down: {v.moderationReason}</p>}
                  </div>
                ),
              },
              { header: 'Owner', cell: (v) => <span className="[overflow-wrap:anywhere]">{v.ownerName ?? v.ownerEmail}</span> },
              { header: 'Style', cell: (v) => TEMPLATE_LABELS[v.template].name },
              { header: 'Status', cell: (v) => <Tag tone={STATUS[v.status]!.tone}>{STATUS[v.status]!.label}</Tag> },
              { header: 'Published', cell: (v) => (v.publishedAt ? formatDate(v.publishedAt) : '—') },
              { header: 'Action', cell: (v) => (v.status === 'draft' ? null : <ModerateVenture id={v.id} name={v.name} takenDown={v.status === 'unpublished'} />) },
            ]}
            renderCard={(v) => (
              <div className="flex flex-col gap-2 [overflow-wrap:anywhere]">
                <p className="font-semibold">{v.name}</p>
                <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                  {v.ownerName ?? v.ownerEmail} · {STATUS[v.status]!.label}
                </p>
                {v.status !== 'draft' && <ModerateVenture id={v.id} name={v.name} takenDown={v.status === 'unpublished'} />}
              </div>
            )}
          />
          <Pagination info={info} hrefFor={(page) => `/admin/ventures${page > 1 ? `?page=${page}` : ''}`} />
        </>
      )}
    </div>
  )
}
