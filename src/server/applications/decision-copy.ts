import type { applicationStatus } from '@/db/schema'

type Status = (typeof applicationStatus.enumValues)[number]

export const MAX_APPLICANT_MESSAGE = 1500

/**
 * What an applicant is told next, per decision.
 *
 * `defaultMessage` is the text staff see pre-filled in the status form: they edit it freely, or clear it, before
 * sending. `nextSteps` is the standing guidance shown on the application page while the application is in that
 * state, when staff have written nothing. Everything here must be something the product or the team can back: no
 * promise of a schedule, a stipend or a deadline the system cannot know.
 *
 * This file is plain data and pure functions, so the staff form (a client component) and the server share it.
 */
export type DecisionCopy = {
  /** Pre-filled, staff-editable message to the applicant. Empty when a message is not usually needed. */
  defaultMessage: string
  /** Standing next steps shown to the applicant. */
  nextSteps: readonly string[]
  /** Where a next step leads, when it leads somewhere. */
  action?: { label: string; href: string }
}

export const DECISION_COPY: Record<Status, DecisionCopy> = {
  draft: { defaultMessage: '', nextSteps: ['Finish your answers and submit when you are ready. Your draft is private until you do.'] },
  submitted: { defaultMessage: '', nextSteps: ['Nothing more is needed from you. Someone on the team will read your application, and you will be notified when its status changes.'] },
  under_review: { defaultMessage: '', nextSteps: ['Nothing more is needed from you for now. If the team needs anything else, they will say so here and by email.'] },
  shortlisted: {
    defaultMessage: 'You are through the first round. We will write again with the next step.',
    nextSteps: ['Keep an eye on your email and this page. The team will tell you what happens next.'],
  },
  interview: {
    defaultMessage: 'We would like to talk with you about your application. Please reply to this message with two or three times that suit you this week.',
    nextSteps: ['The team will contact you to arrange a conversation. You can also reply to the email you receive.'],
  },
  accepted: {
    defaultMessage: 'Congratulations, and welcome. The program team will email you the start details. In the meantime, set up your founder profile so the team knows what you are building.',
    nextSteps: ['Switch your dashboard to the founder view and tell the team about the venture you are building.', 'The program team will email you the start details. If you have not heard in a week, write to us from the contact page.'],
    action: { label: 'Open your founder dashboard', href: '/dashboard' },
  },
  waitlisted: {
    defaultMessage: 'We could not offer you a place in this cohort, but you are on the waitlist. If a place opens, we will write to you first.',
    nextSteps: ['You do not need to do anything. If a place opens, you will be notified here and by email.', 'While you wait, you can look at other programs and events.'],
    action: { label: 'See other programs', href: '/programs' },
  },
  rejected: {
    defaultMessage: 'Thank you for applying. We were not able to offer you a place in this cohort. This is a decision about this cohort, not about you or your idea.',
    nextSteps: ['You are welcome to apply to another program or to a later cohort.', 'Events and the library are open to you whatever the outcome.'],
    action: { label: 'See programs that are open', href: '/programs' },
  },
}

/** The applicant-facing message staff typed, cleaned: null when empty. Bounded so a paste cannot fill the notification. */
export function cleanApplicantMessage(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.replace(/\r\n/g, '\n').trim().slice(0, MAX_APPLICANT_MESSAGE)
  return text === '' ? null : text
}

/** The standing next steps for a status. Unknown values fall back to the submitted guidance. */
export function nextStepsFor(status: string): DecisionCopy {
  return (DECISION_COPY as Record<string, DecisionCopy>)[status] ?? DECISION_COPY.submitted
}
