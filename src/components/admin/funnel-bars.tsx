import type { StatusTone } from '@/components/ui/tag'
import { TONE_FILL } from './tones'

export type FunnelStep = { label: string; value: number; tone?: StatusTone }

/**
 * Horizontal bars for a pipeline. Each bar carries its count and its share of the first step in text, so
 * the figures are readable without the colour or the length.
 */
export function FunnelBars({ steps }: { steps: FunnelStep[] }) {
  const top = Math.max(1, ...steps.map((s) => s.value))
  const first = steps[0]
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((step) => {
        const share = first && first.value > 0 ? Math.round((step.value / first.value) * 100) : 0
        return (
          <li key={step.label}>
            <div className="flex items-baseline justify-between gap-3 text-[length:var(--text-small)]">
              <span className="font-medium text-[var(--color-ink)]">{step.label}</span>
              <span className="tabular-nums text-[var(--color-ink-soft)]">
                <strong className="text-[var(--color-ink)]">{step.value}</strong>
                {first && step !== first && first.value > 0 ? ` · ${share}% of ${first.label.toLowerCase()}` : ''}
              </span>
            </div>
            <div className="mt-1 h-[0.5rem] overflow-hidden rounded-full bg-[var(--color-paper-soft)]" aria-hidden="true">
              <div className={`h-full rounded-full ${TONE_FILL[step.tone ?? 'signal']}`} style={{ width: `${Math.max(step.value > 0 ? 2 : 0, (step.value / top) * 100)}%` }} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}
