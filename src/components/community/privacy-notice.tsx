import { Heading } from '@/components/ui'

/**
 * The Community privacy notice (launch checklist decision 5, HD-06).
 *
 * THIS TEXT IS A DRAFT. It describes only what the product does today, in plain words, so counsel has something
 * exact to review. It is not legal advice and has not been approved. While `COMMUNITY_PRIVACY_NOTICE_APPROVED` is
 * false the component shows a visible banner saying so. Flip the constant to true only when the owner has recorded
 * counsel's approval, and replace the wording with counsel's version if it differs.
 */
export const COMMUNITY_PRIVACY_NOTICE_APPROVED = false

export function PrivacyNotice({ messageMonths, reportMonths }: { messageMonths: number; reportMonths: number }) {
  return (
    <article aria-labelledby="community-privacy" className="max-w-[65ch]">
      {!COMMUNITY_PRIVACY_NOTICE_APPROVED && (
        <p role="note" className="mb-6 rounded-[var(--radius-md)] border border-[var(--color-caution)] bg-[color-mix(in_srgb,var(--color-caution)_10%,white)] p-4 font-medium text-[var(--color-ink)]">
          Draft, pending counsel approval. This describes what the community does today. It has not been reviewed by a lawyer and may change before the community opens.
        </p>
      )}
      <Heading as="h1" size="title" id="community-privacy">
        How the community uses your information
      </Heading>

      <Heading as="h2" size="heading" uppercase={false} className="mt-8">
        What others can see
      </Heading>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-[var(--color-ink-soft)]">
        <li>Your name and your posts and replies in the channels are visible to other members who have joined.</li>
        <li>Your co-founder card (name, school, what you are building, skills, what you look for) is visible only if you chose to show it. It never shows your email address. You can hide it at any time.</li>
        <li>Hiding your card also closes your conversations and withdraws intros that are waiting.</li>
      </ul>

      <Heading as="h2" size="heading" uppercase={false} className="mt-8">
        Private messages
      </Heading>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-[var(--color-ink-soft)]">
        <li>Messages are between the two members of an accepted intro. Nobody else in the community can read them.</li>
        <li>KNEST staff do not browse messages. A moderator can read a message only when a member reports it; the report keeps a copy of that message and up to five before it so it can be reviewed.</li>
        <li>Message content is not used for advertising or tracking.</li>
        <li>
          Message text is deleted {messageMonths} months after the last message in a conversation. Handled reports and their moderation records are deleted {reportMonths} months after they were handled.
        </li>
      </ul>

      <Heading as="h2" size="heading" uppercase={false} className="mt-8">
        Your choices
      </Heading>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-[var(--color-ink-soft)]">
        <li>You must be 18 or older to join. You confirm this when you join; KNEST does not check it by other means.</li>
        <li>You can block a member or report a post, a member or a message. A block or a reported message closes the conversation for both sides.</li>
        <li>If your account is anonymised, your intros and messages are deleted. A report already made keeps its own copy.</li>
      </ul>

      <p className="mt-8 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Questions about this? Write to the team through the contact page.</p>
    </article>
  )
}
