'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, m } from 'framer-motion'
import { Avatar } from '@/components/ui/avatar'
import { Logo } from '@/components/ui/logo'
import { LogoutButton } from '@/components/layout/logout-button'
import { cn } from '@/lib/cn'
import { drawerPanel, navMarker, popover, scrim } from '@/lib/motion'
import { Icon } from './icons'
import type { ShellNavItem, ShellNavSection } from './nav-config'

export type ShellUser = {
  name: string
  email: string
  image: string | null
  /** "Founder · Building an MVP". */
  identity: string
  isStaff: boolean
}

const RAIL_KEY = 'knest.rail-collapsed'

const railListeners = new Set<() => void>()
// The choice made on this page, used when storage is blocked so the button still works until the page reloads.
let railChoice: boolean | null = null

function readRail(): boolean {
  if (railChoice !== null) return railChoice
  try {
    return window.localStorage.getItem(RAIL_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Whether the desktop rail is folded down to icons. The choice is a per-browser convenience kept in local
 * storage. The server and the first client render are always the open rail, so hydration matches; storage
 * that is blocked just means the rail starts open each time (the choice then lasts until the page reloads).
 */
function useRailCollapsed(): [boolean, () => void] {
  const stored = useSyncExternalStore(
    (listener) => {
      railListeners.add(listener)
      window.addEventListener('storage', listener)
      return () => {
        railListeners.delete(listener)
        window.removeEventListener('storage', listener)
      }
    },
    readRail,
    () => false,
  )
  const toggle = () => {
    railChoice = !stored
    try {
      window.localStorage.setItem(RAIL_KEY, stored ? '0' : '1')
    } catch {
      // storage unavailable: nothing to persist
    }
    railListeners.forEach((listener) => listener())
  }
  return [stored, toggle]
}

function useIsActive() {
  const pathname = usePathname()
  return (item: ShellNavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)
}

/** The rail and the drawer share one list, so a destination can never exist in one and not the other. */
function NavList({ sections, onNavigate, collapsed = false, scope }: { sections: ShellNavSection[]; onNavigate?: () => void; collapsed?: boolean; scope: string }) {
  const isActive = useIsActive()
  return (
    <div className="flex flex-col gap-4">
      {sections.map((section) => (
        <div key={section.label}>
          {collapsed ? (
            // A thin rule keeps the groups apart when the labels are hidden; the label stays for screen readers.
            <p className="mx-3 mb-1 border-t border-white/15 pt-1">
              <span className="sr-only">{section.label}</span>
            </p>
          ) : (
            <p className="px-3 pb-1 text-[length:var(--text-micro)] font-semibold uppercase tracking-[0.12em] text-[var(--color-paper)]/70">
              {section.label}
            </p>
          )}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = isActive(item)
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'relative isolate flex min-h-[2.5rem] items-center gap-2 rounded-[var(--radius-md)] text-[length:var(--text-small)] font-medium',
                      collapsed ? 'mx-[0.375rem] justify-center px-0' : 'mx-2 px-2',
                      'text-[var(--color-paper)]/80 transition-colors duration-200 motion-reduce:transition-none',
                      'hover:bg-white/10 hover:text-[var(--color-paper)]',
                      'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-paper)]',
                      // The active marker is a bar and a heavier weight as well as a lighter fill, so it never rests on colour alone.
                      active && 'font-semibold text-[var(--color-paper)]',
                    )}
                  >
                    {active && (
                      // One marker that glides between destinations instead of blinking off one and on the other.
                      <m.span layoutId={`nav-marker-${scope}`} transition={navMarker} aria-hidden="true" className="absolute inset-0 -z-10 rounded-[var(--radius-md)] bg-white/15">
                        <span className={cn('absolute inset-y-2 w-[3px] rounded-full bg-[var(--color-signal-on-ink)]', collapsed ? '-left-[0.375rem]' : '-left-2')} />
                      </m.span>
                    )}
                    <Icon name={item.icon} />
                    <span className={collapsed ? 'sr-only' : undefined}>{item.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function Identity({ user }: { user: ShellUser }) {
  return (
    <Link
      href="/dashboard/account"
      className="mx-2 flex items-center gap-2 rounded-[var(--radius-md)] px-2 py-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-paper)]"
    >
      <Avatar name={user.name} src={user.image} size="xs" />
      <span className="min-w-0">
        <span className="block truncate font-[family-name:var(--font-display)] text-[length:var(--text-small)] text-[var(--color-paper)]">{user.name}</span>
        <span className="block truncate text-[length:var(--text-micro)] text-[var(--color-paper)]/70">{user.identity}</span>
      </span>
    </Link>
  )
}

function AccountMenu({ user }: { user: ShellUser }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const link =
    'flex min-h-[2.5rem] items-center gap-2 rounded-[var(--radius-md)] px-2 text-[length:var(--text-small)] text-[var(--color-ink)] hover:bg-[var(--color-paper-soft)]'

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[2.75rem] items-center gap-2 rounded-[var(--radius-md)] px-1 hover:bg-[var(--color-paper-soft)]"
      >
        <Avatar name={user.name} src={user.image} size="xs" />
        <span className="hidden max-w-[10rem] truncate text-[length:var(--text-small)] font-medium lg:block">{user.name}</span>
        <Icon name="chevron" className="hidden size-[1rem] text-[var(--color-ink-muted)] sm:block" />
        <span className="sr-only">Account menu</span>
      </button>
      <AnimatePresence>
      {open && (
        <m.div
          id="account-menu"
          variants={popover}
          initial="initial"
          animate="animate"
          exit="exit"
          style={{ transformOrigin: 'top right' }}
          className="absolute right-0 z-50 mt-1 w-[18rem] max-w-[calc(100vw-1.5rem)] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-1 shadow-[var(--shadow-floating)]"
        >
          <div className="px-2 py-2">
            <p className="font-[family-name:var(--font-display)] text-[length:var(--text-body)]">{user.name}</p>
            <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)] [overflow-wrap:anywhere]">{user.email}</p>
            <p className="mt-1 text-[length:var(--text-micro)] text-[var(--color-ink-soft)]">{user.identity}</p>
          </div>
          <ul className="border-t border-[var(--color-line)] pt-1">
            <li>
              <Link href="/dashboard/account" className={link} onClick={() => setOpen(false)}>
                <Icon name="user" /> Profile and account
              </Link>
            </li>
            {user.isStaff && (
              <li>
                <Link href="/admin/overview" className={link} onClick={() => setOpen(false)}>
                  <Icon name="shield" /> Staff console
                </Link>
              </li>
            )}
            <li>
              <Link href="/contact" className={link} onClick={() => setOpen(false)}>
                <Icon name="help" /> Help and contact
              </Link>
            </li>
            <li>
              <a href="/?public=1" target="_blank" rel="noreferrer" className={link}>
                <Icon name="external" /> View public site
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          </ul>
          <div className="border-t border-[var(--color-line)] px-2 py-2 text-[length:var(--text-small)]">
            <LogoutButton className="min-h-[2.5rem] font-medium text-[var(--color-ink)] hover:underline" />
          </div>
        </m.div>
      )}
      </AnimatePresence>
    </div>
  )
}

function Drawer({ user, sections, navLabel, onClose }: { user: ShellUser; sections: ShellNavSection[]; navLabel: string; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeButton.current?.focus()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      onClose()
      return
    }
    if (event.key !== 'Tab' || !panel.current) return
    // Keep focus inside the open drawer: wrap from the last focusable element to the first and back.
    const focusable = panel.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="fixed inset-0 z-50 lg:hidden" onKeyDown={onKeyDown}>
      <m.button variants={scrim} initial="initial" animate="animate" exit="exit" type="button" aria-label="Close menu" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-[var(--color-ink)]/60" />
      <m.div
        variants={drawerPanel}
        initial="initial"
        animate="animate"
        exit="exit"
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className="absolute inset-y-0 left-0 flex w-[min(20rem,calc(100vw-3rem))] flex-col overflow-y-auto bg-[var(--color-paper-invert)] pb-[max(1rem,env(safe-area-inset-bottom))] text-[var(--color-paper)]"
      >
        <div className="flex h-[3.5rem] items-center justify-between px-3">
          <Logo inverted size="sm" />
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            className="flex size-[2.75rem] items-center justify-center rounded-[var(--radius-md)] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[var(--color-paper)]"
          >
            <Icon name="close" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>
        <Identity user={user} />
        <nav aria-label={navLabel} className="mt-4 flex-1">
          <NavList sections={sections} onNavigate={onClose} scope="drawer" />
        </nav>
      </m.div>
    </div>
  )
}

export function AppChrome({
  user,
  sections,
  unreadCount,
  homeHref = '/dashboard',
  areaLabel,
  navLabel = 'Primary',
  headerExtra,
  children,
}: {
  user: ShellUser
  sections: ShellNavSection[]
  unreadCount: number
  /** Where the logo goes: the member's home, or the staff console's. */
  homeHref?: string
  /** A visible tag (for example "Staff console") so a different area is never mistaken for the member's own. */
  areaLabel?: string
  /** The accessible name of the main navigation: "Primary" for members, "Admin" for the staff console. */
  navLabel?: string
  /** Something that belongs in the top bar beside the bell, such as the staff search. */
  headerExtra?: React.ReactNode
  children: React.ReactNode
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  const openDrawer = (event: React.MouseEvent<HTMLElement>) => {
    opener.current = event.currentTarget
    setDrawerOpen(true)
  }
  const closeDrawer = () => {
    setDrawerOpen(false)
    // Hand focus back to whatever opened the drawer so keyboard users keep their place. The drawer is still
    // mounted and holds focus at this moment, so the move happens after React has removed it (N7).
    const target = opener.current
    requestAnimationFrame(() => target?.isConnected && target.focus())
  }
  const isActive = useIsActive()
  const tabs = sections.flatMap((s) => s.items).filter((item) => item.tab)
  const unreadLabel = unreadCount > 0 ? `, ${unreadCount} unread` : ''

  const [collapsed, toggleRail] = useRailCollapsed()

  return (
    <div
      className={cn(
        // The rail eases between its two widths; with reduced motion it snaps.
        'app-density min-h-dvh bg-[var(--color-paper)] text-[var(--color-ink)] lg:grid lg:transition-[grid-template-columns] lg:duration-200 lg:ease-out motion-reduce:lg:transition-none',
        collapsed ? 'lg:grid-cols-[4.5rem_minmax(0,1fr)]' : 'lg:grid-cols-[15rem_minmax(0,1fr)]',
      )}
    >
      {/* Rail: desktop only. Ink surface with a brass hairline marks this as the product, not the marketing site.
          The member's name and photo live in the account menu in the top bar, so the rail does not repeat them. */}
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto overflow-x-hidden bg-[var(--color-paper-invert)] text-[var(--color-paper)] shadow-[inset_-1px_0_0_var(--color-archive)] lg:flex">
        <div className={cn('flex h-[3.5rem] shrink-0 items-center border-b border-white/10', collapsed ? 'justify-center px-1' : 'px-4')}>
          <Link href={homeHref} aria-label="KNEST home" className="focus-visible:outline-2 focus-visible:outline-[var(--color-paper)]">
            {collapsed ? (
              <span
                aria-hidden="true"
                className="inline-flex size-[2.25rem] items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-archive)]/50 bg-white/10 font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-bold tracking-tight text-[var(--color-paper)]"
              >
                k<span className="text-[var(--color-signal-on-ink)]">.</span>
              </span>
            ) : (
              <Logo inverted size="sm" />
            )}
          </Link>
        </div>
        <nav id="app-nav" aria-label={navLabel} className="mt-3 flex-1 pb-4">
          <NavList sections={sections} collapsed={collapsed} scope="rail" />
        </nav>
        {!collapsed && (
          <p className="border-t border-white/10 px-4 py-3 text-[length:var(--text-micro)] text-[var(--color-paper)]/70">
            <Link href="/privacy" className="underline-offset-4 hover:underline">Privacy</Link>
            {' · '}
            <Link href="/terms" className="underline-offset-4 hover:underline">Terms</Link>
          </p>
        )}
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-[3.5rem] items-center gap-2 border-b border-[var(--color-line)] bg-[var(--color-paper)] px-3 lg:px-6">
          <button
            type="button"
            onClick={openDrawer}
            aria-haspopup="dialog"
            className="flex size-[2.75rem] shrink-0 items-center justify-center rounded-[var(--radius-md)] hover:bg-[var(--color-paper-soft)] focus-visible:outline-2 focus-visible:outline-[var(--color-signal)] lg:hidden"
          >
            <Icon name="menu" />
            <span className="sr-only">Open menu</span>
          </button>
          <button
            type="button"
            onClick={toggleRail}
            aria-expanded={!collapsed}
            aria-controls="app-nav"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden size-[2.75rem] shrink-0 items-center justify-center rounded-[var(--radius-md)] hover:bg-[var(--color-paper-soft)] focus-visible:outline-2 focus-visible:outline-[var(--color-signal)] lg:flex"
          >
            <Icon name="menu" />
            <span className="sr-only">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
          </button>
          <Link
            href={homeHref}
            aria-label="KNEST home"
            className={cn(
              'shrink-0',
              collapsed ? 'block' : areaLabel ? 'hidden md:block lg:hidden' : 'lg:hidden',
            )}
          >
            <Logo size="sm" />
          </Link>
          {areaLabel && (
            <span className="ml-1 shrink-0 whitespace-nowrap rounded-full border border-[var(--color-archive)] bg-[var(--color-archive-soft)] px-2 py-0.5 text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-archive)]">
              {/* Short on phones so the bar fits; the full name stays available to screen readers. */}
              <span aria-hidden="true" className="xl:hidden">Staff</span>
              <span aria-hidden="true" className="hidden xl:inline">{areaLabel}</span>
              <span className="sr-only">{areaLabel}</span>
            </span>
          )}
          <div className="ml-auto flex min-w-0 items-center gap-1">
            {headerExtra}
            <Link
              href="/dashboard/notifications"
              className="relative flex size-[2.75rem] items-center justify-center rounded-[var(--radius-md)] hover:bg-[var(--color-paper-soft)]"
            >
              <Icon name="bell" />
              <span className="sr-only">Notifications{unreadLabel}</span>
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 top-0 flex h-[1rem] min-w-[1rem] items-center justify-center rounded-full bg-[var(--color-signal)] px-[0.25rem] text-[length:var(--text-micro)] font-semibold leading-none text-white"
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
            <AccountMenu user={user} />
          </div>
        </header>

        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>

        {/* A short, quiet end to the page: not the marketing footer. */}
        <footer className="border-t border-[var(--color-line)] px-3 py-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] text-[length:var(--text-small)] text-[var(--color-ink-muted)] lg:px-6 lg:pb-4">
          KNEST, KIIT University.{' '}
          <Link href="/contact" className="underline underline-offset-4 hover:text-[var(--color-ink)]">Need help?</Link>
        </footer>
      </div>

      {/* Tab bar: phones and tablets. Four everyday destinations; the rest sit behind More. */}
      <nav
        aria-label="Quick links"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[var(--color-line-invert)] bg-[var(--color-paper-invert)] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {tabs.map((item) => {
          const active = isActive(item)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex min-h-[3.5rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[length:var(--text-micro)] text-[var(--color-paper)]/80',
                'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-paper)]',
                active && 'font-semibold text-[var(--color-paper)]',
              )}
            >
              {active && <m.span layoutId="tab-marker" transition={navMarker} aria-hidden="true" className="absolute inset-x-3 top-[0.1875rem] h-[0.1875rem] rounded-full bg-[var(--color-signal-on-ink)]" />}
              <Icon name={item.icon} />
              <span aria-hidden="true" className="max-w-full truncate px-0.5 text-[0.6875rem] tracking-tight">{item.shortLabel ?? item.label}</span>
              <span className="sr-only">{item.label}</span>
            </Link>
          )
        })}
        <button
          type="button"
          onClick={openDrawer}
          aria-haspopup="dialog"
          className="flex min-h-[3.5rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[length:var(--text-micro)] text-[var(--color-paper)]/80 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-paper)]"
        >
          <Icon name="more" />
          More
        </button>
      </nav>

      <AnimatePresence>{drawerOpen && <Drawer user={user} sections={sections} navLabel={navLabel} onClose={closeDrawer} />}</AnimatePresence>
    </div>
  )
}
