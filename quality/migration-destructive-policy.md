# Destructive Migration Policy (D-ARCH-396)

## Authority

This policy implements the D-ARCH-396 requirement: "Migrations destructivas reciben revisión elevada."

## Definition

A **destructive migration** is any SQL migration that contains operations that may result in data loss or irreversible schema changes:

- `DROP TABLE`
- `DROP COLUMN`
- `ALTER COLUMN ... TYPE` (type changes may truncate or lose precision)
- `DROP CONSTRAINT`
- `DROP INDEX`
- `TRUNCATE`

## Policy

1. **Fail closed by default.** The `pnpm --filter @controlpyme/persistence check` gate scans all migrations for destructive operations. Any unapproved destructive operation causes the gate to fail.

2. **Elevated review required.** Before a destructive migration can merge, it must:
   - Receive review from a senior engineer or product owner
   - Include explicit justification (e.g., "data already migrated to new schema")
   - Be recorded in `quality/migration-elevated-reviews.yml`

3. **Audit trail.** `migration-elevated-reviews.yml` records:
   - Migration tag
   - Destructive operation type
   - Reviewer name
   - Justification
   - Approval date

4. **No silent overrides.** The gate cannot be bypassed by removing the check from `package.json`. CI enforces it.

## Example

If migration `0004_remove_legacy_column.sql` contains:

```sql
ALTER TABLE persistence.some_table DROP COLUMN legacy_field;
```

Then before merge, add to `migration-elevated-reviews.yml`:

```yaml
- migration: 0004_remove_legacy_column
  operation: DROP COLUMN
  reviewer: Juan
  justification: Column unused after EP-14-006 refactor; data preserved in audit log
  approved_at: 2026-09-14
```

## Verification

Run `pnpm --filter @controlpyme/persistence check` locally and in CI. It will:

- Pass if no destructive operations are found
- Pass if all destructive operations have elevated review approval
- Fail if any destructive operation lacks approval

## Scope

This policy applies to all migrations in `packages/persistence/migrations/`. It does not apply to local development SQL or one-off scripts.
