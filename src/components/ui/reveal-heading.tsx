'use client'

import { motion } from 'framer-motion'
import { Heading } from './heading'
import { useArmedReveal } from './reveal'

export function RevealHeading({
  children,
  className,
  size = 'display',
  as = 'h1',
  delay = 0,
}: {
  children: string
  className?: string
  size?: 'display' | 'title' | 'heading' | 'hero'
  as?: 'h1' | 'h2' | 'h3' | 'h4'
  delay?: number
}) {
  const { ref, hidden } = useArmedReveal<HTMLSpanElement>()
  const lines = children.split('\n')

  return (
    <Heading as={as} size={size} className={className}>
      <span ref={ref} className="block">
        {lines.map((line, i) => (
          <span key={i} className="block overflow-hidden">
            <motion.span
              className="block"
              initial={false}
              animate={{ y: hidden ? '100%' : '0%' }}
              transition={
                hidden
                  ? { duration: 0 }
                  : { duration: 0.3, delay: Math.min(delay + i * 0.06, 0.2), ease: [0.16, 1, 0.3, 1] }
              }
            >
              {line}
            </motion.span>
          </span>
        ))}
      </span>
    </Heading>
  )
}
