# Agent 4 report: test infrastructure, CI, operations, backend defects, infrastructure code

Branch `worktree-agent-a50d4f681f2fcdba3`, reset to `458a1a6` (`claude/handover-final`) at the start. Repository code only: no AWS call, no push, no deploy, no `next build`, no full integration suite. Commits are small and end with the co-author line.

## Built

### Quality and CI
| Item | What | Files |
|---|---|---|
| Q-01, Q-02 | `postbuild` writes `.next/BUILD_COMMIT` (HEAD plus a hash of uncommitted source). Integration `global-setup` refuses a missing build, a missing marker, or a marker that differs from the tree now. The `if (BUILD_ID exists)` branch is gone, so no DB-only partial green. | `scripts/lib/build-marker.mjs`, `scripts/write-build-commit.mjs`, `package.json`, `tests/integration/global-setup.ts` |
| Q-03 | `FEATURE_COMMUNITY: 'true'` in the CI integration job; new HTTP test proves the running server honours the flag. Flag-off 404 stays covered in-process by files 55 and 56. | `.github/workflows/ci.yml`, `tests/integration/57-community-flag-http.test.ts` |
| Q-05 | Custom reporter prints per-file seconds, appends to the GitHub job summary, and (when `INTEGRATION_FILE_BUDGET_ENFORCE=1`) fails a file over budget. CI: budget 150 s, enforced. | `tests/support/duration-report.ts`, `duration-reporter.ts`, `vitest.integration.config.mts` |
| Q-06 | Request-level tests: notification mark-read (stranger 401, other member refused, owner OK, unknown id), `calendar.ics` (valid VEVENT, draft and unknown 404), judging route (signed-out redirect with `next`, unknown event 404). | `tests/integration/58-request-level-gaps.test.ts` |
| Q-07 | `check_no_emoji.py` and `validate_contrast.py` added to the `static` job. The axe gate needs a rendered app and already runs in the integration job (`35-accessibility`); noted in the workflow. | `.github/workflows/ci.yml` |
| O-04 | Migration lint: rejects DROP, RENAME, type change, SET NOT NULL, TRUNCATE, NOT NULL column without default unless a reasoned `knest:contract-ok` marker (three or more words) is present; comments ignored; Payload `down` ignored; refuses to pass on nothing. Sample destructive fixture. Step added to CI. | `scripts/lib/migration-lint.mjs`, `scripts/lint-migrations.mjs`, `infra/ci/fixtures/destructive-migration.sql`, `infra/ci/migration-lint.test.ts` |
| KN-22c | Client address in `x-forwarded-for` mode is now the entry the trusted proxy appended, counted from the right (`CLIENT_IP_TRUSTED_HOPS`, default 1), never the caller-written left side. Production already used CloudFront's viewer-address header. The `it.fails` test is now a real passing test. | `src/server/security/client-ip.ts` and test, `src/server/env.ts`, `tests/integration/40-analytics.test.ts` |

### Backend (`docs/audit/2026-12-04-war-room/backend.md`)
Done: BE-01 (already fixed on this branch: no `joinCode` in `listOpenTeams`; verified, not changed), BE-02 (411 for unbounded uploads, capped streaming read for analytics), BE-03 (single semi-join count), BE-04 (unblock reopens a blocked thread when no block remains), BE-06 and BE-19 (indexes, migration 0021), BE-07 (atomic upsert and conditional submit), BE-09 (anonymise scrubs the outbox rows, pending ones expire; 30-day outbox retention in the daily cleanup), BE-10 (public gallery and open-team lists bounded), BE-12 (member row locked before the strike), BE-13 (exact token identifiers), BE-15 (no repeat writes on blank dead rows), BE-17 (shared error boundary on the routes named), BE-18 (`parseIntegerId`), BE-21 (completion idempotent, funnel counted once), BE-22 (score transaction, four CHECK constraints in 0021). Helpers: `src/server/http/request-guards.ts` with unit tests.

Migration `0021_missing_indexes_and_checks.sql` plus its journal entry (`idx 21`, `when` 1796900000000 so it sorts after 0019 and 0020). Applied to an empty embedded PostgreSQL 16 with the real migrator: exit 0, all indexes and four constraints present. The two raw SQL fragments (outbox scrub, activation count) were also executed there.

