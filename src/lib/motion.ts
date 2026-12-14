import type { Variants } from 'framer-motion'

/**
 * KNEST: Artistic Motion Library
 * 
 * Elegant, cinematic tweens for a high-end editorial feel.
 */

const cinematicEase = [0.16, 1, 0.3, 1] as const
const duration = 0.8

export const fadeUp: Variants = {
  initial: { opacity: 0, y: 30 },
  animate: { 
    opacity: 1, 
    y: 0,
    transition: { duration, ease: cinematicEase }
  },
  exit: { 
    opacity: 0, 
    y: -20,
    transition: { duration: 0.4, ease: cinematicEase }
  }
}

export const staggerContainer: Variants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: {
      staggerChildren: 0.15,
      delayChildren: 0.1
    }
  }
}

// Staggered word-by-word text reveal
export const textRevealContainer: Variants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { staggerChildren: 0.05, delayChildren: 0.1 }
  }
}

export const textRevealWord: Variants = {
  initial: { opacity: 0, y: 20, filter: 'blur(0.25rem)' },
  animate: { 
    opacity: 1, 
    y: 0, 
    filter: 'blur(0)',
    transition: { duration: 0.8, ease: cinematicEase }
  }
}

// Cinematic Image Mask Reveal
export const imageReveal: Variants = {
  initial: { clipPath: 'inset(100% 0 0 0)', filter: 'blur(0.625rem)' },
  animate: { 
    clipPath: 'inset(0% 0 0 0)',
    filter: 'blur(0)',
    transition: { duration: 1.2, ease: [0.22, 1, 0.36, 1] as const }
  }
}

export const imageRevealLeft: Variants = {
  initial: { clipPath: 'inset(0 100% 0 0)', scale: 1.05 },
  animate: { 
    clipPath: 'inset(0 0 0 0)',
    scale: 1,
    transition: { duration: 1.2, ease: [0.22, 1, 0.36, 1] as const }
  }
}

// Interactive states
export const magneticButton = {
  rest: { scale: 1, y: 0 },
  hover: { scale: 1.05, y: -2, transition: { duration: 0.4, ease: cinematicEase } },
  tap: { scale: 0.95, y: 1, transition: { duration: 0.1 } }
}

export const subtleHoverCard = {
  rest: { scale: 1, y: 0, filter: 'brightness(1)' },
  hover: { scale: 1.02, y: -5, filter: 'brightness(1.1)', transition: { duration: 0.5, ease: cinematicEase } }
}

/**
 * App-scale motion for the signed-in product: 150 to 240ms, ease-out, small travel. The cinematic
 * tweens above belong to the public site; nothing inside a working screen should take half a second.
 */
export const appEase = [0.16, 1, 0.3, 1] as const
export const appDuration = { quick: 0.15, base: 0.24 } as const

/** A menu or popover opening from its trigger. */
export const popover: Variants = {
  initial: { opacity: 0, y: -4, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: appDuration.quick, ease: appEase } },
  exit: { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.1, ease: appEase } },
}

/** The navigation drawer sliding in from the left, and the scrim behind it. */
export const drawerPanel: Variants = {
  initial: { x: '-100%' },
  animate: { x: 0, transition: { duration: appDuration.base, ease: appEase } },
  exit: { x: '-100%', transition: { duration: 0.18, ease: appEase } },
}
export const scrim: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: appDuration.base } },
  exit: { opacity: 0, transition: { duration: 0.18 } },
}

/** Shared spring for the sliding "you are here" marker in navigation. */
export const navMarker = { type: 'spring', stiffness: 500, damping: 40, mass: 0.8 } as const
