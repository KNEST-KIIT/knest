'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Icon } from '@/components/ui/icon'

export type PaletteLink = { href: string; label: string }
type Hit = { id: string; title: string; subtitle: string; href: string }
type Group = { label: string; items: (Hit & { key: string })[] }

const GROUP_LABELS: Record<string, string> = { people: 'People', applications: 'Applications', enquiries: 'Enquiries' }

/**
 * Jump anywhere in the staff console. Opens with Ctrl or Cmd + K (or the search button), lists every screen
 * the role can open, and as you type also finds people, applications and enquiries. It is the native dialog
 * element, so focus is trapped and Escape closes it, and the list is a labelled listbox driven by the arrow
 * keys, so it works without a mouse.
 */
export function CommandPalette({ links }: { links: PaletteLink[] }) {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const navigatingRef = useRef(false)
  const listId = useId()
  const [query, setQuery] = useState('')
  // The groups the last finished search returned, and which query they answer. Anything else is stale.
  const [settled, setSettled] = useState<{ q: string; groups: Group[] }>({ q: '', groups: [] })
  const q = query.trim()
  const searching = q.length >= 2
  const busy = searching && settled.q !== q
  const [active, setActive] = useState(0)

  function open() {
    navigatingRef.current = false
    if (!dialog.current?.open) {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      dialog.current?.showModal()
    }
    input.current?.focus()
  }
  function close() {
    dialog.current?.close()
    setQuery('')
    setActive(0)
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        open()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // Search the records after a short pause, and drop an answer that has been overtaken by a newer question.
  useEffect(() => {
    if (!searching) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        if (!res.ok) throw new Error('search failed')
        const data = (await res.json()) as Record<string, Hit[] | undefined>
        setSettled({
          q,
          groups: Object.entries(GROUP_LABELS)
            .map(([key, label]) => ({ label, items: (data[key] ?? []).map((hit) => ({ ...hit, key: `${key}:${hit.id}` })) }))
            .filter((group) => group.items.length > 0),
        })
      } catch (error) {
        if ((error as Error).name !== 'AbortError') setSettled({ q, groups: [] })
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [q, searching])

  const groups = useMemo<Group[]>(() => {
    const needle = q.toLowerCase()
    const screens = links.filter((l) => !needle || l.label.toLowerCase().includes(needle)).map((l) => ({ id: l.href, title: l.label, subtitle: 'Go to screen', href: l.href, key: `screen:${l.href}` }))
    const records = searching && settled.q === q ? settled.groups : []
    return [...(screens.length ? [{ label: 'Screens', items: screens }] : []), ...records]
  }, [links, q, searching, settled])
  const flat = groups.flatMap((g) => g.items)
  const clampedActive = flat.length === 0 ? 0 : Math.min(active, flat.length - 1)

  function go(href: string) {
    navigatingRef.current = true
    close()
    router.push(href)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((i) => Math.min(flat.length - 1, i + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActive(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActive(Math.max(0, flat.length - 1))
    } else if (event.key === 'Enter' && flat[clampedActive]) {
      event.preventDefault()
      go(flat[clampedActive].href)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className="inline-flex min-h-[2.75rem] max-lg:size-[2.75rem] max-lg:justify-center max-lg:px-0 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] lg:px-3 text-[length:var(--text-small)] text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-soft)]"
      >
        <Icon name="search" className="size-[1rem]" />
        <span className="hidden lg:inline">Search</span>
        <kbd className="hidden rounded border border-[var(--color-line)] px-1.5 text-[length:var(--text-micro)] text-[var(--color-ink-muted)] xl:inline">Ctrl K</kbd>
        <span className="sr-only">Search the console</span>
      </button>

      <dialog
        ref={dialog}
        aria-label="Search the console"
        onClose={() => {
          setQuery('')
          setActive(0)
          if (!navigatingRef.current && openerRef.current?.isConnected) {
            openerRef.current.focus()
          }
          openerRef.current = null
        }}
        onClick={(event) => {
          if (event.target === dialog.current) close()
        }}
        className="m-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-0 text-[var(--color-ink)] shadow-[var(--shadow-floating)] backdrop:bg-[var(--color-ink)]/50"
      >
        <div onKeyDown={onKeyDown}>
          <div className="flex items-center gap-2 border-b border-[var(--color-line)] px-3">
            <Icon name="search" className="size-[1.125rem] text-[var(--color-ink-muted)]" />
            <input
              ref={input}
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={flat[clampedActive] ? `${listId}-${clampedActive}` : undefined}
              aria-label="Search screens, people, applications and enquiries"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActive(0)
              }}
              placeholder="Search screens, people, applications"
              autoComplete="off"
              className="min-h-[3.25rem] flex-1 bg-transparent text-[length:var(--text-body)] outline-none placeholder:text-[var(--color-ink-muted)]"
            />
            <button type="button" onClick={close} className="inline-flex min-h-[2.75rem] items-center rounded-[var(--radius-md)] px-2.5 text-[length:var(--text-micro)] text-[var(--color-ink-muted)] hover:bg-[var(--color-paper-soft)]">
              Esc
            </button>
          </div>
          <div id={listId} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
            {groups.length === 0 && !busy && <p className="px-2 py-6 text-center text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{query.trim().length < 2 ? 'Type at least two letters to search records.' : 'Nothing found.'}</p>}
            {groups.map((group) => (
              <div key={group.label} role="group" aria-label={group.label} className="mb-1">
                <p className="px-2 pb-1 pt-2 text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">{group.label}</p>
                {group.items.map((item) => {
                  const index = flat.indexOf(item)
                  return (
                    <div
                      key={item.key}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={index === clampedActive}
                      onMouseMove={() => setActive(index)}
                      onClick={() => go(item.href)}
                      className={`flex cursor-pointer flex-col rounded-[var(--radius-md)] px-2 py-2 ${index === clampedActive ? 'bg-[var(--color-signal-wash)]' : ''}`}
                    >
                      <span className="text-[length:var(--text-small)] font-medium [overflow-wrap:anywhere]">{item.title}</span>
                      <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)] [overflow-wrap:anywhere]">{item.subtitle}</span>
                    </div>
                  )
                })}
              </div>
            ))}
            {busy && (
              <p role="status" className="px-2 py-2 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                Searching records
              </p>
            )}
          </div>
        </div>
      </dialog>
    </>
  )
}
