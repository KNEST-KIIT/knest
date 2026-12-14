'use client'

import { Button, ButtonLink, Field, Input, Select } from '@/components/ui'
import { COMMITMENT_LABELS, COMMITMENTS, type DirectoryFilters } from '@/lib/community/cofounder'

/**
 * The directory filters. A client component because `Field` hands its control a render function, and a
 * server page cannot pass a function to a client component (that crashed the directory).
 */
export function MembersFilterForm({ filters, filtered }: { filters: DirectoryFilters; filtered: boolean }) {
  return (
  <form method="get" className="mt-3 grid gap-3 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Filter members">
    <Field label="Skill or focus area" optional>
      {(field) => <Input {...field} name="skill" defaultValue={filters.skill ?? ''} maxLength={60} className="min-w-0" />}
    </Field>
    <Field label="School" optional>
      {(field) => <Input {...field} name="school" defaultValue={filters.school ?? ''} maxLength={60} className="min-w-0" />}
    </Field>
    <Field label="Commitment" optional>
      {(field) => (
        <Select {...field} name="commitment" defaultValue={filters.commitment ?? ''}>
          <option value="">Any</option>
          {COMMITMENTS.map((c) => (
            <option key={c} value={c}>
              {COMMITMENT_LABELS[c]}
            </option>
          ))}
        </Select>
      )}
    </Field>
    <Field label="Looking for" optional hint="Words in what they want in a co-founder.">
      {(field) => <Input {...field} name="lookingFor" defaultValue={filters.lookingFor ?? ''} maxLength={60} className="min-w-0" />}
    </Field>
    <Field label="Order by">
      {(field) => (
        <Select {...field} name="sort" defaultValue={filters.sort}>
          <option value="relevance">Best match, then newest</option>
          <option value="newest">Newest</option>
        </Select>
      )}
    </Field>
    <div className="flex flex-wrap items-end gap-2">
      <Button type="submit">Apply filters</Button>
      {(filtered || filters.sort !== 'relevance') && (
        <ButtonLink href="/dashboard/community/members" variant="ghost">
          Clear
        </ButtonLink>
      )}
    </div>
  </form>
  )
}
