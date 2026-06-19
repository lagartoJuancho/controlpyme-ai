---
name: git-branch-commit-merge
description: Manages branch creation, small commits, PR readiness, merge discipline, and main branch safety for ControlPyme AI. Use for git workflow, commits, branches, PRs, or merges.
---

# Git Branch Commit Merge

## Workflow

1. Start from updated `main`.
2. Create a feature branch for the task.
3. Keep changes small and focused.
4. Commit with a descriptive message.
5. Do not push directly to `main` unless Juan explicitly instructs it.
6. Open or update the PR.
7. Merge only after checks and review pass.

## Commit Guidance

- One logical change per commit.
- Mention the affected area when useful: `web`, `api`, `worker`, `shared`, `docs`, or `cursor`.
- Explain why the change exists, not only what files changed.

## Safety Rules

- Do not use destructive git commands unless Juan explicitly asks.
- Do not leave completed work uncommitted.
- Do not mix unrelated changes into the same commit.
- If existing user changes are present, preserve them and work around them.
