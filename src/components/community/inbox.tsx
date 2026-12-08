'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Tag } from '@/components/ui'
import { MESSAGE_LIMITS } from '@/lib/community/cofounder'
import { timeAgo } from '@/lib/community/time'

export type InboxItem = { id: string; otherName: string; preview: string | null; mine: boolean; at: string; unread: number; closed: boolean }

/** The conversation list. It asks for fresh counts every few seconds while the tab is visible (polling, no streaming). */
export function Inbox({ initial }: { initial: InboxItem[] }) {
  const [items, setItems] = useState(initial)
  const [now, setNow] = useState(() => Date.now())

  const refresh = useCallback(async () => {
    if (document.visibilityState !== 'visible') return
    try {
      const res = await fetch('/api/community/conversations', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { conversations: { id: string; other: { name: string }; lastMessage: { preview: string; mine: boolean; at: string } | null; unread: number; closed: boolean; activityAt: string }[] }
      setItems(data.conversations.map((c) => ({ id: c.id, otherName: c.other.name, preview: c.lastMessage?.preview ?? null, mine: c.lastMessage?.mine ?? false, at: c.lastMessage?.at ?? c.activityAt, unread: c.unread, closed: c.closed })))
      setNow(Date.now())
    } catch {
      // A missed poll is harmless; the next one catches up.
    }
  }, [])

  useEffect(() => {
    const t = setInterval(refresh, MESSAGE_LIMITS.pollSeconds * 2000)
    return () => clearInterval(t)
  }, [refresh])

  return (
    <ul className="divide-y divide-[var(--color-line)] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)]">
      {items.map((c) => (
        <li key={c.id}>
          <Link href={`/dashboard/community/messages/${c.id}`} className="flex min-h-[44px] items-center justify-between gap-3 px-3 py-3 hover:bg-[var(--color-paper-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-signal)]">
            <span className="min-w-0">
              <span className={`block [overflow-wrap:anywhere] ${c.unread > 0 ? 'font-bold' : 'font-semibold'}`}>{c.otherName}</span>
              <span className="block text-[length:var(--text-small)] text-[var(--color-ink-muted)] [overflow-wrap:anywhere]">
                {c.preview ? `${c.mine ? 'You: ' : ''}${c.preview}` : 'Connected. Say hello.'}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{timeAgo(new Date(c.at), now)}</span>
              {c.unread > 0 && <Tag tone="signal">{c.unread} new</Tag>}
              {c.closed && <Tag>Closed</Tag>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
