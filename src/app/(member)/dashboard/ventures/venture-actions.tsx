'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

/** Publish, unpublish or delete a venture. Deleting asks first and cannot be undone; publishing says where the page will be. */
export function VentureActions({ id, status, slug, takenDown, reason }: { id: string; status: 'draft' | 'published' | 'unpublished'; slug: string; takenDown: boolean; reason: string | null }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function run(action: 'publish' | 'unpublish' | 'delete') {
    if (busy) return
    setBusy(true)
    setError(null)
    const res = await formRequest(`/api/ventures/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not work.')
    if (action === 'delete') {
      router.push('/dashboard/ventures')
    }
    setDeleting(false)
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-3">
      {takenDown && (
        <Alert tone="warning">
          The team has taken this page down{reason ? `: ${reason}` : '.'} It will not show publicly until they reinstate it. Contact the team if you think that was a mistake.
        </Alert>
      )}
      {status === 'published' && (
        <p className="text-[length:var(--text-small)]">
          Live at{' '}
          <a href={`/v/${slug}`} target="_blank" rel="noreferrer" className="font-semibold text-[var(--color-signal)] underline underline-offset-4 [overflow-wrap:anywhere]">
            kiitnest.com/v/{slug}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap gap-3">
        {status === 'published' ? (
          <Button type="button" variant="secondary" loading={busy && !deleting} onClick={() => run('unpublish')}>
            Unpublish
          </Button>
        ) : (
          <Button type="button" loading={busy && !deleting} disabled={takenDown} onClick={() => run('publish')}>
            Publish page
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={() => setDeleting(true)}>
          Delete venture
        </Button>
      </div>
      <ConfirmDialog
        open={deleting}
        title="Delete this venture?"
        description="The page and everything on it are removed for good, and its address becomes free for anyone to use."
        confirmLabel="Delete venture"
        tone="danger"
        pending={busy}
        error={deleting ? error : null}
        onConfirm={() => run('delete')}
        onCancel={() => {
          if (!busy) {
            setDeleting(false)
            setError(null)
          }
        }}
      />
    </div>
  )
}
