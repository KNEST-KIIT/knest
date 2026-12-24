import { PageHeader } from '@/components/admin'
import { Button } from '@/components/ui/button'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { ReportTable } from '@/components/labs/report-table'
import { daysAgo } from '@/lib/clock'
import { todayIst } from '@/lib/lab-format'
import { requireAdminArea } from '@/server/auth/guards'
import { isLabBookingEnabled } from '@/server/features'
import { isValidDateString } from '@/server/labs/rules'
import { labReport } from '@/server/labs/reports'

export const metadata: Metadata = { title: 'Lab utilisation — Admin' }
export const dynamic = 'force-dynamic'

export default async function AdminLabReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAdminArea('infrastructure')
  if (!isLabBookingEnabled()) notFound()
  const q = await searchParams
  const to = q.to && isValidDateString(q.to) ? q.to : todayIst()
  const from = q.from && isValidDateString(q.from) ? q.from : todayIst(daysAgo(30))
  const end = to < from ? from : to
  const report = await labReport({ from, to: end })

  return (
    <div className="space-y-6">
      <PageHeader crumbs={[{ label: 'Labs', href: '/admin/labs' }, { label: 'Lab utilisation' }]} title="Lab utilisation" />
      <form method="get" className="flex flex-wrap items-end gap-3" aria-label="Choose dates">
        <label className="flex flex-col text-[length:var(--text-small)]">
          From
          <input name="from" type="date" defaultValue={from} className="h-[var(--control-height-md)] rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-2" />
        </label>
        <label className="flex flex-col text-[length:var(--text-small)]">
          To
          <input name="to" type="date" defaultValue={end} className="h-[var(--control-height-md)] rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-2" />
        </label>
        <Button type="submit" variant="secondary">
          Show
        </Button>
        <a href={`/api/labs/report.csv?from=${from}&to=${end}`} className="text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline underline-offset-4">
          Download as a spreadsheet
        </a>
      </form>
      <ReportTable report={report} />
    </div>
  )
}
