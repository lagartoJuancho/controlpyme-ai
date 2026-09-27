/**
 * TenantDbContext unit tests (validation logic only; no PostgreSQL required).
 * Integration tests with real PostgreSQL are in tenant-db-context.integration.test.ts.
 */
import { describe, expect, it, vi } from "vitest";
import type pg from "pg";
import { withTenantDbContext, type TenantContext } from "./tenant-db-context.js";

describe("TenantDbContext validation (unit)", () => {
  // Mock pool that never actually executes queries
  const createMockPool = (): pg.Pool => {
    const mockPool = {
      connect: vi.fn(),
    } as unknown as pg.Pool;
    return mockPool;
  };

  describe("workspace_id validation (INV-SEC-033)", () => {
    it("rejects empty workspace_id", async () => {
      const pool = createMockPool();
      const context: TenantContext = { workspaceId: "" };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/workspaceId.*required.*non-empty/i);

      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("rejects whitespace-only workspace_id", async () => {
      const pool = createMockPool();
      const context: TenantContext = { workspaceId: "   " };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/workspaceId.*required.*non-empty/i);

      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("rejects tab-only workspace_id", async () => {
      const pool = createMockPool();
      const context: TenantContext = { workspaceId: "\t\t" };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/workspaceId.*required.*non-empty/i);

      expect(pool.connect).not.toHaveBeenCalled();
    });
  });

  describe("actor_id validation (INV-SEC-033)", () => {
    it("rejects empty actor_id when provided", async () => {
      const pool = createMockPool();
      const context: TenantContext = {
        workspaceId: "workspace-ok",
        actorId: "",
      };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/actorId.*non-empty/i);

      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("rejects whitespace-only actor_id when provided", async () => {
      const pool = createMockPool();
      const context: TenantContext = {
        workspaceId: "workspace-ok",
        actorId: "   ",
      };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/actorId.*non-empty/i);

      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("allows undefined actor_id (system operations)", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = {
        workspaceId: "workspace-ok",
        actorId: undefined,
      };

      // Should not throw during validation
      // Will fail at query execution (mocked), but that's after validation
      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "ok";
        }),
      ).rejects.toThrow(); // Will fail at mocked query, not validation

      expect(pool.connect).toHaveBeenCalled();
    });
  });

  describe("validation fail-closed behavior", () => {
    it("validates before acquiring connection from pool", async () => {
      const pool = createMockPool();
      const context: TenantContext = { workspaceId: "" };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/workspaceId/i);

      // Pool.connect should NOT be called when validation fails
      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("validates actor_id before acquiring connection", async () => {
      const pool = createMockPool();
      const context: TenantContext = {
        workspaceId: "workspace-ok",
        actorId: "",
      };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/actorId/i);

      expect(pool.connect).not.toHaveBeenCalled();
    });
  });

  describe("context structure", () => {
    it("accepts valid workspace_id", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = {
        workspaceId: "01234567-89ab-7cde-f012-3456789abcde",
      };

      // Will fail at query execution (mocked queries don't return expected structure)
      // but validation passes, so pool.connect is called
      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "ok";
        }),
      ).rejects.toThrow();

      expect(pool.connect).toHaveBeenCalled();
    });

    it("accepts valid workspace_id and actor_id", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = {
        workspaceId: "01234567-89ab-7cde-f012-3456789abcde",
        actorId: "fedcba98-7654-7321-0fed-cba987654321",
      };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "ok";
        }),
      ).rejects.toThrow();

      expect(pool.connect).toHaveBeenCalled();
    });
  });

  describe("Transaction execution with mocked behavior", () => {
    it("executes complete transaction lifecycle without actor", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [{ transaction_isolation: "read committed" }] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = { workspaceId: "workspace-123" };
      const userFn = vi.fn().mockResolvedValue("user-result");

      const result = await withTenantDbContext(pool, { tenantContext: context }, userFn);

      expect(result).toBe("user-result");
      expect(pool.connect).toHaveBeenCalled();
      expect(mockClient.query).toHaveBeenCalledWith("BEGIN ISOLATION LEVEL READ COMMITTED");
      expect(mockClient.query).toHaveBeenCalledWith("SHOW transaction_isolation");
      expect(mockClient.query).toHaveBeenCalledWith("SELECT set_config('app.workspace_id', $1, true)", [
        "workspace-123",
      ]);
      expect(mockClient.query).toHaveBeenCalledWith("COMMIT");
      expect(userFn).toHaveBeenCalledWith(mockClient);
      expect(mockClient.release).toHaveBeenCalled();
    });

    it("executes complete transaction lifecycle with actor", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [{ transaction_isolation: "read committed" }] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = {
        workspaceId: "workspace-456",
        actorId: "user-789",
      };
      const userFn = vi.fn().mockResolvedValue("user-result");

      const result = await withTenantDbContext(pool, { tenantContext: context }, userFn);

      expect(result).toBe("user-result");
      expect(mockClient.query).toHaveBeenCalledWith("SELECT set_config('app.workspace_id', $1, true)", [
        "workspace-456",
      ]);
      expect(mockClient.query).toHaveBeenCalledWith("SELECT set_config('app.actor_id', $1, true)", ["user-789"]);
      expect(mockClient.query).toHaveBeenCalledWith("COMMIT");
      expect(mockClient.release).toHaveBeenCalled();
    });

    it("sets transaction to read-only when requested", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [{ transaction_isolation: "read committed" }] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = { workspaceId: "workspace-readonly" };
      const userFn = vi.fn().mockResolvedValue("result");

      await withTenantDbContext(pool, { tenantContext: context, readOnly: true }, userFn);

      expect(mockClient.query).toHaveBeenCalledWith("SET TRANSACTION READ ONLY");
      expect(mockClient.query).toHaveBeenCalledWith("COMMIT");
    });

    it("does not set read-only when readOnly is false", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [{ transaction_isolation: "read committed" }] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = { workspaceId: "workspace-rw" };
      const userFn = vi.fn().mockResolvedValue("result");

      await withTenantDbContext(pool, { tenantContext: context, readOnly: false }, userFn);

      const readOnlyCalls = mockClient.query.mock.calls.filter((call) =>
        call[0]?.includes("READ ONLY"),
      );
      expect(readOnlyCalls).toHaveLength(0);
    });

    it("rolls back transaction on user function error", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [{ transaction_isolation: "read committed" }] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = { workspaceId: "workspace-error" };
      const userError = new Error("user function error");
      const userFn = vi.fn().mockRejectedValue(userError);

      await expect(withTenantDbContext(pool, { tenantContext: context }, userFn)).rejects.toThrow(
        "user function error",
      );

      expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
      expect(mockClient.release).toHaveBeenCalled();
    });

    it("releases connection even when rollback fails", async () => {
      const pool = createMockPool();
      const rollbackError = new Error("rollback failed");
      const mockClient = {
        query: vi.fn().mockImplementation((sql: string) => {
          if (sql === "ROLLBACK") {
            return Promise.reject(rollbackError);
          }
          return Promise.resolve({ rows: [{ transaction_isolation: "read committed" }] });
        }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = { workspaceId: "workspace-rollback-fail" };
      const userError = new Error("original error");
      const userFn = vi.fn().mockRejectedValue(userError);

      await expect(withTenantDbContext(pool, { tenantContext: context }, userFn)).rejects.toThrow(
        "original error",
      );

      expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
      expect(mockClient.release).toHaveBeenCalled();
    });

    it("releases connection on success", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [{ transaction_isolation: "read committed" }] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = { workspaceId: "workspace-release" };
      await withTenantDbContext(pool, { tenantContext: context }, async () => "result");

      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    it("releases connection on error", async () => {
      const pool = createMockPool();
      const mockClient = {
        query: vi.fn().mockResolvedValue({ rows: [{ transaction_isolation: "read committed" }] }),
        release: vi.fn(),
      };
      (pool.connect as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockClient as unknown as pg.PoolClient,
      );

      const context: TenantContext = { workspaceId: "workspace-release-error" };
      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          throw new Error("test error");
        }),
      ).rejects.toThrow("test error");

      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });
  });
});
