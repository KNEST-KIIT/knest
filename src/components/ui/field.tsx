'use client'

import { useId } from 'react'
import { cn } from '@/lib/cn'

/**
 * Wraps any input with its label, hint and error, wired together by id.
 *
 * Errors are linked with aria-describedby and aria-invalid rather than being
 * merely painted red — colour alone does not reach a screen reader, and it does
 * not reach anyone who cannot distinguish it either.
 */
export function Field({
  id: idProp,
  label,
  hint,
  error,
  optional,
  labelAction,
  children,
}: {
  id?: string
  label: string
  hint?: string
  error?: string
  optional?: boolean
  /** A link or button at the right end of the label row, such as "Forgot password?". */
  labelAction?: React.ReactNode
  children: (props: {
    id: string
    'aria-describedby': string | undefined
    'aria-invalid': boolean
  }) => React.ReactNode
}) {
  const generatedId = useId()
  const id = idProp ?? generatedId
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-[var(--color-ink)]">
          {label}
          {/* Optional fields are marked; required ones are not. Most fields are
              required, so marking the exception is quieter than marking the rule. */}
          {optional && (
            <span className="ml-1 text-[length:var(--text-micro)] font-normal normal-case text-[var(--color-ink-muted)]">(optional)</span>
          )}
        </label>
        {labelAction}
      </div>

      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': Boolean(error) })}

      {hint && (
        <p id={hintId} className="text-sm text-[var(--color-ink-muted)]">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-sm text-[var(--color-critical)] font-medium">
          {/* An icon beside the colour, so the error does not rest on red alone. */}
          <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 size-[1rem] shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v6M12 16.5v.01" />
          </svg>
          {error}
        </p>
      )}
    </div>
  )
}

const control =
  // The edge uses line-strong: an essential control boundary needs 3:1 (WCAG 1.4.11), which the decorative line token does not give.
  'w-full bg-[var(--color-paper-raised)] border border-[var(--color-line-strong)] rounded-[var(--radius-md)] ' +
  'px-[0.875rem] text-base md:text-sm text-[var(--color-ink)] transition-[border-color,box-shadow] duration-200 ease-out ' +
  'hover:border-[var(--color-ink)] ' +
  'focus:border-[var(--color-signal)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-signal)] ' +
  'placeholder:text-[var(--color-ink-muted)] ' +
  'aria-[invalid=true]:border-[var(--color-critical)] aria-[invalid=true]:outline-[var(--color-critical)] ' +
  'disabled:bg-[var(--color-paper-soft)] disabled:cursor-not-allowed'

export function Input({
  className,
  ref,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> }) {
  return <input ref={ref} className={cn(control, 'h-[var(--control-height-lg)]', className)} {...props} />
}

export function Textarea({
  className,
  ref,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: React.Ref<HTMLTextAreaElement> }) {
  return <textarea ref={ref} className={cn(control, 'min-h-14 py-2.5 leading-relaxed', className)} {...props} />
}

export function Select({
  className,
  ref,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { ref?: React.Ref<HTMLSelectElement> }) {
  return (
    <div className={cn("relative group", className)}>
      <select 
        ref={ref}
        className={cn(control, 'appearance-none h-[var(--control-height-lg)] w-full pr-10 cursor-pointer')} 
        {...props}
      >
        {children}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-[var(--color-ink-muted)] group-hover:text-[var(--color-signal)] transition-colors duration-300">
        <svg aria-hidden="true" className="size-[1rem] opacity-80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  )
}
