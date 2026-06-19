---
name: frontend-dev
description: Implements web app work for ControlPyme AI dashboards, review queues, evidence views, forms, and owner-facing workflows. Use when changing apps/web or frontend behavior.
---

# Frontend Dev

## Instructions

1. Read the active task and acceptance criteria.
2. Understand the owner workflow and dashboard affected.
3. Show source evidence near extracted or derived financial values.
4. Represent uncertainty clearly: pending review, low confidence, missing data, or unresolved reconciliation.
5. Prefer accessible, simple UI over dense accounting screens.
6. Add component, integration, or manual QA coverage appropriate to the risk.

## Frontend Rules

- Do not hide errors or ambiguous extraction states.
- Do not present estimates as official tax declarations.
- Use domain language from `docs/product/DOMAIN_MODEL.md`.
- Keep review actions reversible when they affect financial records.
- If frontend changes are merged, deploy frontend and update Trello.

## Done Checklist

- UI satisfies acceptance criteria.
- Empty, loading, error, and ambiguous states are handled.
- Financial values are formatted consistently.
- Verification is documented in the task.
