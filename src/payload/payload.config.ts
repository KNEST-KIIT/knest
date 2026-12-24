import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import sharp from 'sharp'
import { buildConfig } from 'payload'
import { Articles } from './collections/articles'
import { Cohorts } from './collections/cohorts'
import { Events } from './collections/events'
import { Faqs } from './collections/faqs'
import { Founders } from './collections/founders'
import { Infrastructure } from './collections/infrastructure'
import { Media } from './collections/media'
import { Mentors } from './collections/mentors'
import { Metrics } from './collections/metrics'
import { Partners } from './collections/partners'
import { Programs } from './collections/programs'
import { Resources } from './collections/resources'
import { Staff } from './collections/staff'
import { Startups } from './collections/startups'
import { Testimonials } from './collections/testimonials'
import { Homepage } from './globals/homepage'
import { auditGlobalAfterChange, withAudit } from './audit-hooks'
import { expireContentAfterGlobalChange, withContentExpiry } from './revalidate-hooks'
import { databaseSsl } from '../db/ssl'
import { poolSettings } from '../db/pool-settings'
import { s3ClientConfig } from '../server/storage/s3-config'

const dirname = path.dirname(fileURLToPath(import.meta.url))

// `payload migrate` may run a slow schema change; only the request path gets a statement timeout.
const migrating = process.argv.some((arg) => arg === 'migrate' || arg.startsWith('migrate:'))
const poolEnv = migrating ? { ...process.env, DB_STATEMENT_TIMEOUT_MS: '0' } : process.env

export default buildConfig({
  // `admin.user` must point at an auth-enabled collection. Ours is a read-only
  // mirror: real accounts live in app.users (spec §32).
  // Payload owns a separate root document, so its own title suffix is applied once.
  admin: {
    user: Staff.slug,
    // The admin stylesheet dresses the light theme only; an automatic dark theme would show Payload's unstyled look.
    theme: 'light',
    components: {
      graphics: {
        Logo: '@/payload/components/Branding#Logo',
        Icon: '@/payload/components/Branding#Icon',
      },
      beforeNavLinks: ['@/payload/components/Branding#NavBrandHeader'],
      beforeDashboard: ['@/payload/components/BeforeDashboard#BeforeDashboard'],
      afterNavLinks: ['@/payload/components/StaffConsoleLink#StaffConsoleLink'],
      actions: ['@/payload/components/Branding#StudioHeaderActions'],
      logout: {
        Button: '@/payload/components/PayloadLogoutButton#PayloadLogoutButton',
      },
    },
    meta: {
      titleSuffix: ' — KNEST',
    },
  },
  collections: [
    // Grouped by what an editor is actually doing, not alphabetically.
    Programs,
    Cohorts,
    Startups,
    Founders,
    Mentors,
    Partners,
    Events,
    Resources,
    Articles,
    Infrastructure,
    Testimonials,
    Faqs,
    Metrics,
    Media,
    Staff,
  ]
    // The staff mirror is rewritten on every admin request; auditing it would drown the trail.
    .map((c) => (c.slug === 'staff' ? c : withContentExpiry(withAudit(c))))
    .map((c) => ({
    ...c,
    admin: {
      ...c.admin,
      group:
        ['programs', 'cohorts', 'startups', 'founders'].includes(c.slug)
          ? 'Incubator'
          : ['mentors', 'partners', 'infrastructure'].includes(c.slug)
            ? 'Ecosystem'
            : ['events', 'resources', 'articles'].includes(c.slug)
              ? 'Content'
              : ['staff', 'media', 'metrics', 'faqs', 'testimonials'].includes(c.slug)
                ? 'System'
                : 'Other',
    },
  })),
  globals: [{ ...Homepage, hooks: { ...Homepage.hooks, afterChange: [...(Homepage.hooks?.afterChange ?? []), auditGlobalAfterChange, expireContentAfterGlobalChange] } }],
  plugins: [
    // CMS media lives in the same bucket as application documents, under media/. A container's
    // disk is replaced on every deploy, so media on local disk would be lost. With no S3_BUCKET
    // (local development) the plugin is off and Payload keeps its own folder.
    s3Storage({
      enabled: Boolean(process.env.S3_BUCKET),
      collections: { media: { prefix: 'media' } },
      bucket: process.env.S3_BUCKET || '',
      config: s3ClientConfig(process.env),
    }),
  ],
  editor: lexicalEditor(),
  // The site reads the CMS through the local API and the admin uses REST, so nothing needs GraphQL. Leaving
  // it on exposes a second, easy-to-abuse query surface to anonymous visitors.
  graphQL: { disable: true },
  // Bounds how far a relationship query can fan out (the default is 10).
  maxDepth: 3,
  // Media is images for web pages; an unbounded upload is buffered whole in memory.
  upload: { limits: { fileSize: 10 * 1024 * 1024 } },
  // Required for the Media collection's image sizes.
  sharp,
  secret: process.env.PAYLOAD_SECRET || '',
  onInit: async (payload) => {
    const adapter = payload.db as { pool?: { on?: (event: string, fn: (err: Error) => void) => void } } | undefined
    adapter?.pool?.on?.('error', (error) => {
      console.error('[cms-db] idle client error; the pool will replace the connection', error.message)
    })
  },
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    pool: { connectionString: process.env.DATABASE_URL, ssl: databaseSsl(process.env), ...poolSettings(poolEnv) },
    // Payload keeps entirely to `cms`; `app` is Drizzle's (spec §32).
    schemaName: 'cms',
    // The cms schema is created by committed migrations (src/migrations), in every
    // environment, run by `pnpm migrate`. Payload's development-mode auto-push is
    // off: it never ran in production, so a production database could not be
    // created at all (KN-04), and an interactive push cannot run in CI.
    // After changing a collection:  pnpm payload migrate:create <name>
    push: false,
    migrationDir: path.resolve(dirname, '../migrations'),
  }),
})
