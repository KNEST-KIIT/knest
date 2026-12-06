# KNEST: what works, what is pending, 6 December 2026

Branch `claude/handover-final`. This file is the single list for the handover. It was assembled from `HANDOVER-STATUS-2026-12-01.md`, `docs/delivery/TRACKER.md`, the 4 December war-room reports, the tester reports, and the 5 December AWS, performance and SEO audits. It was not re-tested end to end today; each section says how far its claims were checked.

## 1. Where the code and the live site stand

- The live site runs commit `06f8ed0` (reported on 3 December, not re-checked today). The branch is **25 commits ahead of `origin`**, and nothing has been pushed or deployed since.
- On top of that there is **uncommitted work**: the SEO changes, the performance changes, the AWS template edits, the admin-access card on the account page, and 12 deleted images under `public/`.
- Gates last run in full: unit tests 1231/1231 and integration files 00-36 on 4 December. Integration files 37-90 were **not re-run on the fresh build**. Nothing has been run since the latest commits or today's edits, except `tsc` and `eslint` on the changed files.
- A final `next build` has not completed since the performance and SEO changes.

## 2. What works (verified locally, not on production)

Accounts and sign-in (password, Google when configured), onboarding, role-aware dashboard, programs, applications (start, multi-step form, document upload through malware screening, submit, review, status change, audit row), the staff console (overview, applications, enquiries, members, audit, analytics, mail), Payload CMS for content, events with RSVP and capacity, hackathons (registration, teams, submissions), search, contact and enquiries, notifications, the public site, accessibility scans of every screen, and the migration chain from zero.

## 3. Built but switched off or unproven

| Module | State | What is missing |
|---|---|---|
| Community (directory, intros, messaging) | Built, **off** in production (`FEATURE_COMMUNITY` must be `"true"`) | Owner decisions: moderator rota, counsel on 18+ and message retention, strike policy, privacy notice. Consent withdrawal should end DMs (needs a migration). No retention job. Tester fixes not re-tested in a browser. |
| Lab booking and QR attendance | Built, **off** (`FEATURE_LAB_BOOKING`, `FEATURE_LAB_ATTENDANCE_QR`) | Lab operating policy (HD-16), real-device test, lab-head review, QR threat-model sign-off. |
| Malware screening of documents | Merged and tested with a GuardDuty simulator | The hosted drill (`scripts/ops/malware-drill-remote.sh`) has never run, so real detection is unproven. The new release needs four new environment values or the server refuses to start. |
| Restore from backup | Documented | **No restore has ever been run.** Recovery time cannot be quoted. |

## 4. Pending: only the owner can do these

1. Push the branch, open the pull request, let CI run (`gh auth login` first).
2. Apply the app stack change set (the template is over the inline size limit, so it goes from S3) and release the image.
3. Run the malware drill and the restore drill; record the times.
4. Replace the always-pass Turnstile test keys; confirm the SES sender and the alert email subscription; set the enquiry inbox.
5. Public cutover: certificate validation, DNS delegation, `SITE_URL`, then `SITE_INDEXING=on`; remove or open the private-first password gate.
6. Search Console and Bing Webmaster verification and sitemap submission; one host (apex or www) with a redirect for the other.
7. Approvals: privacy and terms text (HD-06), copy (HD-04), lab policy (HD-16), contract record (HD-21, HD-22), governing law for the Terms, archive destination and retention clock.
8. Content facts: SIEL application deadline and brochure file; what `/terms/facilities` should contain; official social profile URLs for structured data.
9. Decide analytics and a consent banner (India DPDP, plus EU and UK visitors).

## 5. Pending: AWS (from `docs/audit/2026-12-05-aws.md`, read-only audit, nothing applied)

