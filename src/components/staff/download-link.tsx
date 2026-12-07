import { cn } from '@/lib/cn'

/**
 * A plain anchor (not next/link) for a file download: a client-side navigation to an API route would try to
 * render it as a page. Looks like the secondary button; the 44px minimum keeps it a comfortable target.
 */
export function DownloadLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a
      href={href}
      download
      className={cn(
        'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-4 py-2 text-sm font-medium text-[var(--color-ink)]',
        'transition-colors duration-200 hover:border-[var(--color-ink)] hover:bg-[var(--color-paper-soft)] motion-reduce:transition-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)] focus-visible:ring-offset-2 ring-offset-[var(--color-paper)]',
        className,
      )}
    >
      {children}
    </a>
  )
}
