# KNEST go-live checklist, in the order it must happen

Status date: 2026-12-06. Account `166917387892`, regions `ap-south-1` and `us-east-1`. Every step lists the command, what you should see, and how to undo it. Nothing here has been run by the agents that wrote it: they had no AWS access by design. Run each step as the scoped operator role (never root, see step 1), read every change set before executing it, and tick the box only after the expected output is in front of you.

Conventions: `<TPL>` is the S3 URL of the template (the app template is over the inline size limit, so it always goes by URL from `knest-templates-166917387892`). `ARTIFACT` stands for the commit SHA of the release. A step marked **gate** blocks everything below it.

## Required stack parameters (read before steps 6 to 9)

A CloudFormation update replaces every parameter you do not pass with the template default, or fails. On 2026-12-06 the deep audit found two live values that the repository would have reverted. `app.yaml` now refuses a production update that gets them wrong (stack Rules `ProductionSiteUrlIsTheRealDomain`, `ProductionHasAnAlertRecipient`), but the values must still be passed every time:

| Stack | Parameter | Live value to pass | What goes wrong if omitted |
|---|---|---|---|
| `knest-production-app` | `SiteUrl` | `https://kiitnest.com` | Canonical links, sign-in callbacks and e-mail links point at the cloudfront.net name. The template now rejects a `*.cloudfront.net` value. |
| `knest-production-app` | `AlertEmail` | `admin.knest@gmail.com` (the confirmed subscriber) | The working subscription is removed and a new one needs confirming; alarms go silent. The template now rejects an empty value. |
| `knest-production-app` | `EmailFromAddress`, `TurnstileSiteKey`, `FeatureLabBooking`, `FeatureLabAttendanceQr`, `FeatureCommunity`, `ZeroDowntimeDeploy`, `Environment=production` | read the current values first: `aws cloudformation describe-stacks --stack-name knest-production-app --query 'Stacks[0].Parameters'` | Reverts to the default (Community `false`, zero-downtime `off`). |
| `knest-production-edge` (us-east-1) | `PriceClass` | `PriceClass_All` unless the owner chose `PriceClass_200` | The repository default would change the price class. |
| `knest-production-dns` | `DmarcReportAddress` | the mailbox the owner wants (default keeps the old one), `EnableCaa` `false` until step 14 | CAA off and DMARC unchanged are the safe defaults. |

To copy the current values into a change set without retyping, use `--parameters ParameterKey=Name,UsePreviousValue=true` for every parameter that does not change, and pass the two above explicitly.

Note on Turnstile (audit G-1, high): the live `TurnstileSiteKey` is **Cloudflare's published always-pass test key** (`1x00000000000000000000AA`). With it the human check passes for everyone, so bot protection on sign-in, contact and lab booking is off in effect. Step 2 replaces it. The secret in `knest-production/turnstile-secret` must be the matching real secret, not the test secret; its value was not read by any audit.

---

## 0. Owner decisions that block steps (no command)

- [ ] Who holds the MFA device for the operator role (step 1), and the second alert recipient (step 7).
- [ ] The DMARC report mailbox (step 8), and which certificate authorities issue for the domain (step 14).
- [ ] Which `pre-migrate-*` snapshots may be deleted, and the RPO and RTO targets.
- [ ] Privacy, terms and copy approvals (HD-06, HD-04): `scripts/ops/cutover-preflight.sh` gate G1 refuses without the signed evidence file.

## 1. Move off root: create the operator role  (gate)

Command (from the repository JSON; replace the MFA policy values that the files document):

```
aws iam create-role --role-name knest-production-operator --assume-role-policy-document file://infra/iam/operator-trust-mfa.json
aws iam put-role-policy --role-name knest-production-operator --policy-name knest-operator --policy-document file://infra/iam/operator-policy.json
aws iam create-policy --policy-name knest-assume-operator --policy-document file://infra/iam/user-assume-only.json
```

