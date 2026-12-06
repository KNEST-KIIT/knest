/**
 * Community retention, from the command line or a scheduler.
 *
 *   pnpm community:retention            counts what WOULD be deleted and deletes nothing (the default)
 *   pnpm community:retention --apply    deletes it
 *
 * Periods come from the environment, not the code:
 *   COMMUNITY_MESSAGE_RETENTION_MONTHS  (default 12)  messages, counted from a conversation's last message
 *   COMMUNITY_REPORT_RETENTION_MONTHS   (default 24)  handled reports and their moderation audit rows
 * An invalid value is ignored and the default is used, so a typo cannot delete everything.
 *
 * Idempotent and batched, so it is safe to run daily. It runs from the migration image, which carries the source:
 *   docker run --rm --env-file /run/knest/migrate.env <migrate-image> pnpm community:retention --apply
 * Counsel has not yet signed off the periods (docs/community/LAUNCH-CHECKLIST.md, decision 3). Run it with --apply
 * only after the owner records the numbers.
 */
import 'dotenv/config'

async function main() {
  const apply = process.argv.includes('--apply')
  const { runCommunityRetention } = await import('../src/server/community/retention')
  const { pool } = await import('../src/db/client')
  const result = await runCommunityRetention({ dryRun: !apply })
  console.log(JSON.stringify(result, null, 2))
  if (!apply) console.log('Dry run: nothing was deleted. Pass --apply to delete.')
  await pool.end()
}

main().catch((error) => {
  console.error('community retention failed:', error)
  process.exit(1)
})
