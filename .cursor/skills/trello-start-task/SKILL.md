---
name: trello-start-task
description: Starts a ControlPyme AI implementation task from Trello by validating the card, reading required docs, checking dependencies, moving status, and creating the feature branch. Use before coding any Trello task.
---

# Trello Start Task

## Instructions

Before implementing:

1. Read the active Trello card.
2. Verify the card exists in `docs/product/IMPLEMENTATION_PLAN.md`.
3. Read relevant context:
   - `docs/product/DECISIONS.md`
   - `docs/product/MVP_SCOPE_V1.md`
   - `docs/architecture/ARCHITECTURE_V1.md`
   - `docs/architecture/TECH_STACK_V1.md`
4. Verify task dependencies from `IMPLEMENTATION_PLAN.md`.
5. If dependencies are pending, move the card to `Blocked`, comment the blocker, and ask Juan.
6. If ready, move the card to `In Progress`.
7. Create a branch using:
   - `feat/task-xxx-short-slug`
8. Do not implement without a task branch.

## Required Checks

- Active card title matches `TASK-XXX - Title`.
- Acceptance criteria are present.
- Branch starts from updated `develop`.
- No unrelated working tree changes are mixed into the task.

## Stop Conditions

Stop and ask Juan if task scope, dependencies, business rules, architecture, stack, credentials, or deploy requirements are unclear.