Expected: three JSON responses with no error; `aws sts get-caller-identity --profile <operator>` shows `assumed-role/knest-production-operator`, not `:root`.
Rollback: `aws iam delete-role-policy ...` then `aws iam delete-role --role-name knest-production-operator`. Additive; keep the root profile until the role works.
The shell-document statement in the operator policy (`ShellDocumentForSmokeAndDrillsDeleteWhenReplaced`) is a known root-shell grant (audit S-02). Keep it until smoke tests and drills have their own SSM documents, then delete that one statement.

## 2. Replace the Turnstile test keys  (gate, security)

1. In the Cloudflare dashboard create a Turnstile widget for `kiitnest.com` and `www.kiitnest.com`. Copy the site key and the secret key.
2. Store the secret: `aws secretsmanager put-secret-value --secret-id knest-production/turnstile-secret --secret-string '<the secret key>'` (type it into the shell; do not paste it into a ticket).
3. Pass the new site key as `TurnstileSiteKey` in the app update in step 6 (it is a public value).

Expected: after step 6 and a release, `curl -s https://kiitnest.com/login | grep -o 'data-sitekey="[^"]*"'` shows the new key and not `1x00000000000000000000AA`; a sign-in with a forged token is refused (`scripts/ops/cutover-preflight.sh` gate G2 reports PASS).
Rollback: put the previous secret value back and redeploy; this also reverts protection to the weak state, so only do it if sign-in is blocked for real users.

## 3. Merge, CI green, build the release image

```
git push origin claude/handover-final
gh pr create --base <default branch> --fill
gh run watch
```

Expected: CI shows all of: Lint, secret scan, hardcode lint, **No emoji gate, Token contrast gate, Migration safety lint**, typecheck, cfn-lint (now including `uptime.yaml`), unit tests, security audit, integration tests (with `FEATURE_COMMUNITY=true`; the job summary lists per-file seconds), and the image job. A stale local `.next` can no longer pass the integration tests: `pnpm build` writes `.next/BUILD_COMMIT`, and the suite refuses a build from another commit or a missing build.
Rollback: do not merge. Nothing is deployed by CI.

## 4. Deploy the security baseline stack (trail, GuardDuty, Access Analyzer)

```
aws cloudformation create-change-set --stack-name knest-production-security --change-set-name baseline-1 --change-set-type CREATE \
  --template-body file://infra/cfn/security-baseline.yaml --capabilities CAPABILITY_NAMED_IAM --parameters ParameterKey=Environment,ParameterValue=production
aws cloudformation describe-change-set --stack-name knest-production-security --change-set-name baseline-1
aws cloudformation execute-change-set --stack-name knest-production-security --change-set-name baseline-1
```

Expected: the change set lists only new resources (bucket, trail, detector, analyzer); status `CREATE_COMPLETE`; `aws cloudtrail get-trail-status --name <trail>` shows `IsLogging: true`.
Rollback: delete the stack; the log bucket is `Retain`.

## 5. Update the origin stack (health check 10 s, second slot, alarms, deletion protection)

The live stack is older than `origin.yaml` (audit A-05). Review the change set for security group and target changes; apply outside peak traffic. Optional: `EnableAccessLogs=true` for load balancer logs (audit A-06, off by default).

```
aws cloudformation create-change-set --stack-name knest-production-origin --change-set-name origin-1 --template-url <TPL>/origin.yaml \
  --parameters ParameterKey=EnableAccessLogs,ParameterValue=false <the unchanged parameters with UsePreviousValue=true>
aws cloudformation describe-change-set --stack-name knest-production-origin --change-set-name origin-1
aws cloudformation execute-change-set --stack-name knest-production-origin --change-set-name origin-1
```

Expected: modifications to the target group (health check 10 s, second target on port 3001), two security group rules, two new alarms, the load balancer attribute `deletion_protection.enabled=true`. `aws elbv2 describe-target-health` still shows port 3000 healthy.
Rollback: re-apply the previous template from S3 (keep the old object version); the 3001 target stays unhealthy and receives nothing while `ZeroDowntimeDeploy` is `off`.

## 6. Update the app stack (with the required parameters)

Pass the parameters in the table at the top. `FeatureCommunity` stays `false`. This update also carries: backup retention 14 days, the RDS memory alarm (already in the template), and the SES configuration set variable is set in step 8.

