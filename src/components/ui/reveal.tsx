'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'

/**
 * Progressive-enhancement reveal. The server HTML and first paint are fully
 * visible, so LCP and no-JS users are never blocked on hydration. After mount,
 * only blocks that start below the fold are armed (hidden), then eased in once
 * they scroll into view. Reduced-motion users never get hidden content.
 */
export function useArmedReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const reduce = useReducedMotion()
  const [armed, setArmed] = useState(false)
  const isInView = useInView(ref, { once: true, margin: '-10% 0px' })

  useEffect(() => {
    if (reduce || !ref.current) return
    const top = ref.current.getBoundingClientRect().top
    if (top > window.innerHeight * 0.9) setArmed(true)
  }, [reduce])

  return { ref, hidden: armed && !isInView }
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

  return (
    <motion.div
      ref={ref}
      initial={false}
      animate={hidden ? { opacity: 0, y: 16 } : { opacity: 1, y: 0 }}
      transition={
        hidden
          ? { duration: 0 }
          : { duration: 0.3, delay: Math.min(delay, 0.2), ease: [0.16, 1, 0.3, 1] }
      }
      className={className}
    >
      {children}
    </motion.div>
  )
}
