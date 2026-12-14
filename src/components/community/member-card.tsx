import { Avatar, Tag } from '@/components/ui'
import { COMMITMENT_LABELS, type Commitment } from '@/lib/community/cofounder'

export type CardData = {
  name: string
  school: string | null
  graduationYear?: number | null
  roleLabel?: string
  building: string
  lookingFor: string
  commitment: Commitment | null
  areas: string[]
  skills: string[]
  shared?: string[]
  newHere?: boolean
}

/**
 * A member's co-founder card. One component for the directory, the recommended strip and the editor's live preview,
 * so what a member sees while writing is what others will see. It never shows an email or contact detail.
 */
export function MemberCard({ card, headerAction, footer, as: Wrapper = 'div', preview }: { card: CardData; headerAction?: React.ReactNode; footer?: React.ReactNode; as?: 'div' | 'li'; preview?: boolean }) {
  const shared = new Set((card.shared ?? []).map((s) => s.toLowerCase()))
  const meta = [card.roleLabel, card.school, card.graduationYear].filter(Boolean).join(' · ')
  return (
    <Wrapper className="flex h-full min-w-0 flex-col rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar name={card.name} />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-medium leading-snug [overflow-wrap:anywhere]">{card.name}</p>
            {meta && <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)] [overflow-wrap:anywhere]">{meta}</p>}
          </div>
        </div>
        {headerAction}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1">
        {card.newHere && <Tag tone="signal">New here</Tag>}
        {card.commitment && <Tag tone="neutral">{COMMITMENT_LABELS[card.commitment]}</Tag>}
        {shared.size > 0 && <Tag tone="positive">{shared.size === 1 ? '1 thing in common' : `${shared.size} things in common`}</Tag>}
      </div>

      <dl className="mt-3 space-y-2">
        <div>
          <dt className="text-[length:var(--text-small)] font-medium text-[var(--color-ink-soft)]">Building</dt>
          <dd className="text-[var(--color-ink)] [overflow-wrap:anywhere]">{card.building || <span className="text-[var(--color-ink-muted)]">{preview ? 'Write what you are building and it appears here.' : 'Has not written what they are building yet.'}</span>}</dd>
        </div>
        <div>
          <dt className="text-[length:var(--text-small)] font-medium text-[var(--color-ink-soft)]">Looking for in a co-founder</dt>
          <dd className="text-[var(--color-ink)] [overflow-wrap:anywhere]">{card.lookingFor || <span className="text-[var(--color-ink-muted)]">{preview ? 'Describe who you want beside you and it appears here.' : 'Not said yet.'}</span>}</dd>
        </div>
      </dl>

      {(card.areas.length > 0 || card.skills.length > 0) && (
        <ul className="mt-3 flex flex-wrap gap-1" aria-label="Focus areas and skills">
          {card.areas.map((a) => (
            <li key={`a-${a}`}>
              <Tag tone={shared.has(a.toLowerCase()) ? 'positive' : 'archive'}>{a}</Tag>
            </li>
          ))}
          {card.skills.map((s) => (
            <li key={`s-${s}`}>
              <Tag tone={shared.has(s.toLowerCase()) ? 'positive' : 'neutral'}>{s}</Tag>
            </li>
          ))}
        </ul>
      )}
      {footer && <div className="mt-auto pt-4">{footer}</div>}
    </Wrapper>
  )
}
