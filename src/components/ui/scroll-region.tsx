import { cn } from '@/lib/cn'

/**
 * A region that scrolls sideways, and says so. The edge fades appear only on the side that still has
 * content, using `background-attachment: local` so no script is needed. The region is a labelled,
 * focusable landmark so a keyboard user can scroll it (WCAG 2.1.1) and a screen reader hears its name.
 * `label` should name the content: "Utilisation by lab", not "table".
 */
export function ScrollRegion({
  label,
  className,
  surface = 'raised',
  children,
}: {
  label: string
  className?: string
  /** What the region sits on, so the edge fades blend in: a raised card (tables) or the page itself (boards). */
  surface?: 'raised' | 'page'
  children: React.ReactNode
}) {
  return (
    <div
      role="region"
      tabIndex={0}
      data-surface={surface}
      aria-label={`${label}, scrolls sideways`}
      // `relative` gives any absolutely positioned child (an .sr-only span) this region as its containing block;
      // without it the span resolves against the page and inflates the document's scroll width.
      className={cn('scroll-region relative overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-line)]', className)}
    >
      {children}
    </div>
  )
}
