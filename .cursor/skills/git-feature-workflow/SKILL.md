---
name: git-feature-workflow
description: Git workflow compatibility shim for ControlPyme AI. Defers execution authority to controlpyme-autoreview-loop.
---

# Git Feature Workflow

The canonical implementation workflow is `.cursor/skills/controlpyme-autoreview-loop/SKILL.md`.

Use GitHub Issues as the operational backlog and `develop` as the base branch.

For implementation work:

1. Read the active GitHub issue and baseline references.
2. Start from updated `develop`.
3. Use one focused branch/PR per issue unless the issue explicitly defines otherwise.
4. Run relevant tests before push.
5. Keep the PR updated with test evidence.
6. Never self-approve or self-merge.

Do not use Trello as execution authority and do not start from `main`.
