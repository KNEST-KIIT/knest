import 'dotenv/config'
import { hash } from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { db, pool } from './client'
import { users } from './schema'
import {
  assertDemoSeedAllowed,
  mayModifyExistingUsers,
  resolveSeedPassword,
} from './seed-policy'
import { getPayload } from 'payload'
import config from '@/payload/payload.config'
import { seedDummy } from './seed-dummy'
import { seedCms } from './seed-cms'

async function upsertUser(input: {
  email: string
  name: string
  password: string
  platformRole: 'student' | 'founder' | 'mentor' | 'investor' | 'alumni' | 'partner' | 'other'
  staffRole?: 'super_admin' | 'program_manager' | 'reviewer' | null
}) {
  const passwordHash = await hash(input.password, 12)
  const existing = await db.query.users.findFirst({ where: eq(users.email, input.email) })

  if (existing && !mayModifyExistingUsers(process.env)) {
    // Never silently rewrite an existing account (KN-07). Opt in with
    // SEED_RESET_EXISTING=true, outside production only.
    return { ...existing, action: 'kept' as const }
  }

  if (existing) {
    await db
      .update(users)
      .set({
        name: input.name,
        passwordHash,
        platformRole: input.platformRole,
        staffRole: input.staffRole ?? null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
    return { ...existing, action: 'updated' as const }
  }

  const [created] = await db
    .insert(users)
    .values({
      email: input.email,
      name: input.name,
      passwordHash,
      platformRole: input.platformRole,
      staffRole: input.staffRole ?? null,
      emailVerified: new Date(),
    })
    .returning()

  return { ...created!, action: 'created' as const }
}

async function seedDemoData() {
  const payload = await getPayload({ config })
  
  console.log('Seeding demo CMS data...')
  
  // Seed infrastructure
  const infrastructureData = [
    { name: 'KIIT Maker Lab', spaceType: 'maker_lab', capacity: 40, summary: 'State-of-the-art 3D printers and CNC machines.', location: 'Campus 3, Ground Floor' },
    { name: 'TBI Co-working Space', spaceType: 'coworking', capacity: 150, summary: 'Flexible desks for early-stage founders.', location: 'Campus 11' },
    { name: 'Digital Media Studio', spaceType: 'digital_studio', capacity: 10, summary: 'Soundproofed studio for podcasting and video.', location: 'Campus 12' },
  ]

  for (const infra of infrastructureData) {
    const existing = await payload.find({ collection: 'infrastructure', where: { slug: { equals: infra.name.toLowerCase().replace(/ /g, '-') } } })
    if (existing.totalDocs === 0) {
      await payload.create({
        collection: 'infrastructure',
        data: {
          name: infra.name,
          slug: infra.name.toLowerCase().replace(/ /g, '-'),
          spaceType: infra.spaceType as any,
          capacity: infra.capacity,
          summary: infra.summary,
          location: infra.location,
          publishedAt: new Date().toISOString(),
          _status: 'published',
        } as any,
      })
    }
  }

  // Seed partners
  const partnersData = [
    { name: 'Example Accelerator (demo)', type: 'investor', description: 'Early-stage scale-up program for startups.', websiteUrl: 'https://example.com' },
    { name: 'Govt of Odisha', type: 'government', description: 'Supporting local innovation hubs.', websiteUrl: 'https://startupodisha.gov.in' }
  ]

  for (const partner of partnersData) {
    const existing = await payload.find({ collection: 'partners', where: { name: { equals: partner.name } } })
    if (existing.totalDocs === 0) {
      await payload.create({
        collection: 'partners',
        data: {
          name: partner.name,
          type: partner.type as any,
          description: partner.description,
          websiteUrl: partner.websiteUrl,
          publishedAt: new Date().toISOString(),
          _status: 'published',
        } as any,
      })
    }
  }

  // Seed startups
  const startupsData = [
    { name: 'AeroDrive', tagline: 'Autonomous drone delivery for rural healthcare.', stage: 'mvp', sector: 'health', featured: true },
    { name: 'FinFlow', tagline: 'API-first payroll for Indian MSMEs.', stage: 'idea', sector: 'fintech', featured: true },
  ]
  const createdStartups = []

  for (const startup of startupsData) {
    const existing = await payload.find({ collection: 'startups', where: { slug: { equals: startup.name.toLowerCase().replace(/ /g, '-') } } })
    if (existing.totalDocs === 0) {
      const doc = await payload.create({
        collection: 'startups',
        data: {
          name: startup.name,
          slug: startup.name.toLowerCase().replace(/ /g, '-'),
          tagline: startup.tagline,
          stage: startup.stage as any,
          sectors: [startup.sector as any],
          featured: startup.featured,
          publishedAt: new Date().toISOString(),
          _status: 'published',
        } as any,
      })
      createdStartups.push(doc)
    } else {
      createdStartups.push(existing.docs[0])
    }
  }

  // Seed mentors
  const mentorsData = [
    { name: 'Sarah Chen', title: 'VP Product', organization: 'Example Co. (demo)', expertise: ['product', 'gtm'], availability: 'limited' },
    { name: 'Rajiv Menon', title: 'Managing Partner', organization: 'Example Capital (demo)', expertise: ['fundraising'], availability: 'unavailable' },
    { name: 'Dr. Alok Verma', title: 'Chief Scientist', organization: 'DeepTech Labs', expertise: ['technology', 'industry'], availability: 'open' },
  ]
  for (const mentor of mentorsData) {
    const slug = mentor.name.toLowerCase().replace(/ /g, '-')
    const existing = await payload.find({ collection: 'mentors', where: { slug: { equals: slug } } })
    if (existing.totalDocs === 0) {
      await payload.create({
        collection: 'mentors',
        data: {
          name: mentor.name,
          slug,
          title: mentor.title,
          organization: mentor.organization,
          expertise: mentor.expertise as any,
          availability: mentor.availability as any,
          publishedAt: new Date().toISOString(),
          _status: 'published',
        } as any,
      })
    }
  }

  // Seed events (Demo Days)
  const eventsData = [
    { title: 'Winter 2026 Demo Day', eventType: 'demo_day', summary: 'Top 10 student ventures pitch to early-stage investors.', daysFromNow: 14 },
    { title: 'Founders Mixer', eventType: 'networking', summary: 'Casual meetup for all KNEST founders.', daysFromNow: 5 },
  ]
  for (const event of eventsData) {
    const slug = event.title.toLowerCase().replace(/ /g, '-')
    const existing = await payload.find({ collection: 'events', where: { slug: { equals: slug } } })
    if (existing.totalDocs === 0) {
      const startsAt = new Date(Date.now() + 86400000 * event.daysFromNow)
      const endsAt = new Date(startsAt.getTime() + 7200000)
      await payload.create({
        collection: 'events',
        data: {
          title: event.title,
          slug,
          eventType: event.eventType as any,
          summary: event.summary,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
          publishedAt: new Date().toISOString(),
          _status: 'published',
        } as any,
      })
    }
  }

  // Seed articles (Founder Stories)
  if (createdStartups.length >= 2) {
    const articlesData = [
      { title: 'Scaling AeroDrive to 10k deliveries', summary: 'How AeroDrive found product market fit in rural logistics.', startup: createdStartups[0]!.id },
      { title: 'The story behind FinFlow', summary: 'From a dorm room idea to processing $1M in payroll.', startup: createdStartups[1]!.id },
    ]
    for (const article of articlesData) {
      const slug = article.title.toLowerCase().replace(/ /g, '-')
      const existing = await payload.find({ collection: 'articles', where: { slug: { equals: slug } } })
      if (existing.totalDocs === 0) {
        await payload.create({
          collection: 'articles',
          data: {
            title: article.title,
            slug,
            summary: article.summary,
            body: { root: { type: 'root', format: '', indent: 0, version: 1, children: [{ children: [{ detail: 0, format: 0, mode: 'normal', style: '', text: 'This is a demo article.', type: 'text', version: 1 }], direction: 'ltr', format: '', indent: 0, type: 'paragraph', version: 1 }] } },
            startup: article.startup,
            publishedAt: new Date().toISOString(),
            _status: 'published',
          } as any,
        })
      }
    }
  }


  // Seed library resources: one of each kind a member will meet, so the library can be reviewed locally.
  // Demo content only. The seed refuses to run against production (assertDemoSeedAllowed).
  const paragraph = (text: string) => ({
    root: {
      type: 'root', direction: 'ltr', format: '', indent: 0, version: 1,
      children: [{ type: 'paragraph', version: 1, direction: 'ltr', format: '', indent: 0, children: [{ type: 'text', version: 1, text, detail: 0, format: 0, mode: 'normal', style: '' }] }],
    },
  })
  const resourcesData = [
    { title: 'What is a startup, really?', format: 'guide', stages: ['exploring'], featured: true, readingMinutes: 6, summary: 'A plain-language start for anyone curious about building something of their own.', body: 'Demo content. A short guide for people who have not picked a problem yet.' },
    { title: 'Ten customer conversations in a week', format: 'video', stages: ['idea', 'validation'], featured: true, readingMinutes: 12, summary: 'How to find ten people, ask good questions and write down what you heard.', externalUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' },
    { title: 'The validation playbook', format: 'playbook', stages: ['idea', 'validation'], featured: false, readingMinutes: 15, summary: 'A step-by-step way to test an idea before you build anything.', body: 'Demo content. Step one is to write down the problem in one sentence.' },
    { title: 'Customer discovery worksheet', format: 'worksheet', stages: ['exploring', 'idea', 'validation'], featured: false, readingMinutes: null, summary: 'A one-page worksheet to prepare and record a customer conversation.', body: 'Demo content. Fill in who you will talk to and what you want to learn.' },
    { title: 'Pitch deck outline', format: 'template', stages: ['mvp', 'early_revenue', 'scaling'], featured: false, readingMinutes: null, summary: 'Ten slides, in order, with a line on what each should answer.', body: 'Demo content. A template for a first investor deck.' },
    { title: 'Reading a term sheet', format: 'article', stages: ['scaling', 'established'], featured: false, readingMinutes: 9, summary: 'An outside article on the terms that matter in a first round.', externalUrl: 'https://example.org/term-sheet' },
  ]
  for (const resource of resourcesData) {
    const slug = resource.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const existing = await payload.find({ collection: 'resources', where: { slug: { equals: slug } } })
    if (existing.totalDocs === 0) {
      await payload.create({
        collection: 'resources',
        data: {
          title: resource.title,
          slug,
          summary: resource.summary,
          format: resource.format,
          stages: resource.stages,
          featured: resource.featured,
          readingMinutes: resource.readingMinutes,
          ...(resource.body ? { body: paragraph(resource.body) } : {}),
          ...(resource.externalUrl ? { externalUrl: resource.externalUrl } : {}),
          _status: 'published',
        } as any,
      })
    }
  }

  console.log('Demo CMS data seeded')
}

async function main() {
  assertDemoSeedAllowed(process.env, 'seed-demo')
  const devPassword = resolveSeedPassword(process.env)

  console.log('Seeding core accounts...')
  
  await upsertUser({
    email: 'admin@knest.local',
    name: 'Admin User',
    password: devPassword,
    platformRole: 'other',
    staffRole: 'super_admin',
  })

  await upsertUser({
    email: 'founder@knest.local',
    name: 'Founder User',
    password: devPassword,
    platformRole: 'founder',
    staffRole: null,
  })

  await upsertUser({
    email: 'investor@knest.local',
    name: 'Investor User',
    password: devPassword,
    platformRole: 'investor',
    staffRole: null,
  })

  // Run existing cms & dummy programs seeds
  await seedCms()
  await seedDummy()

  // Run the new demo data seeder
  await seedDemoData()

  console.log('\nDemo seed complete. You can now log in with admin@knest.local, founder@knest.local, or investor@knest.local.')
  await pool.end()
  process.exit(0)
}

main().catch((error) => {
  console.error('✗ demo seed failed:', error)
  process.exit(1)
})
