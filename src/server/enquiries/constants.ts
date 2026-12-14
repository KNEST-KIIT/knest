// Plain values, with no schema library: the contact form imports these on the client, and keeping them out of
// validation.ts keeps zod (about 31 KB gzip) out of that page's first load.

export const ENQUIRY_TOPICS = [
  { value: 'general', label: 'General question' },
  { value: 'program', label: 'A program or application' },
  { value: 'partnership', label: 'Partnering with KNEST' },
  { value: 'mentor', label: 'Mentors: becoming one, or asking for an introduction' },
  { value: 'referral', label: 'Referring a student or team (faculty)' },
  { value: 'press', label: 'Press or media' },
  { value: 'support', label: 'Help with my account' },
] as const

export const MAX_ENQUIRY_MESSAGE = 2000
