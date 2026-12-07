import { PageHeader } from '@/components/admin'
import type { Metadata } from 'next'
import Link from 'next/link'
import { EmptyState, Table } from '@/components/ui'
import type { Column } from '@/components/ui'
import { Pagination } from '@/components/ui/pagination'
import { formatDate } from '@/lib/dates'
import { pageInfo, parsePage } from '@/lib/pagination'
import { DownloadLink } from '@/components/staff/download-link'
import { Button } from '@/components/ui/button'
import { requireAdminArea } from '@/server/auth/guards'
import { listApplicationsBoard, listApplicationsForReview } from '@/server/applications/review'
import { ApplicationsBoard } from './board'
import { mayExportApplications } from '@/server/applications/review-constants'
import { REVIEW_PAGE_SIZE, type ReviewFilterStatus } from '@/server/applications/review-constants'
import { getContentClient } from '@/server/content/payload-client'

export const metadata: Metadata = { title: 'Applications — Admin' }
export const dynamic = 'force-dynamic'

// "Draft" is deliberately absent: a draft is the applicant's own unfinished work, not for staff.
const STATUS_LABELS: Record<string, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  accepted: 'Accepted',
  rejected: 'Not this time',
  waitlisted: 'Waitlisted',
}

type Row = Awaited<ReturnType<typeof listApplicationsForReview>>['rows'][number]

const COMPARE_BOX = 'size-5 accent-[var(--color-signal)]'

const COLUMNS: Column<Row>[] = [
  {
    header: 'Compare',
    cell: (row) => <input type="checkbox" name="id" value={row.application.id} form="compare-form" aria-label={`Select ${row.applicant.name ?? row.applicant.email} to compare`} className={COMPARE_BOX} />,
  },
  {
    header: 'Applicant',
    cell: (row) => (
      <Link href={`/admin/applications/${row.application.id}`} className="font-medium text-[var(--color-signal)]">
        {row.applicant.name ?? row.applicant.email}
      </Link>
    ),
  },
  { header: 'Email', cell: (row) => row.applicant.email },
  { header: 'Program', cell: (row) => row.programTitle },
  { header: 'Submitted', cell: (row) => (row.application.submittedAt ? formatDate(row.application.submittedAt) : '—') },
  { header: 'Status', cell: (row) => STATUS_LABELS[row.application.status] ?? row.application.status },
  { header: 'Waiting', cell: (row) => waitingFor(row) },
]

const WAITING_STATUSES = new Set(['submitted', 'under_review'])
const DAY_MS = 24 * 60 * 60 * 1000

