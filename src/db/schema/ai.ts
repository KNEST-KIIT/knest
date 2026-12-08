import { boolean, index, jsonb, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { appSchema } from './enums'
import { hackathonEvents, hackathonSubmissions } from './hackathons'
import { users } from './users'

/**
 * Optional AI help for the team. One row, `id = 'default'`. The provider's API key is stored only as ciphertext
 * (AES-256-GCM keyed from the application secret, see secret-box.ts), so a copy of this table cannot be used to
 * call the provider. `keyHint` holds the last four characters, enough to tell which key is set without exposing it.
 * Off by default: nothing is sent to a provider until a super admin turns it on and saves a key.
 */
export const aiSettings = appSchema.table('ai_settings', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull().default('anthropic'),
  model: text('model').notNull(),
  enabled: boolean('enabled').notNull().default(false),
  apiKeyCipher: text('api_key_cipher'),
  keyHint: text('key_hint'),
  updatedBy: text('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
})

/**
 * An AI reviewer's suggested marks for one hackathon submission. Advisory only: it is shown beside the judges'
 * marks, labelled as AI, and never written into `hackathon_scores`, so the ranking stays the judges' decision.
 * `scores` is keyed by the hackathon's criterion ids: { [criterionId]: { score: 1..10, comment } }.
 */
export const hackathonAiReviews = appSchema.table(
  'hackathon_ai_reviews',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    submissionId: text('submission_id')
      .notNull()
      .references(() => hackathonSubmissions.id, { onDelete: 'cascade' }),
    hackathonId: text('hackathon_id')
      .notNull()
      .references(() => hackathonEvents.id, { onDelete: 'cascade' }),
    model: text('model').notNull(),
    scores: jsonb('scores').$type<Record<string, { score: number; comment: string }>>().notNull(),
    summary: text('summary').notNull(),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('hackathon_ai_reviews_submission_idx').on(table.submissionId), index('hackathon_ai_reviews_hackathon_idx').on(table.hackathonId)],
)
