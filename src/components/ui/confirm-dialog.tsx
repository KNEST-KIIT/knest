'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Button } from './button'
import { Textarea } from './field'

export type ConfirmReason = {
  label: string
  hint?: string
  required?: boolean
  maxLength?: number
}

/** Checks the typed confirmation. Case is ignored and surrounding space is trimmed, so a paste with a trailing space still works. */
export function matchesTypedConfirmation(typed: string, expected: string): boolean {
  return expected.trim() !== '' && typed.trim().toLowerCase() === expected.trim().toLowerCase()
}

/** True when the dialog may be confirmed: a required reason is filled and a typed phrase matches. Pure, so it is unit-tested. */
export function canConfirm(input: { reason?: string; requireReason?: boolean; typed?: string; expectedTyped?: string }): boolean {
  if (input.requireReason && !(input.reason ?? '').trim()) return false
  if (input.expectedTyped !== undefined && !matchesTypedConfirmation(input.typed ?? '', input.expectedTyped)) return false
  return true
}

type Props = {
  open: boolean
  title: string
  /** One or two plain sentences: what happens, and whether it can be undone. */
  description: React.ReactNode
  confirmLabel: string
  cancelLabel?: string
  tone?: 'primary' | 'danger'
  /** An optional free-text reason, passed to onConfirm and meant for the audit trail. */
  reason?: ConfirmReason
  /** When set, the person must type this exact phrase before the confirm button works. */
  typedConfirmation?: { phrase: string; label: string }
  pending?: boolean
  error?: string | null
  onConfirm: (values: { reason: string }) => void
  onCancel: () => void
  children?: React.ReactNode
}

/**
 * The one confirmation dialog for the product. It is the native `<dialog>` element opened with
 * showModal(), so the browser traps focus inside it, makes the rest of the page inert, and closes it
 * on Escape. Focus goes back to whatever opened it. An in-flight action keeps the dialog open and
 * the buttons at full strength (a spinner, not a dimmed button), and Escape is ignored until it ends.
 */
export function ConfirmDialog(props: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const { open, pending, onCancel } = props

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
    if (!open) {
      const opener = openerRef.current
      openerRef.current = null
      // The opener may have re-rendered or been replaced; fall back to leaving focus where the browser put it.
      if (opener && opener.isConnected) opener.focus()
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      // A confirmation that interrupts to ask for a decision is an alert dialog, not a plain dialog.
      role="alertdialog"
      onCancel={(event) => {
        // Escape. Always handled here so React state stays the single source of truth for "open".
        event.preventDefault()
        if (!pending) onCancel()
      }}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself, not on its content.
        if (event.target === ref.current && !pending) onCancel()
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-0 text-[var(--color-ink)] shadow-[var(--shadow-floating)] backdrop:bg-[var(--color-ink)]/50"
    >
      {open && <DialogBody {...props} dialogRef={ref} />}
    </dialog>
  )
}

function DialogBody({
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'primary',
  reason,
  typedConfirmation,
  pending,
  error,
  onConfirm,
  onCancel,
  children,
  dialogRef,
}: Props & { dialogRef: React.RefObject<HTMLDialogElement | null> }) {
  const id = useId()
  const [reasonText, setReasonText] = useState('')
  const [typed, setTyped] = useState('')
  const ok = canConfirm({ reason: reasonText, requireReason: reason?.required, typed, expectedTyped: typedConfirmation?.phrase })

  useEffect(() => {
    // Name the dialog for assistive technology once it is on screen.
    dialogRef.current?.setAttribute('aria-labelledby', `${id}-title`)
    dialogRef.current?.setAttribute('aria-describedby', `${id}-description`)
  }, [dialogRef, id])

  return (
    <form
      method="dialog"
      onSubmit={(event) => {
        event.preventDefault()
        if (ok && !pending) onConfirm({ reason: reasonText.trim() })
      }}
      className="flex flex-col gap-5 p-6"
    >
      <div>
        <h2 id={`${id}-title`} className="text-[length:var(--text-heading)] font-semibold">
          {title}
        </h2>
        <div id={`${id}-description`} className="mt-2 text-[var(--color-ink-soft)]">
          {description}
        </div>
      </div>
      {children}
      {reason && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-reason`} className="text-sm font-medium">
            {reason.label}
            <span className="ml-1 font-normal text-[var(--color-ink-muted)]">{reason.required ? '(required)' : '(optional)'}</span>
          </label>
          <Textarea
            id={`${id}-reason`}
            value={reasonText}
            aria-required={reason.required || undefined}
            maxLength={reason.maxLength ?? 500}
            rows={3}
            aria-describedby={reason.hint ? `${id}-reason-hint` : undefined}
            onChange={(event) => setReasonText(event.target.value)}
          />
          {reason.hint && (
            <p id={`${id}-reason-hint`} className="text-sm text-[var(--color-ink-muted)]">
              {reason.hint}
            </p>
          )}
        </div>
      )}
      {typedConfirmation && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-typed`} className="text-sm font-medium">
            {typedConfirmation.label}
          </label>
          <input
            id={`${id}-typed`}
            value={typed}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            onChange={(event) => setTyped(event.target.value)}
            className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3.5 text-base md:text-sm"
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-[var(--color-critical)]">
          {error}
        </p>
      )}
      {/* Say why the confirm button is not available yet, instead of leaving it greyed out without a reason. */}
      {!ok && !pending && (
        <p className="text-sm text-[var(--color-ink-muted)]">
          {reason?.required && !reasonText.trim() ? `Fill in “${reason.label}” to continue.` : 'Type the phrase above exactly to continue.'}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
          {cancelLabel}
        </Button>
        <Button type="submit" variant={tone} loading={pending} aria-disabled={!ok || undefined} disabled={!ok && !pending}>
          {confirmLabel}
        </Button>
      </div>
    </form>
  )
}
