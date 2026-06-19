---
name: backend-dev
description: Implements backend API work for ControlPyme AI, including validation, persistence, webhooks, dashboard queries, audit events, and service boundaries. Use when changing apps/api or backend behavior.
---

# Backend Dev

## Instructions

1. Read the active task and acceptance criteria.
2. Check `docs/architecture/ARCHITECTURE.md` and relevant product/accounting docs.
3. Keep business validation explicit and documented.
4. Use shared schemas and enums from `packages/shared` when available.
5. Preserve auditability for financial data.
6. Add tests for API behavior, validation, permissions, and failure cases.

## Backend Rules

- The API owns authenticated writes and persistence.
- Validate every input at the boundary.
- Do not trust worker or frontend-generated values without validation.
- Store source references for financial records.
- Do not add hidden accounting rules.
- If backend changes are merged, deploy backend and update Trello.

## Review Before Done

- Acceptance criteria are satisfied.
- Error states are handled.
- Tests or manual verification are documented.
- No undocumented business rule was introduced.
