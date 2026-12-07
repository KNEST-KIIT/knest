import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader, Tabs } from '@/components/admin'
import { Avatar } from '@/components/ui/avatar'
import { EmptyState, Table, Tag } from '@/components/ui'
import { Pagination } from '@/components/ui/pagination'
import { formatDate } from '@/lib/dates'
import { pageInfo, parsePage } from '@/lib/pagination'
import { listLevels, listRooms, listStudents, STUDENTS_PAGE_SIZE } from '@/server/access/service'
import { requireAdminArea } from '@/server/auth/guards'
import { AssignAccess } from '../assign-access'
import { accessTabs } from '../tabs'

export const metadata: Metadata = { title: 'Students — Admin' }
export const dynamic = 'force-dynamic'

const selectClass = 'min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 text-[length:var(--text-small)]'

export default async function StudentsAccessPage({ searchParams }: { searchParams: Promise<{ q?: string; level?: string; page?: string }> }) {
  await requireAdminArea('access')
  const params = await searchParams
  const q = params.q?.trim() || undefined
  const level = params.level || undefined
  const [levels, rooms, result] = await Promise.all([listLevels(), listRooms(), listStudents({ q, level, page: parsePage(params.page) })])
  const info = pageInfo(result.total, result.page, STUDENTS_PAGE_SIZE)
  const choices = levels.filter((l) => l.isActive).map((l) => ({ id: l.id, name: l.name }))
  const hasFilters = Boolean(q || level)

  const carried = new URLSearchParams()
  if (q) carried.set('q', q)
  if (level) carried.set('level', level)
  const hrefFor = (page: number) => {
    const next = new URLSearchParams(carried)
    if (page > 1) next.set('page', String(page))
    return `/admin/access/students${next.toString() ? `?${next}` : ''}`
  }

  return (
    <div>
      <PageHeader title="Room access" description="Give each student the access type that fits. Every change asks for a reason and is recorded in the audit trail." />
      <Tabs label="Room access" current="/admin/access/students" items={accessTabs({ types: levels.length, rooms: rooms.length, students: result.total })} />

      {choices.length === 0 && (
        <p role="status" className="mb-6 rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-3 text-[length:var(--text-small)]">
          <strong>No access types are switched on yet.</strong> Create one on the{' '}
          <Link href="/admin/access" className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
            Access types
          </Link>{' '}
          tab before assigning students.
        </p>
      )}

      <form key={carried.toString()} method="get" role="search" aria-label="Find students" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[length:var(--text-small)]">
          Name or email
          <input name="q" type="search" defaultValue={q ?? ''} className={`${selectClass} min-w-[14rem]`} />
        </label>
        <label className="flex flex-col gap-1 text-[length:var(--text-small)]">
          Access type
          <select name="level" defaultValue={level ?? ''} className={selectClass}>
            <option value="">Any</option>
            <option value="none">No access yet</option>
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
                {l.isActive ? '' : ' (off)'}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--color-ink)] px-4 text-[length:var(--text-small)] text-[var(--color-paper)]">
          Apply filters
        </button>
        {hasFilters && (
          <Link href="/admin/access/students" className="inline-flex min-h-[44px] items-center text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline">
            Clear filters
          </Link>
        )}
      </form>

      <p className="mt-4 text-[length:var(--text-small)] text-[var(--color-ink-muted)]" aria-live="polite">
        {result.total === 0 ? 'No students' : `${info.from}–${info.to} of ${result.total} students`}
      </p>

      {result.rows.length === 0 ? (
        <div className="mt-4">
          <EmptyState heading="No students match" body={hasFilters ? 'Widen or clear the filters to see everyone.' : 'Students appear here as they sign up.'} size="compact" />
        </div>
      ) : (
        <>
          <Table
            className="mt-4"
            label="Students"
            rows={result.rows}
            rowKey={(s) => s.id}
            columns={[
              {
                header: 'Student',
                cell: (s) => (
                  <div className="flex items-center gap-3">
                    <Avatar name={s.name ?? s.email} size="xs" />
                    <div className="min-w-0 max-w-[16rem] [overflow-wrap:anywhere]">
                      <p className="font-semibold">
                        <Link href={`/admin/members/${s.id}`} className="underline-offset-4 hover:text-[var(--color-signal)] hover:underline">
                          {s.name ?? '(no name)'}
                        </Link>
                      </p>
                      <p className="text-[var(--color-ink-muted)]">{s.email}</p>
                    </div>
                  </div>
                ),
              },
              { header: 'School', cell: (s) => s.school ?? <span className="text-[var(--color-ink-muted)]">Not given</span> },
              { header: 'Access since', cell: (s) => (s.assignedAt ? formatDate(s.assignedAt) : <Tag tone="neutral">None yet</Tag>) },
              { header: 'Access type', cell: (s) => <AssignAccess userId={s.id} label={s.name ?? s.email} levelId={s.levelId} levels={choices} /> },
            ]}
            renderCard={(s) => (
              <div className="flex flex-col gap-2">
                <p className="font-semibold [overflow-wrap:anywhere]">
                  <Link href={`/admin/members/${s.id}`}>{s.name ?? s.email}</Link>
                </p>
                <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)] [overflow-wrap:anywhere]">{s.email}</p>
                <AssignAccess userId={s.id} label={s.name ?? s.email} levelId={s.levelId} levels={choices} />
              </div>
            )}
          />
          <Pagination info={info} hrefFor={hrefFor} />
        </>
      )}
    </div>
  )
}
