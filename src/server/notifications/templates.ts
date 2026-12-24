import type { applicationStatus } from '@/db/schema'
import { absoluteUrl } from '@/lib/site-url'
import { preview, renderEmail } from '@/server/email/layout'

/**
 * Application, event and lab-booking email copy (CONTENT_SPEC.md §7), rendered through the one email layout
 * (src/server/email/layout.ts) into a plain-text and an HTML version.
 *
 * Every status change uses the SAME subject line, the SAME preview line and the SAME opening sentence. A subject
 * or preview that revealed the outcome would deliver a rejection, or an acceptance, in a lock-screen notification,
 * in public, before the applicant chose to open it. The outcome is in the second paragraph.
 */
const STATUS_SUBJECT = (program: string) => `Your application to ${program} — an update`

const applicationPath = (applicationId?: string) => (applicationId ? `/dashboard/applications/${encodeURIComponent(applicationId)}` : '/dashboard/applications')

const APPLICANT_REASON = 'You’re receiving this because you applied to a KNEST program with this address.'

export function applicationReceivedTemplate(program: string, applicationId?: string) {
  return renderEmail({
    subject: `We've got your application to ${program}`,
    preheader: 'Nothing more is needed from you now. We’ll email you when its status changes.',
    kicker: 'Application',
    heading: 'Your application is in',
    paragraphs: [
      `Thanks for applying to ${program}. Your application is in and our team will read it. We'll notify you when its status changes or if we need anything else.`,
      'You can track its status at any time. It can’t be edited now that it’s submitted.',
    ],
    action: { label: 'Track your application', url: absoluteUrl(applicationPath(applicationId)) },
    reason: APPLICANT_REASON,
  })
}

type Status = (typeof applicationStatus.enumValues)[number]

const STATUS_BODY: Record<Status, (program: string) => string> = {
  draft: (program) => `Your application to ${program} is saved as a draft.`,
  submitted: (program) => `We've got your application to ${program}. We'll be in touch.`,
  under_review: (program) => `Someone is reading your application to ${program} now. Nothing more is needed from you for now.`,
  shortlisted: (program) => `Good news: you've been shortlisted for ${program}. The team will tell you what happens next.`,
  interview: (program) => `We'd like to talk about your application to ${program}. Our team will contact you to arrange the next step.`,
  accepted: (program) => `You're in. Welcome to ${program}.`,
  waitlisted: (program) => `You're on the waitlist for ${program}. Not a no — we'll be in touch if a place opens.`,
  rejected: (program) => `We're not able to offer you a place in this cohort of ${program}. That's a decision about this cohort, not about you or your idea.`,
}

/**
 * The heading inside the email leads with the outcome, so the reader learns it the moment they open the message.
 * The subject and preview stay neutral on purpose: an inbox list or a lock screen is a poor place to learn a decision,
 * and a rejection should not be the first thing a bystander sees.
 */
const STATUS_HEADING: Record<Status, (program: string) => string> = {
  draft: (program) => `Your draft for ${program} is saved`,
  submitted: (program) => `Your application to ${program} is in`,
  under_review: (program) => `Your application to ${program} is being read`,
  shortlisted: (program) => `You’ve been shortlisted for ${program}`,
  interview: (program) => `Next step for ${program}: a conversation`,
  accepted: (program) => `You’re in: ${program}`,
  waitlisted: (program) => `You’re on the waitlist for ${program}`,
  rejected: (program) => `Your application to ${program}: our decision`,
}

/** A further link after the main button, where the outcome suggests one. */
const STATUS_LINK: Partial<Record<Status, { label: string; path: string }>> = {
  accepted: { label: 'Open your dashboard', path: '/dashboard' },
  waitlisted: { label: 'See open programs', path: '/programs' },
  rejected: { label: 'See open programs', path: '/programs' },
}

export function applicationStatusChangedTemplate(
  program: string,
  status: Status,
  applicationId?: string,
  /** What the reviewer wrote to the applicant for this decision, if anything. Never the internal note. */
  message?: string | null,
) {
  const link = STATUS_LINK[status]
  return renderEmail({
    subject: STATUS_SUBJECT(program),
    preheader: 'There’s an update on your application. Open it to read the details.',
    kicker: 'Application',
    heading: STATUS_HEADING[status](program),
    paragraphs: [STATUS_BODY[status](program)],
    quote: message ? { attribution: 'A note from the program team', text: message } : undefined,
    action: { label: 'Read the full update', url: absoluteUrl(applicationPath(applicationId)) },
    links: link ? [{ label: link.label, url: absoluteUrl(link.path) }] : undefined,
    reason: APPLICANT_REASON,
  })
}

