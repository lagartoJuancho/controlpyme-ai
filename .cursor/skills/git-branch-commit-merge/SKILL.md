---
name: git-branch-commit-merge
description: Git safety rules for ControlPyme AI branches, commits, PRs and merges. Defers execution authority to controlpyme-autoreview-loop.
---

# Git Branch / Commit / Merge

The canonical implementation workflow is `.cursor/skills/controlpyme-autoreview-loop/SKILL.md`.

Rules:

1. Base implementation work on updated `develop`.
2. Create one focused branch/PR per GitHub issue unless explicitly specified otherwise.
3. Keep changes scoped and preserve unrelated user work.
4. Run relevant validation before pushing.
5. Never force-push unless explicitly authorized.
6. Never self-approve or self-merge.
7. Merge only when required checks pass and the external reviewer/merge controller accepts the exact current HEAD.

Do not treat `main` as the normal implementation base for this repository.
