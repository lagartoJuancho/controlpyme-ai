/**
 * Identity resolution integration tests with real PostgreSQL 18.
 * Security review finding 1: External -> internal ID resolution.
 * Gated with CI_INTEGRATION_TESTS=true.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { membership, user, workspace } from "@controlpyme/persistence";
import { IdentityResolutionService, IdentityResolutionError } from "./identity-resolution.js";
import { resolveHarnessConnectionString } from "@controlpyme/persistence";

const TEST_DATABASE_URL = resolveHarnessConnectionString();

describe("IdentityResolutionService (integration)", () => {
  let db: NodePgDatabase<any>;
  let pool: pg.Pool;
  let service: IdentityResolutionService;

  beforeEach(async () => {
    pool = new pg.Pool({ connectionString: TEST_DATABASE_URL });
    db = drizzle(pool);
    service = new IdentityResolutionService(db);

    // Clean up
    await db.delete(membership);
    await db.delete(user);
    await db.delete(workspace);
  });

  afterEach(async () => {
    await pool.end();
  });

  it("resolves valid WorkOS IDs to internal identity", async () => {
    // Insert test workspace
    await db.insert(workspace).values({
      id: "11111111-1111-1111-1111-111111111111",
      name: "Test Workspace",
      workosOrganizationId: "workos_org_123",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Insert test user
    await db.insert(user).values({
      id: "22222222-2222-2222-2222-222222222222",
      workosUserId: "workos_user_456",
      email: "test@example.com",
      name: "Test User",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Insert membership
    await db.insert(membership).values({
      workspaceId: "11111111-1111-1111-1111-111111111111",
      userId: "22222222-2222-2222-2222-222222222222",
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.resolveIdentity("workos_user_456", "workos_org_123");

    expect(result).toEqual({
      userId: "22222222-2222-2222-2222-222222222222",
      workspaceId: "11111111-1111-1111-1111-111111111111",
      role: "ADMIN",
      membershipStatus: "ACTIVE",
      authorizationVersion: 3,
    });
  });

  it("fails closed when WorkOS user_id not found", async () => {
    await db.insert(workspace).values({
      id: "11111111-1111-1111-1111-111111111111",
      name: "Test Workspace",
      workosOrganizationId: "workos_org_123",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(service.resolveIdentity("unknown_user", "workos_org_123")).rejects.toThrow(
      IdentityResolutionError,
    );

    try {
      await service.resolveIdentity("unknown_user", "workos_org_123");
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityResolutionError);
      expect((error as IdentityResolutionError).reason).toBe("user_not_found");
    }
  });

  it("fails closed when WorkOS organization_id not found", async () => {
    await db.insert(user).values({
      id: "22222222-2222-2222-2222-222222222222",
      workosUserId: "workos_user_456",
      email: "test@example.com",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(service.resolveIdentity("workos_user_456", "unknown_org")).rejects.toThrow(
      IdentityResolutionError,
    );

    try {
      await service.resolveIdentity("workos_user_456", "unknown_org");
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityResolutionError);
      expect((error as IdentityResolutionError).reason).toBe("workspace_not_found");
    }
  });

  it("fails closed when membership not found", async () => {
    await db.insert(workspace).values({
      id: "11111111-1111-1111-1111-111111111111",
      name: "Test Workspace",
      workosOrganizationId: "workos_org_123",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await db.insert(user).values({
      id: "22222222-2222-2222-2222-222222222222",
      workosUserId: "workos_user_456",
      email: "test@example.com",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // No membership inserted

    await expect(service.resolveIdentity("workos_user_456", "workos_org_123")).rejects.toThrow(
      IdentityResolutionError,
    );

    try {
      await service.resolveIdentity("workos_user_456", "workos_org_123");
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityResolutionError);
      expect((error as IdentityResolutionError).reason).toBe("membership_not_found");
    }
  });

  it("snapshots actual authorization_version from Membership", async () => {
    await db.insert(workspace).values({
      id: "11111111-1111-1111-1111-111111111111",
      name: "Test Workspace",
      workosOrganizationId: "workos_org_123",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await db.insert(user).values({
      id: "22222222-2222-2222-2222-222222222222",
      workosUserId: "workos_user_456",
      email: "test@example.com",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await db.insert(membership).values({
      workspaceId: "11111111-1111-1111-1111-111111111111",
      userId: "22222222-2222-2222-2222-222222222222",
      role: "OPERATOR",
      status: "ACTIVE",
      authorizationVersion: 42,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.resolveIdentity("workos_user_456", "workos_org_123");

    expect(result.authorizationVersion).toBe(42);
  });

  it("respects membership status (INVITED)", async () => {
    await db.insert(workspace).values({
      id: "11111111-1111-1111-1111-111111111111",
      name: "Test Workspace",
      workosOrganizationId: "workos_org_123",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await db.insert(user).values({
      id: "22222222-2222-2222-2222-222222222222",
      workosUserId: "workos_user_456",
      email: "test@example.com",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await db.insert(membership).values({
      workspaceId: "11111111-1111-1111-1111-111111111111",
      userId: "22222222-2222-2222-2222-222222222222",
      role: "ADMIN",
      status: "INVITED",
      authorizationVersion: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.resolveIdentity("workos_user_456", "workos_org_123");

    expect(result.membershipStatus).toBe("INVITED");
  });
});
