'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/cn'

/** The admin links, with the current page marked for sighted and assistive-tech users alike. */
export function AdminNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Admin" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:gap-4">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative inline-flex min-h-[var(--control-height-lg)] items-center',
              active
                ? 'font-semibold text-[var(--color-ink)] after:absolute after:inset-x-0 after:bottom-1.5 after:h-0.5 after:bg-[var(--color-signal)]'
                : 'text-[var(--color-ink-soft)] hover:text-[var(--color-ink)] hover:underline',
            )}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}
