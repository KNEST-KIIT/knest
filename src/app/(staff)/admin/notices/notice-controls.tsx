'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

/** Send or delete a draft notice. Sending repeats the recipient count in its confirmation; deleting asks first. */
export function NoticeControls({ id, title, count }: { id: string; title: string; count: number | null }) {
  const router = useRouter()
  const [open, setOpen] = useState<'send' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: 'send' | 'delete') {
    setBusy(true)
    setError(null)
    const res = await formRequest(`/api/admin/notices/${id}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not work.')
    setOpen(null)
    if (action === 'delete') router.push('/admin/notices')
    router.refresh()
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!count} onClick={() => setOpen('send')}>
          Send to {count ?? 0} {count === 1 ? 'person' : 'people'}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen('delete')}>
          Delete draft
        </Button>
      </div>
      {error && open === null && <Alert tone="error">{error}</Alert>}

      <ConfirmDialog
        open={open === 'send'}
        title={`Send to ${count ?? 0} ${count === 1 ? 'person' : 'people'}?`}
        description={
          <>
            <strong>{title}</strong> will go out now. This cannot be taken back.
          </>
        }
        confirmLabel="Send notice"
        cancelLabel="Not yet"
        pending={busy}
        error={open === 'send' ? error : null}
        onConfirm={() => run('send')}
        onCancel={() => {
          setOpen(null)
          setError(null)
        }}
      />
      <ConfirmDialog
        open={open === 'delete'}
        title="Delete this draft?"
        description="Nothing has been sent. The draft is removed for good."
        confirmLabel="Delete draft"
        tone="danger"
        pending={busy}
        error={open === 'delete' ? error : null}
        onConfirm={() => run('delete')}
        onCancel={() => {
          setOpen(null)
          setError(null)
        }}
      />
    </div>
  )
}
