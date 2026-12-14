import Link from 'next/link'

const ITEMS = [
  { href: '/dashboard/community', label: 'Home', count: 0 },
  { href: '/dashboard/community/members', label: 'Members', count: 0 },
  { href: '/dashboard/community/intros', label: 'Intros', count: 1 },
  { href: '/dashboard/community/messages', label: 'Messages', count: 2 },
] as const

/** The room's section links, with what needs attention written as words next to the name (never colour alone). */
export function CommunityNav({ newIntros, unreadMessages }: { newIntros: number; unreadMessages: number }) {
  const counts = [0, 0, newIntros, unreadMessages]
  return (
    <nav aria-label="Community" className="border-b border-[var(--color-line)] bg-white">
      <ul className="mx-auto flex max-w-5xl flex-wrap gap-x-1 px-4 md:px-8">
        {ITEMS.map((item, i) => {
          const n = counts[i] ?? 0
          return (
            <li key={item.href}>
              <Link href={item.href} className="inline-flex min-h-[44px] items-center gap-2 px-3 text-[length:var(--text-small)] font-medium text-[var(--color-ink)] hover:text-[var(--color-signal)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-signal)]">
                {item.label}
                {n > 0 && (
                  <span className="rounded-[var(--radius-sm)] bg-[var(--color-signal-wash)] px-2 py-0.5 text-[length:var(--text-micro)] font-semibold text-[var(--color-signal-deep)]">
                    {n} new<span className="sr-only"> in {item.label.toLowerCase()}</span>
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
