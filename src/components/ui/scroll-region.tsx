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
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div
      role="region"
      tabIndex={0}
      aria-label={`${label}, scrolls sideways`}
      className={cn('scroll-region overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-line)]', className)}
    >
      {children}
    </div>
  )
}
