import { connection } from 'next/server'
import SiteDocument from '@/components/layout/site-document'
import NotFoundPage from '@/components/layout/not-found-page'
export { metadata } from '@/components/layout/not-found-page'

export default async function GlobalNotFound() {
  // Render per request: the Content-Security-Policy nonce (src/proxy.ts) only reaches pages built
  // from a request, and a prerendered 404 would have inline scripts the policy refuses.
  await connection()
  return (
    <SiteDocument>
      <main id="main">
        <NotFoundPage />
      </main>
    </SiteDocument>
  )
}
