'use client'

import { useId, useRef } from 'react'
import { cn } from '@/lib/cn'

/**
 * The answer controls for onboarding. Padding classes here are on the 0.5rem spacing scale set in
 * tokens.css (p-1 is 8px, p-2 is 16px, p-3 is 24px).
 *
 *  - ChoiceRows: pick one. A radio group with arrow-key movement, one tab stop, and the number keys 1 to 9
 *    as shortcuts. `ladder` draws the options as a path from first to last, with everything up to the
 *    chosen one lit.
 *  - CheckRows: pick several, each with a line of explanation.
 *  - Chips: pick several short tags.
 */

export type Choice = { value: string; label: string; description?: string }

const SELECTED = 'border-[var(--color-signal)] bg-[var(--color-paper-raised)] ring-1 ring-[var(--color-signal)]'
const IDLE = 'border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] hover:border-[var(--color-ink-soft)]'
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-paper)]'

function Check() {
  return (
    <svg className="size-2 text-white" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 6L5 8.5L9.5 3.5" />
    </svg>
  )
}

function Indicator({ shape, on }: { shape: 'circle' | 'square'; on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'mt-0.5 flex size-3 shrink-0 items-center justify-center border-2 transition-colors duration-150 motion-reduce:transition-none',
        shape === 'circle' ? 'rounded-full' : 'rounded-[var(--radius-sm)]',
        on ? 'border-[var(--color-signal)] bg-[var(--color-signal)]' : 'border-[var(--color-line-strong)] bg-[var(--color-paper-raised)]',
      )}
    >
      {on && (shape === 'circle' ? <span className="size-1.5 rounded-full bg-[var(--color-paper-raised)]" /> : <Check />)}
    </span>
  )
}

function KeyHint({ n }: { n: number }) {
  return (
    <span aria-hidden="true" className="mt-0.5 hidden size-3 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-paper-soft)] font-mono text-[length:var(--text-micro)] text-[var(--color-ink-muted)] sm:flex">
      {n}
    </span>
  )
}

export function ChoiceRows({
  label,
  options,
  value,
  onChange,
  ladder = false,
}: {
  label: string
  options: Choice[]
  value: string | null
  onChange: (value: string) => void
  ladder?: boolean
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const baseId = useId()
  const selectedIndex = options.findIndex((o) => o.value === value)

  function move(to: number) {
    const target = options[to]
    if (!target) return
    onChange(target.value)
    refs.current[to]?.focus()
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const from = refs.current.findIndex((el) => el === document.activeElement)
    if (from === -1) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault()
      move((from + 1) % options.length)
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault()
      move((from - 1 + options.length) % options.length)
    } else if (event.key === 'Home') {
      event.preventDefault()
      move(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      move(options.length - 1)
    } else if (/^[1-9]$/.test(event.key) && Number(event.key) <= options.length) {
      event.preventDefault()
      move(Number(event.key) - 1)
    }
  }

  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="flex flex-col">
      {options.map((option, i) => {
        const on = option.value === value
        const reached = ladder && selectedIndex >= 0 && i <= selectedIndex
        const tabIndex = selectedIndex === -1 ? (i === 0 ? 0 : -1) : on ? 0 : -1
        const descId = option.description ? `${baseId}-${i}` : undefined
        return (
          <div key={option.value} className="relative flex gap-2">
            {ladder && (
              <div aria-hidden="true" className="relative flex w-3 shrink-0 flex-col items-center">
                <span className={cn('mt-2.5 size-3 shrink-0 rounded-full border-2 transition-colors duration-150 motion-reduce:transition-none', reached ? 'border-[var(--color-signal)] bg-[var(--color-signal)]' : 'border-[var(--color-line-strong)] bg-[var(--color-paper)]')} />
                {i < options.length - 1 && <span className={cn('w-0.5 flex-1 transition-colors duration-150 motion-reduce:transition-none', i < selectedIndex ? 'bg-[var(--color-signal)]' : 'bg-[var(--color-line)]')} />}
              </div>
            )}
            <button
              ref={(el) => { refs.current[i] = el }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={option.label}
              aria-describedby={descId}
              tabIndex={tabIndex}
              onClick={() => onChange(option.value)}
              className={cn('group mb-1 flex w-full items-start gap-2 rounded-[var(--radius-md)] border px-3 py-1.5 text-left transition-colors duration-150 motion-reduce:transition-none', on ? SELECTED : IDLE, FOCUS)}
            >
              {!ladder && <KeyHint n={i + 1} />}
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-[var(--color-ink)]">{option.label}</span>
                {option.description && (
                  <span id={descId} className="mt-0.5 block text-[length:var(--text-small)] leading-snug text-[var(--color-ink-soft)]">
                    {option.description}
                  </span>
                )}
              </span>
              <Indicator shape="circle" on={on} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

export function CheckRows({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Choice[]
  value: string[]
  onChange: (value: string[]) => void
}) {
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  const baseId = useId()
  return (
    <div role="group" aria-label={label} className="grid gap-1 md:grid-cols-2">
      {options.map((option, i) => {
        const on = value.includes(option.value)
        const descId = option.description ? `${baseId}-${i}` : undefined
        return (
          <button
            key={option.value}
            type="button"
            role="checkbox"
            aria-checked={on}
            aria-label={option.label}
            aria-describedby={descId}
            onClick={() => toggle(option.value)}
            className={cn('flex items-start gap-2 rounded-[var(--radius-md)] border px-3 py-1.5 text-left transition-colors duration-150 motion-reduce:transition-none', on ? SELECTED : IDLE, FOCUS)}
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-[var(--color-ink)]">{option.label}</span>
              {option.description && (
                <span id={descId} className="mt-0.5 block text-[length:var(--text-small)] leading-snug text-[var(--color-ink-soft)]">
                  {option.description}
                </span>
              )}
            </span>
            <Indicator shape="square" on={on} />
          </button>
        )
      })}
    </div>
  )
}

export function Chips({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Choice[]
  value: string[]
  onChange: (value: string[]) => void
}) {
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((option) => {
        const on = value.includes(option.value)
        return (
          <button
            key={option.value}
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => toggle(option.value)}
            className={cn('inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-md)] border px-2.5 text-[length:var(--text-small)] font-medium transition-colors duration-150 motion-reduce:transition-none', on ? SELECTED : IDLE, FOCUS)}
          >
            <span aria-hidden="true" className={cn('flex size-2.5 items-center justify-center rounded-[var(--radius-sm)] border', on ? 'border-[var(--color-signal)] bg-[var(--color-signal)]' : 'border-[var(--color-line-strong)] bg-[var(--color-paper-raised)]')}>
              {on && <Check />}
            </span>
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
