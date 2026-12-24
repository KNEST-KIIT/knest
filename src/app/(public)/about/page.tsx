import type { Metadata } from 'next'
import Link from 'next/link'
import { Heading, ScrollRegion, Section } from '@/components/ui'
import { PageHeader } from '@/components/layout/page-header'
import { Directors } from '@/components/content/directors'
import { SIEL } from '@/content/siel'
import { SielAdmissions } from './siel-admissions'
import { buildPageMetadata } from '@/lib/seo'
import { Icon } from '@/components/ui/icon'

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: 'About KNEST',
    description: 'KIIT - Nurturing Entrepreneurship & Student Talent: A university-anchored innovation ecosystem.',
    path: '/about',
  })
}

const OBJECTIVES = [
  {
    num: '01',
    title: 'Early-Stage Ideation',
    desc: 'Enable early-stage ideation and venture creation among students.',
  },
  {
    num: '02',
    title: 'Idea Vetting & Validation',
    desc: 'Provide structured support from idea vetting through validation.',
  },
  {
    num: '03',
    title: 'Entrepreneurial University',
    desc: 'Position KIIT as a leading entrepreneurial university in India.',
  },
  {
    num: '04',
    title: 'Risk Absorption',
    desc: 'Build students’ capacity to take on the risk of founding something.',
  },
  {
    num: '05',
    title: 'Mentors & Policy Access',
    desc: 'Give founders access to mentors, markets, funding and policy platforms, including NEN.',
  },
  {
    num: '06',
    title: 'Alumni-Led Ecosystem',
    desc: 'Create a sustainable, alumni-led startup ecosystem.',
  },
]

const PILLARS_SIEL = [
  {
    title: 'Mentored by Founders',
    desc: 'Studios, masterclasses, and 1:1 clinics led by founders, CXOs, policymakers, and operators.',
  },
  {
    title: 'Incubation Support',
    desc: 'Advanced labs, grants, legal/IP clinics, and investor rooms to launch faster.',
  },
  {
    title: 'Finding Opportunities',
    desc: 'Demo days, seed grants, angels, and venture partners that back student-led startups.',
  },
  {
    title: 'Action-Based Learning',
    desc: 'Work on live problems, simulations, and your own venture, with progress counted in your grade.',
  },
]

const INSTITUTIONAL_ROLES = [
  {
    group: SIEL.name,
    role: 'Entrepreneurial leadership, venture development, innovation education, and bespoke startup mentorship.',
    program: SIEL.programmeName,
    link: SIEL.programmeUrl,
  },
  {
    group: 'KIIT Kareer School',
    role: 'Career guidance, startup career pathways, industry connect, and dedicated alumni engagement.',
    program: 'Industry & Placement Network',
  },
  {
    group: 'Other Schools of KIIT',
    role: 'Early identification of founder mindset, access to specialized scientific labs, operational support, and physical event space.',
    program: 'Interdisciplinary Faculties',
  },
]

// Five-year GOALS from the official brochure (CONTENT_SPEC section 0). They are
// targets, not results, and are labelled as such wherever they are shown.
const OUTCOMES = [
  { metric: '150–200', label: 'Student startups', sub: 'Goal for a five-year horizon' },
  { metric: '25–30', label: 'Scalable ventures a year', sub: 'Goal' },
  { metric: 'Pipeline', label: 'KIIT TBI, Startup India and Startup Odisha', sub: 'Goal: a strong pipeline into each' },
  { metric: 'Network', label: 'Industry collaboration and alumni founders', sub: 'Goal: deeper collaboration and a stronger alumni founder network' },
]

