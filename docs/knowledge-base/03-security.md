# 03. Security

## How access is enforced

- **Server-side only.** Every route handler and server action starts with a guard from `src/server/auth/guards.ts`. A hidden
  button is never the control. Staff areas are listed once in `src/server/auth/roles.ts`; a role without access gets a 404.
- **Two-step sign-in for staff** (TOTP and recovery codes) exists. A staff account that still owes its second factor is treated
  as an ordinary member everywhere, through one choke point. **It is optional unless `STAFF_MFA_REQUIRED=true`.**
- **Sessions** are database-backed and revocable, with a fixed 12-hour life for staff. Inactive accounts are cut off on the next request.
- **Edge**: `src/proxy.ts` and `src/server/security/edge-guard.ts` apply the origin check, the per-request CSP nonce, and a
  shared-secret check so the load balancer only answers CloudFront. Production refuses to boot without that secret.
- **Uploads**: size cap, magic-number check, quarantine bucket, GuardDuty verdict, and only then served from the clean bucket.
- **Rate limits** are a Postgres token bucket (`src/server/security/rate-limit.ts`): login by address and by account, signup,
  reset, verify, enquiries, notices. Login spends its token before the attempt and refunds on success.

## Verified on 2026-12-14

- The permission matrix was exercised in a browser as all 16 seeded roles: every staff screen opens only for the roles in
  `ADMIN_AREAS`, and no non-staff role reached any `/admin` page. Anonymous requests to member routes redirect to login; staff
  APIs answer 401 or 403.
- No credentials in the current tree (`node scripts/scan-secrets.mjs`) or in any of the 429 commits (nine common secret
  patterns searched). The only env-style file ever committed is `.env.example`.
- `pnpm audit --prod` reports one moderate advisory, a documented and accepted one. Development-tool advisories went from 9
  (1 critical, 3 high) to 3 moderate, recorded in `pnpm-workspace.yaml` with reasons.
- AWS root has MFA and no access keys; there are no IAM users.

## Fixed in this round

Forged-cookie bypass of the CMS read limits; a login rate-limit race; the lab QR roster ignoring the second-factor downgrade;
account anonymisation leaving public profile, venture and mentor-message text behind; bogus reset tokens consuming the
password-hashing slot; public hackathon lists exposing member ids and photos; a per-mailbox cap on the "account exists"
email; request-body and array size caps on JSON routes; email-address redaction in error logs; migration lock timeouts.

## Still open (needs an owner decision)

| ID | Issue | Why it matters |
|---|---|---|
| SEC-01 | Staff two-step sign-in is not required at hosted boot | One phished staff password exposes applicant documents and exports |
| SEC-10 | Member features are hidden by role in the navigation but not refused by the server | A mentor can create a venture or apply through the API |
| SEC-12 | Reset and verify links sit in plaintext in `email_outbox` until sent (dead rows for 7 days) | A database read in that window yields usable links |
| INF-03 | The app host's role can read the database master secret | A container escape reaches the whole database |
| AWS | No CloudTrail trail | No record of who did what in the AWS account |
| GitHub | The repository is **public**, the "Production" environment accepts any branch, and Dependabot reported 93 findings on the old default branch | See files 06 and 07 |
| SEC-06 | Mentor "ask for an introduction" may fail when a mentor profile is linked to an account | Could not be reproduced locally (seed mentors have no linked account) |

## Reporting and rotation

If a credential is ever exposed: rotate it first (Secrets Manager rotation or a new Turnstile key), then remove it from code,
then assess history. Deleting it from the latest commit does not make it safe. Rewriting shared Git history needs the owner's
written go-ahead and a coordinated plan.
