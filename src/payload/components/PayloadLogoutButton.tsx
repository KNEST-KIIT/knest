'use client'

import Link from 'next/link'
import { LogOutIcon, useConfig } from '@payloadcms/ui'
import { formatAdminURL } from 'payload/shared'

export function PayloadLogoutButton({ tabIndex = 0 }: { tabIndex?: number }) {
  const { config } = useConfig()
  const adminRoute = config?.routes?.admin ?? '/admin'
  const logoutRoute = config?.admin?.routes?.logout ?? '/logout'

  return (
    <Link
      href={formatAdminURL({ adminRoute, path: logoutRoute })}
      prefetch={false}
      tabIndex={tabIndex}
      className="knest-payload-logout"
    >
      <LogOutIcon />
      <span>Sign out</span>
    </Link>
  )
}