### Infrastructure
| Item | What |
|---|---|
| O-03 | New `infra/cfn/uptime.yaml` (deploy in us-east-1): Route 53 HTTPS health check with body match, alarm on `HealthCheckStatus` (missing data breaches), CloudFront 5xx-rate alarm, own SNS topic with two optional e-mail subscribers. |
| A-05 | `origin.yaml` header documents the live drift and the fixes; test pins them (10 s check, second slot, two alarms, deletion protection). |
| A-06 | Optional, default off: WAF logging with redaction (`waf.yaml`), ALB access logs bucket (`origin.yaml`), CloudFront standard logs (`edge.yaml`). |
| A-09 | SES configuration set with CloudWatch bounce, complaint, reject, delay events (`ses.yaml`); `DmarcReportAddress` parameter (default equals the live address). |
| A-10 | `EnableCaa` (default false) and `CaaExtraIssuer` in `dns.yaml`. |
| S-01 | Cannot be tightened without changing how migrations get credentials. Documented as a known gap in `app.yaml` and corrected the false claim in `src/db/runtime-role.ts`. |
| S-02 | Operator policy: root-shell document split into its own deletable statement; instance access now an exact tag match. Not removed, because `hosted-smoke-remote.sh` and `malware-drill-remote.sh` need it. |
| S-04 | Test pins that the web ACL parameter is required with no default and attached. |
| Deep audit 12-06 | App stack Rules fail validation on a production `SiteUrl` containing `.cloudfront.net` or an empty `AlertEmail`; ECR keeps 8 images; RDS memory alarm already existed as `DbMemoryAlarm` (test pins it). Turnstile always-pass key noted in `GO-LIVE-CHECKLIST.md` as step 2. |

### Docs
`docs/handover/RUNBOOK.md` section 5.4 rewritten (sign up, then a parameterised update) and new 5.5 (assign any staff role by SQL via SSM, with exact commands, no secrets, audit row, rollback). New `docs/handover/GO-LIVE-CHECKLIST.md`: 16 ordered steps, each with command, expected output and rollback, plus the required-parameters table.

## Tests and results
- `tsc --noEmit`: clean (twice, after backend and at the end).
- ESLint on all touched and new TS files: 0 errors (one unused import fixed).
- vitest, `--maxWorkers=1`: `infra` (all 21 files, 375 tests) pass, including new `infra/ci/*` (build marker, duration summary, migration lint with CLI runs) and `infra/cfn/ops-controls.test.ts`; `src/server/{http,security,community,hackathons,analytics}`, `src/server/env.test.ts`, `src/app/api`, `src/db` (23 files, 267 tests) pass.
- cfn-lint 1.58.0: clean on `app`, `ci`, `origin`, `edge`, `waf`, `dns`, `ses`, `uptime` and the rendered `s1 app` and `production ci`.
- `bash -n` clean on `restore-drill.sh`, `malware-drill-remote.sh`, `hosted-smoke-remote.sh`, `cutover-preflight.sh`, `cutover-apply.sh`. Both drill scripts were re-read; no defect found. shellcheck is not installed on this host. The restore `--dry-run` needs AWS access and was not run.

## Not completed, and why
- **Integration tests 57 and 58 were written but not run** (they need `next build` and the server; forbidden here). Review them in the first CI run. Also the changed routes (411 on missing Content-Length, event id validation) are covered only by unit tests until then. 411 assumes browsers and the ALB pass a Content-Length for multipart uploads (they do).
- BE-05 (older-message paging), BE-08 (encrypt webhook secrets), BE-11 (needs a dedupe plus `ON CONFLICT` change), BE-14 (outbox in the same transaction), BE-16 (error envelope), BE-20, BE-24, the N+1 in `listRegisteredEventsForUser`, the vote-count rows in the gallery, and BE-21's prerequisite check (a product decision) are open: each changes UI contracts, needs a migration beyond 0021, or needs a decision.
- Schema TypeScript was deliberately not edited for the new indexes and no 0021 snapshot was generated: after merging 0019 and 0020 run `drizzle-kit generate`; it must report no changes. The journal file will conflict with the other agents' entries; keep all three, in order.
- Q-04 (tests for tester defects N10, N7, N8) belongs to the UI agents' fixes.
- S-01, S-02 (full), S-03, O-01 (no restore ever run), O-02 deploy, O-05 (`deploy-image.yml` defaults), O-06 to O-11, A-01 to A-04, A-07, A-08 need the owner or AWS, or touch workflows outside this brief. `deploy-image.yml` still carries old default digests: remove them before the first dispatch (checklist step 10 says not to accept them).
- The WAF log group and the edge log bucket have no Retain policy, because the S-1 renderer test requires `edge` and `waf` to render unchanged and Retain-free; export the log group before deleting the stack.
- Unrehearsed on AWS: every template (cfn-lint only), the SSM helper in RUNBOOK 5.5 (it assumes the app image has `pg`, and that `/opt/knest/current` holds the running digest), and the uptime check path through the web ACL.
