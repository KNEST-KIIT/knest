# 08. AWS resource register and cost optimisation plan

Audit of 2026-12-14. Account `166917387892`, not part of an AWS Organization, no linked accounts. All **18 enabled regions** were
swept for every cost-bearing resource type (compute, storage, snapshots, images, addresses, NAT, VPCs and endpoints, load
balancers, databases, Lambda, ECS, DynamoDB, ElastiCache, queues, topics, log groups, stacks, secrets, registries, alarms).
Resources exist only in **ap-south-1 (Mumbai)** and **us-east-1** (two stacks and one replicated secret). Every other region is
empty. The audit was read-only. Nothing was changed.

Access limits: the CLI profile is the account root user, so permissions were not a constraint. AWS Support APIs are unavailable
because the account is on the Basic plan. Credit balance and expiry are not exposed by the API (see the Billing console).
Resource-level cost allocation is not enabled, so per-resource costs below are derived from usage type and rates.

## Resource register

Environment for everything is **production** (stack prefix `knest-production-`). Utilisation is the last 14 days.

| Service | Resource | Region | Purpose | Cost (Nov, gross) | Utilisation | Dependencies | Class |
|---|---|---|---|---|---|---|---|
| EC2 | `i-0dbccc58bd903416e` t4g.small, running since 30 Oct | ap-south-1 | Runs the app in Docker | about $12 (not itemised in billing; covered by the free allowance or credits) | CPU avg 2%, peak 63% | ALB, RDS, S3, SQS, SES, Secrets | KEEP |
| EBS | root volume of the instance | ap-south-1 | Host disk | small | n/a | the instance | KEEP |
| RDS | `knest-production-app-database-qnuuhlcafmbh` db.t4g.micro, single-AZ, 20 GB, encrypted, deletion protection | ap-south-1 | Production database | $20.35 (instance $15.12, storage $2.62, backup $2.61) | CPU avg 4%, 3 connections, 1.7 GB used | the app, migrations | KEEP (see snapshots) |
| RDS snapshots | 27 manual `pre-migrate-*` plus 9 automated | ap-south-1 | Pre-migration recovery points; 7-day automated backups | within the $2.61 backup line | not applicable | deploy document | OPTIMIZE (approval) |
| ELB | one internet-facing ALB, 2 AZs | ap-south-1 | CloudFront origin | $17.21 | 20,189 requests in 14 days | CloudFront, the instance, WAF | KEEP, see option A |
| VPC | 3 public IPv4 addresses (2 on the ALB, 1 on the instance) | ap-south-1 | Reachability | $10.81 (3 x $0.005 x 730 h = $10.95) | n/a | ALB, instance | KEEP, see option A |
| CloudFront | distribution `E2OTPCVYDVDLPE` | global | CDN and TLS | $0 (inside free tier) | not measured | WAF, ALB, DNS | KEEP |
| WAF | `knest-production-web-acl` (CloudFront scope) | us-east-1 | Edge firewall, 3 managed rule groups, login rate rule | $10.01 | not measured | CloudFront | KEEP (security) |
| Route 53 | zones `kiitnest.com` (17 records), `kiitnest.in` (6) | global | DNS | $1.01 | live | everything | KEEP |
| ACM | `kiitnest.com`, `origin.kiitnest.com` | us-east-1, ap-south-1 | TLS | $0 | issued | CloudFront, ALB | KEEP |
| Secrets Manager | 6 secrets in Mumbai (turnstile, origin-verify, auth, payload, db-runtime, RDS master), 1 replica in us-east-1 | both | App secrets | $2.80 | all read in the last week | the app, edge | KEEP |
| KMS | 1 customer key `alias/knest-production-documents`; 5 AWS-managed (free) | ap-south-1 | Encrypts applicant documents | $0.38 (December, part month) | in use | documents bucket | KEEP (never delete: data becomes unreadable) |
| S3 | `knest-production-app-bucket-rv2hgfs8xskb`, `-documents-166917387892`, `-quarantine-166917387892` (all versioned, lifecycle rules, public access blocked) | ap-south-1 | Media, applicant documents, quarantine | about $0 (tiny: quarantine 85 bytes) | no uploads yet | app, GuardDuty | KEEP |
| S3 | `knest-templates-166917387892` (82 KB), `cf-templates-...` x2 (9 KB, 12 KB) | ap-south-1, us-east-1 | CloudFormation templates | $0 | n/a | stack updates | KEEP |
| ECR | `knest-app`, 20 images, lifecycle keeps the last 20 | ap-south-1 | App images | $0.72 | n/a | deploys | KEEP |
| SQS | `knest-production-scan-results` and its DLQ | ap-south-1 | Malware-scan results | $0 | live | GuardDuty, worker | KEEP |
| SNS | `knest-production-alerts` | ap-south-1 | Alarm notifications | $0 | live | alarms | KEEP |
| EventBridge | 4 rules | ap-south-1 | Defined by the stacks; their targets were not inspected | $0 | not inspected | the stacks | KEEP |
| GuardDuty | malware protection plan `42d118d67845a2f0841f` | ap-south-1 | Scans uploads | usage-based, $0 so far | active | documents bucket | KEEP (security) |
| CloudWatch | 21 alarms, 2 log groups (RDS log 30-day retention, app log 7-day) | ap-south-1 | Monitoring | $0 | live | alarms to SNS | KEEP |
| SES | domain identity `kiitnest.com`, production access, 50,000 per day, 14 per second | ap-south-1 | Mail | $0 (nothing sent in 24 h) | idle | the app | KEEP |
| IAM | 4 roles (ci-push, ci-deploy, ec2, guardduty-malware), all used in the last week; 7 service-linked | global | Access | $0 | active | everything | KEEP |
| CloudFormation | 5 stacks in Mumbai (dns, ses, origin, app, ci), 2 in us-east-1 (edge, waf) | both | Owns all of the above | $0 | in sync | all | KEEP |

