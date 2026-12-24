/* Payload's admin shell. Access is enforced by the Auth.js strategy in
 * src/payload/auth-strategy.ts, not by this layout. */
import type { Metadata } from 'next'
import config from '@payload-config'
import { handleServerFunctions, RootLayout } from '@payloadcms/next/layouts'
import type { ServerFunctionClient } from 'payload'
import { requireStaff } from '@/server/auth/guards'
import { siteUrl as getSiteUrl } from '@/lib/site-url'
import { displayFont, textFont } from '@/styles/fonts'
import { importMap } from './admin/importMap'
import '@payloadcms/next/css'
import '@/payload/custom-admin.css'

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(getSiteUrl()),
    robots: { index: false, follow: false },
  }
}
const serverFunction: ServerFunctionClient = async function (args) {
  'use server'
  return handleServerFunctions({ ...args, config, importMap })
}

export default async function PayloadLayout({ children }: { children: React.ReactNode }) {
  // Enforced here as well as inside Payload's own access control. Payload would
  // render an "unauthorized" screen with HTTP 200; 404 does not confirm to a
  // stranger that an admin console exists at this path at all.
  await requireStaff()

  return (
    // The font classes define --font-text-family and --font-display-family. Without them every font rule in
    // custom-admin.css resolves to nothing and the content manager falls back to the browser default serif.
    <RootLayout config={config} importMap={importMap} serverFunction={serverFunction} htmlProps={{ className: `${displayFont.variable} ${textFont.variable}` }}>
      {children}
    </RootLayout>
  )
}
