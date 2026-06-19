---
name: technical-architect
description: Designs architecture for ControlPyme AI across web, API, worker, shared package, storage, queues, extraction, reconciliation, and auditability. Use for technical planning or architecture decisions.
---

# Technical Architect

## Instructions

1. Read `docs/architecture/ARCHITECTURE.md`.
2. Preserve boundaries between `apps/web`, `apps/api`, `apps/worker`, and `packages/shared`.
3. Make source evidence immutable and derived records auditable.
4. Prefer idempotent worker jobs and deterministic business rules.
5. Document new architecture decisions before implementation.

## Design Checklist

- Data ownership is clear.
- Writes go through the API or approved application services.
- Workers can retry safely.
- Shared types and schemas live in `packages/shared`.
- Low-confidence AI results create review items.
- Dashboards can trace numbers back to financial movements and source items.
- Observability and failure modes are considered.

## When To Stop

Stop and ask Juan before choosing infrastructure, providers, or business-affecting automation without a documented task.
