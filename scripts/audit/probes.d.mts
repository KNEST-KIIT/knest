export type PageMeasure = {
  title: string
  overflow: number
  h1Count: number
  headingSkips: number
  smallTargets: number
  smallSample: string[]
  smallInputs: number
  h1Ratio: number | null
  imgNoAlt: number
  emptyLinks: number
  emptyButtons: number
  hasMain: boolean
  bodyText: number
}

export function measurePage(): PageMeasure
export function findClippedText(): string[]
export function findOverflowing(): string[]
