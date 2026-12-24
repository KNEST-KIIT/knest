'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { EXPERTISE_OPTIONS } from '@/payload/fields/taxonomy'
import { SingleSelect } from '@/components/ui'

/**
 * The primary entry: "I need help with →", not a browsable grid of photos.
 * A single-select, not the multi-filter bar /programs and /startups use —
 * the interaction here is deliberately narrower (pick one need, see who can
 * help), matching the collection's own "I need help with…" design intent.
 */
export function NeedSelect() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const selected = searchParams.get('expertise')

  function select(value: string) {
    const params = new URLSearchParams(searchParams.toString())
    if (value === selected) params.delete('expertise')
    else params.set('expertise', value)
    router.push(`/mentors?${params.toString()}`)
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[length:var(--text-small)] font-medium">I need help with</p>
        {selected && (
          <button
            type="button"
            onClick={() => router.push('/mentors')}
            className="inline-flex min-h-[44px] items-center px-2 text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4"
          >
            Clear selection
          </button>
        )}
      </div>
      <div className="mt-2">
        <SingleSelect label="I need help with" options={[...EXPERTISE_OPTIONS]} value={selected} onChange={select} />
      </div>
    </div>
  )
}
