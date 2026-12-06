import Link from 'next/link'
import { Heading, Section } from '@/components/ui'
import type { Homepage } from '@/payload/payload-types'
import { Icon } from '@/components/ui/icon'

/**
 * Converts legacy ALL-CAPS CMS strings to mixed editorial sentence case while preserving
 * acronyms (KNEST, KIIT) and leaving already mixed-case CMS edits untouched.
 */
function toEditorialCase(text: string | null | undefined): string {
  const value = text?.trim() ?? ''
  if (!value || value !== value.toUpperCase()) return value
  const lower = value.toLowerCase()
  const sentence = lower.charAt(0).toUpperCase() + lower.slice(1)
  return sentence.replace(/\b(knest|kiit)\b/gi, (m) => m.toUpperCase())
}

/**
 * Unified "From Question to First Step" editorial band combining the three narrative beats
 * (`problem`, `person`, `knest`) from the Homepage CMS global into a single asymmetric split
 * instead of three stacked text walls.
 */
export function Narrative({
  homepage,
  showProblem = true,
  showPerson = true,
  showKnest = true,
}: {
  homepage: Homepage
  showProblem?: boolean
  showPerson?: boolean
  showKnest?: boolean
}) {
  if (!showProblem && !showPerson && !showKnest) return null

  const problemParagraphs = (homepage.problemBody ?? '').split(/\n{2,}/).filter(Boolean)
  const rawPersonLines = (homepage.personLines ?? []).map((l) => l.line).filter(Boolean)
  // Separate opening observations ("Maybe you've...") from the closing turn ("You don't need to." / "Start with...")
  const splitIdx = rawPersonLines.findIndex((line) => !/^maybe\b/i.test(line.trim()))
  const promptLines = splitIdx === -1 ? rawPersonLines : rawPersonLines.slice(0, splitIdx)
  const closingLines = splitIdx === -1 ? [] : rawPersonLines.slice(splitIdx)

  const hasLeftColumn = showProblem || showKnest
  const hasRightColumn = showPerson && (rawPersonLines.length > 0 || Boolean(homepage.personHeading))

  return (
    <Section className="bg-[var(--color-paper-soft)] border-b border-[var(--color-line)] py-10 md:py-14">
      <div className={hasLeftColumn && hasRightColumn ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch' : 'max-w-3xl'}>
        {hasLeftColumn && (
          <div className={hasRightColumn ? 'lg:col-span-6 flex flex-col justify-between gap-8' : 'flex flex-col gap-8'}>
            {showProblem && (
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[var(--color-signal)]">
                  01 / Why ideas stall
                </p>
                <Heading as="h2" size="title" className="mt-2.5 text-3xl lg:text-4xl font-semibold text-[var(--color-ink)] leading-[1.12]">
                  {toEditorialCase(homepage.problemHeading)}
                </Heading>
                {problemParagraphs.length > 0 && (
                  <div className="mt-5 space-y-3.5 border-l-2 border-[var(--color-signal)]/40 pl-5 text-base sm:text-lg leading-relaxed text-[var(--color-ink-soft)]">
                    {problemParagraphs.map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {showKnest && (homepage.knestHeading || homepage.knestBody) && (
              <div className="rounded-[var(--radius-md)] border border-[var(--color-line)] border-t-2 border-t-[var(--color-signal)] bg-white p-6 sm:p-7 shadow-[var(--shadow-raised)]">
                <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[var(--color-signal)]">
                  03 / What KNEST is
                </p>
                <Heading as="h3" size="heading" className="mt-2 text-xl sm:text-2xl font-semibold text-[var(--color-ink)] leading-snug">
                  {toEditorialCase(homepage.knestHeading)}
                </Heading>
                {homepage.knestBody && (
                  <p className="mt-3 text-sm sm:text-base leading-relaxed text-[var(--color-ink-soft)]">
                    {homepage.knestBody}
                  </p>
                )}
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--color-line)] pt-4">
                  <a
                    href="#where-are-you"
                    className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[var(--color-signal)] hover:text-[var(--color-signal-deep)] hover:underline underline-offset-4"
                  >
                    <span>Find your starting point</span>
                    <Icon name="arrow-down" className="inline size-4 align-[-0.2em]" />
                  </a>
                  <Link
                    href="/programs"
                    className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:underline underline-offset-4"
                  >
                    <span>Browse programs</span>
                    <Icon name="arrow-right" className="inline size-4 align-[-0.2em]" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {hasRightColumn && (
          <div className={hasLeftColumn ? 'lg:col-span-6 flex' : 'flex'}>
            <div className="flex w-full flex-col justify-between rounded-[var(--radius-md)] border border-[var(--color-line)] bg-white p-6 sm:p-8 shadow-[var(--shadow-raised)]">
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[var(--color-archive)]">
                  02 / Where it starts
                </p>
                <Heading as="h2" size="title" className="mt-2.5 text-2xl sm:text-3xl font-semibold text-[var(--color-ink)] leading-[1.15]">
                  {toEditorialCase(homepage.personHeading)}
                </Heading>

                {promptLines.length > 0 && (
                  <ol className="mt-6 divide-y divide-[var(--color-line)] border-y border-[var(--color-line)]">
                    {promptLines.map((line, i) => (
                      <li key={line} className="flex items-baseline gap-4 py-3.5">
                        <span className="font-mono text-xs font-bold text-[var(--color-signal)] shrink-0">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className="text-base text-[var(--color-ink-soft)] leading-snug">
                          {line}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {closingLines.length > 0 && (
                <div className="mt-6 rounded-[var(--radius-sm)] bg-[var(--color-ink)] p-5 text-[var(--color-paper)]">
                  <div className="space-y-1">
                    {closingLines.map((line, i) => {
                      const isFinal = i === closingLines.length - 1
                      return (
                        <p
                          key={line}
                          className={
                            isFinal
                              ? 'font-[family-name:var(--font-accent)] text-xl italic text-[var(--color-signal-on-ink)]'
                              : 'text-sm font-medium text-[var(--color-paper)]/80'
                          }
                        >
                          {line}
                        </p>
                      )
                    })}
                  </div>
                  <a
                    href="#where-are-you"
                    className="mt-4 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white hover:text-[var(--color-signal-on-ink)] transition-colors"
                  >
                    <span>Pick your stage below</span>
                    <Icon name="arrow-down" className="inline size-4 align-[-0.2em]" />
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Section>
  )
}

export function ProblemSection({ homepage }: { homepage: Homepage }) {
  return <Narrative homepage={homepage} showProblem showPerson={false} showKnest={false} />
}

export function PersonSection({ homepage }: { homepage: Homepage }) {
  return <Narrative homepage={homepage} showProblem={false} showPerson showKnest={false} />
}

export function KnestSection({ homepage }: { homepage: Homepage }) {
  return <Narrative homepage={homepage} showProblem={false} showPerson={false} showKnest />
}
