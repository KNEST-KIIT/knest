import { boolean, index, integer, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { appSchema } from './enums'
import { users } from './users'

/**
 * Room access for students, defined by the staff rather than fixed in code.
 *
 * A room is a place or piece of equipment someone can be cleared to use. An access type is a named bundle of
 * rooms ("Prototyping floor", "Hardware lab and workshop"). A student holds at most one access type, assigned by
 * a staff member with a reason. Rooms and types are never deleted: they are switched off, so history and the
 * audit trail still make sense. Names are unique ignoring case.
 */
export const accessRooms = appSchema.table(
  'access_rooms',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text('name').notNull(),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('access_rooms_name_unique').on(sql`lower(${table.name})`)],
)

export const accessLevels = appSchema.table(
  'access_levels',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text('name').notNull(),
    summary: text('summary'),
    /** The benefits of being in this incubation room, one short line each. Written by the admin. */
    perks: text('perks').array().notNull().default(sql`'{}'::text[]`),
    /** Lower sorts first. New types go to the end. */
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('access_levels_name_unique').on(sql`lower(${table.name})`)],
)

/** Which rooms an access type opens. */
export const accessLevelRooms = appSchema.table(
  'access_level_rooms',
  {
    levelId: text('level_id')
      .notNull()
      .references(() => accessLevels.id, { onDelete: 'cascade' }),
    roomId: text('room_id')
      .notNull()
      .references(() => accessRooms.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.levelId, table.roomId] }), index('access_level_rooms_room_idx').on(table.roomId)],
)

/** The access type a student currently holds. One row per student. */
export const studentAccess = appSchema.table(
  'student_access',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    levelId: text('level_id')
      .notNull()
      .references(() => accessLevels.id, { onDelete: 'restrict' }),
    assignedBy: text('assigned_by').references(() => users.id, { onDelete: 'set null' }),
    assignedAt: timestamp('assigned_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('student_access_level_idx').on(table.levelId)],
)
