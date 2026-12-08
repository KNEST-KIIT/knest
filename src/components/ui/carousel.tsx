'use client'

import { Children, useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { Icon } from '@/components/ui/icon'

/**
 * A row of cards you can slide through.
 *
 * It never moves on its own: autoplay takes control from a reader and is a barrier for many people.
 * The scroll area is focusable so a keyboard user can scroll it with the arrow keys, the previous and
 * next buttons are real buttons at the 44px touch size, each slide is labelled "3 of 6", and under
 * reduced motion the buttons jump instead of gliding. Native scroll-snap does the movement, so touch
 * swiping works without any script.
 */
export function Carousel({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  const track = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })
  const slides = Children.toArray(children)

  const measure = useCallback(() => {
    const el = track.current
    if (!el) return
    const slack = 2
    setEdges({ start: el.scrollLeft <= slack, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - slack })
  }, [])

  useEffect(() => {
    measure()
    const el = track.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure, slides.length])

  function slide(direction: 1 | -1) {
    const el = track.current
    if (!el) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: reduced ? 'auto' : 'smooth' })
  }

  if (slides.length === 0) return null

  // aria-disabled, not disabled: a disabled button drops keyboard focus to the page top when it reaches an end.

  const button = 'inline-flex size-[var(--control-height-lg)] items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink-soft)] aria-disabled:cursor-not-allowed aria-disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)]'

  return (
    <section aria-roledescription="carousel" aria-label={label} className={cn('relative', className)}>
      <div
        ref={track}
        onScroll={measure}
        tabIndex={0}
        role="group"
        aria-label={`${label}, scrollable`}
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-smooth pb-1 motion-reduce:scroll-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)]"
      >
        {slides.map((slideNode, i) => (
          <div
            key={i}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${slides.length}`}
            className="flex min-w-0 shrink-0 basis-[88%] snap-start sm:basis-[46%] lg:basis-[31%]"
          >
            {slideNode}
          </div>
        ))}
      </div>

      {slides.length > 1 && (
        <div className="mt-2 flex items-center justify-end gap-1">
          <button type="button" onClick={() => !edges.start && slide(-1)} aria-disabled={edges.start || undefined} aria-label={`Previous in ${label}`} className={button}>
            <Icon name="arrow-left" className="inline size-[1rem] align-[-0.2em]" />
          </button>
          <button type="button" onClick={() => !edges.end && slide(1)} aria-disabled={edges.end || undefined} aria-label={`Next in ${label}`} className={button}>
            <Icon name="arrow-right" className="inline size-[1rem] align-[-0.2em]" />
          </button>
        </div>
      )}
    </section>
  )
}
