import { z } from 'zod'

import { ENQUIRY_TOPICS, MAX_ENQUIRY_MESSAGE } from './constants'
export { ENQUIRY_TOPICS, MAX_ENQUIRY_MESSAGE }

const text = (min: number, max: number, field: string) =>
  z
    .string({ error: `${field} is required.` })
    .trim()
    .min(min, `${field} is too short.`)
    .max(max, `${field} is too long.`)

/**
 * `website` is a honeypot: a field no person sees or fills in. A value there means a bot, and the
 * message is dropped without telling it so.
 */
export const enquirySchema = z.object({
  name: text(2, 100, 'Name'),
  email: z.string({ error: 'Email is required.' }).trim().toLowerCase().email('That doesn’t look like an email address.').max(254),
  topic: z.enum(ENQUIRY_TOPICS.map((t) => t.value) as [string, ...string[]], { error: 'Choose what this is about.' }),
  message: text(10, MAX_ENQUIRY_MESSAGE, 'Message'),
  website: z.string().optional(),
})

export type EnquiryInput = z.infer<typeof enquirySchema>
