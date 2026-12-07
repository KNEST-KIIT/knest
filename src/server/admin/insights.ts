import { and, count, eq, inArray, isNotNull, min, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { applicationDocuments, applications, emailOutbox, enquiries } from '@/db/schema'
import { canAccessArea, type StaffRole } from '@/server/auth/roles'

/** Days in each comparison window. The series covers two windows so the change against the previous one is computed from the same query. */
const WINDOW = 30

export type Trend = {
  /** The last WINDOW days, oldest first, one count per day (India time, where every member is). */
  series: number[]
  total: number
  previousTotal: number
  /** Percent change against the previous window, or null when the previous window had nothing to compare. */
  change: number | null
}

export type Insights = {
  /** Present only for the areas this role may open; the rest are left out, not zeroed. */
  signups?: Trend
  submissions?: Trend
  /** Applications by stage, in pipeline order. */
  funnel?: { label: string; value: number; tone: 'signal' | 'positive' | 'caution' | 'critical' | 'neutral' }[]
  oldestWaitingSince?: Date | null
  health?: { mailDead: number; mailPending: number; documentsNeedingDecision: number; enquiriesNew: number }
}

/** A table and timestamp column that may be charted. A fixed list: nothing here comes from a request. */
const SERIES_SOURCES = {
  signups: { table: 'app.users', column: 'created_at' },
  submissions: { table: 'app.applications', column: 'submitted_at' },
} as const

async function trend(source: keyof typeof SERIES_SOURCES): Promise<Trend> {
  const { table, column } = SERIES_SOURCES[source]
  const result = await db.execute(
    sql`
      select to_char(d, 'YYYY-MM-DD') as day, count(t.${sql.raw(column)})::int as n
      from generate_series(
        date_trunc('day', now() at time zone 'Asia/Kolkata') - make_interval(days => ${WINDOW * 2 - 1}),
        date_trunc('day', now() at time zone 'Asia/Kolkata'),
        interval '1 day'
      ) as d
      left join ${sql.raw(table)} t
        on t.${sql.raw(column)} >= now() - make_interval(days => ${WINDOW * 2 + 1})
       and date_trunc('day', t.${sql.raw(column)} at time zone 'Asia/Kolkata') = d
      group by d
      order by d
    `,
  )
  const counts = (result.rows as { n: number }[]).map((row) => Number(row.n))
  const previous = counts.slice(0, WINDOW)
  const current = counts.slice(WINDOW)
  const total = current.reduce((sum, n) => sum + n, 0)
  const previousTotal = previous.reduce((sum, n) => sum + n, 0)
  return { series: current, total, previousTotal, change: previousTotal > 0 ? ((total - previousTotal) / previousTotal) * 100 : null }
}

/** The figures behind the staff overview. Every number is counted from the live records and only for areas the role may open. */
export async function getInsights(role: StaffRole): Promise<Insights> {
  const out: Insights = {}
  const jobs: Promise<void>[] = []

  if (canAccessArea(role, 'users')) {
    jobs.push(trend('signups').then((value) => void (out.signups = value)))
  }

  if (canAccessArea(role, 'applications')) {
    jobs.push(trend('submissions').then((value) => void (out.submissions = value)))
    jobs.push(
      db
        .select({ status: applications.status, value: count() })
        .from(applications)
        .where(inArray(applications.status, ['submitted', 'under_review', 'shortlisted', 'interview', 'waitlisted', 'accepted', 'rejected']))
        .groupBy(applications.status)
        .then((rows) => {
          const by = Object.fromEntries(rows.map((r) => [r.status, r.value])) as Record<string, number>
          out.funnel = [
            { label: 'Submitted', value: by.submitted ?? 0, tone: 'caution' },
            { label: 'Under review', value: by.under_review ?? 0, tone: 'signal' },
            { label: 'Shortlisted', value: by.shortlisted ?? 0, tone: 'signal' },
            { label: 'Interview', value: by.interview ?? 0, tone: 'signal' },
            { label: 'Waitlisted', value: by.waitlisted ?? 0, tone: 'neutral' },
            { label: 'Accepted', value: by.accepted ?? 0, tone: 'positive' },
            { label: 'Not selected', value: by.rejected ?? 0, tone: 'neutral' },
          ]
        }),
    )
    jobs.push(
      db
        .select({ since: min(applications.submittedAt) })
        .from(applications)
        .where(and(eq(applications.status, 'submitted'), isNotNull(applications.submittedAt)))
        .then(([row]) => void (out.oldestWaitingSince = row?.since ?? null)),
    )
  }

  const mail = canAccessArea(role, 'mail')
  const documents = canAccessArea(role, 'documents')
  const enquiryArea = canAccessArea(role, 'enquiries')
  if (mail || documents || enquiryArea) {
    const health = { mailDead: 0, mailPending: 0, documentsNeedingDecision: 0, enquiriesNew: 0 }
    out.health = health
    if (mail) {
      jobs.push(
        db
          .select({ status: emailOutbox.status, value: count() })
          .from(emailOutbox)
          .where(inArray(emailOutbox.status, ['dead', 'pending']))
          .groupBy(emailOutbox.status)
          .then((rows) => {
            for (const row of rows) {
              if (row.status === 'dead') health.mailDead = row.value
              else health.mailPending = row.value
            }
          }),
      )
    }
    if (documents) {
      jobs.push(
        db
          .select({ value: count() })
          .from(applicationDocuments)
          .where(inArray(applicationDocuments.scanStatus, ['infected', 'unscannable', 'scan_error']))
          .then(([row]) => void (health.documentsNeedingDecision = row?.value ?? 0)),
      )
    }
    if (enquiryArea) {
      jobs.push(
        db
          .select({ value: count() })
          .from(enquiries)
          .where(eq(enquiries.status, 'new'))
          .then(([row]) => void (health.enquiriesNew = row?.value ?? 0)),
      )
    }
  }

  await Promise.all(jobs)
  return out
}
