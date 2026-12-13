import { domMax } from 'framer-motion'

/**
 * The animation features, loaded on demand by MotionProvider. domMax rather than domAnimation because the
 * navigation marker uses layout animation (layoutId). Splitting them out keeps the motion runtime off the critical
 * path of every route: components render with the small m.* core and gain their animation once this chunk arrives.
 */
export default domMax
