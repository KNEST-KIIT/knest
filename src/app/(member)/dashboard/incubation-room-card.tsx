import { Icon } from '@/components/ui/icon'
import { formatDate } from '@/lib/dates'
import type { MyIncubationRoom } from '@/server/access/member'

/**
 * Where the student stands in the incubator and what that gives them: the room's name, what it is for, its
 * perks and the spaces it opens. It is shown only when staff have placed them in a room that is switched on,
 * so a student is never told about a benefit that has been withdrawn.
 */
export function IncubationRoomCard({ room }: { room: MyIncubationRoom }) {
  return (
    <section aria-labelledby="incubation-room" className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-[var(--shadow-raised)]">
      <p className="text-[length:var(--text-micro)] font-semibold uppercase tracking-widest text-[var(--color-signal)]">Your incubation room</p>
      <h2 id="incubation-room" className="mt-1 font-[family-name:var(--font-display)] text-[length:var(--text-title)] font-semibold leading-tight">
        {room.name}
      </h2>
      {room.summary && <p className="mt-1 max-w-[65ch] text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{room.summary}</p>}

      <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <div>
          <h3 className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">What you get</h3>
          {room.perks.length === 0 ? (
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">The team has not listed perks for this room yet.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1.5">
              {room.perks.map((perk) => (
                <li key={perk} className="flex items-start gap-2 text-[length:var(--text-small)]">
                  <Icon name="check" className="mt-0.5 size-[1rem] text-[var(--color-positive)]" />
                  <span className="[overflow-wrap:anywhere]">{perk}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Spaces you can use</h3>
          {room.spaces.length === 0 ? (
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">No specific spaces come with this room.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {room.spaces.map((space) => (
                <li key={space} className="rounded-full bg-[var(--color-paper-soft)] px-2.5 py-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                  {space}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="mt-4 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">In this room since {formatDate(room.since)}.</p>
    </section>
  )
}