/** The in-app notification's body for a status change: the outcome and the reviewer's message, without the email frame. */
export function applicationStatusInAppBody(program: string, status: Status, message?: string | null): string {
  return `${STATUS_BODY[status](program)}${message ? `\n\n${message}` : ''}`
}

/**
 * To an applicant whose uploaded file did not pass the malware check. The message is already plain language
 * (applicantMessage); it never names a threat. The subject says nothing about the application's merits.
 */
export function documentScreeningFailedTemplate(input: { fileName: string; message: string; applicationId: string }) {
  return renderEmail({
    subject: 'A file you uploaded needs attention',
    preheader: `Upload a replacement for ${input.fileName}. Your other answers are safe.`,
    kicker: 'Application',
    heading: 'Replace a file you uploaded',
    paragraphs: [`We checked ${input.fileName} before adding it to your application, and it was not accepted.`, input.message, 'Your other answers and files are unchanged.'],
    action: { label: 'Upload a replacement', url: absoluteUrl(applicationPath(input.applicationId)) },
    reason: APPLICANT_REASON,
  })
}

/** Confirmation for an event registration. The time is shown in IST by the caller (src/lib/dates.ts). */
export function eventRegisteredTemplate(input: { title: string; when: string; location?: string | null; path: string }) {
  return renderEmail({
    subject: `You’re registered: ${input.title}`,
    preheader: `${input.when}${input.location ? `, ${input.location}` : ''}. Add it to your calendar.`,
    kicker: 'Event',
    heading: `You’re registered for ${input.title}`,
    details: [{ label: 'When', value: input.when }, ...(input.location ? [{ label: 'Where', value: input.location }] : [])],
    action: { label: 'See event details', url: absoluteUrl(input.path) },
    links: [{ label: 'Add to your calendar', url: absoluteUrl(`${input.path}/calendar.ics`) }],
    notes: ['If you can no longer come, cancel your registration from the event page so someone else can take your place.'],
    reason: 'You’re receiving this because you registered for this event on KNEST.',
  })
}

// ---------------------------------------------------------------------------- lab booking

const LAB_STAFF_REASON = (lab: string) => `You’re receiving this because you’re on the staff of ${lab} on KNEST.`
const BOOKER_REASON = 'You’re receiving this because you asked to book a lab on KNEST.'

/** To a lab head: someone has asked to book their lab. */
export function bookingRequestedTemplate(input: { lab: string; who: string; when: string; purpose: string; path: string; people?: number | null; equipment?: string | null }) {
  return renderEmail({
    subject: `New booking request for ${input.lab}`,
    preheader: `${input.who}, ${input.when}. Approve, decline or suggest another time.`,
    kicker: 'Lab booking',
    heading: 'New booking request',
    paragraphs: [`${input.who} has asked to book ${input.lab}.`],
    details: [
      { label: 'When', value: input.when },
      { label: 'For', value: input.purpose },
      ...(input.people ? [{ label: 'People', value: String(input.people) }] : []),
      ...(input.equipment ? [{ label: 'Equipment', value: input.equipment }] : []),
    ],
    action: { label: 'Review the request', url: absoluteUrl(input.path) },
    reason: LAB_STAFF_REASON(input.lab),
  })
}

/** To the member: the head's decision. Rejections carry the reason, in plain words. */
export function bookingDecidedTemplate(input: { lab: string; when: string; decision: 'approved' | 'rejected'; note?: string | null; path: string }) {
  const approved = input.decision === 'approved'
  return renderEmail({
    subject: `${input.lab}: your booking ${approved ? 'is approved' : 'was not approved'}`,
    preheader: approved ? `${input.when}. See it in your bookings.` : 'The lab gave a reason. You can request a different time.',
    kicker: 'Lab booking',
    heading: approved ? 'Your booking is approved' : 'Your booking wasn’t approved',
    paragraphs: [approved ? `Your booking of ${input.lab} is approved.` : `Your request to book ${input.lab} was not approved.`],
    details: [{ label: 'When', value: input.when }, ...(input.note ? [{ label: approved ? 'Note' : 'Reason', value: input.note }] : [])],
    action: { label: approved ? 'See your booking' : 'Request another time', url: absoluteUrl(input.path) },
    notes: approved ? ['If your plans change, cancel the booking from your dashboard so the time goes to someone else.'] : undefined,
    reason: BOOKER_REASON,
  })
}

