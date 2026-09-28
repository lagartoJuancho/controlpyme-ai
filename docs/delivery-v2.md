# Delivery v2 — local pilot

Issue: #96

The v0.1 pilot runs on the owner's local machine. GitHub Actions is verification only; Cursor is never executed from Actions.

## Host preflight

```bash
pnpm delivery:preflight
```

Requires Git, authenticated GitHub CLI, Node 24, pnpm 11, Docker + Compose with a reachable daemon, and `cursor-agent`.

## Local verification contract

Before every push:

```bash
pnpm verify:local
```

For persistence-sensitive changes (database, migrations, tenancy/RLS, money, idempotency/concurrency, or DB-backed contracts):

```bash
pnpm verify:local:persistence
```

The base command delegates to the repository's existing `pnpm check`; the persistence variant additionally runs the PostgreSQL 18 persistence harness.

The delivery worker must call these stable commands instead of duplicating their internal steps.

## Push rule

Do not push a known-red HEAD. A remote failure is remediation input, not a reason to keep development loops inside GitHub Actions.
