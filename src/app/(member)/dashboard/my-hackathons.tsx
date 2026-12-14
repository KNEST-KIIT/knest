import Link from 'next/link'
import { Tag } from '@/components/ui'
import type { StatusTone } from '@/components/ui/tag'
import { Icon } from '@/components/ui/icon'
import { formatEventTime } from '@/lib/dates'
import type { MyHackathon } from '@/server/hackathons/mine'

/** What the person should do next, in words, with a tone that is never the only signal. */
function nextStep(h: MyHackathon): { label: string; tone: StatusTone } {
  if (h.status === 'completed') return { label: 'Results are out', tone: 'neutral' }
  if (h.submission === 'disqualified') return { label: 'Project disqualified', tone: 'critical' }
  if (h.submission === 'submitted') return { label: h.status === 'judging' ? 'Being judged' : 'Project submitted', tone: 'positive' }
  if (h.status === 'judging') return { label: 'Submissions closed', tone: 'neutral' }
  if (!h.teamName) return { label: 'Join or start a team', tone: 'caution' }
  return { label: h.submission === 'draft' ? 'Finish and submit your project' : 'Start your project', tone: 'caution' }
}

/** The hackathons a member has registered for, on their dashboard, so their team and deadline are one click away. */
export function MyHackathons({ hackathons }: { hackathons: MyHackathon[] }) {
  return (
    <section aria-labelledby="my-hackathons" className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-[var(--shadow-raised)]">
      <h2 id="my-hackathons" className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-semibold">
        {hackathons.length === 1 ? 'Your hackathon' : 'Your hackathons'}
      </h2>
      <ul className="mt-3 divide-y divide-[var(--color-line)]">
        {hackathons.map((h) => {
          const step = nextStep(h)
          const deadline = h.submissionsCloseAt && h.status !== 'completed' && h.status !== 'judging' && h.submission !== 'submitted' ? h.submissionsCloseAt : null
          return (
            <li key={h.slug}>
              <Link href={`/hackathons/${h.slug}`} className="group flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <span className="min-w-0">
                  <span className="block font-semibold group-hover:underline [overflow-wrap:anywhere]">{h.title}</span>
                  <span className="block text-[length:var(--text-small)] text-[var(--color-ink-muted)] [overflow-wrap:anywhere]">
                    {h.teamName ? `Team ${h.teamName}` : 'No team yet'}
                    {deadline ? ` · Submissions close ${formatEventTime(deadline)}` : ''}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <Tag tone={step.tone}>{step.label}</Tag>
                  <Icon name="arrow-right" className="size-[1rem] text-[var(--color-signal)]" />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
