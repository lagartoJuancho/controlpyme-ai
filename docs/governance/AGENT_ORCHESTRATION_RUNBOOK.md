# Agent orchestration runbook (issue #43)

GitHub is the orchestration authority. Cursor Agent CLI is an implementation/review worker only.

## What ships in v1

| Workflow | Role |
|---|---|
| `.github/workflows/agent-implement.yml` | Implement / remediate (`workflow_dispatch`) |
| `.github/workflows/agent-review.yml` | Fresh Independent Review on `agent/*` PRs |
| `.github/workflows/agent-merge.yml` | Exact-head auto-merge when Independent Review PASS + required checks |
| `.github/workflows/agent-continue.yml` | After managed merge, dispatch next executable issues |

Machine-readable plan: `quality/agent-orchestration.yml`  
Library + CLI: `scripts/agent-orchestrator/`

## Kill switch and secrets

| Name | Type | Meaning |
|---|---|---|
| `CPY_AGENT_AUTOMATION_ENABLED` | Repo **variable** | Must be literal `true` or all agent workflows fail closed / no-op |
| `CURSOR_API_KEY` | Repo **Actions secret** | Required to invoke Cursor; existence may only appear as boolean |

Automation is designed to merge **disabled**. After this PR merges:

1. Add `CURSOR_API_KEY` in GitHub → Settings → Secrets and variables → Actions (**never paste into chat/PR**).
2. Set variable `CPY_AGENT_AUTOMATION_ENABLED=true`.
3. Manually dispatch `Agent Implement` for the first Ready issue (e.g. `#38`).

To stop everything: set `CPY_AGENT_AUTOMATION_ENABLED` to anything other than `true` (or delete it).

## Pinned Cursor CLI

Version is pinned in `quality/agent-orchestration.yml` (`cursor_cli.version`).

Verified (2026-09-10):

- Installer references `2026.09.08-6caf4ff`
- Linux x64 tarball: `https://downloads.cursor.com/lab/2026.09.08-6caf4ff/linux/x64/agent-cli-package.tar.gz`
- Binary: `dist-package/cursor-agent` (also linked as `agent`)
- Headless implement: `cursor-agent -p --force --output-format json --workspace <repo> "<prompt>"`
- Headless review: `cursor-agent -p --mode ask --output-format json --workspace <repo> "<prompt>"` (**no `--force`**)

Do not use mutable `latest`.

## Exact-head Independent Review

- New GitHub Actions job/process per review (no implementer transcript).
- Check name: `Independent Review`, bound to the PR HEAD SHA.
- A PASS on SHA A does not authorize SHA B (merge gate compares SHAs).
- Reviewer must leave a clean worktree; mutation fails the review.

## Remediation

- `CHANGES_REQUIRED` → dispatch `agent-implement` mode `remediate` with findings JSON only.
- Max **3** attempts (`automation:remediation-N` labels).
- Fourth attempt → `AUTOMATION_BLOCKED`.
- `DECISION_REQUIRED` → stop; no auto-remediate/merge.

## Serialization (`drizzle-migrations`)

Manifest serializes `#38 → #39 → #40` via `serialization_group: drizzle-migrations` so only one writer touches SQL/journal/snapshots at a time.

## Manual recovery

- Re-run `Agent Implement` / `Agent Exact-Head Merge` / `Agent Continue` from Actions UI.
- Remove `automation:automation-blocked` only after human triage.
- Never bypass branch protection or required checks.

## CI without secrets

Unit/architecture tests mock Cursor invocation and exercise gates with automation disabled. No paid agent run is required to validate the orchestrator PR itself.
