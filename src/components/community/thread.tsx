'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Field, LiveRegion, Textarea } from '@/components/ui'
import { MESSAGE_LIMITS } from '@/lib/community/cofounder'
import { formRequest } from '@/lib/form-request'
import { SafetyMenu } from './safety-menu'

export type ThreadMessage = { id: string; mine: boolean; senderName: string; body: string; createdAt: string }

type Props = {
  id: string
  otherId: string
  otherName: string
  introNote: string
  introFromMe: boolean
  initialClosed: boolean
  initialMessages: ThreadMessage[]
  initialCursor: string | null
}

const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })

/**
 * One conversation. New messages arrive by polling every few seconds while the tab is visible and stop when it is
 * hidden. Once either member blocks the other or reports a message, the thread is closed and the composer goes away.
 */
export function Thread({ id, otherId, otherName, introNote, introFromMe, initialClosed, initialMessages, initialCursor }: Props) {
  const [messages, setMessages] = useState(initialMessages)
  const [closed, setClosed] = useState(initialClosed)
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [announce, setAnnounce] = useState('')
  const cursor = useRef(initialCursor)
  const end = useRef<HTMLDivElement>(null)

  const append = useCallback((incoming: ThreadMessage[]) => {
    if (incoming.length === 0) return
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id))
      return [...prev, ...incoming.filter((m) => !seen.has(m.id))]
    })
  }, [])

  const poll = useCallback(async () => {
    if (document.visibilityState !== 'visible') return
    try {
      const url = `/api/community/conversations/${id}/messages${cursor.current ? `?after=${encodeURIComponent(cursor.current)}` : ''}`
      const res = await fetch(url, { cache: 'no-store' })
      if (res.status === 404) {
        setClosed(true)
        return
      }
      if (!res.ok) return
      const data = (await res.json()) as { messages: ThreadMessage[]; cursor: string | null; thread: { closed: boolean } }
      if (data.cursor) cursor.current = data.cursor
      setClosed(data.thread.closed)
      const fresh = data.messages.filter((m) => !m.mine)
      append(data.messages)
      if (fresh.length > 0) setAnnounce(`New message from ${otherName}.`)
    } catch {
      // The next poll catches up.
    }
  }, [append, id, otherName])

  useEffect(() => {
    const t = setInterval(poll, MESSAGE_LIMITS.pollSeconds * 1000)
    return () => clearInterval(t)
  }, [poll])

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (pending) return
    if (text.trim().length === 0) return
    setPending(true)
    setError(undefined)
    const res = await formRequest(`/api/community/conversations/${id}/messages`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body: text }) })
    const data = (await res.json().catch(() => null)) as { error?: string; code?: string; message?: ThreadMessage } | null
    setPending(false)
    if (!res.ok || !data?.message) {
      if (data?.code === 'state' || res.status === 404) setClosed(true)
      setError(data?.error ?? 'That did not send. Try again.')
      return
    }
    append([data.message])
    setText('')
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-[var(--radius-md)] bg-[var(--color-paper-soft)] p-3 text-[length:var(--text-small)] text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">
        <span className="font-medium">{introFromMe ? 'Your intro' : `Intro from ${otherName}`}:</span> {introNote}
      </p>

      <ol className="flex flex-col gap-3" aria-label={`Messages with ${otherName}`}>
        {messages.length === 0 && <li className="text-[var(--color-ink-soft)]">No messages yet. Say hello and say what you would like to talk about first.</li>}
        {messages.map((m) => (
          <li key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[min(34rem,90%)] min-w-0 rounded-[var(--radius-lg)] border p-3 ${m.mine ? 'border-[var(--color-signal-deep)] bg-[var(--color-signal-wash)]' : 'border-[var(--color-line)] bg-[var(--color-paper-raised)]'}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[length:var(--text-small)] font-medium text-[var(--color-ink-soft)]">
                  {m.mine ? 'You' : m.senderName} <span className="font-normal text-[var(--color-ink-muted)]">· {timeFmt.format(new Date(m.createdAt))}</span>
                </p>
                {!m.mine && !closed && <SafetyMenu targetType="message" targetId={m.id} memberId={otherId} memberName={otherName} />}
              </div>
              <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div ref={end} />

      {closed ? (
        <p role="status" className="rounded-[var(--radius-md)] border border-[var(--color-line-strong)] p-3 text-[var(--color-ink-soft)]">
          This conversation is closed. Neither of you can send more messages.
        </p>
      ) : (
        <>
        <form onSubmit={send} className="flex flex-col gap-2" aria-label="Write a message">
          <Field label="Message" hint={`${text.length}/${MESSAGE_LIMITS.bodyMax}`} error={error}>
            {(f) => <Textarea {...f} value={text} rows={3} onChange={(e) => setText(e.target.value)} />}
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" loading={pending}>
              Send message
            </Button>
          </div>
        </form>
        {/* Outside the form on purpose: its required "reason" field would otherwise block sending a message. */}
        <SafetyMenu targetType="user" targetId={otherId} memberId={otherId} memberName={otherName} />
        </>
      )}
      <LiveRegion message={announce} />
    </div>
  )
}
