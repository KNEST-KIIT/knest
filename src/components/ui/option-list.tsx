'use client'

import { CheckRows, ChoiceRows } from './choices'

/**
 * Kept for the callers that already import `SingleSelect` and `MultiSelect`. Both now render the one
 * option-tile implementation in `choices.tsx`: a labelled group, descriptions announced with each option
 * (`aria-describedby`), a 3:1 idle border, Home and End, and the number keys. The older tile named each
 * option with `aria-label` alone, so its description was never spoken (DS-04).
 */
type Option = { value: string; label: string; description?: string }

export function SingleSelect({
  options,
  value,
  onChange,
  label = 'Choose one option',
}: {
  options: Option[]
  value: string | null
  onChange: (value: string) => void
  /** Names the group for screen readers, usually the question. */
  label?: string
}) {
  return <ChoiceRows label={label} options={options} value={value} onChange={onChange} />
}

export function MultiSelect({
  options,
  value,
  onChange,
  label = 'Choose any options',
}: {
  options: Option[]
  value: string[]
  onChange: (value: string[]) => void
  label?: string
}) {
  return <CheckRows label={label} options={options} value={value} onChange={onChange} />
}
