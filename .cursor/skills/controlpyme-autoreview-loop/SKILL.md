---
name: controlpyme-autoreview-loop
description: Canonical execution loop for ControlPyme AI GitHub issues and Cursor implementation/remediation work. Use for approved implementation issues, CPY_AUTOREVIEW PRs, review changes, and post-merge continuation.
---

# ControlPyme AI Autonomous Implementation Loop

Use this skill when an approved GitHub issue is ready to implement, a PR body contains `CPY_AUTOREVIEW: ENABLED`, review requests changes, or a `CPY_AUTOMATION: CURSOR` PR was merged and the next ready issue must be considered.

## Authority

Product/architecture authority is the ControlPyme baseline `CPY-BASE-01` through `CPY-BASE-14` plus explicit later decisions recorded in GitHub. Cursor is the implementation agent only.

Source of truth order:

1. CPY-BASE-01..14 and referenced IDs (`D-*`, `R-*`, `ST-*`, `FLW-*`, `INV-*`, `D-ARCH-*`, `D-PLAN-*`).
2. Explicit later product/architecture decisions in the active issue or parent epic.
3. Current repository state on `develop`.
4. Current supporting docs.
5. Historical material.

Never reinterpret a closed baseline decision implicitly.

## Non-negotiable financial invariants

- economic event != document != money movement;
- no silent double counting;
- explicit states and corrections through history;
- tenant isolation and idempotency;
- every real cash movement belongs to a financial account;
- AI proposes, deterministic domain rules validate/execute, audit records the result;
- Money/rates must respect the exact persistence contracts already defined by the baseline.

## Automation A — Implement ready issue

1. Sync latest `develop`.
2. Read the GitHub issue completely, including parent epic, dependencies, baseline references, AC, negative cases, tests and out-of-scope.
3. Inspect current implementation before changing code.
4. Classify blockers using the rules below.
5. For IMPLEMENTATION BLOCKED work, implement autonomously without reopening product decisions.
6. Run focused tests plus the relevant regression set. Run real PostgreSQL tests whenever persistence/concurrency/migration behavior is affected.
7. Update requirements mapping/docs only when required by the issue.
8. Open one PR, or update the existing PR for that issue.
9. The autonomous delivery supervisor handles review, CI observation, remediation, merge and continuation automatically. Never self-approve or self-merge.

PR body must start with:

```text
CPY_AUTOREVIEW: ENABLED
CPY_TASK: #<issue>
CPY_AUTOMATION: CURSOR
```

Then include:

- `## Contract`
- `## Baseline references`
- `## Architecture delta`
- `## Files changed`
- `## Tests`
- `## Known failures`
- `## Out of scope`
- `## Architectural decisions` (`NONE` or STOP detail)
- `## Review status` -> `READY FOR REVIEW`

Do not invent the next issue.

## Automation B — Respond to review / failed checks

For a PR with `CPY_AUTOREVIEW: ENABLED`:

1. Read the complete review and failed-check evidence.
2. Inspect exact PR HEAD and diff.
3. Classify every requested change.
4. Fix IMPLEMENTATION BLOCKED items only.
5. Do not weaken CI, coverage, security, financial invariants or baseline rules to make checks pass.
6. Run affected tests plus area regression before pushing.
7. Push to the same PR.
8. Update test evidence and leave a concise comment.
9. The autonomous delivery supervisor re-evaluates after CI completes and continues the cycle (retry remediation, merge when ready, or escalate if persistent). Never self-merge.

If the same implementation blocker repeats without meaningful progress after bounded attempts, the supervisor escalates with:

```text
MANUAL_INTERVENTION_REQUIRED
```

## Automation C — After merge

The autonomous delivery supervisor handles post-merge continuation:

1. After successful merge, the supervisor syncs `develop` and verifies the merge landed.
2. Supervisor closes/updates the linked issue when its DoD is satisfied.
3. Supervisor selects the next Ready issue per CPY-BASE-14 backlog ordering (dependencies satisfied, explicit scope/AC).
4. Supervisor triggers implementation of the next issue automatically.
5. If the next step requires a product, architecture, security, external-account, persistent-cloud-cost or legal/accounting decision, supervisor escalates with MANUAL_INTERVENTION_REQUIRED.

When invoked for continuation, you should select and implement the next eligible Ready issue following the same protocol as Automation A.

## Blocker classification

Default: `IMPLEMENTATION BLOCKED` for ordinary bugs, tests, typing, migrations, SQL, integration gaps, normal refactors, CI failures and code defects within an already-approved contract.

Use `ARCHITECTURAL DECISION REQUIRED` only when the fix would change an approved contract such as:

- financial semantics or source of truth;
- tenant/ownership model;
- event/document/cash separation;
- idempotency or concurrency contract;
- audit/privacy/security authority;
- tax/commission/cash calculation semantics;
- persistent production infrastructure or new paid cloud scope;
- roadmap or MVP scope.

On an architectural blocker: stop, explain the exact conflict and options, and do not continue implementation until resolved.

## Git / CI contract

- Base branch is `develop`.
- GitHub Issues are the operational backlog.
- One issue -> one focused branch/PR unless an issue explicitly says otherwise.
- The autonomous delivery supervisor orchestrates the delivery cycle: implementation → exact-HEAD CI → independent review → auto-merge when approved → next Ready issue.
- Relevant CI, CodeQL, Artifacts and Infra checks must pass before merge.
- Supervisor merges automatically after exact-HEAD approval and passing checks.
- Never lower thresholds, skip tests, disable checks or hide failures merely to reach green.
- Routine CI failures and review changes trigger autonomous remediation, not user escalation.
- Only genuine product/architecture/security/cost/credential decisions require MANUAL_INTERVENTION_REQUIRED.
