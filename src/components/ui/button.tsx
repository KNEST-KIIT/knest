import Link from 'next/link'
import { cn } from '@/lib/cn'
import { Icon, type IconName } from './icon'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link'
type Size = 'sm' | 'md' | 'lg'

const base =
  'relative inline-flex items-center justify-center gap-2 whitespace-nowrap text-center font-medium ' +
  'transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out motion-reduce:transition-none ring-offset-2 ring-offset-[var(--color-paper)] ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)] ' +
  'active:scale-[0.98] motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ' +
  'aria-busy:cursor-progress aria-busy:active:scale-100'

const variants: Record<Variant, string> = {
  primary:
    'border border-[var(--color-signal-deep)] bg-[var(--color-signal)] text-white ' +
    'shadow-[var(--shadow-raised)] hover:bg-[var(--color-signal-deep)] hover:shadow-[var(--shadow-floating)]',
  secondary:
    'border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] text-[var(--color-ink)] ' +
    'hover:border-[var(--color-ink)] hover:bg-[var(--color-paper-soft)]',
  ghost: 'text-[var(--color-ink)] hover:bg-[var(--color-paper-soft)] hover:text-[var(--color-signal)] active:bg-[var(--color-line)]',
  danger:
    'border border-[var(--color-critical)] bg-[var(--color-critical)] text-white ' +
    'shadow-[var(--shadow-raised)] hover:border-[var(--color-critical-deep)] hover:bg-[var(--color-critical-deep)] hover:shadow-[var(--shadow-floating)]',
  // A text action inside running copy or a form ("Edit", "Forgot password?"). Still 44px tall to touch.
  link: 'font-medium text-[var(--color-signal)] underline underline-offset-4 hover:text-[var(--color-signal-deep)] !px-1 !shadow-none',
}

// Three real tiers. The spacing unit is 0.5rem, so padding is set in rem directly; a `py-2` here would add
// 16px a side and make every size the same height. Small stays 44px tall on touch screens.
const sizes: Record<Size, string> = {
  sm: 'min-h-[2.25rem] pointer-coarse:min-h-[44px] py-[0.375rem] px-[0.875rem] text-sm rounded-[var(--radius-md)]',
  md: 'min-h-[44px] py-[0.5rem] px-[1.25rem] text-sm rounded-[var(--radius-md)]',
  lg: 'min-h-[48px] py-[0.625rem] px-[1.75rem] text-base rounded-[var(--radius-md)]',
}

type CommonProps = { variant?: Variant; size?: Size; fullWidth?: boolean; iconAfter?: IconName }

/** Keeps the control at full strength: loading is not the same as disabled. */
function Spinner() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[1rem] animate-spin motion-reduce:animate-none" fill="none" stroke="currentColor" strokeWidth="3">
      <circle cx="12" cy="12" r="9" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" strokeLinecap="round" />
    </svg>
  )
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth,
  iconAfter,
  loading,
  className,
  children,
  onClick,
  ...props
}: CommonProps & { loading?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  // Many forms already pass aria-busy={pending} alongside disabled. Treat that as loading too, so an
  // in-flight action keeps full strength and a spinner instead of the dimmed "you cannot do this" look.
  const busy = Boolean(loading) || props['aria-busy'] === true || props['aria-busy'] === 'true'
  return (
    <button
      className={cn(base, variants[variant], sizes[size], fullWidth && 'w-full', busy && 'disabled:opacity-100', className)}
      // aria-busy, not disabled: a disabled button drops keyboard focus to <body>.
      onClick={busy ? (e) => e.preventDefault() : onClick}
      {...props}
      aria-busy={busy || undefined}
      aria-disabled={props['aria-disabled'] || undefined}
    >
      {busy && <Spinner />}
      {children}
      {iconAfter && !busy && <Icon name={iconAfter} className="size-[1rem]" />}
    </button>
  )
}

/** Same visual language for navigation. A link that looks like a button must still be a link. */
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  fullWidth,
  iconAfter,
  className,
  children,
  ...props
}: CommonProps & React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(base, variants[variant], sizes[size], fullWidth && 'w-full', className)}
      {...props}
    >
      {children}
      {iconAfter && <Icon name={iconAfter} className="size-[1rem]" />}
    </Link>
  )
}

/** The one way to go back a level. Replaces the hand-typed left-arrow links. */
export function BackLink({ className, children, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        'inline-flex min-h-[44px] items-center gap-2 text-[length:var(--text-small)] font-medium text-[var(--color-ink-soft)] hover:text-[var(--color-signal)]',
        className,
      )}
      {...props}
    >
      <Icon name="arrow-left" className="size-[1rem]" />
      {children}
    </Link>
  )
}

/** A link that opens a new tab: says so to screen readers, shows it to everyone, and blocks window.opener. */
export function ExternalLink({ className, children, ...props }: Omit<React.ComponentPropsWithoutRef<'a'>, 'target' | 'rel'>) {
  return (
    <a
      className={cn('inline-flex items-center gap-1 underline underline-offset-4 hover:text-[var(--color-signal)]', className)}
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    >
      {children}
      <Icon name="arrow-up-right" className="size-[1rem]" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}
