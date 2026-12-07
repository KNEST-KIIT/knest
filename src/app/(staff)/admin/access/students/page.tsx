import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader, Tabs } from '@/components/admin'
import { EmptyState } from '@/components/ui'
import { Pagination } from '@/components/ui/pagination'
import { formatDate } from '@/lib/dates'
import { pageInfo, parsePage } from '@/lib/pagination'
import { listLevels, listRooms, listStudents, STUDENTS_PAGE_SIZE } from '@/server/access/service'
import { requireAdminArea } from '@/server/auth/guards'
import { StudentsList } from '../students-list'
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
      <PageHeader title="Incubation rooms" description="Place each student in the incubation room that fits. Every change asks for a reason and is recorded in the audit trail." />
      <Tabs label="Incubation rooms" current="/admin/access/students" items={accessTabs({ types: levels.length, rooms: rooms.length, students: result.total })} />

      {choices.length === 0 && (
        <p role="status" className="mb-6 rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-3 text-[length:var(--text-small)]">
          <strong>No incubation rooms are switched on yet.</strong> Create one on the{' '}
          <Link href="/admin/access" className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
            Incubation rooms
          </Link>{' '}
          tab before placing students.
        </p>
      )}

      <form key={carried.toString()} method="get" role="search" aria-label="Find students" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[length:var(--text-small)]">
          Name or email
          <input name="q" type="search" defaultValue={q ?? ''} className={`${selectClass} min-w-[14rem]`} />
        </label>
        <label className="flex flex-col gap-1 text-[length:var(--text-small)]">
          Incubation room
          <select name="level" defaultValue={level ?? ''} className={selectClass}>
            <option value="">Any</option>
            <option value="none">Not placed yet</option>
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
          <StudentsList
            students={result.rows.map((r) => ({ id: r.id, name: r.name, email: r.email, school: r.school, levelId: r.levelId, assignedOn: r.assignedAt ? formatDate(r.assignedAt) : null }))}
            levels={choices}
          />
          <Pagination info={info} hrefFor={hrefFor} />
        </>
      )}
    </div>
  )
}
