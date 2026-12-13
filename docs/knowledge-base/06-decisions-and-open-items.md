# 06. Decisions and open items

Things nobody has finished, and the person who has to decide. Nothing here was changed without approval.

## Decisions needed from the owner

1. **Staff two-step sign-in**: make `STAFF_MFA_REQUIRED=true` a boot requirement in hosted production? Every current staff
   member must enrol first or they cannot sign in.
2. **Is the public GitHub repository intentional?** It exposes the AWS account number, stack names, infrastructure design and
   delivery documents. If not, make it private. Consider also whether `docs/delivery` should be public.
3. **The default branch** and the Dependabot alerts: see file 07.
4. **CloudTrail**: deploy the security-baseline template to start recording AWS activity (free for the first trail).
5. **Old RDS snapshots**: 27 deploy snapshots since October. Pick a retention rule (suggested: newest 5 plus 30 days). Saves
   at most about $2.60 a month.
6. **Single host and single-AZ database**: accept the outage risk until launch, or fund an Auto Scaling group of one and Multi-AZ.
7. **Zero-downtime deploy**: drill it and make it the default; the current deploy drops requests for up to 90 seconds.
8. **Member role gating (SEC-10)**: should the server refuse ventures, applications and public profiles to roles the navigation
   hides them from, or is the navigation purely cosmetic?
9. **Vercel**: a Vercel check runs on pull requests. Confirm whether it hosts anything and whether a production deploy is
   connected to the default branch, since hosting is otherwise AWS.
10. **Commercial documents**: a retired branch held an AMC proposal and invoices (`docs/commercial`). They are in the backup
    bundle, not in the repository. Decide where they live (private storage).

## Not built, by decision or by scope

- Marketing consent and unsubscribe (the mail channel is institutional notices only).
- A password-changed email, contact-form acknowledgement, event unregister email, mentor-vetting email.
- A per-profile opt-out from search engines for public student profiles (needs a schema change).
- Hackathon rules: removed judges' scores still count, partial scorecards are accepted, minimum team size is not enforced,
  announcements are not atomic, AI review runs inside one request.
- Notifications are capped at 10 with no pagination or "mark all read".
- Applications can be accepted or rejected but not reopened.
- Notify-me emails for programs are not sent (the form now says honestly that the team keeps the list).
- Public HTML cannot be cached at the edge (the CSP nonce makes every page dynamic).
- QR library still loads on `/dashboard/account`; the 14 MB brochure PDF ships in the image.

## Not verified

Core Web Vitals and load behaviour; live DNS records for SPF, DKIM and DMARC; the real Gmail and Outlook rendering of emails
(only Chromium was used); the live EC2 instance type; AWS credit balance and expiry; the Community feature (flag off).