```
aws cloudformation create-change-set --stack-name knest-production-app --change-set-name app-1 --template-url <TPL>/app.yaml --capabilities CAPABILITY_NAMED_IAM \
  --parameters ParameterKey=Environment,ParameterValue=production ParameterKey=SiteUrl,ParameterValue=https://kiitnest.com \
  ParameterKey=AlertEmail,ParameterValue=admin.knest@gmail.com ParameterKey=TurnstileSiteKey,ParameterValue=<new site key> <every other parameter: UsePreviousValue=true>
aws cloudformation describe-change-set --stack-name knest-production-app --change-set-name app-1 --query 'Changes[].ResourceChange.[Action,LogicalResourceId,Replacement]' --output table
```

Expected, and the reason to read it: **no** `Replace` on `Database`, `AppInstance` or `AlertSubscription`; `ConfigSiteUrl` is not in the list (its value is unchanged); the Turnstile site key SSM parameter changes. If `ConfigSiteUrl` or `AlertSubscription` appears, stop: a parameter is wrong.
Then `aws cloudformation execute-change-set ...`. Rollback: update again with the previous parameters; the database has deletion protection and a final snapshot policy.

## 7. Uptime check and alert recipients (us-east-1)

```
aws cloudformation deploy --region us-east-1 --stack-name knest-production-uptime --template-file infra/cfn/uptime.yaml \
  --parameter-overrides Environment=production Hostname=kiitnest.com DistributionId=E2OTPCVYDVDLPE AlertEmail=<person 1> SecondAlertEmail=<person 2>
aws sns publish --region us-east-1 --topic-arn <AlertTopicArn output> --message "KNEST uptime test"
```

Expected: both people receive the AWS confirmation e-mail and click it; the test message then reaches both inboxes; `aws cloudwatch describe-alarms --region us-east-1 --alarm-name-prefix knest-production` shows `public-site-down` and `cloudfront-5xx-rate` in `OK`. Also confirm the older topic (`knest-production-alerts` in ap-south-1) has a confirmed subscriber: `aws sns list-subscriptions-by-topic --topic-arn <arn>` shows no `PendingConfirmation`.
Rollback: delete the stack (no data).

## 8. SES configuration set and DMARC reports

```
aws cloudformation deploy --stack-name knest-production-ses --template-file infra/cfn/ses.yaml
aws ssm put-parameter --name /knest-production/config/ses-configuration-set --type String --overwrite --value knest-production
```

(If the deploy document does not read `ses-configuration-set` yet, add `SES_CONFIGURATION_SET` to the environment file it writes, in the same release; sending works without it.) Then change the DMARC report address only after the mailbox exists: update `knest-production-dns` with `DmarcReportAddress=<monitored address>`.
Expected: `aws sesv2 get-configuration-set --configuration-set-name knest-production` returns it with the CloudWatch event destination; after a release, a test message shows up under the `AWS/SES` metrics with the `ses:configuration-set` dimension.
Rollback: unset the parameter; the set is harmless when unused.

## 9. Request logging (optional, off by default)

WAF logs (us-east-1): update `knest-production-waf` with `EnableLogging=true`. Expected: log group `aws-waf-logs-knest-production` receives records with `authorization`, `cookie` and `x-origin-verify` shown as `REDACTED`. Cost about 0.50 USD per GB. Rollback: `EnableLogging=false` (the group is deleted with the stack resource; export first if you need the records).
Load balancer logs: `EnableAccessLogs=true` on the origin stack (step 5). CloudFront logs: `EnableAccessLogs=true` on the edge stack; not recommended while the other two exist.

## 10. Release the image (by digest) and run the smoke

Dispatch `deploy-image.yml` with the exact `app_image` and `migrate_image` digests of the CI-built release and `environment=production`. Do not accept pre-filled defaults (audit O-05: they are old digests).