/** To the member: the head proposes another time. Nothing is booked until the member accepts. */
export function bookingAlternativeTemplate(input: { lab: string; original: string; proposed: string; note?: string | null; path: string }) {
  return renderEmail({
    subject: `${input.lab}: another time is suggested`,
    preheader: `Accept ${input.proposed} or decline. Nothing is booked until you accept.`,
    kicker: 'Lab booking',
    heading: 'The lab suggests another time',
    paragraphs: [`The lab can’t offer ${input.original} at ${input.lab}, and suggests ${input.proposed} instead. Nothing is booked until you accept.`],
    details: [{ label: 'You asked for', value: input.original }, { label: 'Suggested', value: input.proposed }, ...(input.note ? [{ label: 'Note', value: input.note }] : [])],
    action: { label: 'Accept or decline', url: absoluteUrl(input.path) },
    notes: ['Answer soon: the suggested time can pass or be taken by someone else. Declining cancels this request.'],
    reason: BOOKER_REASON,
  })
}

/** To the other side of a booking when it is cancelled. `toStaff` decides the reader, the button and the footer. */
export function bookingCancelledTemplate(input: { lab: string; when: string; by: string; note?: string | null; path: string; toStaff?: boolean }) {
  return renderEmail({
    subject: `${input.lab}: a booking was cancelled`,
    preheader: `The booking on ${input.when} was cancelled. The time is free again.`,
    kicker: 'Lab booking',
    heading: input.toStaff ? 'A booking was cancelled' : 'Your booking was cancelled',
    paragraphs: [`The booking of ${input.lab} on ${input.when} was cancelled by ${input.by}. The time is free again.`],
    details: input.note ? [{ label: 'Reason', value: input.note }] : undefined,
    action: { label: input.toStaff ? 'Open the lab console' : 'Book another time', url: absoluteUrl(input.path) },
    reason: input.toStaff ? LAB_STAFF_REASON(input.lab) : BOOKER_REASON,
  })
}

/** To the lab heads: the member answered a suggested time. Accepting confirms the booking; declining closes it. */
export function bookingSuggestionAnsweredTemplate(input: { lab: string; who: string; when: string; accepted: boolean; path: string }) {
  return renderEmail({
    subject: input.accepted ? `${input.lab}: booking confirmed for ${input.when}` : `${input.lab}: ${input.who} declined the suggested time`,
    preheader: input.accepted ? `${input.who} accepted your suggested time. The booking is approved.` : 'The request is closed. Nothing is booked.',
    kicker: 'Lab booking',
    heading: input.accepted ? 'Suggested time accepted' : 'Suggested time declined',
    paragraphs: [input.accepted ? `${input.who} accepted the time you suggested, so the booking of ${input.lab} is confirmed.` : `${input.who} declined the time you suggested for ${input.lab}. The request is closed and nothing is booked.`],
    details: [{ label: 'When', value: input.when }],
    action: { label: 'Open the lab console', url: absoluteUrl(input.path) },
    reason: LAB_STAFF_REASON(input.lab),
  })
}

// ---------------------------------------------------------------------------- mentoring

const MENTORING_REASON = 'You’re receiving this because of a mentoring request on KNEST.'

/** To a mentor: a member asked for an introduction. The request lapses after `expiryDays`. */
export function mentorRequestReceivedTemplate(input: { member: string; need?: string | null; message: string; expiryDays: number }) {
  return renderEmail({
    subject: `${input.member} asked you for an introduction`,
    preheader: `Accept or decline within ${input.expiryDays} days.`,
    kicker: 'Mentoring',
    heading: `${input.member} asked for your help`,
    paragraphs: [`${input.member} would like an introduction on KNEST${input.need ? `, about ${input.need.toLowerCase()}` : ''}.`],
    quote: { attribution: `${input.member} wrote`, text: input.message },
    action: { label: 'Answer the request', url: absoluteUrl('/dashboard/mentor-requests') },
    notes: ['If you accept, the KNEST team will email you both to arrange the introduction.', `The request closes if it has no answer within ${input.expiryDays} days.`],
    reason: MENTORING_REASON,
  })
}

/** To the member who asked: the mentor's answer, with their note if they wrote one. */
export function mentorRequestAnsweredTemplate(input: { mentor: string; accepted: boolean; note?: string | null }) {
  return renderEmail({
    subject: input.accepted ? `${input.mentor} accepted your request` : 'Update on your KNEST mentor request',
    preheader: input.accepted ? 'The KNEST team will email you both to arrange the introduction.' : 'You can ask another mentor, or ask the KNEST team.',
    kicker: 'Mentoring',
    heading: input.accepted ? `${input.mentor} said yes` : 'This mentor can’t take your request',
    paragraphs: [
      input.accepted
        ? `${input.mentor} accepted your request for an introduction. The KNEST team will email you both to arrange it.`
        : `${input.mentor} isn’t able to take this request. You can ask another mentor, or ask the KNEST team to introduce you.`,
    ],
    quote: input.note ? { attribution: `${input.mentor} wrote`, text: input.note } : undefined,
    action: input.accepted ? { label: 'See your requests', url: absoluteUrl('/dashboard/mentor-requests') } : { label: 'Find another mentor', url: absoluteUrl('/mentors') },
    links: input.accepted ? undefined : [{ label: 'Ask the KNEST team', url: absoluteUrl('/contact?topic=mentor') }],
    reason: MENTORING_REASON,
  })
}

