'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ButtonLink, Logo } from '@/components/ui'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/cn'
import { LogoutButton } from './logout-button'

export type NavItem = { href: string; label: string; exact?: boolean }

const NAV: NavItem[] = [
  { href: '/programs', label: 'Programs' },
  { href: '/startups', label: 'Startups' },
  { href: '/mentors', label: 'Mentors' },
  { href: '/events', label: 'Events' },
  { href: '/ecosystem', label: 'Ecosystem' },
  { href: '/about', label: 'About' },
]

/** Segment-aware, so /events matches /events/x but never /events-archive. */
function isActive(pathname: string, item: NavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)
}

export function SiteHeader({
  signedIn = false,
  unreadCount = 0,
  nav = NAV,
}: {
  signedIn?: boolean
  unreadCount?: number
  /** Signed-in members get their own destinations instead of the marketing links. */
  nav?: NavItem[]
}) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const pathname = usePathname()
  const panelRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  // The header only gains its border once the page has moved, so the hero
  // meets the top of the viewport with nothing drawn across it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Close the mobile drawer when the route changes. Resetting UI state on
  // navigation is the point of this effect, so the rule is waived here only.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOpen(false), [pathname])

  // While the mobile panel is open it is the only thing on screen, so the page
  // behind it must not scroll and Escape must close it.
  useEffect(() => {
    if (!open) return
    const desktop = window.matchMedia('(min-width: 1280px)')
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false)
    }
    closeOnDesktop()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        toggleRef.current?.focus()
      }
      if (e.key === 'Tab') {
        const targets = [toggleRef.current, ...Array.from(panelRef.current?.querySelectorAll<HTMLElement>('a, button') ?? [])]
          .filter((target): target is HTMLElement => Boolean(target))
        const first = targets[0]
        const last = targets.at(-1)
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last?.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first?.focus()
        }
      }
    }
    const previousOverflow = document.body.style.overflow
    document.addEventListener('keydown', onKey)
    desktop.addEventListener('change', closeOnDesktop)
    document.body.style.overflow = 'hidden'
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      desktop.removeEventListener('change', closeOnDesktop)
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  return (
    <header
      className={cn(
        'sticky top-0 z-50 w-full transition-colors duration-200 motion-reduce:transition-none bg-[var(--color-paper)]',
        scrolled || open
          ? 'border-b border-[var(--color-line)]'
          : 'border-b border-transparent',
      )}
    >
      <div className="flex h-[4.5rem] w-full items-center justify-between px-4 sm:px-6 md:px-8 lg:px-6 xl:px-12 2xl:px-16">
        {/* Left: Brand Logo & Navigation balanced together */}
        <div className="flex items-center gap-3 xl:gap-5 shrink-0">
          <Link
            href="/"
            className="flex items-center group focus-visible:outline-[var(--color-signal)] shrink-0"
            aria-label="KNEST Home"
          >
            <Logo size="md" />
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-3 2xl:gap-5 xl:flex">
            {nav.map((item) => {
              const active = isActive(pathname, item)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex items-center min-h-[2.25rem] px-1 text-sm font-medium transition-colors whitespace-nowrap',
                    active
                      ? 'text-[var(--color-ink)] font-semibold after:absolute after:bottom-0 after:inset-x-0 after:h-0.5 after:bg-[var(--color-signal)]'
                      : 'text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]',
                  )}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </div>

        {/* Right: Search, Log In and Start Building CTA */}
        <div className="hidden items-center gap-2 xl:flex shrink-0">
          <Link
            href="/search"
            aria-label="Search site"
            title="Search"
            className="inline-flex size-[2.5rem] items-center justify-center rounded-[var(--radius-md)] text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] hover:bg-[var(--color-ink)]/[0.04] transition-colors shrink-0"
          >
            <Icon name="search" className="size-[1.125rem]" />
          </Link>
          {signedIn ? (
            <>
              <div className="relative shrink-0">
                <ButtonLink
                  href="/dashboard"
                  size="sm"
                  className="whitespace-nowrap"
                  aria-label={unreadCount > 0 ? `Dashboard — ${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : undefined}
                >
                  Dashboard
                </ButtonLink>
                {unreadCount > 0 && (
                  <span
                    aria-hidden
                    className="absolute -right-1.5 -top-1.5 flex size-[1.125rem] items-center justify-center rounded-full bg-[var(--color-signal)] text-[length:var(--text-micro)] font-medium text-white"
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </div>
              <Link href="/dashboard/account" className="px-2 text-sm font-medium text-[var(--color-ink-soft)] hover:underline">Account</Link>
              <LogoutButton className="inline-flex min-h-[2.25rem] items-center whitespace-nowrap rounded-[var(--radius-md)] px-3 text-sm font-medium text-[var(--color-ink-soft)] transition-colors hover:bg-[var(--color-ink)]/[0.04] hover:text-[var(--color-ink)]" />
            </>
          ) : (
            <>
              <Link
                href="/contact"
                className="inline-flex items-center min-h-[2.25rem] px-3 text-sm font-medium text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] transition-colors rounded-[var(--radius-md)] hover:bg-[var(--color-ink)]/[0.04] whitespace-nowrap shrink-0"
              >
                Contact
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center min-h-[2.25rem] px-3 text-sm font-medium text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] transition-colors rounded-[var(--radius-md)] hover:bg-[var(--color-ink)]/[0.04] whitespace-nowrap shrink-0"
              >
                Log in
              </Link>
              <ButtonLink href="/signup" size="sm" className="whitespace-nowrap shrink-0">
                Start building
              </ButtonLink>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 xl:hidden shrink-0">
          <Link
            href="/search"
            aria-label="Search site"
            className="flex size-[2.75rem] shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--color-ink)] hover:bg-[var(--color-ink)]/[0.04] transition-colors"
          >
            <Icon name="search" className="size-[1.25rem]" />
          </Link>
          <button
            ref={toggleRef}
            type="button"
            className="-mr-1 flex size-[2.75rem] shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--color-ink)] hover:bg-[var(--color-ink)]/[0.04] transition-colors"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
            <span aria-hidden className="flex w-[1.5rem] flex-col gap-[0.375rem]">
              <span
                className={cn(
                  'h-0.5 w-full bg-[var(--color-ink)] transition-transform',
                  open && 'translate-y-2 rotate-45',
                )}
              />
              <span
                className={cn('h-0.5 w-full bg-[var(--color-ink)] transition-opacity', open && 'opacity-0')}
              />
              <span
                className={cn(
                  'h-0.5 w-full bg-[var(--color-ink)] transition-transform',
                  open && '-translate-y-2 -rotate-45',
                )}
              />
            </span>
          </button>
        </div>
      </div>

      {open && (
        <div
          ref={panelRef}
          id="mobile-nav"
          className="absolute inset-x-0 top-full z-50 flex h-[calc(100dvh-4.5rem)] flex-col bg-[var(--color-paper)] xl:hidden"
        >
          <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto px-6 py-6">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(pathname, item) ? 'page' : undefined}
                className="border-b border-[var(--color-line)] py-4 font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-bold"
              >
                {item.label}
              </Link>
            ))}
            {!signedIn && (
              <Link
                href="/contact"
                aria-current={pathname === '/contact' ? 'page' : undefined}
                className="border-b border-[var(--color-line)] py-4 font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-bold"
              >
                Contact
              </Link>
            )}
          </nav>
          {/* Pinned inside the safe area so it clears the home indicator. */}
          <div className="flex flex-col gap-3 border-t border-[var(--color-line)] px-6 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {signedIn ? (
              <>
                <ButtonLink
                  href="/dashboard"
                  size="lg"
                  fullWidth
                  aria-label={unreadCount > 0 ? `Dashboard — ${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : undefined}
                >
                  Dashboard{unreadCount > 0 && ` (${unreadCount > 9 ? '9+' : unreadCount})`}
                </ButtonLink>
                <Link href="/dashboard/account" className="py-2 text-center font-medium">Account</Link>
                <LogoutButton className="inline-flex h-12 w-full items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-line-strong)] text-base font-medium text-[var(--color-ink)]" />
              </>
            ) : (
              <>
                <ButtonLink href="/signup" size="lg" fullWidth>
                  Start building
                </ButtonLink>
                <ButtonLink href="/login" variant="secondary" size="lg" fullWidth>
                  Log in
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
