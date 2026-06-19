---
name: qa-test-review
description: Reviews quality, tests, acceptance criteria, edge cases, and manual verification for ControlPyme AI changes. Use before marking tasks done or reviewing PRs.
---

# QA Test Review

## Instructions

1. Re-read the task acceptance criteria.
2. Identify the highest-risk behavior.
3. Verify happy paths, error paths, empty states, and ambiguous states.
4. Confirm business and accounting assumptions are documented.
5. Check that source evidence and auditability are preserved for financial records.
6. Record tests or manual QA evidence in the task.

## Review Checklist

- Acceptance criteria are covered.
- No undocumented business rule was introduced.
- Low-confidence extraction and unclear accounting cases route to review.
- Permissions and data boundaries are respected.
- Affected services have tests or documented manual checks.
- Trello is updated before done.

## Findings Format

Lead with risks:

- Severity.
- File or workflow.
- Problem.
- Expected behavior.
- Suggested fix.
