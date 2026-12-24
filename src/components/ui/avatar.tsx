import { cn } from '@/lib/cn'

/**
 * A circular photo with an initials fallback — needed the moment any page
 * shows a person (mentor cards, founder attribution, event speakers, the
 * dashboard's "welcome back"). Nothing like this existed through Phase 6;
 * each of those surfaces would otherwise have hand-rolled the same
 * img-or-fallback branch independently.
 */

const SIZES = {
  // Explicit rem sizes because --spacing is 0.5rem (so size-8 would be 4rem = 64px).
  xs: 'size-[2rem] text-[length:var(--text-micro)]',
  sm: 'size-[2.5rem] text-[length:var(--text-micro)]',
  md: 'size-[3rem] text-[length:var(--text-small)]',
  lg: 'size-[5rem] text-[length:var(--text-heading)]',
} as const

const PIXEL_SIZES = {
  xs: 32,
  sm: 40,
  md: 48,
  lg: 80,
} as const

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''
  return (first + last).toUpperCase()
}

export function Avatar({
  name,
  src,
  size = 'md',
  className,
}: {
  name: string
  src?: string | null
  size?: keyof typeof SIZES
  className?: string
}) {
  if (src) {
    const dim = PIXEL_SIZES[size]
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatar sources are arbitrary CMS/upload URLs, not statically known at build time
      <img
        src={src}
        alt=""
        width={dim}
        height={dim}
        loading="lazy"
        decoding="async"
        className={cn('shrink-0 rounded-full object-cover', SIZES[size], className)}
      />
    )
  }

  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-[var(--color-archive-soft)] font-medium text-[var(--color-archive)]',
        SIZES[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}
