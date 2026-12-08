import Link from 'next/link'
import { cn } from '@/lib/cn'
import { KIND_LABELS, type LibraryItem } from '@/server/library/items'
import { Icon } from '@/components/ui/icon'

/**
 * One item in the library or a slider. The whole card is the link, so there is one clear place to press.
 * An item that leaves KNEST opens in a new tab and says so, to everyone including screen readers.
 */
export function LibraryCard({ item, className }: { item: LibraryItem; className?: string }) {
  const body = (
    <>
      <span className="font-mono text-[length:var(--text-micro)] uppercase tracking-widest text-[var(--color-signal)]">{KIND_LABELS[item.kind]}</span>
      <span className="mt-1 block font-[family-name:var(--font-display)] text-xl font-medium leading-snug text-[var(--color-ink)] group-hover:underline">{item.title}</span>
      {item.summary && <span className="mt-1 line-clamp-3 block text-[length:var(--text-small)] leading-relaxed text-[var(--color-ink-soft)]">{item.summary}</span>}
      <span className="mt-auto flex items-center justify-between gap-2 pt-2 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
        <span>
          {item.meta}
          {item.external && <span className="sr-only"> (opens another site in a new tab)</span>}
        </span>
        <span aria-hidden="true" className="text-[var(--color-ink-muted)] group-hover:text-[var(--color-signal)]">
          <Icon name={item.external ? 'arrow-up-right' : 'arrow-right'} className="size-[1rem]" />
        </span>
      </span>
    </>
  )

  const shared = cn(
    'group flex h-full w-full min-w-0 flex-col border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-3 transition-colors hover:border-[var(--color-ink-soft)]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)]',
    className,
  )

  return item.external ? (
    <a href={item.href} target="_blank" rel="noopener noreferrer" className={shared}>
      {body}
    </a>
  ) : (
    <Link href={item.href} className={shared}>
      {body}
    </Link>
  )
}
