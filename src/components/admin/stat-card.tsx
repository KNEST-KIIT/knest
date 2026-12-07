import Link from 'next/link'
import { cn } from '@/lib/cn'
import { Icon } from '@/components/ui/icon'
import type { StatusTone } from '@/components/ui/tag'
import { Sparkline } from './sparkline'
import { TONE_TEXT } from './tones'

/**
 * One headline figure. The change line compares with the previous period and says "up" or "down" in words
 * as well as with an arrow, because direction is never conveyed by colour alone. `goodWhen` says which way
 * is good for this figure (more signups is good; more failed mail is not), and the tone follows it.
 */
export function StatCard({
  label,
  value,
  href,
  hint,
  series,
  seriesLabel,
  change,
  goodWhen = 'up',
  tone = 'signal',
}: {
  label: string
  value: number | string
  href?: string
  hint?: string
  series?: number[]
  seriesLabel?: string
  /** Percent change against the previous period, or null when there is nothing to compare. */
  change?: number | null
  goodWhen?: 'up' | 'down'
  tone?: StatusTone
}) {
  const hasChange = typeof change === 'number' && Number.isFinite(change)
  const direction = !hasChange ? 'flat' : change > 0 ? 'up' : change < 0 ? 'down' : 'flat'
  const good = direction === 'flat' ? null : direction === goodWhen
  const changeTone: StatusTone = good === null ? 'neutral' : good ? 'positive' : 'critical'
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[length:var(--text-small)] font-medium text-[var(--color-ink-soft)]">{label}</p>
        {series && series.length > 0 && (
          <span className={TONE_TEXT[tone]}>
            <Sparkline values={series} label={seriesLabel ?? `${label}, recent trend`} />
          </span>
        )}
      </div>
      <p className="mt-1 font-[family-name:var(--font-display)] text-[length:var(--text-title)] font-semibold leading-none tabular-nums text-[var(--color-ink)]">{value}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
        {hasChange && (
          <span className={cn('inline-flex items-center gap-1 font-semibold', TONE_TEXT[changeTone])}>
            {direction !== 'flat' && <Icon name={direction === 'down' ? 'arrow-down' : 'arrow-up-right'} className="size-[0.875rem]" />}
            {direction === 'flat' ? 'No change' : `${direction === 'up' ? 'Up' : 'Down'} ${Math.abs(Math.round(change))}%`}
          </span>
        )}
        {hint && <span>{hint}</span>}
      </div>
    </>
  )
  const surface = 'block rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-[var(--shadow-raised)]'
  return href ? (
    <Link
      href={href}
      className={cn(surface, 'transition-shadow hover:border-[var(--color-line-strong)] hover:shadow-[var(--shadow-floating)] focus-visible:outline-2 focus-visible:outline-[var(--color-signal)]')}
    >
      {body}
    </Link>
  ) : (
    <div className={surface}>{body}</div>
  )
}
