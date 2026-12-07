'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/alert'
import { formRequest } from '@/lib/form-request'
import { TurnstileWidget } from '@/components/security/turnstile-widget'

export function ResendButton({ email, next, turnstileSiteKey = '' }: { email: string; next?: string | null; turnstileSiteKey?: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)

  async function resend() {
    setState('sending')
    setError(null)
    const response = await formRequest('/api/auth/password/verify/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, next, turnstileToken: captchaToken }),
    })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      setError(data.error ?? 'We couldn’t send the link. Try again.')
      setState('idle')
      setCaptchaToken(null)
      setCaptchaReset((n) => n + 1)
      return
    }
    setState('sent')
  }

  if (state === 'sent') {
    return <p className="text-[length:var(--text-small)] text-[var(--color-positive)]">Sent. Check your inbox.</p>
  }

  return (
    <div>
    <TurnstileWidget siteKey={turnstileSiteKey} action="verify-send" onToken={setCaptchaToken} resetSignal={captchaReset} />
    <Button variant="secondary" size="sm" onClick={resend} loading={state === 'sending'} disabled={Boolean(turnstileSiteKey) && !captchaToken}>
      {state === 'sending' ? 'Sending…' : 'Send it again'}
    </Button>
    {error && <Alert tone="error" className="mt-3">{error}</Alert>}
    </div>
  )
}
