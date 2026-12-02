import { communityRoute, respond } from '@/server/community/http'
import { blockMember, unblockMember } from '@/server/community/service'

export async function PUT(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  return communityRoute(async () => {
    const { userId } = await params
    return respond(await blockMember(userId))
  }, 'communityManage')
}

/** Removes only the signed-in member's own block; it can never lift a block someone else placed. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  return communityRoute(async () => {
    const { userId } = await params
    return respond(await unblockMember(userId))
  }, 'communityManage')
}
