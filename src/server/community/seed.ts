import { db } from '@/db/client'
import { communityChannels } from '@/db/schema'

/**
 * The six starting channels (docs/community/COMMUNITY-SPEC.md section 3). Migration 0017 inserts them once; this keeps
 * them present if staff ever deleted one, and never overwrites a name or description staff have edited.
 */
export const STARTING_CHANNELS = [
  { slug: 'introductions', name: 'Introductions', description: 'Say who you are, what you are building and what you need.', position: 1 },
  { slug: 'show-and-tell', name: 'Show and tell', description: 'Share something you made or shipped, however small.', position: 2 },
  { slug: 'ask-the-community', name: 'Ask the community', description: 'Ask a question. Say what you have already tried.', position: 3 },
  { slug: 'cofounders-and-teammates', name: 'Cofounders and teammates', description: 'Find people to build with, or offer your skills.', position: 4 },
  { slug: 'opportunities-and-events', name: 'Opportunities and events', description: 'Hackathons, grants, programmes and meetups worth knowing about.', position: 5 },
  { slug: 'meta', name: 'Meta', description: 'How this community works, and how to make it better.', position: 6 },
] as const

export async function ensureCommunityChannels(): Promise<number> {
  const inserted = await db
    .insert(communityChannels)
    .values(STARTING_CHANNELS.map((c) => ({ ...c })))
    .onConflictDoNothing({ target: communityChannels.slug })
    .returning({ id: communityChannels.id })
  return inserted.length
}

