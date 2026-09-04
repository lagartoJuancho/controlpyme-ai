---
name: Implementable issue
about: Issue contract that must satisfy CPY-BASE-14 Definition of Ready
labels: ''
assignees: ''
---

# Objective

# Parent
Epic:
Milestone:

# Context

# Scope
## In scope
## Out of scope

# Baseline references
## Functional
## UX / Channels
## Architecture / NFR

# Ownership / boundaries
Owner module:
Consumed contracts:
Schemas/tables affected:

# Required behavior

# Financial impact
| Position | Impact |
|---|---|
| Sale/Expense | |
| CxC | |
| CxP | |
| Cash | |
| Commission | |
| Tax | |
| Forecast | |
| Audit | |

# Authorization / tenancy

# Data / migrations

# Idempotency / concurrency

# Audit / Evidence

# API contract

# UX

# Acceptance criteria
## Happy path
## Negative / conflict cases
## Retry / concurrency

# Required tests
- [ ] Domain
- [ ] Property
- [ ] Application
- [ ] PostgreSQL integration
- [ ] RLS
- [ ] Idempotency
- [ ] Concurrency
- [ ] Audit
- [ ] Contract
- [ ] Component
- [ ] E2E
- [ ] Other

# Observability

# Requirements coverage

# Dependencies
Blocked by:
Blocks:

# Agent constraints
- Do not modify financial semantics.
- Do not broaden scope.
- Do not bypass module boundaries.
- Escalate product ambiguity.

# Definition of Done
- [ ] Acceptance criteria satisfied
- [ ] Baseline IDs respected
- [ ] Required tests green
- [ ] Property tests added for critical invariants when applicable
- [ ] Fresh/upgrade migrations, constraints, indexes and RLS verified when applicable
- [ ] Cross-tenant tests added for tenant-owned resources when applicable
- [ ] Audit is correct and rollback creates no false success Audit
- [ ] Retry/idempotency/concurrency covered when applicable
- [ ] OpenAPI/client/contracts updated when applicable
- [ ] Frontend has no optimistic financial commit and refetches authority after commit
- [ ] Critical-path E2E updated when applicable
- [ ] `quality/requirements-map.yml` updated
- [ ] Relevant observability added
- [ ] Durable documentation updated when applicable
- [ ] No financial TODO, RLS bypass, Audit/idempotency skip or fake implementation
- [ ] PR approved with required checks green
