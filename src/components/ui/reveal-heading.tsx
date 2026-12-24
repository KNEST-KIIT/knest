'use client'

import { cn } from '@/lib/cn'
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
            <span
              style={{ transitionDelay: `${hidden ? 0 : Math.round(Math.min(delay + i * 0.06, 0.2) * 1000)}ms` }}
              className={cn(
                'block transition-transform ease-out motion-reduce:transition-none',
                hidden ? 'translate-y-full duration-0' : 'translate-y-0 duration-300',
              )}
            >
              {line}
            </span>
          </span>
        ))}
      </span>
    </Heading>
  )
}
