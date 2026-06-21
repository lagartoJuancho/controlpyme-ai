---
name: task-completion-report
description: Produces the required final report for a completed ControlPyme AI task, including task ID, branch, Trello card, summary, validation, risks, git status, and next task. Use at task handoff or completion.
---

# Task Completion Report

## Required Response Format

When finishing a task, always report:

- Task ID.
- Branch.
- Trello card.
- Summary.
- Files changed.
- Tests/lint run.
- Commands run.
- Risks or follow-ups.
- Git status.
- Trello final state.
- Next recommended task.

## Template

```markdown
Task ID:
- [TASK-XXX]

Branch:
- [branch name]

Trello card:
- [title and URL]

Summary:
- [What changed]

Files changed:
- [Files]

Tests/lint run:
- [Commands and results]

Commands run:
- [Important commands]

Risks or follow-ups:
- [Risks, follow-ups, or None]

Git status:
- [Final status]

Trello final state:
- [Ready/In Progress/Review/Testing/Done/Blocked]

Next recommended task:
- [TASK-XXX or None]
```

## Rules

- Be concise but complete.
- Mention if tests were not run.
- Do not include secrets or sensitive logs.
- If task is not fully complete, state the exact remaining work.
