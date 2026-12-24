'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'

/**
 * Progressive-enhancement reveal using IntersectionObserver + CSS transitions (0 KB motion bundle).
 * Server HTML and first paint stay visible, so LCP and no-JS visitors are never blocked on hydration.
 * After mount, only below-the-fold blocks arm and ease in once intersecting; reduced-motion users stay visible.
 */
export function useArmedReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (el.getBoundingClientRect().top <= window.innerHeight * 0.9) return

    const raf = window.requestAnimationFrame(() => setHidden(true))
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHidden(false)
          observer.disconnect()
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    )
    observer.observe(el)
    return () => {
      window.cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [])

  return { ref, hidden }
}

export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
}) {
  const { ref, hidden } = useArmedReveal<HTMLDivElement>()
  const clampedDelayMs = hidden ? 0 : Math.round(Math.min(delay, 0.2) * 1000)

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${clampedDelayMs}ms` }}
      className={cn(
        'transition-[opacity,transform] ease-out motion-reduce:transition-none',
        hidden ? 'opacity-0 translate-y-4 duration-0' : 'opacity-100 translate-y-0 duration-300',
        className,
      )}
    >
      {children}
    </div>
  )
}