Expected: the pre-migrate snapshot is created, `pnpm migrate` applies migrations including `0021_missing_indexes_and_checks` (if the branches carrying 0019 and 0020 are merged first, those apply before it), the health check goes `healthy`, then `PYTHONUTF8=1 node scripts/hosted-smoke.mjs --url https://kiitnest.com` reports all checks passing.
Rollback: Case A or B in `docs/handover/RUNBOOK.md` section 6 (image only). A migration that cannot run on the old image needs a fix-forward or the snapshot restore (RUNBOOK 7.3). The CI migration lint now rejects any release that drops, renames or tightens something without a reasoned `knest:contract-ok` marker, so the old image should always run on the new schema.

## 11. Create the first super admin

RUNBOOK 5.4 (sign up, then the parameterised update in 5.5). Expected: `1 row updated role=super_admin`, then `/admin` opens after signing in again.
Rollback: the same block with `STAFF_ROLE='none'`.

## 12. Drills: restore, then malware screening

```
bash scripts/ops/restore-drill.sh --dry-run
bash scripts/ops/restore-drill.sh
bash scripts/ops/malware-drill-remote.sh <migrate-image@sha256:...>            # dry run
bash scripts/ops/malware-drill-remote.sh <migrate-image@sha256:...> --apply
```

Expected: the restore prints `RESTORE DRILL RESULT` with the time to usable; compare row counts from the app host; then the owner removes the `knest-drill-*` instance with the two commands the script prints. The malware drill reports the EICAR object quarantined and the benign PDF released. Record both in `docs/delivery/RESTORE-DRILL.md`. Also drill a point-in-time restore once (`aws rds restore-db-instance-to-point-in-time`), because the script only tests a snapshot.
Rollback: none needed; the drill never touches the live database; delete the drill instance.

## 13. Feature flags, one at a time, after their owner decisions

Community (`FeatureCommunity=true`) only after the launch checklist in `docs/community/LAUNCH-CHECKLIST.md`; lab booking and QR attendance after the lab operating policy. Each is a stack parameter change followed by a release. Rollback: set the parameter back to `false`; the routes answer 404 again.

## 14. DNS hygiene: CAA and the redirect domain (optional)

Only after listing every certificate authority in use. Update `knest-production-dns` with `EnableCaa=true` (and `CaaExtraIssuer=pki.goog` if Google issues for the domain). Expected: `dig CAA kiitnest.com` shows the Amazon names and `issuewild ";"`; the next ACM renewal still succeeds. Rollback: `EnableCaa=false` immediately if a renewal is refused. The `.in` zone has no A record and `kiitnest.in` is not on the distribution (the second certificate request FAILED): decide whether the redirect domain is wanted before launch.

## 15. Open to search engines and remove the access gate

Order: confirm steps 2, 6, 7, 10 and 11 are done; run `PYTHONUTF8=1 AWS_PROFILE=<operator> bash scripts/ops/cutover-preflight.sh` (all gates PASS); then set `SITE_INDEXING=on` through the app stack and clear `AccessHash` on the edge stack. Submit the sitemap in Search Console and Bing Webmaster.
Expected: `curl -s https://kiitnest.com/robots.txt` allows crawling and `curl -sI https://kiitnest.com | grep -i x-robots-tag` is empty.
Rollback: `SITE_INDEXING=off` and restore `AccessHash` (a release for the first, an edge update for the second).

## 16. First 24 hours

- [ ] `public-site-down` and `cloudfront-5xx-rate` remain `OK`; no `DbMemoryAlarm`, `EmailDeadAlarm` or `SesBounceRateAlarm`.
- [ ] The email outbox has no `dead` rows; the nightly cleanup log line shows `outbox=` counts.
- [ ] Read the integration job summary of the last CI run for any file approaching its duration budget.
- [ ] Credits end about 2026-12-18 to 12-19 (deep audit): replace the net-cost budget with a gross one before then (audit G-8).

## After launch (not blockers, tracked)

- S-01: the instance role can read the database master secret and the container can reach it (hop limit 2). Needs the migration to take its credential from CI or a host-only role. Commented in `infra/cfn/app.yaml` and `src/db/runtime-role.ts`.
- S-02: replace `AWS-RunShellScript` with named SSM documents for smoke and drills, then delete the marked statement.
- S-03: no second factor for staff.
- Delete the stale S-1 leftovers and the unused `knest-app` access key after the owner confirms who made them (audit A-04).
