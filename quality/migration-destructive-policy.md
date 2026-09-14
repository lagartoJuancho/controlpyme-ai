# Destructive migration elevated-review policy (D-ARCH-396)

ControlPyme AI treats schema migrations as critical code. Ordinary PR review is
not sufficient for destructive SQL.

## Ordinary path (required)

```text
Drizzle schema → drizzle-kit generate → human review of SQL → CI → staging → production
```

- Versioned SQL under `packages/persistence/migrations/` is the authority.
- `drizzle-kit push` is **not** an allowed production or CI substitute (D-ARCH-333).
- CI runs `fresh` (empty DB → HEAD) and `upgrade` (previous journal tag → HEAD).

## Destructive path (elevated)

A migration is **destructive** when its SQL matches any of:

| Pattern id          | Example                     |
| ------------------- | --------------------------- |
| `drop-table`        | `DROP TABLE ...`            |
| `drop-column`       | `DROP COLUMN ...`           |
| `drop-schema`       | `DROP SCHEMA ...`           |
| `drop-type`         | `DROP TYPE ...`             |
| `truncate`          | `TRUNCATE ...`              |
| `alter-column-type` | `ALTER COLUMN ... TYPE ...` |
| `delete-from`       | `DELETE FROM ...`           |

Destructive migrations **must**:

1. Remain generated/reviewed SQL (never `push`).
2. Be listed in `quality/migration-elevated-reviews.yml` with `tag`, `issue`, and `rationale`.
3. Pass independent / elevated review appropriate to `risk:migration` / data-loss exposure.
4. Preserve or explicitly justify fixture/data expectations covered by the upgrade suite.

The gate `packages/persistence/src/cli-destructive-migration-gate.ts` fails closed when
destructive SQL lacks a registry entry. An empty or skipped fresh/upgrade suite does not
count as PASS.

## Out of scope here

- WorkOS / RLS / authorization (EP-14-004)
- Automatic reverse/down migrations as production rollback
- Product financial tables (M1+)
