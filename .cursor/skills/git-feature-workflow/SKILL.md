---
name: git-feature-workflow
description: Runs the required Git workflow for ControlPyme AI feature tasks: updated develop, task branch, small commits, validation, push, and PR preparation. Use for Trello task implementation.
---

# Git Feature Workflow

## Instructions

Use this workflow for every task:

1. Start from updated `develop`.
2. Do not work directly on `develop`.
3. Create one branch per task:
   - `feat/task-xxx-short-slug`
4. Keep commits small and descriptive.
5. Before every commit:
   - Run `git status`.
   - Run relevant tests/lint.
   - Review the diff.
6. Use commit message format:
   - `TASK-XXX: short description`
7. Push the feature branch when ready.
8. Prepare a PR if applicable.
9. Do not merge without explicit Juan approval.

## Safety Rules

- Do not mix unrelated changes.
- Do not commit secrets.
- Do not force push unless Juan explicitly requests it.
- Do not skip hooks unless Juan explicitly requests it.
- Preserve user changes you did not make.

## Completion Checks

- Branch tracks remote branch.
- Trello card is updated.
- Validation commands are documented.
- Final `git status` is clean or known pending work is clearly explained.
