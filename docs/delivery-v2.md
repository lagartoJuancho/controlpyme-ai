# Delivery v2 — local pilot

Issue: #96

The v0.1 pilot runs on the owner's local machine. GitHub Actions is verification only; Cursor is never executed from Actions.

## Host preflight

```bash
pnpm delivery:preflight
```

Requires Git, authenticated GitHub CLI, Node 24, pnpm 11, Docker + Compose with a reachable daemon, and the Cursor Agent CLI (`agent`).

The pilot uses `agent`, the current headless Cursor CLI. It does not use `cursor-agent`.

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
pnpm delivery:worker -- --issue <number>
pnpm delivery:worker -- --issue <number> --with-persistence
```

`pnpm delivery:worker` without `--issue` selects a single unambiguous Ready issue. Pass `--` so pnpm forwards the worker flags.

The worker runs on the Product Owner machine:

1. `pnpm delivery:preflight`
2. `git fetch origin` and a non-destructive repository check
3. select one implementable issue
4. create or resume `issue/<number>-<slug>` from `origin/develop`
5. run local `agent -p <prompt> --output-format text` on the prepared checkout (`--workspace` is the repository root)
6. run `pnpm verify:local`, or `pnpm verify:local:persistence` when required

The worker spawns `agent` with an argument array. The issue text is one prompt argument, not a shell command. `--workspace` keeps the agent on the branch checkout. The worker does not pass `--force` or `--yolo`. Git push, pull-request creation, and merge stay outside the agent.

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

On restart the worker loads the checkpoint and revalidates it against Git and GitHub before continuing. A corrupt checkpoint or a secret-like value stops the run. `BLOCKED` stays blocked until the checkpoint file is removed.

### Limits

- Remediation attempts default to 3 (`--max-remediations`, `DELIVERY_MAX_REMEDIATIONS`).
- Cursor timeout defaults to 30 minutes (`--cursor-timeout-ms`, `DELIVERY_CURSOR_TIMEOUT_MS`).
- Interrupted cursor restarts are capped. The worker does not loop forever.

Verification failure and cursor failure/timeout both enter the local remediation loop. Nothing is pushed.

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
