import { useId } from 'react'
import { cn } from '@/lib/cn'

/** A titled surface for one block of a dashboard: a chart, a list, a queue. The action sits in the header. */
export function Panel({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string
  description?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
  bodyClassName?: string
}) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className={cn('overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] shadow-[var(--shadow-raised)]', className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b border-[var(--color-line)] px-4 py-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-[length:var(--text-body)] font-semibold text-[var(--color-ink)]">{title}</h2>
          {description && <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{description}</p>}
        </div>
        {action && <div className="shrink-0 text-[length:var(--text-small)]">{action}</div>}
      </div>
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </section>
  )
}
