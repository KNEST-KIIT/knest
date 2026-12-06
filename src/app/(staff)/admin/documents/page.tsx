import type { Metadata } from 'next'
import Link from 'next/link'
import { EmptyState, Heading, Table, Tag } from '@/components/ui'
import { Pagination } from '@/components/ui/pagination'
import { formatEventTime } from '@/lib/dates'
import { humanize } from '@/lib/humanize'
import { pageInfo, parsePage } from '@/lib/pagination'
import { listScreeningQueue, parseScreeningView, SCREENING_PAGE_SIZE, screeningCounts, STUCK_AFTER_MINUTES } from '@/server/security/screening-queue'
import { RequestUpload } from './request-upload'

export const metadata: Metadata = { title: 'Document screening — Admin' }
export const dynamic = 'force-dynamic'

const STATUS: Record<string, { label: string; tone: 'critical' | 'caution' }> = {
  infected: { label: 'Threat found', tone: 'critical' },
  unscannable: { label: 'Could not be scanned', tone: 'caution' },
  scan_error: { label: 'Scan failed', tone: 'caution' },
  pending: { label: 'Still waiting', tone: 'caution' },
}

export default async function DocumentScreeningPage({ searchParams }: { searchParams: Promise<{ view?: string; page?: string }> }) {
  const params = await searchParams
  const view = parseScreeningView(params.view)
  const [result, counts] = await Promise.all([listScreeningQueue({ view, page: parsePage(params.page) }), screeningCounts()])
  const info = pageInfo(result.total, result.page, SCREENING_PAGE_SIZE)
  const hrefFor = (page: number) => `/admin/documents?view=${view}${page > 1 ? `&page=${page}` : ''}`

  const tab = (value: 'rejected' | 'waiting', label: string, n: number) => (
    <Link
      href={`/admin/documents?view=${value}`}
      aria-current={view === value ? 'page' : undefined}
      className={`inline-flex min-h-[44px] items-center border-b-2 px-1 text-[length:var(--text-small)] ${view === value ? 'border-[var(--color-signal)] font-bold' : 'border-transparent text-[var(--color-ink-soft)]'}`}
    >
      {label} ({n})
    </Link>
  )

  return (
    <div>
      <Heading as="h1" size="title">
        Document screening
      </Heading>
      <p className="mt-2 max-w-prose text-[var(--color-ink-soft)]">
        Every uploaded application file is checked for malware before anyone can open it. Files that were rejected, or that have waited more than {STUCK_AFTER_MINUTES} minutes for a result, are listed here. A rejected file is never opened. Ask the applicant to upload it again.
      </p>

      <nav aria-label="Queue" className="mt-6 flex gap-6">
        {tab('rejected', 'Rejected', counts.rejected)}
        {tab('waiting', 'Waiting too long', counts.waiting)}
      </nav>

      {result.rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            heading={view === 'rejected' ? 'No rejected files' : 'Nothing is stuck'}
            body={view === 'rejected' ? 'Files that fail screening appear here with the reason, so you can ask the applicant to upload them again. None right now.' : 'Every file is getting its result in good time. Files that wait longer appear here.'}
            size="compact"
          />
        </div>
      ) : (
        <>
          <Table
            className="mt-6"
            rows={result.rows}
            rowKey={(row) => row.id}
            columns={[
              {
                header: 'File',
                cell: (row) => (
                  <div className="min-w-0 max-w-[16rem] [overflow-wrap:anywhere]">
                    <p className="font-medium">{row.fileName}</p>
                    <p className="text-[var(--color-ink-muted)]">{Math.max(1, Math.round(row.fileSize / 1024))} KB · uploaded {formatEventTime(row.uploadedAt)}</p>
                  </div>
                ),
              },
              {
                header: 'Applicant',
                cell: (row) => (
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <Link href={`/admin/applications/${row.applicationId}`} className="font-medium text-[var(--color-signal)] underline">
                      {row.applicantName ?? row.applicantEmail}
                    </Link>
                    <p className="text-[var(--color-ink-muted)]">
                      {row.programTitle} · {humanize(row.applicationStatus)}
                    </p>
                  </div>
                ),
              },
              {
                header: 'Result',
                cell: (row) => (
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <Tag tone={STATUS[row.scanStatus]?.tone ?? 'caution'}>{STATUS[row.scanStatus]?.label ?? humanize(row.scanStatus)}</Tag>
                    {row.scanThreat && <p className="mt-1">Threat: {row.scanThreat}</p>}
                    {row.scanReasons && row.scanReasons.length > 0 && <p className="mt-1 text-[var(--color-ink-muted)]">{row.scanReasons.map(humanize).join(', ')}</p>}
                    {row.scanResult && <p className="text-[var(--color-ink-muted)]">Scanner said: {row.scanResult}</p>}
                  </div>
                ),
              },
              { header: 'Action', cell: (row) => <RequestUpload documentId={row.id} fileName={row.fileName} applicant={row.applicantName ?? row.applicantEmail} /> },
            ]}
            renderCard={(row) => (
              <div className="flex flex-col gap-2 [overflow-wrap:anywhere]">
                <p className="font-medium">{row.fileName}</p>
                <Tag tone={STATUS[row.scanStatus]?.tone ?? 'caution'}>{STATUS[row.scanStatus]?.label ?? humanize(row.scanStatus)}</Tag>
                <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                  {row.applicantName ?? row.applicantEmail} · {row.programTitle}
                </p>
                {row.scanThreat && <p className="text-[length:var(--text-small)]">Threat: {row.scanThreat}</p>}
                <RequestUpload documentId={row.id} fileName={row.fileName} applicant={row.applicantName ?? row.applicantEmail} />
              </div>
            )}
          />
          <Pagination info={info} hrefFor={hrefFor} />
        </>
      )}
    </div>
  )
}
