import Link from 'next/link'
import { cn } from '@/lib/cn'

export type TabItem = { href: string; label: string; count?: number }

/** Page-level tabs that are real links, so each one has its own URL and works with back, forward and refresh. */
export function Tabs({ items, current, label }: { items: TabItem[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="mb-6 border-b border-[var(--color-line)]">
      <ul className="-mb-px flex flex-wrap gap-1">
        {items.map((item) => {
          const active = item.href === current
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-[2.75rem] items-center gap-2 border-b-2 px-3 text-[length:var(--text-small)] font-medium',
                  active ? 'border-[var(--color-signal)] text-[var(--color-ink)]' : 'border-transparent text-[var(--color-ink-soft)] hover:border-[var(--color-line-strong)] hover:text-[var(--color-ink)]',
                )}
              >
                {item.label}
                {item.count !== undefined && (
                  <span className="rounded-full bg-[var(--color-paper-soft)] px-2 py-0.5 text-[length:var(--text-micro)] tabular-nums text-[var(--color-ink-soft)]">{item.count}</span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
