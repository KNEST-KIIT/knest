# 07. Git and branches

## The rule

**One branch is the source of truth: `codex/production-v1`** (the repository default branch). Work happens on a short-lived branch, is merged here through a pull request that passes CI, and the short-lived branch is deleted. Pushing never deploys: every AWS workflow is a manual run.

## What was consolidated (2026-12-14)

- The default branch had no engineering work after October. The delivery, audit, security, performance, accessibility, email and mass-mail work of the last weeks lived on `claude/handover-final` (127 commits ahead, 0 behind), so it was brought in as a plain fast-forward. No history was rewritten and nothing was force-pushed.
- The antigravity UI/UX branch `ux_ui_audit_redesign` was merged (one conflict, resolved by keeping both intents).
- From other branches only the genuinely missing pieces were taken: the 29 engineering handover documents for frontend and for infrastructure, five route loading skeletons and a design-drift test.
- 43 unreferenced working notes (old audit rounds, agent reports) were retired from `docs/`.

## The safety net

Before anything was retired, every branch and its full history was saved to one file **outside the repository**: `C:/Users/anand/Desktop/knest-backups/all-branches-2026-12-14.bundle` (57 MB, verified). It restores any branch:

```
git clone C:/Users/anand/Desktop/knest-backups/all-branches-2026-12-14.bundle restored
cd restored
git branch -a    # then check out the branch you want
```

The exact commit of each retired remote branch is recorded below. Keep the bundle somewhere private: it also contains the commercial documents that are not in the repository.

## Remote branches retired

Branches whose every commit is already in the default branch (nothing lost):

| Branch | Commit | Last commit |
|---|---|---|
| `agent/accounts` | `3015e1d917` | 2026-10-12 |
| `agent/attendance` | `866ef9fb0e` | 2026-10-12 |
| `agent/content` | `7621fefddc` | 2026-10-12 |
| `agent/docs-e1` | `75a7f5e579` | 2026-10-12 |
| `agent/docs-e2` | `6fa2929451` | 2026-10-12 |
| `agent/docs-e3` | `a89caed921` | 2026-10-12 |
| `agent/docs-e4` | `c5d37ee22c` | 2026-10-12 |
| `agent/labs` | `0877a37171` | 2026-10-12 |
| `codex/dns-origin-preservation` | `5e4f1456f7` | 2026-10-18 |
| `codex/header-fit` | `823f8113ed` | 2026-10-17 |
| `codex/phase1-rc-2026-10-28` | `fb8fbc455a` | 2026-11-02 |
| `codex/retention-assurance` | `7f00489181` | 2026-10-17 |
| `codex/runtime-container-ci` | `42369380ff` | 2026-10-17 |
| `delivery/p1-containment` | `27d3dcd242` | 2026-10-09 |
| `ux_ui_audit_redesign` | `85fd1eada5` | 2026-12-09 |

Branches that held commits not in the default branch, and what became of them:

| Branch | Commit | Last commit | Unique commits | What became of it |
|---|---|---|---|---|
| `agent/docs-e5` | `c8b33e41f3` | 2026-10-12 | 6 | Frontend handover docs taken; the rest was stale |
| `agent/docs-e6` | `de1562c371` | 2026-10-12 | 6 | Infrastructure handover docs taken; the rest was stale |
| `agent/hardening` | `52d32d9f43` | 2026-10-12 | 1 | Stale snapshot or already integrated; kept only in the backup bundle |
| `claude/knest-ecosystem-platform-g9erjs` | `aa725f4212` | 2026-10-08 | 1 | Stale snapshot or already integrated; kept only in the backup bundle |
| `claude/knest-invoicing-maintenance-8rh7gd` | `88c7e4a4c2` | 2026-09-16 | 5 | Commercial AMC proposal and invoices; not engineering, kept only in the backup bundle |
| `claude/pro-ui-ux-skills-guzkyk` | `f03e139132` | 2026-09-09 | 11 | Old web-session UI work (Sep); superseded |
| `claude/pro-ui-ux-skills-guzkyk-green-backup` | `a1cf936d58` | 2026-08-31 | 9 | Backup copy of the above; superseded |
| `claude/website-content-uiux-audit-qem7nv` | `f801914b74` | 2026-09-10 | 8 | Old web-session content audit (Sep); superseded |
| `containment/maintenance` | `aa725f4212` | 2026-10-08 | 1 | Stale snapshot or already integrated; kept only in the backup bundle |
| `worktree-agent-aff0d38178892530a` | `2094e58303` | 2026-12-07 | 7 | Five loading skeletons and the design-drift test taken; the rest already present |

## Local branches and worktrees

Local branches are per machine and were not part of the GitHub cleanup. Several folders under `.claude/worktrees/` and `~/.gemini/antigravity/worktrees/` are Git worktrees of retired branches. Remove each with `git worktree remove <path>` once you no longer need any uncommitted files in it, then `git branch -d` the branch.

## GitHub settings worth setting

- Branch protection on `codex/production-v1`: require the CI checks and one review.
- Make the repository private if it should not be public (see file 06).
- Dependabot reported 93 alerts against the old default-branch state. Re-check after this consolidation: `pnpm audit --prod` now shows one accepted moderate advisory.
