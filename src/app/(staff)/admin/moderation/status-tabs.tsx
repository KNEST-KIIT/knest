import Link from 'next/link'
import { cn } from '@/lib/cn'

type Tab = { value: string; label: string; count: number }

/**
 * Status filter as real links with counts, so the current view is in the address and the back button works.
 * The active tab is marked with aria-current and an underline, never by colour alone.
 */
export function StatusTabs({ tabs, active, hrefFor, label }: { tabs: Tab[]; active: string; hrefFor: (value: string) => string; label: string }) {
  return (
    <nav aria-label={label} className="border-b border-[var(--color-line)]">
      <ul className="flex flex-wrap gap-x-4">
        {tabs.map((tab) => {
          const current = tab.value === active
          return (
            <li key={tab.value}>
              <Link
                href={hrefFor(tab.value)}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-2 border-b-2 px-1 text-[length:var(--text-small)]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)]',
                  current ? 'border-[var(--color-signal)] font-semibold text-[var(--color-ink)]' : 'border-transparent text-[var(--color-ink-soft)] hover:border-[var(--color-line-strong)]',
                )}
              >
                {tab.label}
                <span className="rounded-[var(--radius-sm)] bg-[var(--color-paper-soft)] px-1 text-[length:var(--text-micro)] font-semibold">{tab.count}</span>
                <span className="sr-only">{tab.count === 1 ? 'report' : 'reports'}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
