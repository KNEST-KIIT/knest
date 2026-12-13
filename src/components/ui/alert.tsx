import { cn } from '@/lib/cn'
import { Icon, type IconName } from './icon'

/**
 * The one message box. Errors are announced at once (`role="alert"`); everything else is polite
 * (`role="status"`). Colour is never the only cue: each tone has its own icon and the text carries
 * the meaning. Body text stays ink on a pale tint so it clears 4.5:1 in every tone.
 */
export type AlertTone = 'error' | 'success' | 'info' | 'warning'

const TONES: Record<AlertTone, { icon: IconName; box: string; mark: string }> = {
  error: {
    icon: 'circle-alert',
    box: 'border-[var(--color-critical)] bg-[color-mix(in_srgb,var(--color-critical)_8%,var(--color-paper-raised))]',
    mark: 'text-[var(--color-critical)]',
  },
  success: {
    icon: 'circle-check',
    box: 'border-[var(--color-positive)] bg-[color-mix(in_srgb,var(--color-positive)_8%,var(--color-paper-raised))]',
    mark: 'text-[var(--color-positive)]',
  },
  info: {
    icon: 'info',
    box: 'border-[var(--color-line-strong)] bg-[var(--color-paper-soft)]',
    mark: 'text-[var(--color-ink-soft)]',
  },
  warning: {
    icon: 'triangle-alert',
    box: 'border-[var(--color-caution)] bg-[color-mix(in_srgb,var(--color-caution)_8%,var(--color-paper-raised))]',
    mark: 'text-[var(--color-caution)]',
  },
}

export function Alert({
  ref,
  tone = 'info',
  title,
  className,
  children,
  ...rest
}: {
  tone?: AlertTone
  title?: string
  className?: string
  children?: React.ReactNode
  ref?: React.Ref<HTMLDivElement>
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'role' | 'title'>) {
  const t = TONES[tone]
  return (
    <div
      {...rest}
      ref={ref}
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'animate-pop-in flex items-start gap-3 rounded-[var(--radius-md)] border border-l-4 px-4 py-3 text-[length:var(--text-small)] text-[var(--color-ink)] [overflow-wrap:anywhere]',
        t.box,
        className,
      )}
    >
      <Icon name={t.icon} className={cn('mt-0.5 size-[1.25rem]', t.mark)} />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-1' : undefined}>{children}</div>}
      </div>
    </div>
  )
}
