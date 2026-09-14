/**
 * Fresh migration suite: empty PostgreSQL → all reviewed migrations → HEAD (D-ARCH-396).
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
import {
  assertAppliedMigrationCount,
  assertHeadSchemaObjects,
  listMigrationTags,
  resetPersistenceSchemas,
  resolveHeadMigrationTag,
} from "./migration-journal.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("migration fresh suite (PostgreSQL)", () => {
  let client: PersistenceClient;
  const tags = listMigrationTags();

  beforeAll(async () => {
    expect(tags.length, "fresh suite must not be empty").toBeGreaterThanOrEqual(1);
    client = createPersistenceClient({
      connectionString: resolveHarnessConnectionString(process.env),
    });
    await assertPostgreSqlMajor18(client);
    await resetPersistenceSchemas(client);
    await applyMigrations(client);
  });

  afterAll(async () => {
    await client.close();
  });

  it("reaches HEAD with every reviewed journal entry applied", async () => {
    await assertAppliedMigrationCount(client, tags.length);
    expect(resolveHeadMigrationTag()).toBe(tags[tags.length - 1]);
  });

  it("materializes expected HEAD tables, tenant indexes, and FK", async () => {
    await assertHeadSchemaObjects(client);
  });

  it("rejects product-speculative table names in HEAD catalog", async () => {
    const product = await executeExplicitSql<{ rel: string }>(
      client,
      `SELECT n.nspname || '.' || c.relname AS rel
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'r'
         AND (
           c.relname ~* '(sales|expenses|treasury|invoices|cash_movement)'
           OR n.nspname ~* '(sales|expenses|treasury)'
         )`,
    );
    expect(product.rows).toEqual([]);
  });
});