// ---------------------------------------------------------------------------- staff alerts

const STAFF_ALERT_REASON = 'You’re receiving this because this address gets KNEST enquiry alerts.'

/** To the enquiries inbox: a mentor request was made (nothing to do yet) or accepted (introduce them). */
export function staffMentorAlertTemplate(input: { member: string; memberEmail: string; mentor: string; reference: string; accepted: boolean }) {
  return renderEmail({
    subject: input.accepted ? `Action needed: introduce ${input.member} to ${input.mentor}` : `Mentor request: ${input.member} asked ${input.mentor}`,
    preheader: input.accepted ? `${input.mentor} accepted. Email them both to arrange the introduction.` : 'Nothing to do unless the request lapses.',
    kicker: 'Staff alert',
    heading: input.accepted ? `Introduce ${input.member} to ${input.mentor}` : `${input.member} asked ${input.mentor} for an introduction`,
    paragraphs: [input.accepted ? `${input.mentor} accepted the request. Email them both to arrange the introduction.` : `Nothing is needed from you yet. If ${input.mentor} accepts, you’ll need to introduce them by email.`],
    details: [
      { label: 'Member', value: `${input.member}, ${input.memberEmail}` },
      { label: 'Mentor', value: input.mentor },
      { label: 'Reference', value: input.reference },
    ],
    action: { label: 'Open the enquiries inbox', url: absoluteUrl('/admin/enquiries') },
    reason: STAFF_ALERT_REASON,
  })
}

/** To the enquiries inbox: someone used the contact form. Replies to this email are not delivered to them. */
export function staffEnquiryAlertTemplate(input: { name: string; email: string; topic: string; message: string; reference: string }) {
  return renderEmail({
    subject: `New enquiry: ${input.topic} from ${input.name}`,
    preheader: input.message.replace(/\s+/g, ' ').slice(0, 90),
    kicker: 'Enquiry',
    heading: `${input.name} sent a message`,
    details: [
      { label: 'From', value: `${input.name}, ${input.email}` },
      { label: 'Topic', value: input.topic },
      { label: 'Reference', value: input.reference },
    ],
    quote: { attribution: `${input.name} wrote`, text: input.message },
    action: { label: 'Open the enquiries inbox', url: absoluteUrl('/admin/enquiries') },
    notes: [`Replies to this email are not delivered. Write to ${input.email} directly.`],
    reason: STAFF_ALERT_REASON,
  })
}

// ---------------------------------------------------------------------------- hackathons

/** To a judge: projects to mark. `added` is set when these are new projects added to an existing list. */
export function judgeAssignedTemplate(input: { event: string; slug: string; projects: number; added?: boolean }) {
  const what = `${input.projects} ${input.projects === 1 ? 'project' : 'projects'}`
  const more = `${input.projects} more ${input.projects === 1 ? 'project' : 'projects'}`
  return renderEmail({
    subject: input.added ? `${more} to judge for ${input.event}` : `You are judging ${input.event}`,
    preheader: 'Score each project against the rubric from your judging screen.',
    kicker: 'Hackathon judging',
    heading: input.added ? 'New projects to judge' : `Judge ${input.event}`,
    paragraphs: [input.added ? `${more} ${input.projects === 1 ? 'was' : 'were'} submitted to ${input.event} and added to your list.` : `You have ${what} to mark for ${input.event}.`],
    action: { label: 'Open your judging screen', url: absoluteUrl(`/dashboard/judging/${input.slug}`) },
    reason: 'You’re receiving this because you were made a judge for this hackathon on KNEST.',
  })
}

// ---------------------------------------------------------------------------- notices

/** A staff notice to members. The notice is the content: its body is set apart and attributed to its sender. */
export function noticeEmailTemplate(input: { title: string; body: string; sender?: string | null; audience: string }) {
  return renderEmail({
    // A title can run to 120 characters and no inbox shows that much; the heading below keeps all of it.
    subject: preview(input.title, 90),
    preheader: input.body.replace(/\s+/g, ' ').slice(0, 90),
    kicker: 'Notice',
    heading: input.title,
    quote: { attribution: input.sender ? `${input.sender}, KNEST` : 'The KNEST team', text: input.body },
    links: [{ label: 'Open your dashboard', url: absoluteUrl('/dashboard') }],
    reason: `You’re receiving this because you’re in: ${input.audience}.`,
  })
}
