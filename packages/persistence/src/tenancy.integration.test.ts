import { newMaterialId } from "@controlpyme/shared-kernel";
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

describe.runIf(runIntegration)("tenant-safe relational keys (PostgreSQL)", () => {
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

  it("accepts same-workspace parent/child FK and stores UUIDv7 round-trip", async () => {
    const workspaceId = newMaterialId();
    const parentId = newMaterialId();
    const childId = newMaterialId();

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_parent(workspace_id, id, label) VALUES ($1, $2, $3)`,
      [workspaceId, parentId, "parent-a"],
    );
    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_child(workspace_id, id, parent_id) VALUES ($1, $2, $3)`,
      [workspaceId, childId, parentId],
    );

    const rows = await executeExplicitSql<{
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
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]).toEqual({
      workspace_id: workspaceId,
      id: childId,
      parent_id: parentId,
    });
    expect(workspaceId[14]).toBe("7");
    expect(parentId[14]).toBe("7");
    expect(childId[14]).toBe("7");
  });

  it("rejects cross-workspace FK at PostgreSQL (not application code)", async () => {
    const workspaceA = newMaterialId();
    const workspaceB = newMaterialId();
    const parentInB = newMaterialId();
    const childId = newMaterialId();

    await executeExplicitSql(
      client,
      `INSERT INTO persistence.tenancy_parent(workspace_id, id, label) VALUES ($1, $2, $3)`,
      [workspaceB, parentInB, "parent-b"],
    );

    await expect(
      executeExplicitSql(
        client,
        `INSERT INTO persistence.tenancy_child(workspace_id, id, parent_id) VALUES ($1, $2, $3)`,
        [workspaceA, childId, parentInB],
      ),
    ).rejects.toThrow(/foreign key|tenancy_child_parent_workspace_fk/i);
  });

  it("rejects tenant-owned rows without workspace_id", async () => {
    await expect(
      executeExplicitSql(
        client,
        `INSERT INTO persistence.tenancy_parent(id, label) VALUES ($1, $2)`,
        [newMaterialId(), "missing-workspace"],
      ),
    ).rejects.toThrow(/workspace_id|not-null|null value/i);
  });

  it("exposes tenant-leading indexes on fixture tables", async () => {
    const indexes = await executeExplicitSql<{ indexname: string }>(
      client,
      `SELECT indexname
       FROM pg_indexes
       WHERE schemaname = 'persistence'
         AND tablename IN ('tenancy_parent', 'tenancy_child')
       ORDER BY indexname`,
    );
    const names = indexes.rows.map((row) => row.indexname);
    expect(names).toContain("tenancy_parent_workspace_idx");
    expect(names).toContain("tenancy_child_workspace_parent_idx");
    expect(names).toContain("tenancy_parent_workspace_id_id_pk");
    expect(names).toContain("tenancy_child_workspace_id_id_pk");
  });
});
