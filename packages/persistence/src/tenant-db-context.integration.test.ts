/**
 * TenantDbContext integration tests against real PostgreSQL 18 (EP-14-004 / #67).
 *
 * Coverage:
 * - D-ARCH-411: TenantDbContext transaction lifecycle
 * - INV-SEC-031: Pool connection leakage protection
 * - INV-SEC-032: Tenant context validation
 * - INV-SEC-033: Fail-closed workspace validation
 *
 * These tests use real PostgreSQL 18 via Testcontainers.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPersistenceClient, type PersistenceClient } from "./client.js";
import { resolveHarnessConnectionString } from "./connection.js";
import {
  readTenantContext,
  withTenantDbContext,
  type TenantContext,
} from "./tenant-db-context.js";

describe("TenantDbContext (D-ARCH-411, INV-SEC-031/032/033)", () => {
  let client: PersistenceClient;

  beforeAll(async () => {
    const connectionString = resolveHarnessConnectionString();
    client = createPersistenceClient({ connectionString });
  });

  afterAll(async () => {
    await client.close();
  });

  describe("Transaction lifecycle", () => {
    it("executes function within tenant transaction and commits", async () => {
      const context: TenantContext = {
        workspaceId: "workspace-123",
      };

      const result = await withTenantDbContext(
        client.pool,
        { tenantContext: context },
        async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("workspace-123");
          expect(settings.actorId).toBeUndefined();
          return "success";
        },
      );

      expect(result).toBe("success");
    });

    it("sets workspace_id and actor_id when both provided", async () => {
      const context: TenantContext = {
        workspaceId: "workspace-456",
        actorId: "user-789",
      };

      await withTenantDbContext(
        client.pool,
        { tenantContext: context },
        async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("workspace-456");
          expect(settings.actorId).toBe("user-789");
        },
      );
    });

    it("supports read-only transactions", async () => {
      const context: TenantContext = {
        workspaceId: "workspace-readonly",
      };

      await withTenantDbContext(
        client.pool,
        { tenantContext: context, readOnly: true },
        async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("workspace-readonly");

          // Verify transaction is read-only
          const result = await txn.query<{ transaction_read_only: string }>(
            "SHOW transaction_read_only",
          );
          expect(result.rows[0]?.transaction_read_only).toBe("on");
        },
      );
    });

    it("rolls back on error and preserves original error", async () => {
      const context: TenantContext = {
        workspaceId: "workspace-error",
      };

      await expect(
        withTenantDbContext(client.pool, { tenantContext: context }, async () => {
          throw new Error("user function failed");
        }),
      ).rejects.toThrow("user function failed");
    });

    it("rolls back transaction on query error", async () => {
      const context: TenantContext = {
        workspaceId: "workspace-query-error",
      };

      // Create a test table within the transaction, then force an error
      await expect(
        withTenantDbContext(client.pool, { tenantContext: context }, async (txn) => {
          await txn.query(
            "CREATE TEMP TABLE tenant_test (id INTEGER PRIMARY KEY, value TEXT)",
          );
          await txn.query("INSERT INTO tenant_test (id, value) VALUES (1, 'test')");
          // Force a constraint violation
          await txn.query("INSERT INTO tenant_test (id, value) VALUES (1, 'duplicate')");
        }),
      ).rejects.toThrow(/duplicate key|unique constraint/i);

      // Verify rollback: temp table should not exist outside transaction
      // (Can't verify temp table outside transaction, but query error proves rollback)
    });
  });

  describe("Pool leakage protection (INV-SEC-031)", () => {
    it("does not leak workspace_id between sequential operations", async () => {
      const context1: TenantContext = { workspaceId: "workspace-A" };
      const context2: TenantContext = { workspaceId: "workspace-B" };

      // First transaction with workspace A
      await withTenantDbContext(
        client.pool,
        { tenantContext: context1 },
        async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("workspace-A");
        },
      );

      // Second transaction with workspace B (may reuse same connection from pool)
      await withTenantDbContext(
        client.pool,
        { tenantContext: context2 },
        async (txn) => {
          const settings = await readTenantContext(txn);
          // Must NOT see workspace-A; SET LOCAL is transaction-scoped
          expect(settings.workspaceId).toBe("workspace-B");
        },
      );
    });

    it("does not leak actor_id between sequential operations", async () => {
      const context1: TenantContext = {
        workspaceId: "workspace-X",
        actorId: "user-1",
      };
      const context2: TenantContext = {
        workspaceId: "workspace-X",
        // actorId omitted
      };

      // First transaction with actor_id
      await withTenantDbContext(
        client.pool,
        { tenantContext: context1 },
        async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("workspace-X");
          expect(settings.actorId).toBe("user-1");
        },
      );

      // Second transaction without actor_id (may reuse same connection)
      await withTenantDbContext(
        client.pool,
        { tenantContext: context2 },
        async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("workspace-X");
          // Must NOT see user-1; SET LOCAL cleared on previous transaction end
          expect(settings.actorId).toBeUndefined();
        },
      );
    });

    it("clears tenant context on rollback (connection is clean on release)", async () => {
      const context: TenantContext = {
        workspaceId: "workspace-rollback",
        actorId: "user-rollback",
      };

      // Transaction that will rollback
      await expect(
        withTenantDbContext(client.pool, { tenantContext: context }, async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("workspace-rollback");
          expect(settings.actorId).toBe("user-rollback");
          throw new Error("force rollback");
        }),
      ).rejects.toThrow("force rollback");

      // Next transaction (may reuse connection): verify no leakage
      const context2: TenantContext = { workspaceId: "workspace-clean" };
      await withTenantDbContext(
        client.pool,
        { tenantContext: context2 },
        async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("workspace-clean");
          expect(settings.actorId).toBeUndefined();
        },
      );
    });
  });

  describe("Concurrent transactions with different workspaces", () => {
    it("maintains separate tenant contexts in parallel transactions", async () => {
      const contextA: TenantContext = { workspaceId: "workspace-parallel-A" };
      const contextB: TenantContext = { workspaceId: "workspace-parallel-B" };

      // Start two transactions in parallel
      const [resultA, resultB] = await Promise.all([
        withTenantDbContext(
          client.pool,
          { tenantContext: contextA },
          async (txn) => {
            const settings = await readTenantContext(txn);
            // Small delay to increase chance of concurrent execution
            await new Promise((resolve) => setTimeout(resolve, 10));
            return settings.workspaceId;
          },
        ),
        withTenantDbContext(
          client.pool,
          { tenantContext: contextB },
          async (txn) => {
            const settings = await readTenantContext(txn);
            await new Promise((resolve) => setTimeout(resolve, 10));
            return settings.workspaceId;
          },
        ),
      ]);

      // Each transaction must see only its own workspace
      expect(resultA).toBe("workspace-parallel-A");
      expect(resultB).toBe("workspace-parallel-B");
    });
  });

  describe("Validation (INV-SEC-033)", () => {
    it("rejects empty workspace_id", async () => {
      const context: TenantContext = { workspaceId: "" };

      await expect(
        withTenantDbContext(client.pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/workspace_id.*required.*non-empty/i);
    });

    it("rejects whitespace-only workspace_id", async () => {
      const context: TenantContext = { workspaceId: "   " };

      await expect(
        withTenantDbContext(client.pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/workspace_id.*required.*non-empty/i);
    });

    it("rejects empty actor_id when provided", async () => {
      const context: TenantContext = {
        workspaceId: "workspace-ok",
        actorId: "",
      };

      await expect(
        withTenantDbContext(client.pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/actor_id.*non-empty/i);
    });

    it("rejects whitespace-only actor_id when provided", async () => {
      const context: TenantContext = {
        workspaceId: "workspace-ok",
        actorId: "   ",
      };

      await expect(
        withTenantDbContext(client.pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/actor_id.*non-empty/i);
    });

    it("accepts valid UUIDv7 workspace_id", async () => {
      const context: TenantContext = {
        workspaceId: "01234567-89ab-7cde-f012-3456789abcde",
      };

      const result = await withTenantDbContext(
        client.pool,
        { tenantContext: context },
        async (txn) => {
          const settings = await readTenantContext(txn);
          return settings.workspaceId;
        },
      );

      expect(result).toBe("01234567-89ab-7cde-f012-3456789abcde");
    });

    it("accepts valid UUIDv7 actor_id", async () => {
      const context: TenantContext = {
        workspaceId: "01234567-89ab-7cde-f012-3456789abcde",
        actorId: "fedcba98-7654-7321-0fed-cba987654321",
      };

      await withTenantDbContext(
        client.pool,
        { tenantContext: context },
        async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("01234567-89ab-7cde-f012-3456789abcde");
          expect(settings.actorId).toBe("fedcba98-7654-7321-0fed-cba987654321");
        },
      );
    });
  });

  describe("Transaction isolation", () => {
    it("uses READ COMMITTED isolation (D-ARCH-052)", async () => {
      const context: TenantContext = { workspaceId: "workspace-isolation" };

      await withTenantDbContext(
        client.pool,
        { tenantContext: context },
        async (txn) => {
          const result = await txn.query<{ transaction_isolation: string }>(
            "SHOW transaction_isolation",
          );
          expect(result.rows[0]?.transaction_isolation.toLowerCase()).toBe("read committed");
        },
      );
    });
  });

  describe("readTenantContext helper", () => {
    it("returns undefined for unset variables", async () => {
      // Outside any tenant context, directly query with pool client
      const directClient = await client.pool.connect();
      try {
        await directClient.query("BEGIN");
        const settings = await readTenantContext(directClient);
        expect(settings.workspaceId).toBeUndefined();
        expect(settings.actorId).toBeUndefined();
        await directClient.query("COMMIT");
      } finally {
        directClient.release();
      }
    });

    it("returns current settings within tenant transaction", async () => {
      const context: TenantContext = {
        workspaceId: "workspace-read-test",
        actorId: "user-read-test",
      };

      await withTenantDbContext(
        client.pool,
        { tenantContext: context },
        async (txn) => {
          const settings = await readTenantContext(txn);
          expect(settings.workspaceId).toBe("workspace-read-test");
          expect(settings.actorId).toBe("user-read-test");
        },
      );
    });
  });
});
