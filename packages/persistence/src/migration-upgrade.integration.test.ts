/**
 * Upgrade migration suite: previous journal fixture → HEAD preserving seeded data (D-ARCH-396).
 * Also regresses tenant-safe constraints and Money/rate precision after upgrade.
 */
import {
  exactRate,
  exactRatesEqual,
  money,
  newMaterialId,
  wouldLosePrecisionAsNumber,
} from "@controlpyme/shared-kernel";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyMigrations,
  assertPostgreSqlMajor18,
  createPersistenceClient,
  executeExplicitSql,
  type PersistenceClient,
} from "./client.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { exactRateFromRow, exactRateToBind, moneyFromRow, moneyToBind } from "./money-adapters.js";
import {
  applyMigrationsThrough,
  assertAppliedMigrationCount,
  assertHeadSchemaObjects,
  listMigrationTags,
  resetPersistenceSchemas,
  resolveHeadMigrationTag,
  resolveUpgradeBaselineTag,
} from "./migration-journal.js";
import {
  beginReadCommitted,
  commitTransaction,
  CONCURRENCY_PROBE_RELATION,
  rollbackTransaction,
  selectForUpdateByIds,
  updateWithExpectedRowVersion,
} from "./locking/index.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("migration upgrade suite (PostgreSQL)", () => {
  let client: PersistenceClient;

  const tags = listMigrationTags();
  const baselineTag = resolveUpgradeBaselineTag();
  const headTag = resolveHeadMigrationTag();

  let workspaceId: string;
  let parentId: string;
  let childId: string;
  const amountMinor = BigInt(Number.MAX_SAFE_INTEGER) + 42n;
  const rateDecimal = "0.210000";
  const harnessNote = "upgrade-fixture-harness";

  beforeAll(async () => {
    expect(tags.length, "upgrade suite requires baseline+HEAD").toBeGreaterThanOrEqual(2);
    expect(baselineTag).not.toBe(headTag);

    workspaceId = newMaterialId();
    parentId = newMaterialId();
    childId = newMaterialId();

    client = createPersistenceClient({
      connectionString: resolveHarnessConnectionString(process.env),
    });
    await assertPostgreSqlMajor18(client);
    await resetPersistenceSchemas(client);

    // Previous release/schema fixture: apply through HEAD-1, then seed durable rows.
    await applyMigrationsThrough(client, baselineTag);

    await executeExplicitSql(client, `INSERT INTO persistence.harness_probe(note) VALUES ($1)`, [
      harnessNote,
    ]);
    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_parent(workspace_id, id, label) VALUES ($1, $2, $3)`,
      [workspaceId, parentId, "upgrade-parent"],
    );
    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_child(workspace_id, id, parent_id) VALUES ($1, $2, $3)`,
      [workspaceId, childId, parentId],
    );

    expect(wouldLosePrecisionAsNumber(amountMinor)).toBe(true);
    const bind = moneyToBind(money(amountMinor, "ARS"));
    await executeExplicitSql(
      client,
      `INSERT INTO persistence.money_rate_probe(amount_minor, currency, rate)
       VALUES ($1::bigint, $2, $3::numeric)`,
      [bind.amount_minor, bind.currency, exactRateToBind(exactRate(rateDecimal))],
    );

    // Upgrade to HEAD using the full reviewed journal.
    await applyMigrations(client);
  });

  afterAll(async () => {
    await client.close();
  });

  it("applies remaining migrations to HEAD without dropping baseline data", async () => {
    await assertAppliedMigrationCount(client, tags.length);
    await assertHeadSchemaObjects(client);

    const harness = await executeExplicitSql<{ note: string }>(
      client,
      `SELECT note FROM persistence.harness_probe WHERE note = $1`,
      [harnessNote],
    );
    expect(harness.rows).toEqual([{ note: harnessNote }]);

    const child = await executeExplicitSql<{
      workspace_id: string;
      id: string;
      parent_id: string;
    }>(
      client,
      `SELECT workspace_id::text, id::text, parent_id::text
       FROM persistence.tenancy_child
       WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, childId],
    );
    expect(child.rows).toEqual([{ workspace_id: workspaceId, id: childId, parent_id: parentId }]);
  });

  it("preserves Money BIGINT + ExactRate NUMERIC precision across upgrade", async () => {
    const rows = await executeExplicitSql<{
      amount_minor: string;
      currency: string;
      rate: string;
    }>(
      client,
      `SELECT amount_minor::text AS amount_minor, currency, rate::text AS rate
       FROM persistence.money_rate_probe
       WHERE amount_minor = $1::bigint`,
      [amountMinor.toString(10)],
    );
    expect(rows.rows).toHaveLength(1);
    const row = rows.rows[0]!;
    expect(moneyFromRow(row)).toEqual(money(amountMinor, "ARS"));
    expect(exactRatesEqual(exactRateFromRow(row.rate), exactRate(rateDecimal))).toBe(true);

    const equal = await executeExplicitSql<{ equal: boolean }>(
      client,
      `SELECT (rate = $1::numeric) AS equal
       FROM persistence.money_rate_probe
       WHERE amount_minor = $2::bigint`,
      [rateDecimal, amountMinor.toString(10)],
    );
    expect(equal.rows[0]?.equal).toBe(true);
  });

  it("keeps tenant-safe FK/indexes active after upgrade", async () => {
    const workspaceB = newMaterialId();
    const parentInB = newMaterialId();
    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_parent(workspace_id, id, label) VALUES ($1, $2, $3)`,
      [workspaceB, parentInB, "other-workspace"],
    );
    await expect(
      executeExplicitSql(
        client,
        `INSERT INTO persistence.tenancy_child(workspace_id, id, parent_id) VALUES ($1, $2, $3)`,
        [workspaceId, newMaterialId(), parentInB],
      ),
    ).rejects.toThrow(/foreign key|tenancy_child_parent_workspace_fk/i);

    await expect(
      executeExplicitSql(
        client,
        `INSERT INTO persistence.tenancy_parent(id, label) VALUES ($1, $2)`,
        [newMaterialId(), "missing-workspace"],
      ),
    ).rejects.toThrow(/workspace_id|not-null|null value/i);

    await assertHeadSchemaObjects(client);
  });

  it("runs locking primitives against schema HEAD after upgrade", async () => {
    await executeExplicitSql(
      client,
      `INSERT INTO persistence.concurrency_probe(id, label, row_version)
       VALUES ('upgrade-lock-a', 'a', 1), ('upgrade-lock-b', 'b', 1)
       ON CONFLICT (id) DO UPDATE
         SET label = EXCLUDED.label, row_version = 1`,
    );

    const conn = await client.pool.connect();
    try {
      await beginReadCommitted(conn);
      const updated = await updateWithExpectedRowVersion(conn, {
        relation: CONCURRENCY_PROBE_RELATION,
        id: "upgrade-lock-a",
        expectedVersion: 1,
        assignmentsSql: `"label" = $3`,
        assignmentParams: ["upgraded"],
      });
      expect(updated.kind).toBe("updated");
      await commitTransaction(conn);

      await beginReadCommitted(conn);
      const stale = await updateWithExpectedRowVersion(conn, {
        relation: CONCURRENCY_PROBE_RELATION,
        id: "upgrade-lock-a",
        expectedVersion: 1,
        assignmentsSql: `"label" = $3`,
        assignmentParams: ["stale"],
      });
      expect(stale).toEqual({ kind: "optimistic_lock_conflict", expectedVersion: 1 });
      await rollbackTransaction(conn);

      await beginReadCommitted(conn);
      const locked = await selectForUpdateByIds<{ id: string }>(conn, {
        relation: CONCURRENCY_PROBE_RELATION,
        ids: ["upgrade-lock-b", "upgrade-lock-a"],
      });
      expect(locked.rows.map((row) => row.id)).toEqual(["upgrade-lock-a", "upgrade-lock-b"]);
      await commitTransaction(conn);
    } finally {
      conn.release();
    }
  });
});
