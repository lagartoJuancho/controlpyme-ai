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
      ).rejects.toThrow(/workspace_id.*required.*non-empty/i);

      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("rejects whitespace-only workspace_id", async () => {
      const pool = createMockPool();
      const context: TenantContext = { workspaceId: "   " };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/workspace_id.*required.*non-empty/i);

      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("rejects tab-only workspace_id", async () => {
      const pool = createMockPool();
      const context: TenantContext = { workspaceId: "\t\t" };

      await expect(
        withTenantDbContext(pool, { tenantContext: context }, async () => {
          return "should not execute";
        }),
      ).rejects.toThrow(/workspace_id.*required.*non-empty/i);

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
      ).rejects.toThrow(/actor_id.*non-empty/i);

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
      ).rejects.toThrow(/actor_id.*non-empty/i);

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
      ).rejects.toThrow(/workspace_id/i);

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
      ).rejects.toThrow(/actor_id/i);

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
});
