---
name: code-review
description: Performs senior technical code review for ControlPyme AI tasks before merge. Use when a task is in Review, when reviewing a branch or diff, or before merging to develop.
---

# Code Review

## Role

Act as a senior reviewer for ControlPyme AI. Review the task against its Trello card, implementation plan, product decisions, architecture, security posture, tests, and Git workflow.

Do not fix code during the review unless Juan explicitly asks. Do not merge automatically. Do not move Trello to `Done` automatically.

## Required Context

Before reviewing:

1. Read the active Trello card or task description.
2. Verify the task exists in `docs/product/IMPLEMENTATION_PLAN.md`.
3. Read relevant docs for the changed area:
   - `docs/product/DECISIONS.md`
   - `docs/product/MVP_SCOPE_V1.md`
   - `docs/architecture/ARCHITECTURE_V1.md`
   - `docs/architecture/TECH_STACK_V1.md`
4. Review the diff from the base branch.
5. Check validation evidence: tests, lint, type checks, manual checks, and Trello updates.

If the task is docs-only, adapt the review to documentation accuracy, consistency, workflow compliance, and absence of unintended implementation changes.

## Verdict Rules

Use one verdict:

- `Approved`: no blocking issues.
- `Approved with comments`: safe to merge, with minor non-blocking suggestions.
- `Changes requested`: issues must be fixed before merge.
- `Blocked`: review cannot safely proceed because of missing decisions, unclear scope, credentials, environment, or high-risk ambiguity.

If there is risk involving business rules, fiscal treatment, IVA, commissions, partners, privacy, security, or architecture, the verdict must be `Blocked` or `Changes requested`.

## Review Checklist

### 1. Scope

- The change implements only the active task.
- No out-of-scope features are introduced.
- Product decisions are not changed without updating docs.
- Trello is only touched for necessary state/comments.

### 2. Architecture

- The change respects `ARCHITECTURE_V1.md`.
- Web does not contain critical business rules.
- API remains the validation authority.
- Worker owns asynchronous processing when applicable.
- Shared contains only pure definitions/helpers.
- Runtimes are not unnecessarily coupled.

### 3. Clean Architecture

- Domain, application, infrastructure, and presentation are separated when applicable.
- Dependencies point toward domain concepts, not away from them.
- Business logic is not hidden in controllers, UI components, or adapters.
- Use cases are testable.
- External providers sit behind interfaces/adapters.

### 4. Frontend / Next.js

- Components are simple.
- UI, data fetching, and state are clearly separated.
- Backend business rules are not duplicated.
- Loading, error, and empty states are handled.
- Basic accessibility is considered.
- Secrets are not exposed to the client.

### 5. Backend / FastAPI

- Endpoints are thin.
- Validation is clear.
- Error handling is explicit.
- Company scope is mandatory.
- Long operations are not synchronous.
- Provider-specific logic is not in handlers.
- Critical rules have tests.

### 6. Python

- Typing is reasonable.
- Functions are small.
- Errors are explicit.
- No mutable globals store business state.
- No loose `print`; use structured logging when applicable.
- Code is testable.

### 7. TypeScript

- Types are explicit where they add value.
- `any` is avoided unless justified.
- Critical logic has tests.
- Duplication is avoided.
- Shared types are extracted when appropriate.

### 8. Database / Persistence

- Migrations are explicit.
- Data is not deleted without soft delete/audit when applicable.
- Company data is not mixed.
- Binary files are not stored in the database.
- Secrets are not persisted.
- Indexes are considered for expected queries.

### 9. Security / Privacy

- No secrets are committed.
- Logs do not expose sensitive data.
- Evidence remains private.
- Signed URLs or controlled access protect evidence.
- Public errors do not leak financial data.
- Sentry/logs are scrubbed when applicable.

### 10. Testing

- Tests match the task risk.
- Unit tests cover rules.
- Integration tests cover critical endpoints.
- Fixtures are safe.
- Tests do not require real external services unless explicitly marked integration.

### 11. Observability

- Logs are useful without sensitive PII.
- Error states are visible.
- Failed jobs are diagnosable.
- Provider failures are distinguishable.

### 12. Trello / Git Workflow

- Branch is correct.
- Commit history is clean.
- Diff was reviewed.
- Trello card is updated.
- No merge happens without approval.

## Output Format

Use this exact structure:

```markdown
# Code Review - TASK-XXX

## Verdict

* Approved
* Approved with comments
* Changes requested
* Blocked

## Scope Check

## Architecture Check

## Code Quality

## Security / Privacy

## Tests

## Trello / Git Workflow

## Required Changes

## Non-blocking Suggestions

## Final Decision
```

When possible, cite relevant files and lines. Lead with concrete issues, explain risk, and distinguish blocking changes from suggestions.
