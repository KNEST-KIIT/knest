import { count, eq } from 'drizzle-orm'
import { APIError, type CollectionConfig } from 'payload'
import { db } from '@/db/client'
import { applications } from '@/db/schema'
import { canWrite, readPublished } from '../access'
import {
  AUDIENCE_OPTIONS,
  FORMAT_OPTIONS,
  SECTOR_OPTIONS,
  STAGE_OPTIONS,
} from '../fields/taxonomy'
import { seoField } from '../fields/seo'
import { slugField } from '../fields/slug'
import { slugify } from '../fields/slugify'

/**
 * Programs are the product of the public site: everything upstream exists to
 * route someone to the right one, and everything downstream starts with
 * applying to one.
 *
 * The field order mirrors the page order in UX_WIREFRAMES.md §4 — fit is
 * established before commitment is asked for — so an editor writing top to
 * bottom produces a page that argues in the right sequence.
 */
export const Programs: CollectionConfig = {
  slug: 'programs',
  versions: { drafts: true },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'stage', 'applicationStatus', 'nextCohortStart', '_status'],
    description: 'Structured paths from idea to venture.',
  },
  access: {
    read: readPublished,
    create: canWrite('programs'),
    update: canWrite('programs'),
    delete: canWrite('programs'),
  },
  hooks: {
    // Applications reference a program by id with no foreign key (the cms and
    // app schemas stay independent), so the database cannot stop a delete that
    // would orphan them. This does (R-04). Unpublish instead.
    beforeDelete: [
      async ({ id }) => {
        const [row] = await db
          .select({ value: count() })
          .from(applications)
          .where(eq(applications.programId, Number(id)))
        if ((row?.value ?? 0) > 0) {
          throw new APIError(
            `This program has ${row!.value} application(s) and cannot be deleted. Unpublish it instead.`,
            409,
            undefined,
            true,
          )
        }
      },
    ],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    slugField('title'),
    {
      name: 'tagline',
      type: 'text',
      required: true,
      maxLength: 120,
      admin: { description: 'One line. What this program does, in plain words.' },
    },

    {
      type: 'tabs',
      tabs: [
        {
          label: 'The page',
          description: 'These sections render in this order, fit before the ask.',
          fields: [
            {
              name: 'whoItsFor',
              label: 'Who it’s for',
              type: 'richText',
              required: true,
              admin: { description: 'First section on the page. Who should apply — and who should not.' },
            },
            { name: 'whatYoullBuild', label: 'What you’ll build', type: 'richText' },
            { name: 'whatYoullGet', label: 'What you’ll get', type: 'richText' },
            {
              name: 'timeline',
              type: 'array',
              labels: { singular: 'Phase', plural: 'Phases' },
              fields: [
                { name: 'label', type: 'text', required: true },
                { name: 'description', type: 'textarea' },
                { name: 'duration', type: 'text', admin: { description: 'e.g. "Weeks 1–3"' } },
              ],
            },
            { name: 'requirements', type: 'richText', label: 'What we ask of you' },
            {
              name: 'faqs',
              label: 'FAQs',
              labels: { singular: 'FAQ', plural: 'FAQs' },
              type: 'array',
              fields: [
                { name: 'question', type: 'text', required: true },
                { name: 'answer', type: 'richText', required: true },
              ],
            },
          ],
        },
        {
          label: 'Who it reaches',
          fields: [
            {
              name: 'stage',
              type: 'select',
              options: [...STAGE_OPTIONS],
              hasMany: true,
              required: true,
              index: true,
              admin: { description: 'Which stages this program accepts. Drives filtering and recommendations.' },
            },
            { name: 'sectors', type: 'select', options: [...SECTOR_OPTIONS], hasMany: true, index: true },
            { name: 'audience', type: 'select', options: [...AUDIENCE_OPTIONS], hasMany: true },
            { name: 'format', type: 'select', options: [...FORMAT_OPTIONS], defaultValue: 'in_person' },
          ],
        },
        {
          label: 'Running it',
          fields: [
            { name: 'duration', type: 'text', admin: { description: 'e.g. "12 weeks"' } },
            { name: 'cohortSize', type: 'number', min: 1 },
            { name: 'nextCohortStart', type: 'date' },
            {
              name: 'applicationStatus',
              type: 'select',
              required: true,
              defaultValue: 'closed',
              index: true,
              options: [
                { label: 'Applications open', value: 'open' },
                { label: 'Opening soon', value: 'opening_soon' },
                { label: 'Closed', value: 'closed' },
                { label: 'Cohort in progress', value: 'in_progress' },
              ],
            },
            {
              name: 'applicationDeadline',
              type: 'date',
              admin: {
                condition: (data) => data?.applicationStatus === 'open',
                description: 'Shown to applicants as both a date and a countdown.',
              },
            },
            {
              name: 'applicationOpensAt',
              type: 'date',
              admin: { condition: (data) => data?.applicationStatus === 'opening_soon' },
            },
            {
              name: 'mentors',
              type: 'relationship',
              relationTo: 'mentors',
              hasMany: true,
              admin: {
                description:
                  'Mentors attached here appear on this program automatically — no need to re-enter them.',
              },
            },
            { name: 'partners', type: 'relationship', relationTo: 'partners', hasMany: true },
          ],
        },
        {
          label: 'Application',
          description:
            'The question set applicants answer. No hardcoded form — add, remove or reorder questions here and the application at /apply reflects it immediately (spec §18).',
          fields: [
            {
              name: 'applicationQuestions',
              type: 'array',
              labels: { singular: 'Question', plural: 'Questions' },
              admin: {
                description:
                  'Each question gets a stable id when created — reordering or editing later never disconnects it from answers already submitted.',
              },
              fields: [
                { name: 'label', type: 'text', required: true },
                { name: 'helpText', type: 'text' },
                {
                  name: 'fieldType',
                  type: 'select',
                  required: true,
                  defaultValue: 'text',
                  options: [
                    { label: 'Short text', value: 'text' },
                    { label: 'Long text', value: 'textarea' },
                    { label: 'Select one', value: 'select' },
                    { label: 'Select multiple', value: 'multiselect' },
                    { label: 'Link (URL)', value: 'url' },
                    { label: 'File upload', value: 'file' },
                  ],
                },
                {
                  name: 'options',
                  type: 'array',
                  admin: {
                    condition: (_, siblingData) =>
                      siblingData?.fieldType === 'select' || siblingData?.fieldType === 'multiselect',
                    description: 'The choices for a select or multi-select question.',
                  },
                  fields: [
                    { name: 'label', type: 'text', required: true },
                    {
                      name: 'value',
                      type: 'text',
                      required: true,
                      admin: {
                        description:
                          'The stable identifier stored on every submitted answer (PHASE-5-6-RETROSPECTIVE.md §13). Auto-filled from the label when left blank — editing the label afterward never changes an answer already on file.',
                      },
                      hooks: {
                        beforeValidate: [
                          ({ value, siblingData }) => {
                            if (value) return value
                            const label = (siblingData as Record<string, unknown> | undefined)?.label
                            return typeof label === 'string' ? slugify(label) : value
                          },
                        ],
                      },
                    },
                  ],
                },
                { name: 'required', type: 'checkbox', defaultValue: true },
                {
                  name: 'maxLength',
                  type: 'number',
                  admin: {
                    condition: (_, siblingData) =>
                      siblingData?.fieldType === 'text' || siblingData?.fieldType === 'textarea',
                    description: 'Optional character limit.',
                  },
                },
              ],
            },
          ],
        },
        { label: 'SEO', fields: [seoField] },
      ],
    },

    { name: 'heroImage', type: 'upload', relationTo: 'media', admin: { position: 'sidebar' } },
    {
      name: 'featured',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Eligible for the homepage.' },
    },
  ],
}
