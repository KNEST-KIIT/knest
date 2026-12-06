import { cn } from '@/lib/cn'
import { Heading } from './heading'

/**
 * A first-class component, not a fallback.
 *
 * KNEST launches with almost no content, so this is one of the most-seen
 * surfaces in the product. Every empty state says three things: what belongs
 * here, why it is not here yet, and what to do meanwhile. It never says "no
 * data available", and it never renders as a collapsed strip — an empty
 * section at full height reads as deliberate; a squashed one reads as broken.
 */
export function EmptyState({
  heading,
  body,
  action,
  size = 'default',
  className,
  headingLevel = 'h2',
}: {
  heading: string
  body: string
  action?: React.ReactNode
  /** `inline` sits inside a card or panel that already has its own surface: no second border or fill. */
  size?: 'default' | 'compact' | 'inline'
  className?: string
  /** Defaults to h2: on every page that uses this, the empty state stands in for the h2 a populated list would otherwise show first (spec §46 — this is a first-class, frequently-seen surface, not an afterthought). Override when nesting under a section that already has its own h2. */
  headingLevel?: 'h2' | 'h3'
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        size === 'inline' ? '' : 'rounded-[var(--radius-lg)] border border-dashed border-[var(--color-line)] bg-[var(--color-paper-soft)]',
        // A phone is about 360px wide: the old 160px of padding above and below left an empty state taller than the screen.
        size === 'inline' ? 'px-0 py-3 md:py-4' : size === 'compact' ? 'px-3 py-6 md:py-8' : 'px-3 py-10 md:py-14',
        className,
      )}
    >
      <Heading as={headingLevel} size={size === 'default' ? 'title' : 'heading'} className="tracking-tight">
        {heading}
      </Heading>
      <p className={cn('max-w-[46ch] text-[var(--color-ink-soft)]', size === 'default' ? 'mt-4' : 'mt-2')}>{body}</p>
      {action && <div className="mt-8">{action}</div>}
    </div>
  )
}
