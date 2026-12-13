import Link from 'next/link'
import { cn } from '@/lib/cn'
import { Heading } from './heading'

/**
 * One surface. `flat` is the square editorial card of the public pages; `panel` is the rounded, lifted
 * section of the signed-in screens. Both read their fill from the token, so a rebrand reaches every card.
 * Padding is a prop, not a `!p-*` override: on a 390px phone the old 48px a side left 246px for text.
 */
const PADDING = {
  sm: 'p-2 md:p-3',
  md: 'p-3 sm:p-4 md:p-6',
  lg: 'p-4 sm:p-6 md:p-8',
} as const
const VARIANT = {
  flat: 'rounded-none',
  panel: 'rounded-[var(--radius-lg)] shadow-[var(--shadow-raised)]',
} as const

export function Card({
  id,
  className,
  children,
  variant = 'flat',
  padding = 'md',
}: {
  id?: string
  className?: string
  children: React.ReactNode
  variant?: keyof typeof VARIANT
  padding?: keyof typeof PADDING
}) {
  return (
    <div
      id={id}
      className={cn(
        'relative border border-[var(--color-line)] bg-[var(--color-paper-raised)]',
        VARIANT[variant],
        PADDING[padding],
        'transition-colors duration-200 motion-reduce:transition-none',
        'hover:border-[var(--color-line-strong)]',
        className,
      )}
    >
      {children}
    </div>
  )
}

/**
 * A card whose whole surface is one link.
 *
 * The anchor covers the card via a stretched pseudo-element rather than
 * wrapping the content, so headings and tags stay outside the link text and
 * screen-reader users hear a meaningful label instead of the entire card read
 * as one run-on link.
 */
export function LinkCard({
  href,
  label,
  variant = 'flat',
  padding = 'md',
  className,
  children,
}: {
  href: string
  label: string
  variant?: keyof typeof VARIANT
  padding?: keyof typeof PADDING
  className?: string
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        'group relative flex min-w-0 flex-col border border-[var(--color-line)] bg-[var(--color-paper-raised)] [overflow-wrap:anywhere]',
        VARIANT[variant],
        PADDING[padding],
        'transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out motion-reduce:transition-none',
        'hover:-translate-y-0.5 hover:border-[var(--color-signal)] hover:bg-[var(--color-paper-soft)]/40 hover:shadow-[var(--shadow-raised)] motion-reduce:hover:translate-y-0',
        'focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-signal)]',
        className,
      )}
    >
      {children}
      <Link
        href={href}
        className="absolute inset-0 focus:outline-none"
      >
        <span className="sr-only">{label}</span>
      </Link>
    </div>
  )
}

export function CardTitle({ children }: { children: React.ReactNode }) {
  return (
    <Heading as="h3" size="heading" uppercase={false}>
      {children}
    </Heading>
  )
}
