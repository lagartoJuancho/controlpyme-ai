/**
 * Upgrade migration tests (D-ARCH-396 / #40):
 * previous schema + data → apply remaining migrations → verify data preserved.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  applyMigrations,
  assertPostgreSqlMajor18,
  createPersistenceClient,
  executeExplicitSql,
  type PersistenceClient,
} from "./client.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { applyMigrationsUpToTag, getPreviousMigrationTag } from "./migration-journal.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("Migration upgrade (D-ARCH-396)", () => {
  let client: PersistenceClient;
  const previousTag = getPreviousMigrationTag();

  beforeAll(async () => {
    if (!previousTag) {
      return;
    }

    client = createPersistenceClient({
      connectionString: resolveHarnessConnectionString(process.env),
    });
    await assertPostgreSqlMajor18(client);

    await applyMigrationsUpToTag(client, previousTag);
  });

  afterAll(async () => {
    if (client) {
      await client.close();
    }
  });

  it.skipIf(!previousTag)("preserves tenancy_parent data through upgrade", async () => {
    const workspaceId = "00000000-0000-0000-0000-100000000001";
    const parentId = "00000000-0000-0000-0000-100000000010";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_parent(workspace_id, id, label)
       VALUES ($1::uuid, $2::uuid, $3)`,
      [workspaceId, parentId, "upgrade_preserved_label"],
    );

    const beforeUpgrade = await executeExplicitSql<{ label: string }>(
      client,
      `SELECT label FROM persistence.tenancy_parent
       WHERE workspace_id = $1::uuid AND id = $2::uuid`,
      [workspaceId, parentId],
    );
    expect(beforeUpgrade.rows).toHaveLength(1);
    expect(beforeUpgrade.rows[0]?.label).toBe("upgrade_preserved_label");

    await applyMigrations(client);

    const afterUpgrade = await executeExplicitSql<{ label: string }>(
      client,
      `SELECT label FROM persistence.tenancy_parent
       WHERE workspace_id = $1::uuid AND id = $2::uuid`,
      [workspaceId, parentId],
    );
    expect(afterUpgrade.rows).toHaveLength(1);
    expect(afterUpgrade.rows[0]?.label).toBe("upgrade_preserved_label");
  });

  it.skipIf(!previousTag)("preserves tenancy_child FK relationships through upgrade", async () => {
    const workspaceId = "00000000-0000-0000-0000-100000000002";
    const parentId = "00000000-0000-0000-0000-100000000020";
    const childId = "00000000-0000-0000-0000-100000000021";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_parent(workspace_id, id, label)
       VALUES ($1::uuid, $2::uuid, $3)`,
      [workspaceId, parentId, "upgrade_parent_fk"],
    );

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_child(workspace_id, id, parent_id)
       VALUES ($1::uuid, $2::uuid, $3::uuid)`,
      [workspaceId, childId, parentId],
    );

    await applyMigrations(client);

    const afterUpgrade = await executeExplicitSql<{
      workspace_id: string;
      parent_id: string;
    }>(
      client,
      `SELECT workspace_id, parent_id
       FROM persistence.tenancy_child
       WHERE workspace_id = $1::uuid AND id = $2::uuid`,
      [workspaceId, childId],
    );

    expect(afterUpgrade.rows).toHaveLength(1);
    expect(afterUpgrade.rows[0]?.parent_id).toBe(parentId);

    await expect(
      executeExplicitSql(
        client,
        `INSERT INTO persistence.tenancy_child(workspace_id, id, parent_id)
         VALUES ($1::uuid, $2::uuid, $3::uuid)`,
        ["00000000-0000-0000-0000-100000000003", "00000000-0000-0000-0000-100000000031", parentId],
      ),
    ).rejects.toThrow();
  });

  it.skipIf(!previousTag)("preserves Money BIGINT precision through upgrade", async () => {
    const testAmount = 9007199254740993n;
    const testRate = "0.105";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.money_rate_probe(amount_minor, currency, rate)
       VALUES ($1::bigint, $2, $3::numeric)`,
      [testAmount.toString(), "USD", testRate],
    );

    const beforeUpgrade = await executeExplicitSql<{
      amount_minor: string;
      rate: string;
    }>(
      client,
      `SELECT amount_minor::text, rate::text
       FROM persistence.money_rate_probe
       WHERE amount_minor = $1::bigint AND currency = $2`,
      [testAmount.toString(), "USD"],
    );
    expect(beforeUpgrade.rows).toHaveLength(1);
    expect(beforeUpgrade.rows[0]?.amount_minor).toBe(testAmount.toString());
    expect(beforeUpgrade.rows[0]?.rate).toBe(testRate);

    await applyMigrations(client);

    const afterUpgrade = await executeExplicitSql<{
      amount_minor: string;
      currency: string;
      rate: string;
    }>(
      client,
      `SELECT amount_minor::text, currency, rate::text
       FROM persistence.money_rate_probe
       WHERE amount_minor = $1::bigint AND currency = $2`,
      [testAmount.toString(), "USD"],
    );

    expect(afterUpgrade.rows).toHaveLength(1);
    const row = afterUpgrade.rows[0]!;
    expect(row.amount_minor).toBe(testAmount.toString());
    expect(row.rate).toBe(testRate);
    expect(row.currency.trim()).toBe("USD");
  });

  it.skipIf(!previousTag)("preserves ExactRate NUMERIC precision through upgrade", async () => {
    const testAmount = 100000n;
    const testRate = "0.21875";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.money_rate_probe(amount_minor, currency, rate)
       VALUES ($1::bigint, $2, $3::numeric)`,
      [testAmount.toString(), "ARS", testRate],
    );

    await applyMigrations(client);

    const afterUpgrade = await executeExplicitSql<{ rate: string }>(
      client,
      `SELECT rate::text
       FROM persistence.money_rate_probe
       WHERE amount_minor = $1::bigint AND currency = $2`,
      [testAmount.toString(), "ARS"],
    );

    expect(afterUpgrade.rows.length).toBeGreaterThan(0);
    expect(afterUpgrade.rows[0]?.rate).toBe(testRate);
  });

  it.skipIf(!previousTag)(
    "preserves concurrency row_version semantics through upgrade",
    async () => {
      const probeId = "upgrade-rv-preserved";

      await executeExplicitSql(
        client,
        `INSERT INTO persistence.concurrency_probe(id, label, row_version)
       VALUES ($1, $2, 1)`,
        [probeId, "upgrade_version_initial"],
      );

      const beforeUpgrade = await executeExplicitSql<{ row_version: number }>(
        client,
        `SELECT row_version FROM persistence.concurrency_probe WHERE id = $1`,
        [probeId],
      );
      expect(beforeUpgrade.rows).toHaveLength(1);
      expect(beforeUpgrade.rows[0]?.row_version).toBe(1);

      await applyMigrations(client);

      const afterMigration = await executeExplicitSql<{ row_version: number }>(
        client,
        `SELECT row_version FROM persistence.concurrency_probe WHERE id = $1`,
        [probeId],
      );
      expect(afterMigration.rows).toHaveLength(1);
      expect(afterMigration.rows[0]?.row_version).toBe(1);

      const updateResult = await executeExplicitSql<{ row_version: number }>(
        client,
        `UPDATE persistence.concurrency_probe
       SET label = 'updated', row_version = row_version + 1
       WHERE id = $1 AND row_version = 1
       RETURNING row_version`,
        [probeId],
      );

      expect(updateResult.rows).toHaveLength(1);
      expect(updateResult.rows[0]?.row_version).toBe(2);
    },
  );

  it.skipIf(!previousTag)("concurrency compare-and-swap UPDATE works after upgrade", async () => {
    const probeId = "upgrade-cas-test";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.concurrency_probe(id, label, row_version)
         VALUES ($1, $2, 1)`,
      [probeId, "cas_initial"],
    );

    await applyMigrations(client);

    const successUpdate = await executeExplicitSql<{ row_version: number }>(
      client,
      `UPDATE persistence.concurrency_probe
         SET label = 'cas_success', row_version = row_version + 1
         WHERE id = $1 AND row_version = 1
         RETURNING row_version`,
      [probeId],
    );
    expect(successUpdate.rows).toHaveLength(1);
    expect(successUpdate.rows[0]?.row_version).toBe(2);

    const staleUpdate = await executeExplicitSql<{ row_version: number }>(
      client,
      `UPDATE persistence.concurrency_probe
         SET label = 'cas_stale', row_version = row_version + 1
         WHERE id = $1 AND row_version = 1
         RETURNING row_version`,
      [probeId],
    );
    expect(staleUpdate.rows).toHaveLength(0);

    const final = await executeExplicitSql<{ label: string; row_version: number }>(
      client,
      `SELECT label, row_version FROM persistence.concurrency_probe WHERE id = $1`,
      [probeId],
    );
    expect(final.rows[0]).toEqual({ label: "cas_success", row_version: 2 });
  });
});