Not present anywhere: NAT gateways, standalone Elastic IPs, idle or unattached volumes, Lambda, ECS, EKS, DynamoDB,
ElastiCache, OpenSearch, Redshift, extra VPCs or endpoints, AWS Backup plans, Config, Security Hub, Savings Plans, Reserved
Instances, Marketplace subscriptions. There are **no hidden or forgotten resources**.

## Cost summary

| Metric | Amount (USD) |
|---|---:|
| Net bill, September to now | $0.00 (credits offset all usage) |
| Gross usage, October (partial) | $35.91 |
| Gross usage, November | **$64.75** |
| Gross usage, December, 13 days | $28.39, about $65 a month |
| Annualised at the current rate | about $780 |
| Savings verified so far | **$0. No change has been made.** |

Credits are hiding all of this. Their balance and expiry could not be read; check Billing, then Credits. Budget for about $65 a
month, plus data transfer and SES at real traffic, once they end. Convert to INR at the day's rate.

## Options (none applied)

**A. Drop the load balancer (about $24 a month, 37%).** The ALB ($17) and its two public IPv4 addresses ($7) serve one
instance and about 1,400 requests a day. CloudFront could reach the instance directly. It is the only large saving, but it is a
design change: origin TLS and the origin-verify secret move to the instance, health checks and the two-slot deploy lose their
front door, and the `origin.yaml` stack is retired. Do not do this before launch hardening. Needs a plan and your approval.

**B. Prune old deploy snapshots (about $1 to $2 a month).** Keep the 5 newest manual snapshots (#23 to #27) and all automated
ones; remove #1 to #22. Backup storage costs $2.61 in total, so this is housekeeping, not a saving worth risking recovery for.
Exact candidates, all in ap-south-1, all `pre-migrate-` snapshots of the database above:
`20261011074349`, `20261011075449`, `20261011125627`, `20261011150439`, `20261030040215`, `20261030063751`, `20261030080147`,
`20261030094820`, `20261030105932`, `20261031051005`, `20261101135830`, `20261101140738`, `20261101162244`, `20261101192239`,
`20261120175936`, `20261120231503`, `20261121050950`, `20261121082405`, `20261201172518`, `20261202050545`, `20261202120724`,
`20261207124236`. **Irreversible.** Keep: `20261207161748`, `20261207203306`, `20261208121247`, `20261208135730`, `20261209183015`.
Also add a rule to the deploy document so snapshots stop accumulating (the infra audit found none exists).

**C. One-year RDS reservation (about $4 to $5 a month).** A commitment, not cleanup; skip until usage is stable.

**D. Secrets to Parameter Store (about $2 a month).** Not recommended: loses generation and rotation for little gain.

**E. Right-sizing.** The host and the database are already the smallest sensible sizes. A `t4g.micro` host (1 GB) would not hold
Next.js and Payload together. No change.

## Security and resilience gaps (separate from cost)

- No CloudTrail trail. Deploy the repo's `security-baseline` stack (`knest-production-security-baseline`): the first
  management-events trail is free. Account-wide change: needs approval.
- `uptime` (external health check and alarms) and `security-baseline` are defined in the repo but **not deployed**.
- Root user is used for the CLI. It has MFA and no access keys; use an Identity Center user or a scoped role day to day.
- Single instance and single-AZ database; no AWS Backup plan or cross-region copy of documents.

## Scorecard (1 to 10, honest)

| Dimension | Score | Why |
|---|---:|---|
| Resource utilisation | 8 | Smallest sensible sizes, no idle resources; utilisation of CloudFront and WAF not measured |
| Compute cost | 9 | One small instance, 2% average |
| Storage cost | 9 | Tiny, lifecycle rules on all versioned buckets |
| Database cost | 8 | Right-sized; snapshot housekeeping outstanding |
| Networking cost | 6 | $28 of $65 is the ALB and public IPv4 for one instance (option A) |
| Monitoring cost | 9 | CloudWatch $0, retention set |
| Security and compliance | 5 | No CloudTrail, root CLI use, public repo, production environment unrestricted |
| Simplicity | 8 | Everything is defined in 10 templates, nothing orphaned |
| Dependency integrity | 9 | Every resource maps to a stack and a feature |
| Overall cost efficiency | 7 | Lean already; the one big lever is a design change |

Billing verification (phase 8) and post-change validation (phase 7) are not applicable: no change was made.
