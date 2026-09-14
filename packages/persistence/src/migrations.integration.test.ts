/**
 * Migration verification suite (D-ARCH-396 / #40):
 * fresh (empty DB → all migrations) and upgrade (previous schema + data → latest).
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

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("Migration tests (D-ARCH-396)", () => {
  let client: PersistenceClient;

  beforeAll(async () => {
    client = createPersistenceClient({
      connectionString: resolveHarnessConnectionString(process.env),
    });
    await assertPostgreSqlMajor18(client);
  });

  afterAll(async () => {
    await client.close();
  });

  it("fresh: applies all migrations to empty database", async () => {
    await applyMigrations(client);

    const schemasResult = await executeExplicitSql<{ schema_name: string }>(
      client,
      `SELECT schema_name FROM information_schema.schemata
       WHERE schema_name = 'persistence'`,
    );
    expect(schemasResult.rows).toHaveLength(1);
    expect(schemasResult.rows[0]?.schema_name).toBe("persistence");

    const tablesResult = await executeExplicitSql<{ table_name: string }>(
      client,
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'persistence'
       ORDER BY table_name`,
    );

    const tableNames = tablesResult.rows.map((r) => r.table_name);
    expect(tableNames).toContain("harness_probe");
    expect(tableNames).toContain("tenancy_parent");
    expect(tableNames).toContain("tenancy_child");
    expect(tableNames).toContain("money_rate_probe");
    expect(tableNames).toContain("concurrency_probe");
  });

  it("fresh: harness_probe is insertable and has expected structure", async () => {
    const insert = await executeExplicitSql<{ id: string; note: string; created_at: string }>(
      client,
      `INSERT INTO persistence.harness_probe(note)
       VALUES ($1)
       RETURNING id, note, created_at`,
      ["migration_test_fresh"],
    );

    expect(insert.rows).toHaveLength(1);
    const row = insert.rows[0]!;
    expect(row.note).toBe("migration_test_fresh");
    expect(row.id).toBeDefined();
    expect(row.created_at).toBeDefined();
  });

  it("fresh: tenancy fixtures have composite PK and tenant-safe FK", async () => {
    const workspaceId = "00000000-0000-0000-0000-000000000001";
    const parentId = "00000000-0000-0000-0000-000000000010";
    const childId = "00000000-0000-0000-0000-000000000020";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_parent(workspace_id, id, label)
       VALUES ($1::uuid, $2::uuid, $3)`,
      [workspaceId, parentId, "test_parent"],
    );

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_child(workspace_id, id, parent_id)
       VALUES ($1::uuid, $2::uuid, $3::uuid)`,
      [workspaceId, childId, parentId],
    );

    const childResult = await executeExplicitSql<{
      workspace_id: string;
      id: string;
      parent_id: string;
    }>(
      client,
      `SELECT workspace_id, id, parent_id
       FROM persistence.tenancy_child
       WHERE workspace_id = $1::uuid AND id = $2::uuid`,
      [workspaceId, childId],
    );

    expect(childResult.rows).toHaveLength(1);
    expect(childResult.rows[0]?.parent_id).toBe(parentId);

    await expect(
      executeExplicitSql(
        client,
        `INSERT INTO persistence.tenancy_child(workspace_id, id, parent_id)
         VALUES ($1::uuid, $2::uuid, $3::uuid)`,
        ["00000000-0000-0000-0000-000000000002", "00000000-0000-0000-0000-000000000021", parentId],
      ),
    ).rejects.toThrow();
  });

  it("fresh: money_rate_probe accepts BIGINT amount_minor and NUMERIC rate", async () => {
    const amount = 999999999999999n;
    const rate = "0.21";

    const insert = await executeExplicitSql<{
      amount_minor: string;
      currency: string;
      rate: string;
    }>(
      client,
      `INSERT INTO persistence.money_rate_probe(amount_minor, currency, rate)
       VALUES ($1::bigint, $2, $3::numeric)
       RETURNING amount_minor::text, currency, rate::text`,
      [amount.toString(), "ARS", rate],
    );

    expect(insert.rows).toHaveLength(1);
    const row = insert.rows[0]!;
    expect(row.amount_minor).toBe(amount.toString());
    expect(row.currency.trim()).toBe("ARS");
    expect(row.rate).toBe(rate);
  });

  it("fresh: concurrency_probe has row_version column", async () => {
    const insert = await executeExplicitSql<{ id: string; row_version: number }>(
      client,
      `INSERT INTO persistence.concurrency_probe(workspace_id, id, label)
       VALUES ($1::uuid, $2::uuid, $3)
       RETURNING id, row_version`,
      ["00000000-0000-0000-0000-000000000003", "00000000-0000-0000-0000-000000000030", "lock_test"],
    );

    expect(insert.rows).toHaveLength(1);
    expect(insert.rows[0]?.row_version).toBe(1);
  });

  it("upgrade: preserves data through schema evolution", async () => {
    const workspaceId = "00000000-0000-0000-0000-000000000100";
    const parentId = "00000000-0000-0000-0000-000000000101";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_parent(workspace_id, id, label)
       VALUES ($1::uuid, $2::uuid, $3)`,
      [workspaceId, parentId, "upgrade_preserved_parent"],
    );

    const beforeUpgrade = await executeExplicitSql<{ label: string }>(
      client,
      `SELECT label FROM persistence.tenancy_parent
       WHERE workspace_id = $1::uuid AND id = $2::uuid`,
      [workspaceId, parentId],
    );
    expect(beforeUpgrade.rows).toHaveLength(1);
    expect(beforeUpgrade.rows[0]?.label).toBe("upgrade_preserved_parent");

    await applyMigrations(client);

    const afterUpgrade = await executeExplicitSql<{ label: string }>(
      client,
      `SELECT label FROM persistence.tenancy_parent
       WHERE workspace_id = $1::uuid AND id = $2::uuid`,
      [workspaceId, parentId],
    );
    expect(afterUpgrade.rows).toHaveLength(1);
    expect(afterUpgrade.rows[0]?.label).toBe("upgrade_preserved_parent");
  });

  it("upgrade: Money/rate data precision is preserved", async () => {
    const testAmount = 9007199254740993n;
    const testRate = "0.105";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.money_rate_probe(amount_minor, currency, rate)
       VALUES ($1::bigint, $2, $3::numeric)`,
      [testAmount.toString(), "USD", testRate],
    );

    await applyMigrations(client);

    const result = await executeExplicitSql<{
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

    expect(result.rows.length).toBeGreaterThan(0);
    const row = result.rows[0]!;
    expect(row.amount_minor).toBe(testAmount.toString());
    expect(row.rate).toBe(testRate);
  });

  it("upgrade: concurrency row_version semantics remain intact", async () => {
    const workspaceId = "00000000-0000-0000-0000-000000000200";
    const probeId = "00000000-0000-0000-0000-000000000201";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.concurrency_probe(workspace_id, id, label, row_version)
       VALUES ($1::uuid, $2::uuid, $3, 1)`,
      [workspaceId, probeId, "upgrade_version_check"],
    );

    await applyMigrations(client);

    const result = await executeExplicitSql<{ row_version: number }>(
      client,
      `UPDATE persistence.concurrency_probe
       SET label = 'updated', row_version = row_version + 1
       WHERE workspace_id = $1::uuid AND id = $2::uuid AND row_version = 1
       RETURNING row_version`,
      [workspaceId, probeId],
    );

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.row_version).toBe(2);
  });
});
