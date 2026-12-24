import Link from 'next/link'
import type { PageInfo } from '@/lib/pagination'

/**
 * Previous / next links for a server-rendered list. `hrefFor` builds the URL for a page number and
 * keeps the filters, so paging never drops a search. Renders nothing for a single page.
 */
export function Pagination({ info, hrefFor }: { info: PageInfo; hrefFor: (page: number) => string }) {
  if (info.pages <= 1) {
    return info.total > 0 ? (
      <p className="mt-6 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{info.total} in total</p>
    ) : null
  }
  const link =
    'inline-flex min-h-[var(--control-height-lg)] items-center rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-4 text-[length:var(--text-small)] font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink)] hover:bg-[var(--color-paper-soft)]'
  const off =
    'inline-flex min-h-[var(--control-height-lg)] items-center rounded-[var(--radius-md)] border border-[var(--color-line)] px-4 text-[length:var(--text-small)] text-[var(--color-ink-muted)] opacity-60'
  return (
    <nav aria-label="Pages" className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--color-line)] pt-4">
      <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
        Showing {info.from}–{info.to} of {info.total} · Page {info.page} of {info.pages}
      </p>
      <div className="flex items-center gap-2">
        {info.page > 1 ? (
          <Link href={hrefFor(info.page - 1)} rel="prev" className={link}>
            Previous
          </Link>
        ) : (
          <span aria-disabled="true" className={off}>
            Previous
          </span>
        )}
        {info.page < info.pages ? (
          <Link href={hrefFor(info.page + 1)} rel="next" className={link}>
            Next
          </Link>
        ) : (
          <span aria-disabled="true" className={off}>
            Next
          </span>
        )}
      </div>
    </nav>
  )
}
