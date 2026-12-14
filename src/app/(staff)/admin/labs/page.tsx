import { PageHeader } from '@/components/admin'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { asc } from 'drizzle-orm'
import { db } from '@/db/client'
import { labs } from '@/db/schema'
import { EmptyState, Heading, Tag } from '@/components/ui'
import { rangeLabel } from '@/lib/lab-format'
import { requireAdminArea } from '@/server/auth/guards'
import { isLabBookingEnabled } from '@/server/features'
import { listDepartments } from '@/server/labs/department-admin'
import { orderTree } from '@/server/labs/departments'
import { formatDate } from '@/lib/dates'
import { listLabOversight } from '@/server/labs/oversight'
import { listEscalations } from '@/server/labs/service'
import { CreateLab } from './create-lab'
import { DepartmentManager } from './departments'

export const metadata: Metadata = { title: 'Labs — Admin' }
export const dynamic = 'force-dynamic'

export default async function AdminLabsPage() {
  await requireAdminArea('infrastructure')
  if (!isLabBookingEnabled()) notFound()
  const [rows, escalations, departments, oversight] = await Promise.all([
    db.select().from(labs).orderBy(asc(labs.department), asc(labs.name)),
    listEscalations(),
    listDepartments(),
    listLabOversight(),
  ])
  const tree = orderTree(departments)
  return (
    <div className="space-y-10">
      <PageHeader title="Labs" description="Create a lab, then open its console to appoint a head, set its opening hours and rules. A new lab starts closed (no hours) with recommended rules that are not an approved policy." />

      <section aria-labelledby="attention" className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5">
        <Heading as="h2" size="heading">
          <span id="attention">Needs an administrator ({escalations.length})</span>
        </Heading>
        <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          Requests whose lab has no head, or that have waited longer than the lab&rsquo;s own escalation time. Open the lab&rsquo;s console to decide; you will be asked for a reason, which is kept in the decision history.
        </p>
        {escalations.length === 0 ? (
          <p className="mt-3 text-[var(--color-ink-muted)]">Nothing is waiting on an administrator.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--color-line)]">
            {escalations.map((e) => (
              <li key={e.bookingId} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[length:var(--text-small)]">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <strong>{e.labName}</strong>, {e.memberName ? `${e.memberName} (${e.memberEmail})` : e.memberEmail},{rangeLabel(e.startsAt, e.endsAt)}
                  <span className="ml-2 text-[var(--color-ink-muted)]">{e.reason === 'no_head' ? 'This lab has no head.' : `Waiting ${e.waitedHours} hours.`}</span>
                </span>
                <Link href={`/dashboard/lab-staff/${e.labSlug}`} className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
                  Open console
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="departments" className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5">
        <Heading as="h2" size="heading">
          <span id="departments">Departments</span>
        </Heading>
        <p className="mt-1 max-w-[65ch] text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          The department structure is data. The utilisation report adds each lab&rsquo;s figures to its department and to every department above it.
        </p>
        <div className="mt-4">
          <DepartmentManager departments={tree.map((d) => ({ id: d.id, name: d.name, parentId: d.parentId, depth: d.depth }))} />
        </div>
      </section>

      <section aria-labelledby="new" className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5">
        <Heading as="h2" size="heading">
          <span id="new">Create a lab</span>
        </Heading>
        <div className="mt-4">
          <CreateLab />
        </div>
      </section>

      <section aria-labelledby="all">
        <div className="flex items-baseline justify-between">
          <Heading as="h2" size="heading">
            <span id="all">All labs</span>
          </Heading>
          <Link href="/admin/labs/report" className="text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline underline-offset-4">
            Utilisation report
          </Link>
        </div>
        {rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState heading="No labs yet" body="Create the first lab above." size="compact" />
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--color-line)] rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)]">
            {rows.map((lab) => {
              const o = oversight.get(lab.id)
              return (
              <li key={lab.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="min-w-0">
                  <strong>{lab.name}</strong> <span className="text-[var(--color-ink-muted)]">{lab.department}</span>
                  {!lab.isActive && <span className="ml-2 rounded bg-[var(--color-ink)] px-2 py-0.5 text-xs font-bold uppercase text-white">Closed</span>}
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                    {(o?.staffCount ?? 0) === 0 ? <Tag tone="caution">No staff yet</Tag> : <span>{o?.staffCount} on staff</span>}
                    {(o?.pendingInvites ?? 0) > 0 && <span>{o?.pendingInvites} invited, not joined</span>}
                    <span>{o?.openTasks ?? 0} open {o?.openTasks === 1 ? 'task' : 'tasks'}</span>
                    {(o?.overdueTasks ?? 0) > 0 && <Tag tone="critical">{o?.overdueTasks} overdue</Tag>}
                    {o?.lastMessageAt && <span>Last reminder {formatDate(o.lastMessageAt)}</span>}
                  </span>
                </span>
                <Link href={`/dashboard/lab-staff/${lab.slug}`} className="text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline underline-offset-4">
                  Open console
                </Link>
              </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
