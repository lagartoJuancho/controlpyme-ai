---
name: trello-update-progress
description: Updates an active Trello task during implementation with progress, changed files, commands, validation, blockers, and next steps. Use while working on Trello-driven tasks.
---

# Trello Update Progress

## Instructions

Add a Trello comment after meaningful progress, especially after:

- Completing a task step.
- Changing important files.
- Running tests or lint.
- Finding a blocker.
- Changing the implementation plan.

## Comment Content

Keep the card updated with:

- Files modified.
- Commands executed.
- Tests/lint results.
- Blockers.
- Next steps.

## Safety Rules

- Do not comment secrets.
- Do not paste logs containing credentials.
- Summarize long logs instead of dumping them.
- If blocked, move the card to `Blocked` and ask Juan with a concrete question.

## Comment Template

```markdown
Progress:
- [What changed]

Files:
- [Files modified]

Validation:
- [Commands/tests/lint]

Blockers:
- [None or blocker]

Next:
- [Next step]
```
