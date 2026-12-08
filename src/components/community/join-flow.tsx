'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button, Field, Heading, LiveRegion, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'
import { LIMITS } from '@/lib/community/rules'

const RULES = [
  'Be kind and be specific. Disagree with the idea, never the person.',
  'No spam, no selling, no recruiting for anything unrelated to building.',
  'Share what you know. Ask what you do not. Nobody here is expected to have it figured out.',
  'Keep other people’s details private. Do not post anyone’s phone number, email or messages.',
  'Report anything that feels wrong. A moderator reads every report.',
]

const TEMPLATE = 'I am building ___.\nI need ___.\nAsk me about ___.'

/**
 * Three steps: the five rules, then the 18+ confirmation and the separate card choice, then a first introduction.
 * The member is joined at the end of step two, so skipping the introduction never leaves them half in.
 */
export function JoinFlow() {
  const router = useRouter()
  const heading = useRef<HTMLHeadingElement>(null)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [adult, setAdult] = useState(false)
  const [card, setCard] = useState(false)
  const [intro, setIntro] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | undefined>()

  // Move keyboard and screen-reader focus to the new step's heading, so the change is announced.
  useEffect(() => {
    heading.current?.focus()
  }, [step])

  async function join() {
    if (pending) return
    if (!adult) {
      setError('Confirm that you are 18 or older to join.')
      return
    }
    setPending(true)
    setError(undefined)
    const res = await formRequest('/api/community/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm18: true, cardConsent: card }) })
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    setPending(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not save. Try again.')
      return
    }
    setStep(3)
  }

  async function postIntro() {
    if (pending) return
    setPending(true)
    setError(undefined)
    const res = await formRequest('/api/community/channels/introductions/posts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body: intro }) })
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    setPending(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not post. Try again.')
      return
    }
    router.push('/dashboard/community/c/introductions')
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      <p className="text-[length:var(--text-small)] font-medium text-[var(--color-ink-muted)]">Step {step} of 3</p>

      {step === 1 && (
        <section aria-labelledby="join-1" className="mt-2">
          <Heading as="h1" size="title" id="join-1" ref={heading} tabIndex={-1} className="outline-none">
            Welcome to the KNEST community
          </Heading>
          <p className="mt-2 text-[var(--color-ink-soft)]">A small room for KIIT builders to ask, show and find each other. Five rules keep it good.</p>
          <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 marker:font-semibold">
            {RULES.map((rule) => (
              <li key={rule} className="pl-1">
                {rule}
              </li>
            ))}
          </ol>
          <Button className="mt-6" onClick={() => setStep(2)}>
            I will follow these
          </Button>
        </section>
      )}

      {step === 2 && (
        <section aria-labelledby="join-2" className="mt-2">
          <Heading as="h1" size="title" id="join-2" ref={heading} tabIndex={-1} className="outline-none">
            Two quick confirmations
          </Heading>
          <div className="mt-4 flex flex-col gap-4">
            <label className="flex min-h-[var(--control-height-lg)] items-start gap-2">
              <input type="checkbox" checked={adult} onChange={(e) => {
                  setAdult(e.target.checked)
                  if (e.target.checked) setError(undefined)
                }} className="mt-0.5 size-[1.125rem] shrink-0 accent-[var(--color-signal)]" aria-describedby="adult-hint" aria-invalid={Boolean(error) && !adult} />
              <span>
                <span className="font-medium">I am 18 or older</span>
                <span id="adult-hint" className="block text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                  Required. The community is closed to anyone younger.
                </span>
              </span>
            </label>
            <label className="flex min-h-[var(--control-height-lg)] items-start gap-2">
              <input type="checkbox" checked={card} onChange={(e) => setCard(e.target.checked)} className="mt-0.5 size-[1.125rem] shrink-0 accent-[var(--color-signal)]" aria-describedby="card-hint" />
              <span>
                <span className="font-medium">Let other KNEST members see my card</span>
                <span id="card-hint" className="block text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                  Optional. Your card shows your name, school, what you are building and your skills. Never your email. Change this any time in the member directory; hiding it later also closes your conversations.
                </span>
              </span>
            </label>
          </div>
          <p className="mt-4">
            <Link href="/dashboard/community/privacy" className="inline-flex min-h-[44px] items-center font-medium text-[var(--color-signal)] underline underline-offset-4">
              Read how the community uses your information
            </Link>
          </p>
          {error && (
            <p role="alert" className="mt-3 font-medium text-[var(--color-critical)]">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button loading={pending} onClick={join}>
              Join the community
            </Button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section aria-labelledby="join-3" className="mt-2">
          <Heading as="h1" size="title" id="join-3" ref={heading} tabIndex={-1} className="outline-none">
            You are in. Say hello?
          </Heading>
          <p className="mt-2 text-[var(--color-ink-soft)]">A first introduction is the easiest way to get a reply. Fill in the blanks, or write it your own way.</p>
          <div className="mt-4">
            <Field label="Your introduction" hint="Replace each ___ with a few words." error={error}>
              {(field) => <Textarea {...field} value={intro} rows={6} maxLength={LIMITS.postBodyMax} placeholder={TEMPLATE} onChange={(e) => setIntro(e.target.value)} />}
            </Field>
            <Button variant="ghost" className="mt-2" onClick={() => setIntro(TEMPLATE)}>
              Use the template
            </Button>
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button loading={pending} onClick={postIntro}>
              Post my introduction
            </Button>
            <Button variant="secondary" onClick={() => router.push('/dashboard/community')}>
              Skip for now
            </Button>
          </div>
        </section>
      )}
      <LiveRegion message={`Step ${step} of 3`} />
    </div>
  )
}
