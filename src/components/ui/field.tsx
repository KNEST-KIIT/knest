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
  label,
  hint,
  error,
  optional,
  labelAction,
  children,
}: {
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
  const id = useId()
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
        <p id={errorId} className="text-sm text-[var(--color-critical)] font-medium">
          {error}
        </p>
      )}
    </div>
  )
}

const control =
  'w-full bg-white/80 backdrop-blur-md border border-[var(--color-line)]/70 rounded-lg ' +
  'px-[0.875rem] text-sm text-[var(--color-ink)] transition-all duration-200 ease-out shadow-[0_1px_2px_rgba(0,0,0,0.03)] ' +
  'hover:border-[var(--color-archive)]/60 hover:bg-white ' +
  'focus:border-[var(--color-signal)] focus:ring-2 focus:ring-[var(--color-signal)]/15 focus:outline-none focus:bg-white ' +
  'placeholder:text-[var(--color-ink-muted)] ' +
  'aria-[invalid=true]:border-[var(--color-critical)] aria-[invalid=true]:ring-[var(--color-critical)]/20 ' +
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
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-[var(--color-ink-muted)] group-hover:text-[var(--color-signal)] transition-colors duration-300">
        <svg className="w-4 h-4 opacity-80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  )
}
