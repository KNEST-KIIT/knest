'use client'

import { formRequest } from '@/lib/form-request'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, ConfirmDialog } from '@/components/ui'

/** Buttons on one of the member's own bookings: cancel, or answer a suggested alternative time. */
export function BookingActions({ id, status }: { id: string; status: string }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const pending = saving || refreshing
  const [confirmDecline, setConfirmDecline] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)

  async function call(path: string, body: unknown, viaDialog = false) {
    if (pending) return
    setSaving(true)
    if (viaDialog) setDialogError(null)
    else setError(null)

    const res = await formRequest(`/api/labs/bookings/${id}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null)
    const data = await res?.json().catch(() => ({}))
    setSaving(false)
    if (!res?.ok) {
      const msg = data?.error ?? 'That did not go through. Try again.'
      if (viaDialog) setDialogError(msg)
      else setError(msg)
      return
    }
    setConfirmDecline(false)
    startRefresh(() => router.refresh())
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        {status === 'alternative_proposed' && (
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={pending}
              onClick={() => call('respond', { accept: true })}
            >
              Accept the new time
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setDialogError(null)
                setConfirmDecline(true)
              }}
            >
              Decline
            </Button>
          </>
        )}
        {(status === 'requested' || status === 'approved') && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={pending}
            onClick={() => call('cancel', {})}
          >
            Cancel booking
          </Button>
        )}
      </div>
      {error && <Alert tone="error">{error}</Alert>}

      <ConfirmDialog
        open={confirmDecline}
        title="Decline the suggested time?"
        description="Declining closes this booking request. You can book a different time afterward."
        confirmLabel="Decline time"
        tone="danger"
        pending={pending}
        error={dialogError}
        onConfirm={() => {
          void call('respond', { accept: false }, true)
        }}
        onCancel={() => {
          if (!pending) {
            setDialogError(null)
            setConfirmDecline(false)
          }
        }}
      />
    </div>
  )
}
