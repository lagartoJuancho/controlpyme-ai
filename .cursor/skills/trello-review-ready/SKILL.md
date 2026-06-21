---
name: trello-review-ready
description: Prepares a Trello task for review after implementation by running validation, checking git status, commenting summary, and moving the card to Review. Use when implementation is complete.
---

# Trello Review Ready

## Instructions

When implementation is complete:

1. Run relevant tests/lint.
2. Verify `git status`.
3. Review the diff.
4. Update Trello with:
   - What was done.
   - Files modified.
   - Validation commands.
   - Risks.
   - How to test.
5. Move the card to `Review`.
6. Do not move the card directly to `Done`.

## Review Comment Template

```markdown
Ready for Review:

Summary:
- [What was implemented]

Files changed:
- [Files]

Validation:
- [Commands run and results]

Risks:
- [Known risks or None]

How to test:
- [Manual verification steps]
```

## Stop Conditions

Do not move to `Review` if tests/lint fail, acceptance criteria are incomplete, git status is unclear, or business behavior changed without documentation.
