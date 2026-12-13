'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { HomeLink } from '@/components/layout/home-link'
import { Heading } from '@/components/ui'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

export type RailStep = { key: string; label: string }
export type SummaryItem = { label: string; value: string }

/**
 * The frame every onboarding step sits in. Two panes on a wide screen: a dark rail that shows the steps and
 * what you have told us so far, and the question beside it. On a phone the rail becomes a slim bar with a
 * progress line. Padding is on the 0.5rem spacing scale from tokens.css.
 */
function Wordmark() {
  return (
    <HomeLink href="/" className="inline-flex items-center gap-1.5 font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight">
      <span aria-hidden="true" className="size-[0.5rem] rounded-full bg-[var(--color-signal-on-ink)]" />
      KNEST
    </HomeLink>
  )
}

function Rail({ steps, index, summary }: { steps: RailStep[]; index: number; summary: SummaryItem[] }) {
  return (
    <>
      {/* Phone and tablet: one slim bar. */}
      <div className="bg-[var(--color-ink)] px-3 py-2 text-[var(--color-paper)] lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <Wordmark />
          <p className="text-[length:var(--text-small)] text-[var(--color-paper)]/80">
            <span className="font-semibold text-[var(--color-paper)]">{index + 1}</span> of {steps.length}
            <span aria-hidden="true"> / </span>
            {steps[index]?.label}
          </p>
        </div>
        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={index + 1}
          aria-valuetext={`Step ${index + 1} of ${steps.length}: ${steps[index]?.label}`}
          className="mt-1.5 h-1 w-full bg-[var(--color-paper)]/20"
        >
          <div className="h-full bg-[var(--color-signal-on-ink)] transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
        </div>
      </div>

      {/* Wide screens: the full rail. */}
      <div className="hidden h-full flex-col gap-4 overflow-y-auto bg-[var(--color-ink)] p-5 text-[var(--color-paper)] lg:flex">
        <div className="flex-1">
          <Wordmark />
          <p className="mt-4 max-w-[28ch] font-[family-name:var(--font-display)] text-xl leading-snug">
            What if you actually built it?
          </p>

          <ol aria-label="Setup steps" className="mt-5">
            {steps.map((step, i) => {
              const done = i < index
              const current = i === index
              return (
                <li key={step.key} aria-current={current ? 'step' : undefined} className="relative flex gap-2 pb-3 last:pb-0">
                  {i < steps.length - 1 && <span aria-hidden="true" className={cn('absolute left-[0.6875rem] top-3 h-full w-px', done ? 'bg-[var(--color-signal-on-ink)]' : 'bg-[var(--color-paper)]/25')} />}
                  <span
                    aria-hidden="true"
                    className={cn(
                      'relative mt-0.5 flex size-[1.375rem] shrink-0 items-center justify-center rounded-full border-2 text-[length:var(--text-micro)]',
                      done && 'border-[var(--color-signal-on-ink)] bg-[var(--color-signal-on-ink)] text-[var(--color-ink)]',
                      current && 'border-[var(--color-signal-on-ink)] bg-[var(--color-ink)]',
                      !done && !current && 'border-[var(--color-paper)]/40 bg-[var(--color-ink)]',
                    )}
                  >
                    {done ? (
                      <svg className="size-[0.75rem]" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6L5 8.5L9.5 3.5" /></svg>
                    ) : current ? (
                      <span className="size-[0.375rem] rounded-full bg-[var(--color-signal-on-ink)]" />
                    ) : null}
                  </span>
                  <span className={cn('text-[length:var(--text-small)]', current ? 'font-semibold text-[var(--color-paper)]' : done ? 'text-[var(--color-paper)]/85' : 'text-[var(--color-paper)]/75')}>
                    <span className="sr-only">{done ? 'Done: ' : current ? 'Current: ' : 'To do: '}</span>
                    {step.label}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>

        <div className="shrink-0">
          {summary.length > 0 && (
            <div className="mb-3 border-t border-[var(--color-paper)]/20 pt-3">
              <p className="text-[length:var(--text-micro)] font-semibold uppercase tracking-widest text-[var(--color-paper)]/75">So far</p>
              <dl>
              {summary.map((item) => (
                <motion.div key={item.label} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="mt-1.5">
                  <dt className="text-[length:var(--text-micro)] text-[var(--color-paper)]/75">{item.label}</dt>
                  <dd className="font-[family-name:var(--font-display)] text-base leading-snug">{item.value}</dd>
                </motion.div>
              ))}
              </dl>
            </div>
          )}
          <p className="max-w-[34ch] text-[length:var(--text-micro)] leading-relaxed text-[var(--color-paper)]/75">
            Your answers are saved as you go. You can change any of them later.
          </p>
        </div>
      </div>
    </>
  )
}

export function OnboardingFrame({
  steps,
  index,
  summary,
  heading,
  subhead,
  onBack,
  onContinue,
  continueLabel = 'Continue',
  canContinue = true,
  pending = false,
  skip,
  cancelHref,
  cancelLabel = 'Back to account',
  children,
}: {
  steps: RailStep[]
  index: number
  summary: SummaryItem[]
  heading: string
  subhead?: string
  onBack?: () => void
  onContinue: () => void
  continueLabel?: string
  canContinue?: boolean
  pending?: boolean
  skip?: () => void
  cancelHref?: string | null
  cancelLabel?: string
  children: React.ReactNode
}) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [index])

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <aside aria-label="Your progress" className="lg:sticky lg:top-0 lg:h-dvh">
        <Rail steps={steps} index={index} summary={summary} />
      </aside>

      <main id="main" className="flex min-w-0 flex-col">
        <motion.form
          key={index}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (canContinue && !pending) onContinue()
          }}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="mx-auto flex w-full max-w-xl flex-1 flex-col px-3 py-4 sm:px-4 lg:py-8"
        >
          {cancelHref && (
            <div className="mb-2">
              <Link href={cancelHref} className="inline-flex min-h-[44px] items-center text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4">
                {cancelLabel}
              </Link>
            </div>
          )}
          <Heading ref={headingRef} tabIndex={-1} as="h1" size="title" className="text-[var(--color-ink)] outline-none">
            {heading}
          </Heading>
          {subhead && <p className="mt-1.5 max-w-prose text-[length:var(--text-body)] leading-relaxed text-[var(--color-ink-soft)]">{subhead}</p>}

          <fieldset className="mt-4 min-w-0 flex-1 border-0 p-0">
            <legend className="sr-only">{heading}</legend>
            {children}
          </fieldset>

          <div className="sticky bottom-0 -mx-3 mt-4 flex items-center justify-between gap-2 border-t border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:-mx-4 sm:px-4">
            {onBack ? (
              <button type="button" onClick={onBack} disabled={pending} className="inline-flex min-h-[44px] items-center text-[length:var(--text-body)] font-medium text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] disabled:opacity-50">
                <span aria-hidden="true">←&nbsp;</span>Back
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-3">
              {skip && (
                <button type="button" onClick={skip} disabled={pending} className="inline-flex min-h-[44px] items-center text-[length:var(--text-small)] font-medium text-[var(--color-ink-soft)] underline-offset-4 hover:text-[var(--color-ink)] hover:underline disabled:opacity-50">
                  Skip for now
                </button>
              )}
              <Button type="submit" loading={pending} disabled={!canContinue} size="lg">
                {pending ? 'Saving…' : continueLabel}
              </Button>
            </div>
          </div>
        </motion.form>
      </main>
    </div>
  )
}

/** The frame for the last screen, which has no continue bar of its own. */
export function FinalFrame({ steps, index, summary, children }: { steps: RailStep[]; index: number; summary: SummaryItem[]; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <aside aria-label="Your progress" className="lg:sticky lg:top-0 lg:h-dvh">
        <Rail steps={steps} index={index} summary={summary} />
      </aside>
      <main id="main" className="min-w-0">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }} className="mx-auto w-full max-w-xl px-3 py-4 sm:px-4 lg:py-8">
          {children}
        </motion.div>
      </main>
    </div>
  )
}
