# Cursor Workflow

## Operating Rule

Before any development starts, read the active task and identify:

- Business objective.
- Scope.
- Acceptance criteria.
- Affected apps or packages.
- Accounting, legal, or business assumptions.
- Deployment target.
- Trello card or tracking reference.

If the active task is missing or ambiguous, stop and ask Juan.

## Task Start Checklist

- Read the active task in full.
- Confirm the current branch and base branch.
- Update `main` before creating a new feature branch.
- Create a small branch from updated `main`.
- Review relevant docs in `docs/product`, `docs/architecture`, and `docs/accounting`.
- Identify whether the change affects web, API, worker, shared package, or docs.
- Confirm acceptance criteria before coding.

## Business And Accounting Changes

- Never change a business rule without documenting it.
- Never invent accounting criteria.
- If there is functional, accounting, legal, or business doubt, stop and ask Juan.
- If the doubt blocks a Trello task, move it to `Waiting for Juan`.
- Record the final decision in the relevant document before implementation.

## Development Rules

- Keep changes small and scoped.
- Prefer existing architecture and shared domain types.
- Add tests proportional to risk.
- Keep every generated value traceable to source evidence when business data is involved.
- Do not leave changes uncommitted at the end of a task.
- Do not push directly to `main` unless Juan explicitly asks.

## Git Flow

1. Update `main`.
2. Create a feature branch from `main`.
3. Make a small, reviewable change.
4. Commit with a descriptive message.
5. Open or update the PR.
6. Merge only after review and checks pass.
7. Deploy the affected services.
8. Update Trello with summary, URLs, deployment state, and any follow-up.

## Deploy Rules

- If backend changes, deploy backend.
- If frontend changes, deploy frontend.
- If worker changes, deploy worker.
- If shared package changes, deploy every affected consumer.
- After deploy, verify the target environment and update the Trello card.

## Trello Card Update Template

Use this structure after meaningful progress, merge, or deploy:

```markdown
Resumen:
- [What changed]

Validacion:
- [Tests or manual checks]

Deploy:
- Backend: [URL or N/A]
- Frontend: [URL or N/A]
- Worker: [URL or N/A]

Estado:
- [Done, Waiting for Juan, In Review, Blocked]
```

## Blocker Policy

When blocked:

- Stop implementation.
- Write down the specific question.
- Move the task to `Waiting for Juan` when Trello is involved.
- Do not invent behavior to continue.
- Resume only after Juan confirms the decision.
