---
name: read-task-start-dev
description: Starts development work safely by reading the active task, checking scope, acceptance criteria, branch state, and blockers. Use before any code change or implementation task.
---

# Read Task Start Dev

## Start Checklist

Before coding:

1. Read the active task or Trello card in full.
2. Confirm acceptance criteria exist.
3. Identify affected areas: `apps/web`, `apps/api`, `apps/worker`, `packages/shared`, docs, or Cursor config.
4. Read relevant docs in `docs/product`, `docs/architecture`, and `docs/accounting`.
5. Check whether the task changes business or accounting behavior.
6. Confirm the branch is based on updated `main`.
7. Stop and ask Juan if any functional, legal, accounting, or business point is unclear.

## Output

Summarize before coding:

- Task objective.
- Scope.
- Acceptance criteria.
- Affected services.
- Risks or blockers.
- Planned verification.

## Blocker Rule

If the task cannot proceed safely, move it to `Waiting for Juan` when Trello is involved and ask the specific question.
