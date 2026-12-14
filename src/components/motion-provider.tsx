'use client'

import { LazyMotion, MotionConfig } from 'framer-motion'

// The features arrive in a separate chunk after hydration; `strict` makes a stray full `motion.*` import throw in
// development instead of quietly putting the whole runtime back into every route's first load.
const loadFeatures = () => import('@/lib/motion-features').then((module) => module.default)

/** Honours the visitor's reduced-motion setting for every framer-motion animation (transforms and layout stop; fades remain). */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  )
}
