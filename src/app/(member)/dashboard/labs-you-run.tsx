import Link from 'next/link'
import { Tag } from '@/components/ui'
import { Icon } from '@/components/ui/icon'
import type { MyLab } from '@/server/labs/my-labs'

/**
 * For lab heads and assistants: the labs they run and what is waiting, at the top of their dashboard, so the
 * work they came to do is the first thing they see rather than a row in their notifications.
 */
export function LabsYouRun({ labs }: { labs: MyLab[] }) {
  const waiting = labs.reduce((sum, l) => sum + (l.role === 'head' ? l.waiting : 0), 0)
  return (
    <section aria-labelledby="labs-you-run" className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-[var(--shadow-raised)]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="labs-you-run" className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-semibold">
          {labs.length === 1 ? 'The lab you run' : 'Labs you run'}
        </h2>
        <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{waiting === 0 ? 'Nothing waiting on you' : `${waiting} ${waiting === 1 ? 'request' : 'requests'} to decide`}</p>
      </div>
      <ul className="mt-3 divide-y divide-[var(--color-line)]">
        {labs.map((lab) => (
          <li key={lab.slug}>
            <Link href={`/dashboard/lab-staff/${lab.slug}`} className="group flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <span className="min-w-0">
                <span className="block font-semibold group-hover:underline [overflow-wrap:anywhere]">{lab.name}</span>
                <span className="block text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{lab.role === 'head' ? 'Head' : 'Assistant'}</span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {lab.role === 'head' && lab.waiting > 0 && <Tag tone="caution">{lab.waiting} to decide</Tag>}
                {lab.openTasks > 0 && <Tag tone="signal">{lab.openTasks} open {lab.openTasks === 1 ? 'task' : 'tasks'}</Tag>}
                <span className="inline-flex items-center gap-1 text-[length:var(--text-small)] font-semibold text-[var(--color-signal)]">
                  Open console <Icon name="arrow-right" className="size-[1rem]" />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
