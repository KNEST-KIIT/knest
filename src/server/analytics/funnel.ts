import { and, count, eq, isNotNull, ne, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { analyticsEvents, applications, eventRegistrations, users } from '@/db/schema'

export type FunnelStage = 'acquisition' | 'activation' | 'intent' | 'engagement' | 'outcomes'

/** The funnel stages and events from the original core-loop plan, wired to the real call sites that fire them. */
export const FUNNEL_EVENTS: Record<FunnelStage, string[]> = {
  acquisition: ['landing_view'],
  activation: ['journey_selector_choice', 'signup', 'onboarding_completed'],
  intent: ['program_view', 'application_start', 'application_submit'],
  engagement: ['event_register', 'resource_view', 'startup_view', 'search_query'],
  outcomes: ['application_accepted'],
}

const ACTIVATING_EVENTS = ['application_start', 'event_register', 'startup_view']

/** Real counts, grouped by event name. An event with zero rows simply isn't a key in the result. */
export async function getEventCounts(): Promise<Record<string, number>> {
  const rows = await db
    .select({ event: analyticsEvents.event, value: count() })
    .from(analyticsEvents)
    .groupBy(analyticsEvents.event)

  return Object.fromEntries(rows.map((r) => [r.event, r.value]))
}

/**
 * North Star: a user who (1) completed onboarding, (2) has a journeyStage,
 * and (3) has at least one application_start, event_register, or
 * startup_view event recorded. Computed live from real rows every time,
 * not a stored counter — cheap at this scale, and a stored counter would be
 * one more thing that can silently drift from the truth (spec §46).
 */
export async function getActivatedBuildersCount(): Promise<number> {
  // One aggregate with a semi-join (BE-03). The earlier version pulled every activated user id into Node and bound one
  // parameter per id, which fails past Postgres' 65,535 parameter limit.
  const activating = sql.join(
    ACTIVATING_EVENTS.map((e) => sql`${e}`),
    sql`, `,
  )
  const [row] = await db
    .select({ value: count() })
    .from(users)
    .where(
      and(
        isNotNull(users.onboardingCompletedAt),
        isNotNull(users.journeyStage),
        sql`exists (select 1 from ${analyticsEvents} e where e.user_id = ${users.id} and e.event in (${activating}))`,
      ),
    )

  return row?.value ?? 0
}

/**
 * The same business outcomes counted from the tables that own them. Event rows are best-effort
 * (a blocked script or a dropped request loses one); the tables are the truth, so the dashboard
 * shows both and a gap is visible instead of silently trusted.
 */
export async function getTableTruth(): Promise<Record<string, number>> {
  const [signups, onboarded, started, submitted, accepted, registered] = await Promise.all([
    db.select({ value: count() }).from(users),
    db.select({ value: count() }).from(users).where(isNotNull(users.onboardingCompletedAt)),
    db.select({ value: count() }).from(applications),
    db.select({ value: count() }).from(applications).where(ne(applications.status, 'draft')),
    db.select({ value: count() }).from(applications).where(eq(applications.status, 'accepted')),
    db.select({ value: count() }).from(eventRegistrations),
  ])
  return {
    signup: signups[0]?.value ?? 0,
    onboarding_completed: onboarded[0]?.value ?? 0,
    application_start: started[0]?.value ?? 0,
    application_submit: submitted[0]?.value ?? 0,
    application_accepted: accepted[0]?.value ?? 0,
    event_register: registered[0]?.value ?? 0,
  }
}