export default function AboutPage() {
  return (
    <div>
      <PageHeader
        kicker="University Innovation Prospectus"
        title="KIIT — Nurturing Entrepreneurship & Student Talent"
        description="A university-wide innovation ecosystem designed to bridge the gap between academic theory and live venture creation."
        imageSrc="/images/stage_idea.jpg"
        imageAlt="KNEST Academic Infrastructure"
        badgeText="Innovation Ready · Enterprise Ready · Market Ready"
      />

      {/* Mission & Academic Creed */}
      <Section className="border-b border-[var(--color-line)] bg-white py-8 md:py-10">
        <div className="max-w-4xl">
          <p className="text-xs uppercase tracking-[0.2em] font-bold text-[var(--color-signal)]">
            Institutional Mission
          </p>
          <blockquote className="mt-3 border-l-4 border-[var(--color-signal)] pl-6 text-2xl md:text-3xl font-[family-name:var(--font-display)] font-bold text-[var(--color-ink)] leading-snug">
            &ldquo;To establish a university-anchored ecosystem where ideas are transformed into
            impact-driven enterprises through disciplined experimentation, applied learning, and
            ethical leadership.&rdquo;
          </blockquote>
          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs font-bold uppercase tracking-widest text-[var(--color-ink-muted)]">
            <span className="border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-1.5">
              Innovation Ready
            </span>
            <span className="text-[var(--color-signal)]">•</span>
            <span className="border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-1.5">
              Enterprise Ready
            </span>
            <span className="text-[var(--color-signal)]">•</span>
            <span className="border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-1.5">
              Market Ready
            </span>
          </div>
        </div>
      </Section>

      {/* Directors */}
      <Section id="directors" className="border-b border-[var(--color-line)] bg-[var(--color-paper-soft)] scroll-mt-24 py-8 md:py-10">
        <Directors />
      </Section>

      {/* Objectives Grid */}
      <Section className="border-b border-[var(--color-line)] bg-[var(--color-paper)] py-8 md:py-10">
        <div className="max-w-3xl">
          <p className="text-xs uppercase tracking-[0.2em] font-bold text-[var(--color-signal)]">
            Core Mandate
          </p>
          <Heading as="h2" size="title" className="mt-2 text-[var(--color-ink)]">
            Objectives of the Ecosystem
          </Heading>
          <p className="mt-3 text-base md:text-lg text-[var(--color-ink-soft)] font-light">
            Six structural pillars designed to transform raw curiosity into resilient enterprises.
          </p>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {OBJECTIVES.map((obj) => (
            <div
              key={obj.num}
              className="border border-[var(--color-line)] bg-white p-6 flex flex-col justify-between transition-all duration-300 hover:border-[var(--color-signal)]"
            >
              <div>
                <span className="font-[family-name:var(--font-display)] text-3xl font-bold text-[var(--color-signal)] opacity-80">
                  {obj.num}
                </span>
                <h3 className="mt-3 font-[family-name:var(--font-display)] text-xl font-bold text-[var(--color-ink)]">
                  {obj.title}
                </h3>
                <p className="mt-2 text-sm text-[var(--color-ink-soft)] leading-relaxed">
                  {obj.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* School of Innovation & Entrepreneurial Leadership */}
      <Section className="border-b border-[var(--color-line)] bg-white py-8 md:py-10">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5">
            <p className="text-xs uppercase tracking-[0.2em] font-bold text-[var(--color-signal)]">
              Academic Anchor
            </p>
            <Heading as="h2" size="title" className="mt-2 text-[var(--color-ink)]">
              {SIEL.name}
            </Heading>
            <p className="mt-3 text-base text-[var(--color-ink-soft)] font-light leading-relaxed">
              Prepares future founders, innovators, and transformational leaders to explore possibilities
              at KNEST through the AICTE-approved MBA - IEV (Innovation, Entrepreneurship and Venture Development) program.
            </p>
            <div className="mt-6">
              <a
                href={SIEL.programmeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-[var(--color-signal)] bg-[var(--color-signal)] px-6 py-2.5 font-bold uppercase tracking-widest text-xs text-white hover:bg-[var(--color-signal-deep)] transition-colors"
              >
                Explore MBA - IEV Program<span className="sr-only"> (opens in a new tab)</span> <Icon name="arrow-up-right" className="inline size-4 align-[-0.2em]" />
              </a>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2">
            {PILLARS_SIEL.map((pillar) => (
              <div key={pillar.title} className="border border-[var(--color-line)] bg-[var(--color-paper)] p-5">
                <h3 className="font-[family-name:var(--font-display)] text-lg font-bold text-[var(--color-ink)]">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm text-[var(--color-ink-soft)] leading-relaxed">
                  {pillar.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
        <SielAdmissions />
      </Section>

      {/* Institutional Support Table */}
      <Section className="border-b border-[var(--color-line)] bg-[var(--color-paper)] py-8 md:py-10">
        <div className="max-w-3xl">
          <p className="text-xs uppercase tracking-[0.2em] font-bold text-[var(--color-signal)]">
            Cross-Campus Operations
          </p>
          <Heading as="h2" size="title" className="mt-2 text-2xl md:text-3xl">
            Institutional Support Architecture
          </Heading>
          <p className="mt-3 text-[var(--color-ink-soft)]">
            How three interconnected institutional bodies share operational execution across the university.
          </p>
        </div>

        <ScrollRegion label="Institutional support architecture" className="mt-6">
          <table className="w-full min-w-80 border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-line)] bg-[var(--color-paper-soft)]">
                <th scope="col" className="py-3 px-5 font-bold uppercase tracking-wider text-xs text-[var(--color-ink)]">
                  Institutional Body
                </th>
                <th scope="col" className="py-3 px-5 font-bold uppercase tracking-wider text-xs text-[var(--color-ink)]">
                  Core Mandate
                </th>
                <th scope="col" className="py-3 px-5 font-bold uppercase tracking-wider text-xs text-[var(--color-ink)]">
                  Programs &amp; Access
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-line)]">
              {INSTITUTIONAL_ROLES.map((row) => (
                <tr key={row.group} className="hover:bg-[var(--color-paper)]/50 transition-colors">
                  <td className="py-4 px-5 font-bold text-[var(--color-ink)] align-top w-1/3">
                    {row.group}
                  </td>
                  <td className="py-4 px-5 text-[var(--color-ink-soft)] align-top w-1/2">
                    {row.role}
                  </td>
                  <td className="py-4 px-5 text-[var(--color-signal)] font-medium align-top">
                    {row.link ? (
                      <a href={row.link} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {row.program}<span className="sr-only"> (opens in a new tab)</span> <Icon name="arrow-up-right" className="inline size-4 align-[-0.2em]" />
                      </a>
                    ) : (
                      row.program
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      </Section>

      {/* Expected 5-Year Outcomes */}
      <Section className="border-b border-[var(--color-line)] bg-[var(--color-ink)] text-[var(--color-paper)] py-8 md:py-10">
        <div className="max-w-3xl">
          <p className="text-xs uppercase tracking-[0.2em] font-bold text-[var(--color-signal-on-ink)]">
            Our five-year goals
          </p>
          <Heading as="h2" size="title" className="mt-2 text-white">
            What we are working towards
          </Heading>
          <p className="mt-3 text-base text-[var(--color-paper)]/70 font-light">
            These are goals for a five-year horizon, not results achieved to date.
          </p>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {OUTCOMES.map((item) => (
            <div key={item.label} className="border border-[var(--color-line-invert)] bg-white/5 p-6 backdrop-blur-sm">
              <span className="font-[family-name:var(--font-display)] text-3xl font-bold text-[var(--color-signal-on-ink)]">
                {item.metric}
              </span>
              <h3 className="mt-2 font-[family-name:var(--font-display)] text-base font-bold text-white">
                {item.label}
              </h3>
              <p className="mt-1.5 text-xs text-[var(--color-paper)]/60">
                {item.sub}
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* Institutional Leadership & Contact */}
      <Section className="bg-white py-8 md:py-10">
        <div className="grid gap-10 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs uppercase tracking-[0.2em] font-bold text-[var(--color-signal)]">
              Direct Inquiries
            </p>
            <Heading as="h2" size="title" className="mt-2 text-[var(--color-ink)]">
              Connect with KNEST Leadership
            </Heading>
            <p className="mt-3 text-base text-[var(--color-ink-soft)] font-light leading-relaxed">
              Whether you are a student exploring your first venture, an alumni founder looking to mentor,
              or an institutional partner seeking collaboration, our doors are open.
            </p>

            <div className="mt-6 border-l-2 border-[var(--color-signal)] pl-6">
              <p className="font-bold text-lg text-[var(--color-ink)]">Ms. Sujata Acharya</p>
              <p className="text-sm text-[var(--color-ink-soft)]">KNEST Coordinator &amp; Administrative Lead</p>
              <a
                href="mailto:sujata.acharya@kiit.ac.in"
                className="mt-1.5 inline-block font-mono text-sm font-semibold text-[var(--color-signal)] hover:underline"
              >
                sujata.acharya@kiit.ac.in
              </a>
              <p className="mt-1.5 text-xs text-[var(--color-ink-muted)]">KIIT University, Bhubaneswar, Odisha, India</p>
            </div>
          </div>

          <div className="lg:col-span-5 border border-[var(--color-line)] bg-[var(--color-paper)] p-6">
            <h3 className="font-[family-name:var(--font-display)] text-xl font-bold text-[var(--color-ink)]">
              Ready to take the next step?
            </h3>
            <p className="mt-2 text-sm text-[var(--color-ink-soft)]">
              Choose the pathway that matches your current stage:
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <Link
                href="/programs"
                className="w-full text-center border border-[var(--color-signal)] bg-[var(--color-signal)] py-2.5 font-bold uppercase tracking-widest text-xs text-white hover:bg-[var(--color-signal-deep)] transition-colors"
              >
                Apply to a Program
              </Link>
              <Link
                href="/ecosystem#partners"
                className="w-full text-center border border-[var(--color-line)] bg-white py-2.5 font-bold uppercase tracking-widest text-xs text-[var(--color-ink)] hover:border-[var(--color-ink)] transition-colors"
              >
                Partner with the Ecosystem
              </Link>
              <Link
                href="/invest"
                className="w-full text-center border border-[var(--color-line)] bg-white py-2.5 font-bold uppercase tracking-widest text-xs text-[var(--color-ink)] hover:border-[var(--color-ink)] transition-colors"
              >
                Invest in KIIT Founders
              </Link>
              <a
                href="/knest-brochure.pdf"
                download="KNEST-Official-Brochure.pdf"
                className="w-full text-center border border-[var(--color-line)] bg-white py-2.5 font-bold uppercase tracking-widest text-xs text-[var(--color-ink)] hover:border-[var(--color-ink)] transition-colors"
              >
                Download Official Brochure (PDF)
              </a>
            </div>
          </div>
        </div>
      </Section>
    </div>
  )
}
