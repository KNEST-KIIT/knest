import { boolean, date, index, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { appSchema } from './enums'
import { users } from './users'

export const ventureStage = appSchema.enum('venture_stage', ['idea', 'building', 'launched'])
/** The three mini-site layouts a student can choose from. One renderer, so a template is a variant, not a new page. */
export const ventureTemplate = appSchema.enum('venture_template', ['info', 'releasing_soon', 'contact'])
export const ventureStatus = appSchema.enum('venture_status', ['draft', 'published', 'unpublished'])

/**
 * A student's idea, project or startup, with its own public page at /v/<slug>. Everything on it is plain text
 * the student wrote (no HTML), so a page can never carry markup or script. `unpublished` is a takedown by staff:
 * the owner cannot publish it again until staff reinstate it, and the reason is kept.
 */
export const ventures = appSchema.table(
  'ventures',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The address, lower-case. Unique across all ventures. Fixed once the venture has been published, so a shared link keeps working. */
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    tagline: text('tagline').notNull().default(''),
    story: text('story').notNull().default(''),
    stage: ventureStage('stage').notNull().default('idea'),
    template: ventureTemplate('template').notNull().default('info'),
    websiteUrl: text('website_url'),
    /** Shown on the page only when the owner chooses the contact template: they are choosing to make it public. */
    contactEmail: text('contact_email'),
    /** The date a "releasing soon" page counts down to. */
    launchOn: date('launch_on', { mode: 'string' }),
    status: ventureStatus('status').notNull().default('draft'),
    publishedAt: timestamp('published_at', { mode: 'date', withTimezone: true }),
    moderationReason: text('moderation_reason'),
    moderatedBy: text('moderated_by').references(() => users.id, { onDelete: 'set null' }),
    moderatedAt: timestamp('moderated_at', { mode: 'date', withTimezone: true }),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('ventures_slug_unique').on(sql`lower(${table.slug})`), index('ventures_owner_idx').on(table.ownerId), index('ventures_status_idx').on(table.status, table.publishedAt)],
)

/**
 * A student's public profile and portfolio page at /u/<handle>. Opt in: nothing is public until the student
 * publishes it. It shows the name, school, skills and links they already keep on their account, plus a headline
 * and short "about", and lists their published ventures. The profile photo is not shown: photos are private.
 */
export const publicProfiles = appSchema.table(
  'public_profiles',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    handle: text('handle').notNull(),
    headline: text('headline').notNull().default(''),
    about: text('about').notNull().default(''),
    githubUrl: text('github_url'),
    isPublished: boolean('is_published').notNull().default(false),
    createdAt: timestamp('created_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date', withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('public_profiles_handle_unique').on(sql`lower(${table.handle})`)],
)
