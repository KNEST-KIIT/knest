'use client'

import { useId, useState } from 'react'
import { cn } from '@/lib/cn'

/**
 * A password field with a labelled show/hide toggle.
 *
 * The toggle's accessible name changes with its state ("Show password" /
 * "Hide password") rather than relying on an icon alone, and the input's own
 * label and error wiring is left to the caller via the passed-through id and
 * aria attributes — this only owns the reveal behaviour.
 */
export function PasswordInput({
  id,
  className,
  ref,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; ref?: React.Ref<HTMLInputElement> }) {
  const [visible, setVisible] = useState(false)
  const toggleId = useId()

  return (
    <div className="relative">
      <input
        ref={ref}
        id={id}
        type={visible ? 'text' : 'password'}
        className={cn(
          'w-full bg-[var(--color-paper-raised)] border border-[var(--color-line-strong)] rounded-[var(--radius-md)]',
          'h-[var(--control-height-lg)] px-[0.875rem] pr-[4.5rem] text-base md:text-sm text-[var(--color-ink)] transition-[border-color,box-shadow] duration-200 ease-out',
          'hover:border-[var(--color-ink)]',
          'focus:border-[var(--color-signal)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-signal)]',
          'placeholder:text-[var(--color-ink-muted)]',
          'aria-[invalid=true]:border-[var(--color-critical)] aria-[invalid=true]:outline-[var(--color-critical)]',
          'disabled:bg-[var(--color-paper-soft)] disabled:cursor-not-allowed',
          className,
        )}
        {...props}
      />
      <button
        id={toggleId}
        type="button"
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex min-w-[4rem] items-center justify-center rounded-r-[var(--radius-md)] px-2 text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)] hover:text-[var(--color-signal)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-signal)] transition-colors"
      >
        <span className="sr-only">{visible ? 'Hide password' : 'Show password'}</span>
        <span aria-hidden>{visible ? 'Hide' : 'Show'}</span>
      </button>
    </div>
  )
}
