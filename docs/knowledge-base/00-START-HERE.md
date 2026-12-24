# KNEST knowledge base

This folder is the one place to start. It is a short series of files, each answering one question, and each pointing at the
deeper documents that already exist. Everything here was checked against the code and the live AWS account on 2026-12-14;
where something could not be checked, it says so.

| Read | When you want to know |
|---|---|
| [01-architecture.md](01-architecture.md) | What the system is made of, who can do what, and where things live in the code |
| [02-infrastructure-and-costs.md](02-infrastructure-and-costs.md) | What is running in AWS today, what it costs, and how deploys work |
| [03-security.md](03-security.md) | The security controls, what was fixed, and what is still open |
| [04-quality-and-testing.md](04-quality-and-testing.md) | The checks that guard the code, how to run them, and the traps |
| [05-email-and-notices.md](05-email-and-notices.md) | Every email the platform sends, and how to mail a large audience |
| [06-decisions-and-open-items.md](06-decisions-and-open-items.md) | What is still undecided or undone, and who has to decide |
| [07-git-and-branches.md](07-git-and-branches.md) | The branch rules, what was merged, and how to recover a retired branch |
| [08-aws-resource-register.md](08-aws-resource-register.md) | Every AWS resource, its cost and class, and the cost-saving options with exact identifiers |

## The deeper documents (kept, and still the detail of record)

- `docs/handover/engineering/E1` to `E6`: engineering handover, one folder per area (auth and security, applications and
  operations, labs and attendance, data and CMS, frontend, infrastructure and delivery).
- `docs/handover/RUNBOOK.md`, `GO-LIVE-CHECKLIST.md`, `REFERENCE-ENVIRONMENT.md`, `REFERENCE-ROUTES.md`: operating the platform.
- `docs/LOCAL-TESTING.md`: running the whole platform on a laptop with fictional accounts.
- `docs/delivery/`: the formal delivery record (traceability against the stakeholder requirements, drills, threat models).
- `docs/audit/`: the audit reports that other documents and code still cite. Older working notes were retired.

## Ground rules that apply everywhere

1. One branch is the source of truth (see file 07). Nothing is deployed by pushing; deploys are manual workflow runs.
2. Run the checks in file 04 before merging. The integration suite needs a fresh `pnpm build` first.
3. Never put a secret, a token or the demo password in a document. The demo password lives only in `docs/LOCAL-TESTING.md`
   and works only against a local sandbox.
4. When a document and the code disagree, the code wins. Fix the document in the same change.
