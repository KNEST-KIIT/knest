'use client'

import { useId, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { Heading, LiveRegion } from '@/components/ui'
import { STAGE_OPTIONS } from '@/payload/fields/taxonomy'
import type { Program } from '@/payload/payload-types'
import { Icon } from '@/components/ui/icon'

/**
 * What each stage *is*. Deliberately says nothing about what KNEST provides at a
 * stage: the previous copy promised free credits, co-founder
 * matching, monthly hackathons, customer introductions and investor
 * introductions, none of which has been approved (KN-18). What KNEST
 * actually offers at a stage is whatever programs the CMS holds for it.
 */
const STAGE_CONTENT = {
  exploring: {
    image: '/images/stage_01_exploring.jpg',
    description: "You don't need an idea yet. This stage is about finding problems worth solving and people who care about them.",
  },
  idea: {
    image: '/images/stage_02_idea.jpg',
    description: "You have an idea. Now the question is whether it's actually worth building.",
  },
  validation: {
    image: '/images/stage_idea.jpg',
    description: 'You have a hypothesis. This stage is about testing it against real people before you build more.',
  },
  mvp: {
    image: '/images/stage_mvp.jpg',
    description: 'The idea is no longer hypothetical. You are building a first version, and it needs users, feedback and momentum.',
  },
  early_revenue: {
    image: '/images/hero_bg.jpg',
    description: 'The product is live and you are looking for your first paying customers.',
  },
  scaling: {
    image: '/images/stage_scaling.jpg',
    description: "You've crossed the first line. Now the question is how far it can go.",
  },
}

const NO_PROGRAMS_COPY = 'Programs for this stage are being built.'
const PROGRAMS_UNAVAILABLE_COPY = 'Programs could not be loaded right now. Please try again shortly.'

const VISIBLE_STAGES = STAGE_OPTIONS.slice(0, 6)

export function TheJourney({
  allPrograms,
  programsUnavailable = false,
}: {
  allPrograms: Program[]
  programsUnavailable?: boolean
}) {
  const [activeIdx, setActiveIdx] = useState(0)
  const baseId = useId()
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const stagePrograms = VISIBLE_STAGES.map((stage) => ({
    stage,
    programs: allPrograms.filter((program) => program.stage?.includes(stage.value)),
    content: STAGE_CONTENT[stage.value as keyof typeof STAGE_CONTENT] || STAGE_CONTENT['exploring'],
  }))

  const current = stagePrograms[activeIdx] ?? stagePrograms[0]!

  function selectStage(index: number, moveFocus = false) {
    setActiveIdx(index)
    if (moveFocus) tabRefs.current[index]?.focus()
  }

  function onTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let target: number | null = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') target = (index + 1) % stagePrograms.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') target = (index - 1 + stagePrograms.length) % stagePrograms.length
    else if (event.key === 'Home') target = 0
    else if (event.key === 'End') target = stagePrograms.length - 1
    if (target === null) return
    event.preventDefault()
    selectStage(target, true)
  }

  return (
    <section className="relative py-8 md:py-10 bg-[var(--color-ink)] text-[var(--color-paper)] overflow-hidden border-t border-[var(--color-line)]">
      <div className="mx-auto max-w-160 px-4 sm:px-6 md:px-10">
        {/* Header Block */}
        <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-white/15 pb-5 gap-6">
          <div>
            <p className="text-[length:var(--text-micro)] uppercase tracking-[0.25em] font-bold text-[var(--color-signal-on-ink)]">
              Six stages
            </p>
            <Heading as="h2" size="display" className="mt-2 tracking-tight text-[var(--color-paper)] text-3xl lg:text-4xl font-bold">
              The Trajectory
            </Heading>
            <p className="mt-3 text-base md:text-lg font-light text-[var(--color-paper)]/80 max-w-2xl">
              Nobody goes from idea to company in one leap. Here is the path, and the programs KNEST runs for each stage.
            </p>
          </div>

          {/* Step Indicator / Prev-Next Controls */}
          <div className="flex items-center gap-3">
            <span className="font-mono text-[length:var(--text-micro)] text-[var(--color-paper)]/75">
              Stage <span className="text-[var(--color-paper)] font-bold">{String(activeIdx + 1).padStart(2, '0')}</span> / 06
            </span>
            <div className="flex gap-1.5 ml-2">
              <button
                type="button"
                onClick={() => selectStage(activeIdx > 0 ? activeIdx - 1 : stagePrograms.length - 1)}
                aria-label="Previous stage"
                className="flex size-[2.75rem] items-center justify-center border border-white/25 bg-white/5 text-[var(--color-paper)] transition-colors hover:border-[var(--color-signal-on-ink)] hover:bg-white/10"
              >
                <Icon name="arrow-left" className="inline size-[1rem] align-[-0.2em]" />
              </button>
              <button
                type="button"
                onClick={() => selectStage(activeIdx < stagePrograms.length - 1 ? activeIdx + 1 : 0)}
                aria-label="Next stage"
                className="flex size-[2.75rem] items-center justify-center border border-white/25 bg-white/5 text-[var(--color-paper)] transition-colors hover:border-[var(--color-signal-on-ink)] hover:bg-white/10"
              >
                <Icon name="arrow-right" className="inline size-[1rem] align-[-0.2em]" />
              </button>
            </div>
          </div>
        </div>

        <LiveRegion message={`Stage ${activeIdx + 1} of ${stagePrograms.length}: ${current.stage.label}`} />

        {/* 6-Stage Timeline Stepper Rail */}
        <div role="tablist" aria-label="Journey stages" className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-b border-white/15">
          {stagePrograms.map(({ stage }, i) => {
            const isActive = activeIdx === i
            return (
              <button
                key={stage.value}
                ref={(el) => { tabRefs.current[i] = el }}
                id={`${baseId}-tab-${i}`}
                role="tab"
                type="button"
                aria-selected={isActive}
                aria-controls={`${baseId}-panel`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => selectStage(i)}
                onKeyDown={(e) => onTabKeyDown(e, i)}
                className={`group relative min-h-[var(--control-height-lg)] text-left py-3 px-3 md:px-4 border-r border-white/10 last:border-r-0 transition-colors duration-200 ${
                  isActive
                    ? 'bg-white/[0.1] text-[var(--color-paper)]'
                    : 'text-[var(--color-paper)]/75 hover:text-[var(--color-paper)] hover:bg-white/[0.04]'
                }`}
              >
                {/* Active Top Signal Bar */}
                {isActive && (
                  <motion.div
                    layoutId="activeStageTab"
                    className="absolute top-0 left-0 right-0 h-1 bg-[var(--color-signal-on-ink)]"
                    transition={{ type: 'spring', stiffness: 400, damping: 35 }}
                  />
                )}
                <div className="font-mono text-[length:var(--text-micro)] font-bold text-[var(--color-signal-on-ink)]">
                  0{i + 1}
                </div>
                <div className="mt-1 text-[length:var(--text-small)] font-semibold tracking-tight truncate">
                  {stage.label}
                </div>
              </button>
            )
          })}
        </div>

        {/* Active Stage Content Viewport */}
        <AnimatePresence mode="wait">
          <motion.div
            key={current.stage.value}
            id={`${baseId}-panel`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-${activeIdx}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch"
          >
            {/* Left Content Column */}
            <div className="lg:col-span-7 flex flex-col justify-between border border-white/15 bg-white/[0.03] p-4 sm:p-6 md:p-8 relative">
              <div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[length:var(--text-micro)] font-bold uppercase tracking-widest text-[var(--color-signal-on-ink)]">
                    Phase 0{activeIdx + 1}
                  </span>
                  <span className="text-white/30">•</span>
                  <span className="text-[length:var(--text-micro)] font-mono uppercase tracking-wider text-[var(--color-paper)]/75">
                    {current.stage.value.replace('_', ' ')}
                  </span>
                </div>

                <h3 className="mt-3 font-[family-name:var(--font-display)] text-2xl md:text-4xl font-bold text-[var(--color-paper)] tracking-tight">
                  {current.stage.label}
                </h3>

                <p className="mt-4 text-[length:var(--text-small)] md:text-base text-[var(--color-paper)]/85 font-light leading-relaxed">
                  {current.content.description}
                </p>

                {/* Programs for this stage */}
                <div className="mt-6 border-t border-white/15 pt-5">
                  <p className="text-[length:var(--text-micro)] uppercase tracking-[0.2em] font-bold text-[var(--color-signal-on-ink)] mb-4">
                    Programs for this stage
                  </p>

                  {current.programs.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {current.programs.map((program) => (
                        <Link
                          key={program.id}
                          href={`/programs/${program.slug}`}
                          className="group/prog min-h-[44px] border border-white/20 bg-white/[0.04] p-3.5 transition-colors duration-200 hover:border-[var(--color-signal-on-ink)] hover:bg-white/[0.08] flex items-center justify-between"
                        >
                          <span className="text-[length:var(--text-small)] font-medium text-[var(--color-paper)] line-clamp-1">
                            {program.title}
                          </span>
                          <span className="text-[length:var(--text-micro)] font-bold text-[var(--color-signal-on-ink)] ml-2">
                            <Icon name="arrow-right" className="inline size-[1rem] align-[-0.2em]" />
                          </span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="border-l-2 border-[var(--color-signal-on-ink)] bg-white/[0.03] p-4">
                      <p className="text-[length:var(--text-small)] text-[var(--color-paper)]/85 font-light leading-relaxed">
                        {programsUnavailable ? PROGRAMS_UNAVAILABLE_COPY : NO_PROGRAMS_COPY}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Stage Progress Quick Jumper */}
              {(() => {
                const nextStage = stagePrograms[activeIdx + 1]?.stage?.label
                return (
                  <div className="mt-6 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[length:var(--text-micro)] font-mono text-[var(--color-paper)]/75">
                    <span>Navigate through all 6 phases</span>
                    <button
                      type="button"
                      onClick={() => selectStage(activeIdx < stagePrograms.length - 1 ? activeIdx + 1 : 0)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 font-bold text-[var(--color-signal-on-ink)] hover:underline uppercase tracking-wider"
                    >
                      {nextStage ? (
                        <>
                          Next: {nextStage} <Icon name="arrow-right" className="inline size-[1rem] align-[-0.2em]" />
                        </>
                      ) : (
                        <>
                          Back to start (exploring) <Icon name="refresh" className="inline size-[1rem] align-[-0.2em]" />
                        </>
                      )}
                    </button>
                  </div>
                )
              })()}
            </div>

            {/* Right Architectural Image Column */}
            <div className="lg:col-span-5 h-32.5 sm:h-40 lg:h-auto min-h-37.5 border border-white/15 relative overflow-hidden">
              <div className="absolute inset-0 bg-[var(--color-signal)]/15 mix-blend-multiply z-10" />
              <Image
                src={current.content.image}
                alt={current.stage.label}
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                className="object-cover"
              />
              <div className="absolute bottom-4 left-4 z-20 bg-[var(--color-ink)]/90 px-3 py-1 text-[length:var(--text-micro)] font-mono uppercase tracking-widest text-[var(--color-paper)]/85 border border-white/15">
                Stage 0{activeIdx + 1} {'//'} {current.stage.label}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  )
}