- **High:** all work runs as the root user and no operator role exists (A-01); no CloudTrail trail (A-02).
- **Medium:** no GuardDuty, Access Analyzer or Config (A-03); IAM user `knest-app` has an active key from 2026-10-08 that nothing uses (A-04); the live origin stack is older than `origin.yaml` (A-05); no WAF, ALB or CloudFront logging (A-06); 7-day point-in-time recovery, 21 unpruned `pre-migrate-*` snapshots, no AWS Backup plan (A-07); single server, single-zone database, one alert subscriber (A-08); DMARC reports go to an old GoDaddy-era address (A-09).
- **Low:** CAA records, DNSSEC, host patching, stray resources, a pending RDS OS update (A-10 to A-14).
- Local template edits waiting for review: `infra/cfn/security-baseline.yaml` (new), load balancer deletion protection, CloudFront price class parameter, backup retention 7 to 14 days. Run `validate-template` and a change set before applying.
- Cost: about $64 gross in November, covered by credits. The $100 budget watches net spend and stays silent while credits last. Check when the EC2 free period ends.

## 6. Pending: engineering

From the 4 December war-room reports. Some were fixed in the latest commits (labelled hackathon forms, hero first paint, random join codes); verify before relying on this list.

- **Product (P1):** student journey strip shows the wrong stage for two stages (PM-01); applicants see a status but no decision message or next steps (PM-02); the mentor pipeline dead-ends after onboarding (PM-03); a startup cannot request a mentor (PM-04); reviewers cannot see who the applicant is, and there is no export (PM-05, PM-06); the institution has no outcomes view (PM-07); faculty have no role (PM-08); staff cannot see event registrants (PM-09); KIIT affiliation is not recorded (PM-10).
- **Security (P2 and P3):** no MFA or step-up for staff, with 30-day sessions (S-03); the instance role can read the database master secret (S-01); confirm the WAF is attached in production (S-04); CSP still allows `unsafe-inline` (S-08); the rate-limiter key is spoofable (KN-22c, a documented failing test).
- **Operations (P0 and P1):** no restore drill (O-01); no durable trail (O-02); no customer-view uptime check (O-03); rollback is image-only and migrations are forward-only (O-04).
- **Quality:** integration tests can run against a stale build and still pass (Q-01, Q-02); CI does not run the emoji, contrast and axe gates (Q-07); Community is not tested in the CI environment (Q-03).
- **Design:** three surface styles, the shared Button bypassed in 43 files, hand-built alerts, a destructive trigger that is neutral (DS-01 to DS-05); still open from earlier: native confirm dialogs, edge fade on scrolling tables, staff mobile navigation, reason field on deactivate and role change, audit filters, document-screening queue, erase-member-data screen, CSV export.
- **Performance (from `2026-12-05-performance.md`):** every public page renders per request because the layout reads the session; framer-motion loads everywhere; the 14 MB brochure PDF is in the image; source images are large; the final build was not measured.
- **Known gaps in the shipped docs:** about 35 seconds of downtime per deploy; manual screen-reader walk-through and staff training not done; no upgrade rehearsal of a migration on a populated database.

## 7. Staff roles and the admin entry point

- Staff roles: `super_admin`, `program_manager`, `reviewer`, `content_admin`, `startup_manager`, `mentor_manager`, `lab_admin`. Which screens each can open is defined in `src/server/auth/roles.ts` and enforced on the server; a screen a role cannot open returns a 404.
- Setting a staff role on an account is all it takes. There is no separate admin account. Staff see a "Staff console" link in the account menu and the side rail, and (added 6 December) an **Admin access** card on `/dashboard/account` showing their role and an "Open staff console" button, plus "Content management" for roles that manage CMS content.
- Only a super admin can change roles (`/admin/members`). The first super admin on production must be created once with `pnpm db:seed` (RUNBOOK §5.4, never tried on the hosted image) or by a one-row database update.

## 8. Suggested order for the next team

1. Commit and push; get CI green; run `next build` and the full integration suite one batch at a time.
2. Create the operator role and move work off root; deploy the security baseline stack.
3. Run the restore and malware drills.
4. Close the product P1 items before inviting real applicants.
5. Resolve owner decisions, then switch on Community and labs one at a time.
6. Cut over DNS, remove the password gate, set `SITE_INDEXING=on`.
