import { bigint, index, text, timestamp } from 'drizzle-orm/pg-core'
import { appSchema } from './enums'
import { users } from './users'

/**
 * Second factor for staff accounts (S-03). One row per person who has started
 * enrolling an authenticator app. `confirmedAt` stays null until the person has
 * proved they can produce a code, so a half-finished enrolment never locks anyone
 * out and never counts as a second factor.
 *
 * The TOTP secret is stored only as AES-256-GCM ciphertext (`src/server/auth/mfa/crypto.ts`),
 * keyed from AUTH_SECRET, so a copy of the table is not enough to mint codes.
 */
export const staffMfa = appSchema.table('staff_mfa', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  secretCiphertext: text('secret_ciphertext').notNull(),
  confirmedAt: timestamp('confirmed_at', { mode: 'date', withTimezone: true }),
  /** Highest 30-second step already accepted, so one code cannot be replayed. */
  lastUsedStep: bigint('last_used_step', { mode: 'number' }),
  createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
})

/** Single-use recovery codes. Only a SHA-256 digest is kept. */
export const staffRecoveryCodes = appSchema.table(
  'staff_recovery_codes',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
    usedAt: timestamp('used_at', { mode: 'date', withTimezone: true }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('staff_recovery_codes_user_idx').on(table.userId)],
)
