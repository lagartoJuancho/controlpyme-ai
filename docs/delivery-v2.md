# Delivery v2 — local pilot

Issues: #96 (local implement/verify), #101 (publish through merge)

The v0.1 pilot runs on the owner's local machine. GitHub Actions is verification only; Cursor is never executed from Actions and the worker never runs `gh workflow run`.

## Host preflight

```bash
pnpm delivery:preflight
```

Requires Git, authenticated GitHub CLI, Node 24, pnpm 11, Docker + Compose with a reachable daemon, and the Cursor Agent CLI (`agent`).

Preflight also checks that `agent status` shows a login, or that `CURSOR_API_KEY` is set, and that `agent --help` advertises `--trust` as trusting the current workspace without prompting. The current directory must be the git repository root. Preflight does not implement an issue. If any of those checks fail, it exits non-zero and the worker does not start.

## Local verification contract

Before every push:

```bash
pnpm verify:local
```

For persistence-sensitive changes (database, migrations, tenancy/RLS, money, idempotency/concurrency, or DB-backed contracts):

```bash
pnpm verify:local:persistence
```

The delivery worker must call these stable commands instead of duplicating their internal steps.

## Local worker

```bash
pnpm delivery:worker --issue <number>
pnpm delivery:worker --issue <number> --with-persistence
pnpm delivery:worker --help
```

`pnpm delivery:worker` without `--issue` selects a single unambiguous Ready issue. Do not insert a `--` separator: pnpm forwards it and the worker rejects `Unknown argument: --`.

The worker runs on the Product Owner machine:

1. `pnpm delivery:preflight`
2. `git fetch origin` and a non-destructive repository check
3. select one implementable issue
4. create `issue/<number>-<slug>` from current `origin/develop`, or reuse an existing issue branch only when it already contains `origin/develop`
5. run local `agent -p <prompt> --output-format text --trust --workspace <repository-root>`
6. run `pnpm verify:local`, or `pnpm verify:local:persistence` when required
7. continue past `LOCAL_READY` through publish, CI observation, independent review, final gates, squash merge, and next Ready selection

The worker spawns `agent` with an argument array. The issue text is one prompt argument, not a shell command. Git push, pull-request creation, and squash merge are performed by the worker outside the agent. The agent prompts still forbid push/merge/workflow dispatch.

### State machine (after #101)

`IMPLEMENTING` → `LOCAL_VERIFY` → `LOCAL_READY` → `PUBLISHING` → `WAIT_CI` → `REVIEW` → `FINAL_GATES` → `MERGING` → `DONE` → `NEXT_READY`

- **PUBLISHING**: commit only allowed paths, non-force push, open or reuse one PR against `develop`.
- **WAIT_CI**: poll `gh pr checks` for the exact `publishedHeadSha` only; never dispatch workflows.
- **REVIEW**: separate reviewer context on a detached worktree of `publishedHeadSha`, not the mutable main worktree.
- **FINAL_GATES**: a gate is satisfied only with recorded success for that SHA. Expensive/`needs:*` gates fail closed.
- **MERGING**: squash merge with `--match-head-commit`. `mergeSha` is GitHub's merge commit, not the PR head.
- **DONE**: leave the completed checkpoint in place. Fast-forward `develop` and record the next Ready issue.
- **NEXT_READY**: terminal observation of that cycle. The next cycle archives `issue-<n>-done.json` once, then starts with zero counters.

Restart is idempotent for `PUBLISHING`, `WAIT_CI`, `REVIEW`, `MERGING`, `DONE`, and `NEXT_READY`.

### CI and review outcomes

- CI pending → sleep (`pollIntervalMs`, min 30s) and poll; no push/rerun
- CI success (exact SHA) → proceed to review
- CI code failure → remediation loop (`LOCAL_VERIFY` path)
- CI infrastructure/billing → `BLOCKED`
- Review `APPROVE` → final gates → merge
- Review `CHANGES_REQUIRED` → remediation loop
- Review `HUMAN_REQUIRED` → `BLOCKED`
- New HEAD after publish → invalidates review; re-publish/re-review

Trivial Prettier-only verify failures may run `pnpm format:write` once via mechanical fix before a long remediation agent session.

### Budgets and limits

- Remediations: 3 — `DELIVERY_MAX_REMEDIATIONS` / `--max-remediations`
- Pushes: 3 — `DELIVERY_MAX_PUSHES` / `--max-pushes`
- Cursor timeout: 30 min — `DELIVERY_CURSOR_TIMEOUT_MS` / `--cursor-timeout-ms`
- Implementation attempts: 2 — `DELIVERY_MAX_IMPLEMENTATION_ATTEMPTS` / `--max-implementation-attempts`
- CI poll interval: 30s (min) — `DELIVERY_POLL_INTERVAL_MS` / `--poll-interval-ms`
- CI wait timeout: 60 min — `DELIVERY_CI_TIMEOUT_MS` / `--ci-timeout-ms`

Interrupted cursor restarts are capped. Infrastructure/configuration failures go straight to `BLOCKED` without consuming remediation attempts.

### Checkpoint (version 2)

Progress is stored in `.delivery-v2/checkpoint.json` (gitignored). Version 2 adds publication/review/merge fields: `publishedHeadSha`, `localHeadSha`, `reviewedSha`, `prNumber`, `pushCount`, `ci`, `verification`, `reviewResult`, `reviewFindings`, `gates`, `mergeSha`, `nextIssueNumber`, `doneArchived`, and extended timestamps. Version 1 checkpoints load and normalize to version 2.

`BLOCKED` checkpoints (except archived infrastructure blocks) stay blocked until removed. A completed cycle stays observable as `DONE` or `NEXT_READY` until the next issue actually starts. That start archives `issue-<n>-done.json` once.

### Branch rules

An existing issue branch that is behind `origin/develop` is fast-forwarded before the agent. A diverged branch stops before the agent unless resuming post-`LOCAL_READY` publication states on the checkpoint branch.

### What the worker does not do

- `gh workflow run` or workflow dispatch
- force push, `git reset --hard`, or `git clean`
- remote expensive gates without a safe local executor
- webhooks, multi-worker scheduling, or VPS/cron orchestration

## Push rule

Do not push a known-red HEAD. The worker pushes only after `LOCAL_READY` and local verification, without force, within the push budget.
