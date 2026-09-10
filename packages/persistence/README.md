# @controlpyme/persistence

PostgreSQL 18 persistence foundation for ControlPyme AI (EP-14-003 / #36).

## Stack

- PostgreSQL **18.x** (authoritative)
- **Drizzle ORM** + **`pg`**
- Versioned SQL migrations under `migrations/` (reviewed; not `drizzle-kit push`)

## Commands

```bash
pnpm --filter @controlpyme/persistence check
pnpm --filter @controlpyme/persistence migrate
pnpm persistence:harness
```

`drizzle-kit push` is intentionally **not** a package script (D-ARCH-333).

## Scope

- Connection client, migration apply, explicit SQL helper, harness probe table.
- **No** product tables, RLS, Auth, Commands, or financial semantics.

## Boundaries

Domain and Shared Kernel must not import `@controlpyme/persistence`, `drizzle-orm`, or `pg`.
