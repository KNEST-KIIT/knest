import { requireAdminArea } from '@/server/auth/guards'

/** The permission check lives in a layout so a role without access gets a real 404 status. */
export default async function AreaLayout({ children }: { children: React.ReactNode }) {
  await requireAdminArea('documents')
  return children
}
