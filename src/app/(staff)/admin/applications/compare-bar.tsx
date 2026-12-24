'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

/**
 * Tracks selected comparison checkboxes across the desktop table and mobile card list
 * (`form="compare-form"`) so reviewers get immediate selection count and never submit an invalid
 * 0, 1, or 3+ selection into an error screen.
 */
export function CompareBar() {
  const [count, setCount] = useState(0)

  useEffect(() => {
    const sync = () => {
      const checked = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="id"][form="compare-form"]:checked').length
      setCount(checked)
    }
    sync()
    document.addEventListener('change', sync)
    return () => document.removeEventListener('change', sync)
  }, [])

  function clear() {
    document
      .querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="id"][form="compare-form"]:checked')
      .forEach((box) => {
        box.checked = false
      })
    setCount(0)
  }

  const ready = count === 2
  const hint =
    count === 0
      ? 'Tick two applications to the same program, then compare them side by side.'
      : count === 1
        ? '1 of 2 selected. Tick one more application to compare.'
        : count === 2
          ? '2 applications selected and ready to compare.'
          : `${count} selected — untick ${count - 2} so exactly 2 are chosen.`

  return (
    <form id="compare-form" action="/admin/applications/compare" method="get" className="flex flex-wrap items-center gap-3">
      <Button type="submit" variant="secondary" size="sm" disabled={!ready}>
        Compare two selected
      </Button>
      <span aria-live="polite" className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
        {hint}
      </span>
      {count > 0 && (
        <Button type="button" variant="ghost" size="sm" onClick={clear}>
          Clear selection
        </Button>
      )}
    </form>
  )
}
