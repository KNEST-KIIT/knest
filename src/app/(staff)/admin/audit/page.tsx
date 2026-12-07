import type { Metadata } from 'next'
import Link from 'next/link'
import { DownloadLink } from '@/components/staff/download-link'
import { EmptyState, Heading } from '@/components/ui'
import { Pagination } from '@/components/ui/pagination'
import { formatEventTime } from '@/lib/dates'
import { pageInfo, parsePage } from '@/lib/pagination'
import { AUDIT_PAGE_SIZE, auditRange, listAuditFacets, listAuditLogs, parseDateOnly } from '@/server/audit/queries'
import { summariseSnapshot } from '@/server/audit/snapshot'

export const metadata: Metadata = { title: 'Audit trail — Admin' }
export const dynamic = 'force-dynamic'

const control = 'min-h-[44px] w-full min-w-0 rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 text-[length:var(--text-small)]'

type Params = { action?: string; entity?: string; actor?: string; from?: string; to?: string; page?: string }

export default async function AuditPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams
  const facets = await listAuditFacets()
  // A filter value must be one on record, so the filter cannot be used to probe for anything else.
  const action = params.action && facets.actions.includes(params.action) ? params.action : undefined
  const entityType = params.entity && facets.entityTypes.includes(params.entity) ? params.entity : undefined
  const actorId = params.actor && facets.actors.some((a) => a.id === params.actor) ? params.actor : undefined
  const from = parseDateOnly(params.from) ?? undefined
  const to = parseDateOnly(params.to) ?? undefined
  const rangeProblem = from && to && auditRange(from, to) === null
  const result = rangeProblem ? { rows: [], total: 0, page: 1 } : await listAuditLogs({ action, entityType, actorId, from, to, page: parsePage(params.page) })
  const info = pageInfo(result.total, result.page, AUDIT_PAGE_SIZE)

  const carried = new URLSearchParams()
  if (action) carried.set('action', action)
  if (entityType) carried.set('entity', entityType)
  if (actorId) carried.set('actor', actorId)
  if (from) carried.set('from', from)
  if (to) carried.set('to', to)
  const hasFilters = carried.size > 0
  const hrefFor = (page: number) => {
    const next = new URLSearchParams(carried)
    if (page > 1) next.set('page', String(page))
    return `/admin/audit${next.toString() ? `?${next}` : ''}`
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Heading as="h1" size="title">
            Audit trail
          </Heading>
          <p className="mt-2 max-w-prose text-[var(--color-ink-soft)]">Every privileged action, who did it, and what changed. Entries cannot be edited here. Dates are in India time.</p>
        </div>
        {result.total > 0 && <DownloadLink href={`/api/admin/audit/export${carried.toString() ? `?${carried}` : ''}`}>Export these as CSV</DownloadLink>}
      </div>

      <form key={carried.toString()} method="get" role="search" aria-label="Filter the audit trail" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-1 text-[length:var(--text-small)]">
          Who
          <select name="actor" defaultValue={actorId ?? ''} className={control}>
            <option value="">Anyone</option>
            {facets.actors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name ? `${a.name} (${a.email})` : a.email}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-1 text-[length:var(--text-small)]">
          Action
          <select name="action" defaultValue={action ?? ''} className={control}>
            <option value="">All actions</option>
            {facets.actions.map((a) => (
              <option key={a} value={a}>
                {a.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-1 text-[length:var(--text-small)]">
          Record type
          <select name="entity" defaultValue={entityType ?? ''} className={control}>
            <option value="">All record types</option>
            {facets.entityTypes.map((e) => (
              <option key={e} value={e}>
                {e.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-1 text-[length:var(--text-small)]">
          From
          <input type="date" name="from" defaultValue={from ?? ''} className={control} />
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-1 text-[length:var(--text-small)]">
          To
          <input type="date" name="to" defaultValue={to ?? ''} className={control} />
        </label>
        <button type="submit" className="min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--color-ink)] px-4 text-[length:var(--text-small)] text-[var(--color-paper)]">
          Apply filters
        </button>
        {hasFilters && (
          <Link href="/admin/audit" className="inline-flex min-h-[44px] items-center text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline">
            Clear filters
          </Link>
        )}
      </form>
      {rangeProblem && (
        <p role="alert" className="mt-4 text-[length:var(--text-small)] font-medium text-[var(--color-critical)]">
          The end date is before the start date. Swap them to see entries.
        </p>
      )}

      {result.rows.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            heading={hasFilters ? 'Nothing matches these filters' : 'Nothing recorded'}
            body={hasFilters ? 'No entry matches. Widen the dates or clear a filter.' : 'Staff actions are listed here as they happen.'}
            size="compact"
          />
        </div>
      ) : (
        <>
          <p className="mt-4 text-[length:var(--text-small)] text-[var(--color-ink-muted)]" aria-live="polite">
            {info.from}–{info.to} of {result.total} entries
          </p>
          <ul className="mt-3 flex flex-col gap-3">
            {result.rows.map((row) => (
              <li key={row.id} className="min-w-0 [overflow-wrap:anywhere] rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 text-[length:var(--text-small)]">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p>
                    <strong>{row.action.replace(/_/g, ' ')}</strong> on {row.entityType.replace(/_/g, ' ')} <code className="text-[var(--color-ink-muted)]">{row.entityId.slice(0, 8)}</code>
                  </p>
                  <p className="text-[var(--color-ink-muted)]">{formatEventTime(row.createdAt)}</p>
                </div>
                <p className="mt-1 text-[var(--color-ink-muted)]">By {row.actorName ? `${row.actorName} (${row.actorEmail})` : row.actorEmail}</p>
                <dl className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 sm:grid-cols-[5rem_minmax(0,1fr)]">
                  <dt className="text-[var(--color-ink-muted)]">Before</dt>
                  <dd>{summariseSnapshot(row.before)}</dd>
                  <dt className="text-[var(--color-ink-muted)]">After</dt>
                  <dd>{summariseSnapshot(row.after)}</dd>
                </dl>
              </li>
            ))}
          </ul>
          <Pagination info={info} hrefFor={hrefFor} />
        </>
      )}
    </div>
  )
}
