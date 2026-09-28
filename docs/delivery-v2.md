# Delivery v2 — local pilot

Issue: #96

The v0.1 pilot runs on the owner's local machine. GitHub Actions is verification only; Cursor is never executed from Actions.

## Host preflight

```bash
pnpm delivery:preflight
```

Requires Git, authenticated GitHub CLI, Node 24, pnpm 11, Docker + Compose with a reachable daemon, and the Cursor Agent CLI (`agent`).

Preflight also checks that `agent status` shows a login, or that `CURSOR_API_KEY` is set, and that `agent --help` advertises `--trust` as trusting the current workspace without prompting. The current directory must be the git repository root. Preflight does not implement an issue. If any of those checks fail, it exits non-zero and the worker does not start.

Check the CLI with:

```bash
agent --version
```

Authenticate with `agent login` or `CURSOR_API_KEY` in the environment. Do not store tokens in the repository. The worker does not install the CLI.

## Local verification contract

Before every push:

```bash
pnpm verify:local
```

For persistence-sensitive changes (database, migrations, tenancy/RLS, money, idempotency/concurrency, or DB-backed contracts):

```bash
pnpm verify:local:persistence
```

The base command delegates to the repository's existing `pnpm check`; the persistence variant additionally runs the PostgreSQL 18 persistence harness.

The delivery worker must call these stable commands instead of duplicating their internal steps.

## Local worker v0.1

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

The worker spawns `agent` with an argument array. The issue text is one prompt argument, not a shell command. `--workspace` is the repository root the worker validated as its cwd, never a path taken from the issue or the model. `--trust` means only what the installed CLI documents: trust the current workspace without prompting. The worker does not pass `--force`, `-f`, or `--yolo`. Git push, pull-request creation, and merge stay outside the agent.

An existing issue branch that is behind `origin/develop` and has no unique commits is fast-forwarded with `git merge --ff-only origin/develop`. A diverged branch, including one with an open pull request, stops the worker before `agent` starts. The stop reason names the branch and any open pull request so the prior work can be reconciled. The worker does not resolve merge conflicts.

### Ready issue

Status is the canonical project field on project `3`, value `Ready`. Epics (`type:epic`), closed issues, `needs:*` labels, blocked labels, and open GitHub `blocked_by` links are rejected. Priority is used only when every candidate has a unique best `P0`–`P3`. Otherwise the worker stops and lists the candidates. It does not infer priority or dependencies from issue prose.

`--issue <number>` is the pilot mode. The issue must still exist and be implementable.

### Persistence

`--with-persistence` forces `pnpm verify:local:persistence`.

Without the flag, persistence verification runs only for a deterministic signal:

- labels `risk:financial-integrity`, `risk:tenant-isolation`, `risk:migration`, `risk:concurrency`, `risk:data-loss`, `gate:rls`, `gate:concurrency`
- diff paths under `packages/persistence/`, `migrations/`, `*.sql`, or shared-kernel money/rate sources

An uncertain issue should pass `--with-persistence`. An extra check is preferred to a missing one.

### Checkpoint

Progress is stored in `.delivery-v2/checkpoint.json` (gitignored). It records the issue, branch, state, implementation attempts, remediation attempts, persistence mode, and timestamps. It must not contain secrets.

On restart the worker loads the checkpoint and revalidates it against Git and GitHub before continuing. A corrupt checkpoint or a secret-like value stops the run.

An infrastructure or local-configuration `BLOCKED` checkpoint, including a legacy checkpoint whose failure text contains `Workspace Trust Required`, is copied to `.delivery-v2/history/<timestamp>-blocked.json` and the new operator run starts with fresh attempt counters. The previous diagnosis is not deleted. Any other `BLOCKED` checkpoint stays blocked until that file is removed.

### Limits

- Remediation attempts default to 3 (`--max-remediations`, `DELIVERY_MAX_REMEDIATIONS`).
- Cursor timeout defaults to 30 minutes (`--cursor-timeout-ms`, `DELIVERY_CURSOR_TIMEOUT_MS`).
- Interrupted cursor restarts are capped. The worker does not loop forever.

Verification failures and implementation failures enter the local remediation loop. A cursor timeout is a separate class and also enters that loop. An infrastructure or configuration failure, such as `Workspace Trust Required`, goes straight to `BLOCKED` with the sanitized agent output and does not consume remediation attempts. Nothing is pushed.

### `LOCAL_READY`

`LOCAL_READY` means the implementation finished and the required local verification passed. The branch is still local. The worker exits successfully and does not push.

### What v0.1 does not do

- automatic pull requests
- GitHub Actions changes, polling, waiting, chaining, or recovery
- independent review
- final gates
- automatic merge
- selecting the next issue after merge
- webhooks, multi-worker, distributed scheduling, VPS, or cron
- `git reset --hard`, `git clean`, or other destructive cleanup

## Push rule

Do not push a known-red HEAD. A remote failure is remediation input, not a reason to keep development loops inside GitHub Actions. v0.1 does not push at all.
