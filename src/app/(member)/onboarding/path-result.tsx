'use client'

import Link from 'next/link'
import { Heading } from '@/components/ui'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import type { Recommendation } from '@/server/onboarding/recommend'
import type { StartHereItem } from '@/server/onboarding/start-here'
import { FOUNDER_TRACK, PATH_NAMES } from './copy'

const KIND_LABELS: Record<StartHereItem['kind'], string> = { program: 'Program', event: 'Event', resource: 'Library' }

function Track({ path }: { path: Recommendation['path'] }) {
  const onTrack = FOUNDER_TRACK.includes(path)
  if (!onTrack) {
    return (
      <p className="inline-flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--color-paper-soft)] px-2 py-1 font-mono text-[length:var(--text-micro)] uppercase tracking-widest text-[var(--color-signal)]">
        <span aria-hidden="true" className="size-1 rounded-full bg-[var(--color-signal)]" />
        {PATH_NAMES[path]}
      </p>
    )
  }
  const at = FOUNDER_TRACK.indexOf(path)
  return (
    <ol aria-label={`The founder track. You are at ${PATH_NAMES[path]}.`} className="flex items-center">
      {FOUNDER_TRACK.map((step, i) => (
        <li key={step} aria-current={i === at ? 'step' : undefined} className="flex flex-1 items-center last:flex-none">
          <span className="flex flex-col items-start gap-1">
            <span aria-hidden="true" className={cn('size-3 rounded-full border-2', i <= at ? 'border-[var(--color-signal)] bg-[var(--color-signal)]' : 'border-[var(--color-line-strong)] bg-[var(--color-paper-raised)]')} />
            <span className={cn('font-mono text-[length:var(--text-micro)] uppercase tracking-widest', i === at ? 'font-semibold text-[var(--color-signal)]' : 'text-[var(--color-ink-muted)]')}>
              {PATH_NAMES[step]}
              {i === at && <span className="sr-only"> (you are here)</span>}
            </span>
          </span>
          {i < FOUNDER_TRACK.length - 1 && <span aria-hidden="true" className={cn('mx-1 mb-3 h-0.5 flex-1', i < at ? 'bg-[var(--color-signal)]' : 'bg-[var(--color-line)]')} />}
        </li>
      ))}
    </ol>
  )
}

export function PathResult({
  result,
  items,
  ctaLabel,
  pending,
  error,
  onFinish,
  onRestart,
}: {
  result: Recommendation
  items: StartHereItem[]
  ctaLabel: string
  pending: boolean
  error: string | null
  onFinish: () => void
  onRestart: () => void
}) {
  return (
    <>
      <p className="font-mono text-[length:var(--text-micro)] uppercase tracking-widest text-[var(--color-signal)]">Your path</p>
      <Heading as="h1" size="title" className="mt-1 text-[var(--color-ink)]">
        Your KNEST Path is Ready
      </Heading>

      <section aria-labelledby="path-headline" className="mt-4 border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-3 sm:p-4">
        <Track path={result.path} />
        <h2 id="path-headline" className="mt-3 font-[family-name:var(--font-display)] text-2xl font-medium leading-snug text-[var(--color-ink)]">
          {result.headline || result.body}
        </h2>
        <p className="mt-2 text-[length:var(--text-body)] leading-relaxed text-[var(--color-ink-soft)]">
          <span className="font-semibold text-[var(--color-ink)]">Why this path. </span>
          {result.reason}
        </p>
      </section>

      <section aria-labelledby="start-here" className="mt-4">
        <h2 id="start-here" className="font-mono text-[length:var(--text-micro)] uppercase tracking-widest text-[var(--color-ink-muted)]">
          Start here
        </h2>
        {items.length > 0 ? (
          <ul className="mt-1.5 flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="group flex items-start gap-2 border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 py-1.5 hover:border-[var(--color-ink-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)]">
                  <span className="mt-0.5 w-10 shrink-0 font-mono text-[length:var(--text-micro)] uppercase tracking-widest text-[var(--color-signal)]">{KIND_LABELS[item.kind]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-[var(--color-ink)] group-hover:underline">{item.title}</span>
                    {item.blurb && <span className="block text-[length:var(--text-small)] leading-snug text-[var(--color-ink-soft)]">{item.blurb}</span>}
                    <span className="mt-0.5 block text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{item.meta}</span>
                  </span>
                  <span aria-hidden="true" className="mt-0.5 text-[var(--color-ink-muted)] group-hover:text-[var(--color-signal)]">→</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-[length:var(--text-body)] text-[var(--color-ink-soft)]">
            Programs, events and library items will appear here as KNEST publishes them. Your dashboard will show them as soon as they do.
          </p>
        )}
      </section>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button onClick={onFinish} disabled={pending} size="lg">
          {pending ? 'Finishing setup...' : ctaLabel}
        </Button>
        <button type="button" onClick={onRestart} disabled={pending} className="inline-flex min-h-[44px] items-center text-[length:var(--text-small)] font-medium text-[var(--color-ink-soft)] underline-offset-4 hover:text-[var(--color-ink)] hover:underline">
          Not quite right? Change your answers.
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[length:var(--text-small)] font-medium text-[var(--color-critical)]">
          {error}
        </p>
      )}
    </>
  )
}
