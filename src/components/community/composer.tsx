'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Field, Input, LiveRegion, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'
import { LIMITS } from '@/lib/community/rules'

type Props =
  | { mode: 'post'; channelSlug: string; channelName: string; collapsed?: boolean; startOpen?: boolean; hint?: string; placeholder?: string }
  | { mode: 'reply'; postId: string }

/**
 * Writes a thread or a reply. Nothing is shown as posted until the server has said so: on success the page is
 * refreshed from the server and a polite announcement tells a screen-reader user it worked. A failure stays in
 * the form with the words intact, and says what to change.
 */
export function Composer(props: Props) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [announce, setAnnounce] = useState('')
  const [open, setOpen] = useState(props.mode === 'post' ? Boolean(props.startOpen) || !props.collapsed : true)

  const isPost = props.mode === 'post'
  const max = isPost ? LIMITS.postBodyMax : LIMITS.replyBodyMax
  const remaining = max - body.length

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(undefined)
    setAnnounce('')
    const url = isPost ? `/api/community/channels/${props.channelSlug}/posts` : `/api/community/posts/${props.postId}/replies`
    const res = await formRequest(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(isPost ? { title: title || undefined, body } : { body }),
    })
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    setPending(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not post. Try again.')
      return
    }
    setTitle('')
    setBody('')
    setAnnounce(isPost ? 'Your thread is posted.' : 'Your reply is posted.')
    if (isPost && props.collapsed) setOpen(false)
    router.refresh()
  }

  if (!open && isPost) {
    return (
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Start a thread in {props.channelName}
        </Button>
        <LiveRegion message={announce} />
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate aria-busy={pending} className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-3" id={isPost ? 'composer' : 'reply'}>
      {isPost && (
        <Field label="Title" optional hint="A short line that says what this is about.">
          {(field) => <Input {...field} value={title} maxLength={LIMITS.titleMax} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
      )}
      <Field
        label={isPost ? 'What do you want to say?' : 'Your reply'}
        hint={isPost ? (props.hint ?? 'Bold, italic, code and links work. No images.') : 'Be specific and kind. Say what helped, or what you would try.'}
        error={error}
      >
        {(field) => (
          <Textarea
            {...field}
            value={body}
            rows={isPost ? 6 : 4}
            placeholder={isPost ? props.placeholder : undefined}
            onChange={(e) => setBody(e.target.value)}
            required
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={remaining < 0 ? 'text-[length:var(--text-small)] font-medium text-[var(--color-critical)]' : 'text-[length:var(--text-small)] text-[var(--color-ink-muted)]'} aria-live="off">
          {remaining < 0 ? `${-remaining} characters over` : `${remaining.toLocaleString('en-IN')} characters left`}
        </p>
        <div className="flex flex-wrap gap-2">
          {isPost && props.collapsed && (
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          )}
          <Button type="submit" loading={pending}>
            {pending ? 'Posting' : isPost ? 'Post thread' : 'Post reply'}
          </Button>
        </div>
      </div>
      <LiveRegion message={announce} />
    </form>
  )
}
