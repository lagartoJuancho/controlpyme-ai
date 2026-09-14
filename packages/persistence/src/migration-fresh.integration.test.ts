/**
 * Fresh migration tests (D-ARCH-396 / #40): empty DB → all migrations.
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

describe.runIf(runIntegration)("Migration fresh (D-ARCH-396)", () => {
  let client: PersistenceClient;

  beforeAll(async () => {
    client = createPersistenceClient({
      connectionString: resolveHarnessConnectionString(process.env),
    });
    await assertPostgreSqlMajor18(client);
    await applyMigrations(client);
  });

  afterAll(async () => {
    await client.close();
  });

  it("creates persistence schema and all tables", async () => {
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

  it("harness_probe is insertable with IDENTITY id", async () => {
    const insert = await executeExplicitSql<{ id: string; note: string; created_at: string }>(
      client,
      `INSERT INTO persistence.harness_probe(note)
       VALUES ($1)
       RETURNING id, note, created_at`,
      ["fresh_test"],
    );

    expect(insert.rows).toHaveLength(1);
    const row = insert.rows[0]!;
    expect(row.note).toBe("fresh_test");
    expect(row.id).toBeDefined();
    expect(row.created_at).toBeDefined();
  });

  it("tenancy fixtures have composite PK and tenant-safe FK", async () => {
    const workspaceId = "00000000-0000-0000-0000-000000000001";
    const parentId = "00000000-0000-0000-0000-000000000010";
    const childId = "00000000-0000-0000-0000-000000000020";

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_parent(workspace_id, id, label)
       VALUES ($1::uuid, $2::uuid, $3)`,
      [workspaceId, parentId, "fresh_parent"],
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

  it("money_rate_probe accepts BIGINT amount_minor and NUMERIC rate", async () => {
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

  it("concurrency_probe has row_version column defaulting to 1", async () => {
    const insert = await executeExplicitSql<{ id: string; row_version: number }>(
      client,
      `INSERT INTO persistence.concurrency_probe(id, label)
       VALUES ($1, $2)
       RETURNING id, row_version`,
      ["fresh-rv", "fresh_lock_test"],
    );

    expect(insert.rows).toHaveLength(1);
    expect(insert.rows[0]?.row_version).toBe(1);
  });
});
