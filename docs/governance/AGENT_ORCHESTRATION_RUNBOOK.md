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

## Explicit dispatch chaining (GITHUB_TOKEN recursion)

GitHub suppresses most workflow triggers for events caused by `GITHUB_TOKEN` (e.g. push/PR/check from Actions). v1 therefore **does not rely** on `pull_request`, `check_run`, or `pull_request:closed` for continuation.

Required chain (all `workflow_dispatch`):

1. `agent-implement` → after push/PR upsert → **explicit CI on managed branch** (`ci.yml`, `codeql.yml`, `artifacts.yml`, `infra-validate.yml` via `gh workflow run <wf> --ref "$BRANCH"`) → then `agent-review` (`pr_number`, `head_sha`)
2. `agent-review` waits for exact-head `required_status_contexts`, then PASS → `agent-merge` (`pr_number`); CHANGES_REQUIRED → `agent-implement` remediate
3. `agent-merge` success → `agent-continue`
4. `agent-continue` → `agent-implement` for next Ready issue(s)

Managed PRs **must not** depend on `pull_request` event recursion to materialize required CI contexts. Independent Review check runs are **evidence/gates**, not continuation triggers.

## Trusted context bundles

Before Cursor runs, trusted orchestration (with `GH_TOKEN`) builds a **data-only** context bundle:

- Implement/remediate: issue body, relevant comments/contracts, parent Epic when resolvable, baseline IDs
- Review: the above plus PR body, diff vs `develop`, and exact-HEAD checks summary

The bundle is injected into the real Cursor prompt (and written under `/tmp/orch/context-bundle.json`). **`GH_TOKEN` / `GITHUB_TOKEN` are never passed into the Cursor process env**, and checkouts use `persist-credentials: false` so the token is not left in `.git/config`. `CURSOR_API_KEY` remains only on the trusted `cursor-agent` invocation.

## Reviewer secret boundary

- Trusted orchestrator code + `pnpm install` run from **`develop`** checkout only.
- PR HEAD is checked out to a **separate data worktree**; never run its package lifecycle / helper scripts while `CURSOR_API_KEY` is present.
- The secret is exposed only to the pinned trusted `cursor-agent` reviewer process (ask mode, workspace = PR data tree).
- After the agent returns, `CURSOR_API_KEY` is unset before further orchestration parsing.

## Git credential boundary (no persisted token for Cursor)

`actions/checkout` defaults to persisting `GITHUB_TOKEN` in `.git/config`. That is a credential channel even when `GH_TOKEN` is absent from the Cursor process env.

Invariant for all agent workflows (`agent-implement`, `agent-review`, `agent-merge`, `agent-continue`):

1. Every `actions/checkout` sets **`persist-credentials: false`**.
2. Cursor steps unset / blank `GITHUB_TOKEN` and `GH_TOKEN` so the agent cannot use Actions default token env or harvested git credentials.
3. **Implementer** re-authenticates git for write **only after** Cursor finishes, inside the commit/push step (`gh auth setup-git` with step-scoped `GH_TOKEN`), then push/PR upsert.
4. **Reviewer** never needs persisted git credentials; later GitHub mutations use step-scoped `GH_TOKEN` only in those orchestration steps.

"No `GH_TOKEN` to Cursor" therefore means: no token in Cursor env **and** no token left in checkout git config.

## Exact-head Independent Review

- New GitHub Actions job/process per review (no implementer transcript).
- Check name: `Independent Review`, bound to the PR HEAD SHA.
- A PASS on SHA A does not authorize SHA B (merge gate compares SHAs).
- Reviewer must leave a clean PR worktree; mutation fails the review.
- Review waits for required CI contexts on that HEAD before Cursor review.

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
