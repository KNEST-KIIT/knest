import { customType, integer, text, timestamp } from 'drizzle-orm/pg-core'
import { appSchema } from './enums'
import { users } from './users'

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' })

/**
 * A member's profile photo, for the Builder Card. Kept apart from `users` so the session read, which loads that
 * row on every request, never carries image bytes. The upload route re-encodes every photo to a small square
 * WebP and drops its metadata, so what is stored here is never the file the person sent.
 */
export const userPhotos = appSchema.table('user_photos', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  contentType: text('content_type').notNull().default('image/webp'),
  bytes: bytea('bytes').notNull(),
  byteSize: integer('byte_size').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})
