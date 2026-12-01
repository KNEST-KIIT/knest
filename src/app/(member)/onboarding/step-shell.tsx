'use client'

import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Heading } from '@/components/ui'
import { Button } from '@/components/ui/button'

/**
 * The shared frame every step renders inside: animated progress bar, heading, body,
 * and back/continue actions.
 */
export function StepShell({
  index,
  total,
  heading,
  subhead,
  onBack,
  onContinue,
  continueLabel = 'Continue',
  canContinue = true,
  pending = false,
  skip,
  children,
}: {
  index: number
  total: number
  heading: string
  subhead?: string
  onBack?: () => void
  onContinue: () => void
  continueLabel?: string
  canContinue?: boolean
  pending?: boolean
  skip?: () => void
  children: React.ReactNode
}) {
  // Used only for `transition`, which is not rendered into the HTML. Initial styles must not
  // depend on it: the server cannot know the preference, and a mismatch breaks hydration.
  const reducedMotion = useReducedMotion()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [index])
  return (
    <div className="relative">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-10"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-signal-wash)] px-3 py-0.5 text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-signal)]">
              <span className="size-1.5 rounded-full bg-[var(--color-signal)]" />
              Step {index} of {total}
            </span>
          </div>
          <span className="text-[length:var(--text-micro)] font-medium text-[var(--color-ink-muted)]">
            {Math.round((index / total) * 100)}% Complete
          </span>
        </div>
        <p className="mb-3 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Your answers are saved when you continue. You can return to this step.</p>
        <div role="progressbar" aria-label="Account setup" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index} className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-paper-soft)] shadow-inner">
          <motion.div
            initial={{ width: `${((index - 1) / total) * 100}%` }}
            animate={{ width: `${(index / total) * 100}%` }}
            transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 100, damping: 20 }}
            className="h-full rounded-full bg-[var(--color-signal)]"
          />
        </div>
      </motion.div>

        <motion.div
          key={index}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.2, ease: 'easeOut' }}
        >
          <Heading ref={headingRef} tabIndex={-1} as="h1" size="title" className="tracking-tight text-[var(--color-ink)] outline-none">
            {heading}
          </Heading>
          {subhead && <p className="mt-3 text-[length:var(--text-body)] text-[var(--color-ink-soft)] max-w-xl leading-relaxed">{subhead}</p>}

          <fieldset disabled={pending} className="mt-10 min-w-0" aria-label={heading}>{children}</fieldset>

          <div className="mt-14 flex items-center justify-between gap-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:static md:pb-0 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:border-t max-md:border-[var(--color-line)] max-md:bg-[var(--color-paper)] max-md:px-6 max-md:py-4 z-20">
            {onBack ? (
              <button type="button" onClick={onBack} disabled={pending} className="text-[length:var(--text-body)] font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors">
                ← Back
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-6">
              {skip && (
                <button type="button" onClick={skip} disabled={pending} className="text-[length:var(--text-small)] font-medium underline-offset-4 hover:underline text-[var(--color-ink-muted)]">
                  Skip for now
                </button>
              )}
              <Button onClick={onContinue} disabled={!canContinue || pending} size="lg" className="rounded-full px-8 shadow-sm">
                {pending ? 'Saving…' : continueLabel}
              </Button>
            </div>
          </div>
        </motion.div>
      <div className="h-24 md:hidden" aria-hidden />
    </div>
  )
}
