'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

/**
 * Turn AI review on, choose the model, and save the provider key. The key field is write-only: the page never
 * receives the saved key, only whether one exists and its last four characters. Leaving the field blank keeps it.
 */
export function AiSettingsForm({ enabled: initialEnabled, model: initialModel, keySet, keyHint }: { enabled: boolean; model: string; keySet: boolean; keyHint: string | null }) {
  const router = useRouter()
  const [enabled, setEnabled] = useState(initialEnabled)
  const [model, setModel] = useState(initialModel)
  const [apiKey, setApiKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [removing, setRemoving] = useState(false)

  async function save(extra: Record<string, unknown> = {}) {
    setBusy(true)
    setError(null)
    setSaved(false)
    const res = await formRequest('/api/admin/settings/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, model, apiKey, ...extra }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not save.')
    setApiKey('')
    setSaved(true)
    setRemoving(false)
    router.refresh()
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
        When this is on, staff can ask an AI to suggest marks for a hackathon project. The project&rsquo;s text and your rubric are sent to the provider to do it. The suggestion is shown beside the judges&rsquo; marks, labelled as AI, and never changes the ranking.
      </p>

      <label className="flex min-h-[2.75rem] items-center gap-3 text-[length:var(--text-small)] font-medium">
        <input type="checkbox" className="size-5" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        Allow AI review of hackathon submissions
      </label>

      <Field label="Model" hint="The provider's model name. The default is a good balance of quality and cost.">
        {(props) => <Input {...props} value={model} onChange={(event) => setModel(event.target.value)} autoComplete="off" spellCheck={false} />}
      </Field>

      <Field
        label="Anthropic API key"
        optional
        hint={keySet ? `A key ending ${keyHint ?? '····'} is saved. Paste a new one only to replace it.` : 'Paste the key from your Anthropic console. It is stored encrypted and cannot be read back.'}
      >
        {(props) => <Input {...props} type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} autoComplete="off" spellCheck={false} placeholder={keySet ? '••••••••••••' : 'sk-ant-…'} />}
      </Field>

      {error && <Alert tone="error">{error}</Alert>}
      {saved && (
        <p role="status" className="text-[length:var(--text-small)] font-medium">
          Saved.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          Save AI settings
        </Button>
        {keySet && (
          <Button type="button" variant="ghost" onClick={() => setRemoving(true)}>
            Remove the saved key
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={removing}
        title="Remove the saved key?"
        description="AI review turns off until a new key is saved. Reviews already made are kept."
        confirmLabel="Remove key"
        tone="danger"
        pending={busy}
        error={removing ? error : null}
        onConfirm={() => {
          setEnabled(false)
          void save({ clearKey: true, enabled: false })
        }}
        onCancel={() => {
          setRemoving(false)
          setError(null)
        }}
      />
    </form>
  )
}
