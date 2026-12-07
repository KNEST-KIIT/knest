import type { StatusTone } from '@/components/ui/tag'

/**
 * One meaning per tone across the whole staff console, so a colour reads the same on every screen:
 * signal = in progress or the main action, positive = done or healthy, caution = needs attention soon,
 * critical = failed, overdue or destructive, neutral = inactive or no data, archive = historical.
 * A tone is never the only signal: every use pairs it with a label or an icon.
 */
export const TONE_TEXT: Record<StatusTone, string> = {
  neutral: 'text-[var(--color-ink-soft)]',
  signal: 'text-[var(--color-signal-deep)]',
  positive: 'text-[color-mix(in_srgb,var(--color-positive)_85%,black)]',
  caution: 'text-[var(--color-caution)]',
  critical: 'text-[var(--color-critical)]',
  archive: 'text-[var(--color-archive)]',
}

export const TONE_FILL: Record<StatusTone, string> = {
  neutral: 'bg-[var(--color-ink-muted)]',
  signal: 'bg-[var(--color-signal)]',
  positive: 'bg-[var(--color-positive)]',
  caution: 'bg-[var(--color-caution)]',
  critical: 'bg-[var(--color-critical)]',
  archive: 'bg-[var(--color-archive)]',
}

export const TONE_WASH: Record<StatusTone, string> = {
  neutral: 'bg-[var(--color-paper-soft)]',
  signal: 'bg-[var(--color-signal-wash)]',
  positive: 'bg-[color-mix(in_srgb,var(--color-positive)_12%,white)]',
  caution: 'bg-[color-mix(in_srgb,var(--color-caution)_12%,white)]',
  critical: 'bg-[color-mix(in_srgb,var(--color-critical)_10%,white)]',
  archive: 'bg-[var(--color-archive-soft)]',
}
