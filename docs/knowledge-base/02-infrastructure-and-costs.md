# 02. Infrastructure and costs

Checked read-only against the live account on 2026-12-14 (account `166917387892`, regions `ap-south-1` and `us-east-1`).
Nothing in AWS was changed during the audit.

## What is running

Seven CloudFormation stacks, all `knest-production-*`:

| Region | Stacks | What they hold |
|---|---|---|
| ap-south-1 (Mumbai) | `dns`, `ses`, `origin`, `app`, `ci` | DNS zones, mail identity, the load balancer, the app host and database, image registry and CI roles |
| us-east-1 | `edge`, `waf` | CloudFront distribution and the web application firewall (these must live in us-east-1) |

Request path: DNS, CloudFront (with WAF), the internet-facing load balancer, **one** EC2 host (`t4g.small` per the template; the live instance type was not read back; running the app in
Docker), and one single-AZ RDS PostgreSQL 16 (`db.t4g.micro`, 20 GB, encrypted, deletion protection on, 7-day automated backups).

Also present and in use: six S3 buckets (media, quarantine, clean documents, template storage), one ECR repository
(`knest-app`, last 20 images kept by a lifecycle rule), six Secrets Manager secrets (all read in the last week), six KMS keys (counting AWS-managed ones),
two Route 53 zones (`kiitnest.com`, `kiitnest.in`), a GuardDuty malware-protection plan for the documents bucket,
and SES with the `kiitnest.com` domain verified.

## What it costs

Gross usage cost (credits and refunds excluded), from Cost Explorer:

| Month | Gross |
|---|---|
| October 2026 | $35.91 (partial month of the running stack) |
| November 2026 | **$64.75** |
| December 2026 (13 days) | $28.39, about $65 a month at this pace |

November by service: RDS $20.35, load balancer $17.21, public IPv4 addresses (VPC) $10.81, WAF $10.01, Secrets Manager $2.80,
EC2 other $1.83, Route 53 $1.01, ECR $0.72. By region: Mumbai $53, global $11, N. Virginia $0.40. No other region has spend.

**The bill shows $0.00 because credits are offsetting all of it.** That will not last. Check the credit balance and expiry in the
Billing console and budget for roughly $65 a month plus data transfer once credits end. (Credit details are not exposed to the
API, so the balance and end date are unverified.)

Where the money is not wasted: the two public IPs that look like stray Elastic IPs belong to the load balancer. All six secrets
are in use. There are no idle volumes, NAT gateways or stray instances. The only genuine, small waste is old database snapshots.

## Findings and proposals (none applied)

| Finding | Evidence | Proposal |
|---|---|---|
| **No CloudTrail trail exists** | `describe-trails` and `list-trails` return nothing | Deploy the repo's security-baseline template. The first management-events trail is free. This is an account-wide security change: needs approval |
| **27 manual RDS snapshots** | One "pre-migrate" snapshot per deploy since 11 Oct, 540 GB provisioned in total | Backup storage costs $2.61 a month in total, so this is a retention choice, not a saving. Keep the newest 5 and anything under 30 days; list the rest for approval before deleting |
| **The CLI profile is the root user** | `sts get-caller-identity` returns `...:root` | Root has MFA and no access keys (good). Move day-to-day access to an IAM Identity Center user or a scoped role |
| **Single host, single-AZ database** | EC2 count 1, `MultiAZ false` | A deliberate cost choice. Document the accepted recovery time or add an Auto Scaling group of one and Multi-AZ before launch |
| **The deploy replaces the running container** | `docker rm -f` in the deploy document | Drill the two-slot deploy (`ZeroDowntimeDeploy`) and make it the default |
| **Instance role can read the DB master secret** | Marked "known gap S-01" in `infra/cfn/app.yaml` | Run migrations from a separate role or CI |

## Mail capacity

SES is out of the sandbox: **50,000 emails a day, 14 a second**, nothing sent in the last 24 hours. A 20,000-person notice takes
about 24 minutes to drain. SPF, DKIM and DMARC records are defined in `infra/cfn/dns.yaml`; whether they resolve correctly
live was not checked.

## Deploys

All four AWS workflows (`release-image`, `deploy-image`, `host-cleanup`, `inspect-deploy`) are **manual** (`workflow_dispatch`).
A push or a merge never deploys. CI (`ci.yml`) runs on every push and pull request. `deploy-image.yml` has no CI or scan gate
and hardcodes two default image digests; treat it as an emergency rollback path only.

## Where the detail lives

`docs/handover/engineering/E6-infrastructure-delivery/` (16 files: topology, IAM, deploy document, edge, CI, cost model,
failure and recovery), `docs/handover/RUNBOOK.md`, `docs/delivery/AWS-NATIVE-ARCHITECTURE.md`.
