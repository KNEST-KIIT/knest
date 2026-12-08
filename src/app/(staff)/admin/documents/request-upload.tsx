'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

/** Tells the applicant to upload the file again. Confirmed first, because it sends them a message. */
export function RequestUpload({ documentId, fileName, applicant }: { documentId: string; fileName: string; applicant: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function send() {
    setPending(true)
    setError(null)
    const res = await formRequest(`/api/admin/documents/${documentId}/request-upload`, { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    setPending(false)
    if (!res.ok) {
      setError(data.error ?? 'That did not send. Try again.')
      return
    }
    setOpen(false)
    setSent(true)
    router.refresh()
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(true)}>
        {sent ? 'Ask again' : 'Ask for a new upload'}
      </Button>
      {sent && (
        <span role="status" className="text-xs text-[var(--color-ink-muted)]">
          {applicant} has been told.
        </span>
      )}
      <ConfirmDialog
        open={open}
        title="Ask for a new upload?"
        description={`${applicant} will get a notification and an e-mail saying ${fileName} could not be accepted and why, in plain words, and asking them to upload it again. The threat name is never shared.`}
        confirmLabel="Send message"
        pending={pending}
        error={open ? error : null}
        onConfirm={() => void send()}
        onCancel={() => {
          setOpen(false)
          setError(null)
        }}
      />
    </div>
  )
}
