---
name: read-task-start-dev
description: Starts ControlPyme implementation work by reading the GitHub issue, baseline references, dependencies and current repository state. Defers execution authority to controlpyme-autoreview-loop.
---

# Read Task / Start Dev

The canonical implementation workflow is `.cursor/skills/controlpyme-autoreview-loop/SKILL.md`.

Before coding:

1. Read the active GitHub issue in full.
2. Read parent epic/dependencies and referenced CPY baseline IDs.
3. Confirm acceptance criteria, negative cases, tests and out-of-scope are explicit.
4. Inspect current code before proposing changes.
5. Start from updated `develop`.
6. Treat ordinary code/test/SQL/migration defects as implementation work.
7. Stop only when the required fix changes an approved product/architecture/security/accounting contract or requires human/external authorization.

Do not use Trello as execution authority and do not assume `main` is the implementation base.
