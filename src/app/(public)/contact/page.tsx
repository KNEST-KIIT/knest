import type { Metadata } from 'next'
import { PageHeader } from '@/components/layout/page-header'
import { Section } from '@/components/ui'
import { getSessionUser } from '@/server/auth/guards'
import { turnstileSiteKey } from '@/server/security/turnstile'
import { ContactForm } from './contact-form'
import { ENQUIRY_TOPICS } from '@/server/enquiries/validation'
import { getMentorBySlug } from '@/server/content/mentors'
import { buildPageMetadata } from '@/lib/seo'

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: 'Contact KNEST',
    description: 'Send a message to the KNEST team.',
    path: '/contact',
  })
}

// The Turnstile site key is read when the page is served, not when it is built.
export const dynamic = 'force-dynamic'

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string; mentor?: string }> }) {
  const [{ topic, mentor }, user] = await Promise.all([searchParams, getSessionUser()])
  const initialTopic = ENQUIRY_TOPICS.some((item) => item.value === topic) ? topic : 'general'
  // A mentor profile that cannot take requests directly sends people here with ?mentor=<slug>: say who it is about.
  const asked = topic === 'mentor' && mentor && mentor.length <= 120 ? await getMentorBySlug(mentor) : null
  const initialMessage = asked ? `I would like KNEST to introduce me to ${asked.name}.\n\nWhat I need help with: ` : ''
  return (
    <>
      <PageHeader kicker="Contact" title="Get in touch" description="Ask a question, offer to help, or tell us what you need. A person on the KNEST team reads every message." />
      <Section>
        <div className="mx-auto w-full max-w-80">
          <ContactForm
            turnstileSiteKey={turnstileSiteKey()}
            initialTopic={initialTopic}
            initialMessage={initialMessage}
            initialName={user?.name ?? ''}
            initialEmail={user?.email ?? ''}
          />
        </div>
      </Section>
    </>
  )
}