/** How long a submission has been waiting on a decision. Empty once a decision is made. */
function waitingFor(row: Row): string {
  if (!WAITING_STATUSES.has(row.application.status) || !row.application.submittedAt) return '—'
  const days = Math.max(0, Math.floor((Date.now() - new Date(row.application.submittedAt).getTime()) / DAY_MS))
  return days === 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`
}

function Card({ row }: { row: Row }) {
  return (
    <div className="flex flex-col gap-1 overflow-hidden min-w-0 [overflow-wrap:anywhere]">
      <label className="flex min-h-[44px] items-center gap-2 text-[length:var(--text-small)]">
        <input type="checkbox" name="id" value={row.application.id} form="compare-form" className={COMPARE_BOX} />
        Compare
      </label>
      <Link href={`/admin/applications/${row.application.id}`} className="font-medium text-[var(--color-signal)] min-w-0 [overflow-wrap:anywhere] hover:underline">
        {row.applicant.name ?? row.applicant.email}
      </Link>
      <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)] [overflow-wrap:anywhere]">{row.programTitle}</p>
      <p className="mt-2 text-[length:var(--text-small)]">
        {STATUS_LABELS[row.application.status] ?? row.application.status}
        {row.application.submittedAt && ` · ${formatDate(row.application.submittedAt)}`}
        {waitingFor(row) !== '—' && ` · waiting ${waitingFor(row)}`}
      </p>
    </div>
  )
}

function exportQuery(params: { program?: string; status?: string; q?: string }): string {
  const next = new URLSearchParams()
  if (params.program) next.set('program', params.program)
  if (params.status) next.set('status', params.status)
  if (params.q) next.set('q', params.q)
  return next.toString() ? `?${next}` : ''
}

export default async function AdminApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; status?: string; q?: string; page?: string; sort?: string; view?: string }>
}) {
  const staff = await requireAdminArea('applications')
  const canExport = mayExportApplications(staff.staffRole)
  const params = await searchParams
  const payload = await getContentClient()
  const programs = await payload.find({ collection: 'programs', limit: 100, depth: 0, overrideAccess: false })

  const status: ReviewFilterStatus | undefined = params.status === 'in_progress' ? 'in_progress'
    : params.status && Object.hasOwn(STATUS_LABELS, params.status) ? params.status as ReviewFilterStatus : undefined
  const result = await listApplicationsForReview({
    programId: params.program ? Number(params.program) || undefined : undefined,
    status,
    q: params.q,
    page: parsePage(params.page),
    sort: params.sort === 'oldest' || params.sort === 'newest' ? params.sort : undefined,
  })
  const info = pageInfo(result.total, result.page, REVIEW_PAGE_SIZE)
  const board = params.view === 'board'
  const boardColumns = board ? await listApplicationsBoard({ programId: params.program ? Number(params.program) || undefined : undefined, q: params.q }) : null
  const viewHref = (view: 'list' | 'board') => {
    const next = new URLSearchParams()
    if (params.program) next.set('program', params.program)
    if (params.q) next.set('q', params.q)
    if (view === 'board') next.set('view', 'board')
    else {
      if (params.status) next.set('status', params.status)
      if (params.sort) next.set('sort', params.sort)
    }
    return `/admin/applications${next.toString() ? `?${next}` : ''}`
  }
  const carried = new URLSearchParams()
  if (params.program) carried.set('program', params.program)
  if (params.q) carried.set('q', params.q)

  const hrefFor = (page: number) => {
    const next = new URLSearchParams()
    if (params.program) next.set('program', params.program)
    if (params.status) next.set('status', params.status)
    if (params.q) next.set('q', params.q)
    if (params.sort) next.set('sort', params.sort)
    if (page > 1) next.set('page', String(page))
    const qs = next.toString()
    return `/admin/applications${qs ? `?${qs}` : ''}`
  }

  return (
    <div className="overflow-hidden">
      <PageHeader title="Applications" description={<>{result.total} {result.total === 1 ? 'application' : 'applications'}{params.q || params.program || params.status ? ' match these filters' : ' in the review queue'}. Student drafts stay private until submission.</>} />

      <nav aria-label="View" className="mt-2 inline-flex rounded-[var(--radius-md)] border border-[var(--color-line-strong)] p-0.5">
        {(['list', 'board'] as const).map((view) => (
          <Link
            key={view}
            href={viewHref(view)}
            aria-current={(view === 'board') === board ? 'page' : undefined}
            className={`inline-flex min-h-[2.25rem] items-center rounded-[var(--radius-sm)] px-3 text-[length:var(--text-small)] font-medium ${(view === 'board') === board ? 'bg-[var(--color-signal)] text-white' : 'text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-soft)]'}`}
          >
            {view === 'list' ? 'List' : 'Board'}
          </Link>
        ))}
      </nav>

      <form
        key={`${params.q ?? ''}-${params.program ?? ''}-${params.status ?? ''}-${params.sort ?? ''}`}
        className="mt-6 flex flex-wrap gap-4 max-w-full"
        method="get"
        role="search"
        aria-label="Filter applications"
      >
        {board && <input type="hidden" name="view" value="board" />}
        <label className="sr-only" htmlFor="q">
          Search by applicant name or email
        </label>
        <input
          id="q"
          name="q"
          key={`q-${params.q ?? ''}`}
          type="search"
          defaultValue={params.q ?? ''}
          placeholder="Name or email"
          className="h-[var(--control-height-lg)] min-h-[44px] w-full min-w-0 rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 sm:w-auto sm:min-w-[14rem]"
        />
        <label className="sr-only" htmlFor="program">
          Program
        </label>
        <select
          id="program"
          name="program"
          key={`program-${params.program ?? ''}`}
          defaultValue={params.program ?? ''}
          className="h-[var(--control-height-lg)] min-h-[44px] w-full sm:w-auto max-w-full rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3"
        >
          <option value="">All programs</option>
          {programs.docs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="status">
          Status
        </label>
        <select
          id="status"
          name="status"
          key={`status-${params.status ?? ''}`}
          defaultValue={params.status ?? ''}
          className="h-[var(--control-height-lg)] min-h-[44px] w-full sm:w-auto max-w-full rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3"
        >
          <option value="">All statuses</option>
          <option value="in_progress">All in-progress applications</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="sort">
          Sort order
        </label>
        <select
          id="sort"
          name="sort"
          key={`sort-${params.sort ?? ''}`}
          defaultValue={params.sort ?? ''}
          className="h-[var(--control-height-lg)] min-h-[44px] w-full sm:w-auto max-w-full rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3"
        >
          <option value="">Default order</option>
          <option value="oldest">Oldest first</option>
          <option value="newest">Newest first</option>
        </select>
        <button
          type="submit"
          className="h-[var(--control-height-lg)] min-h-[44px] w-full sm:w-auto rounded-[var(--radius-sm)] bg-[var(--color-ink)] px-4 text-[length:var(--text-small)] text-white"
        >
          Filter
        </button>
      </form>

      {board && boardColumns ? (
        <ApplicationsBoard columns={boardColumns} carried={carried} />
      ) : (
        <>
      {result.rows.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <form id="compare-form" action="/admin/applications/compare" method="get" className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="secondary" size="sm">Compare two selected</Button>
            <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Tick two applications to the same program, then compare them side by side.</span>
          </form>
          {canExport && <DownloadLink href={`/api/admin/applications/export${exportQuery(params)}`}>Export these as CSV</DownloadLink>}
        </div>
      )}

      {result.rows.length === 0 ? (
        <div className="mt-8">
          <EmptyState heading={params.q || params.program || params.status ? 'No applications match these filters' : 'No submitted applications yet'} body="Submitted applications appear here for the review team. Drafts are not shown." size="compact" />
          {(params.q || params.program || params.status) && <Link href="/admin/applications" className="mt-4 inline-block font-semibold text-[var(--color-signal)] underline">Clear filters</Link>}
        </div>
      ) : (
        <>
          <Table className="mt-8" rows={result.rows} columns={COLUMNS} rowKey={(row) => row.application.id} renderCard={(row) => <Card row={row} />} />
          <Pagination info={info} hrefFor={hrefFor} />
        </>
      )}
        </>
      )}
    </div>
  )
}
