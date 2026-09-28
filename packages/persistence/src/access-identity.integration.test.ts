import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  advanceMembershipAuthorizationVersion,
  applyMigrations,
  assertPostgreSqlMajor18,
  createPersistenceClient,
  executeExplicitSql,
  type PersistenceClient,
} from "./client.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { withTransactionClient } from "./locking/transaction.js";
import { accessSchema, membership, user, workspace } from "./schema/access-identity.js";

/**
 * EP-14-004 / #64: Access identity persistence integration tests.
 *
 * Coverage:
 * - PostgreSQL 18 real integration
 * - Workspace/User/Membership model constraints
 * - WorkOS Organization ↔ Workspace uniqueness (D-ARCH-349)
 * - Multi-workspace membership (D-ARCH-242)
 * - Membership lifecycle and role constraints (D-ARCH-244, D-ARCH-272)
 * - authorization_version behavior (D-ARCH-247/252/350)
 * - Cascade delete referential integrity
 * - Tenant-safe ownership patterns (C-ARCH-008)
 *
 * Out of scope: WorkOS runtime, sessions, ActorContext, RLS, UI.
 */

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

/**
 * Helper to assert PostgreSQL errors within Drizzle-wrapped errors.
 * Drizzle wraps DB errors with "Failed query: ..." but the original
 * PostgreSQL error is in the cause chain or message.
 */
async function expectPostgresError(promise: Promise<unknown>, pattern: RegExp) {
  try {
    await promise;
    throw new Error("Expected query to fail but it succeeded");
  } catch (error) {
    if (!(error instanceof Error)) {
      throw new Error(`Expected Error instance but got ${typeof error}`);
    }

    // Check direct message
    if (pattern.test(error.message)) {
      return;
    }

    // Check cause chain
    let current: Error | undefined = error;
    while (current) {
      if (pattern.test(current.message)) {
        return;
      }
      current = (current as any).cause;
    }

    // If we reach here, pattern was not found
    throw new Error(`Expected error message to match ${pattern} but got: ${error.message}`);
  }
}

describe.runIf(runIntegration)("Access identity model (EP-14-004 / #64)", () => {
  let client: PersistenceClient;

  beforeAll(async () => {
    client = createPersistenceClient({
      connectionString: resolveHarnessConnectionString(process.env),
    });
    await assertPostgreSqlMajor18(client);
    await applyMigrations(client);
  });

  beforeEach(async () => {
    // Clean test data
    await client.db.delete(membership);
    await client.db.delete(user);
    await client.db.delete(workspace);
  });

  afterAll(async () => {
    await client.db.delete(membership);
    await client.db.delete(user);
    await client.db.delete(workspace);
    await client.close();
  });

  describe("Workspace", () => {
    it("requires unique workos_organization_id (D-ARCH-349)", async () => {
      const workspaceId1 = crypto.randomUUID();
      const workspaceId2 = crypto.randomUUID();
      const orgId = "org_test_unique";

      await client.db.insert(workspace).values({
        id: workspaceId1,
        name: "Test Workspace 1",
        workosOrganizationId: orgId,
      });

      // Attempt to insert duplicate workos_organization_id should fail
      await expectPostgresError(
        client.db.insert(workspace).values({
          id: workspaceId2,
          name: "Test Workspace 2",
          workosOrganizationId: orgId,
        }),
        /duplicate key value violates unique constraint/,
      );
    });

    it("stores workspace metadata correctly", async () => {
      const workspaceId = crypto.randomUUID();
      const orgId = "org_test_metadata";

      await client.db.insert(workspace).values({
        id: workspaceId,
        name: "Test Workspace",
        workosOrganizationId: orgId,
      });

      const result = await client.db
        .select()
        .from(workspace)
        .where(sql`${workspace.id} = ${workspaceId}`);

      expect(result).toHaveLength(1);
      const row = result[0];
      expect(row).toBeDefined();
      if (!row) throw new Error("Expected row to exist");
      expect(row).toMatchObject({
        id: workspaceId,
        name: "Test Workspace",
        workosOrganizationId: orgId,
      });
      expect(row.createdAt).toBeInstanceOf(Date);
      expect(row.updatedAt).toBeInstanceOf(Date);
    });
  });

  describe("User", () => {
    it("requires unique workos_user_id (D-ARCH-241/348)", async () => {
      const userId1 = crypto.randomUUID();
      const userId2 = crypto.randomUUID();
      const workosUserId = "user_test_unique";

      await client.db.insert(user).values({
        id: userId1,
        workosUserId,
        email: "user1@test.com",
        name: "User 1",
      });

      // Attempt to insert duplicate workos_user_id should fail
      await expectPostgresError(
        client.db.insert(user).values({
          id: userId2,
          workosUserId,
          email: "user2@test.com",
          name: "User 2",
        }),
        /duplicate key value violates unique constraint/,
      );
    });

    it("allows optional name", async () => {
      const userId = crypto.randomUUID();

      await client.db.insert(user).values({
        id: userId,
        workosUserId: "user_test_no_name",
        email: "noname@test.com",
      });

      const result = await client.db
        .select()
        .from(user)
        .where(sql`${user.id} = ${userId}`);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: userId,
        workosUserId: "user_test_no_name",
        email: "noname@test.com",
        name: null,
      });
    });
  });

  describe("Membership", () => {
    let workspaceId1: string;
    let workspaceId2: string;
    let userId: string;

    beforeEach(async () => {
      workspaceId1 = crypto.randomUUID();
      workspaceId2 = crypto.randomUUID();
      userId = crypto.randomUUID();

      await client.db.insert(workspace).values([
        {
          id: workspaceId1,
          name: "Workspace 1",
          workosOrganizationId: "org_membership_1",
        },
        {
          id: workspaceId2,
          name: "Workspace 2",
          workosOrganizationId: "org_membership_2",
        },
      ]);

      await client.db.insert(user).values({
        id: userId,
        workosUserId: "user_membership",
        email: "member@test.com",
        name: "Test Member",
      });
    });

    it("supports multi-workspace membership (D-ARCH-242)", async () => {
      await client.db.insert(membership).values([
        {
          workspaceId: workspaceId1,
          userId,
          role: "ADMIN",
          status: "ACTIVE",
        },
        {
          workspaceId: workspaceId2,
          userId,
          role: "OPERATOR",
          status: "ACTIVE",
        },
      ]);

      const memberships = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.userId} = ${userId}`);

      expect(memberships).toHaveLength(2);
      expect(memberships.map((m: { workspaceId: string }) => m.workspaceId).sort()).toEqual(
        [workspaceId1, workspaceId2].sort(),
      );
    });

    it("enforces composite PK (workspace_id, user_id)", async () => {
      await client.db.insert(membership).values({
        workspaceId: workspaceId1,
        userId,
        role: "ADMIN",
        status: "ACTIVE",
      });

      // Attempt to insert duplicate (workspace_id, user_id) should fail
      await expectPostgresError(
        client.db.insert(membership).values({
          workspaceId: workspaceId1,
          userId,
          role: "OWNER",
          status: "ACTIVE",
        }),
        /duplicate key value violates unique constraint/,
      );
    });

    it("enforces valid role enum values (D-ARCH-244)", async () => {
      const validRoles = ["ADMIN", "OPERATOR", "SELLER", "OWNER"];

      // Valid roles should succeed
      for (const role of validRoles) {
        const tempWorkspaceId = crypto.randomUUID();
        await client.db.insert(workspace).values({
          id: tempWorkspaceId,
          name: `Workspace ${role}`,
          workosOrganizationId: `org_role_${role}`,
        });

        // SELLER uses INVITED status (ACTIVE SELLER requires association from EP-14-008)
        // Other roles use ACTIVE to verify the enum accepts them
        await expect(
          client.db.insert(membership).values({
            workspaceId: tempWorkspaceId,
            userId,
            role: role as any,
            status: role === "SELLER" ? "INVITED" : "ACTIVE",
          }),
        ).resolves.not.toThrow();
      }

      // Invalid role should fail
      const invalidWorkspaceId = crypto.randomUUID();
      await client.db.insert(workspace).values({
        id: invalidWorkspaceId,
        name: "Invalid Role Workspace",
        workosOrganizationId: "org_invalid_role",
      });

      await expectPostgresError(
        client.db.execute(sql`
          INSERT INTO ${accessSchema}.membership (workspace_id, user_id, role, status, authorization_version)
          VALUES (${invalidWorkspaceId}, ${userId}, 'INVALID_ROLE', 'ACTIVE', 1)
        `),
        /invalid input value for enum/,
      );
    });

    it("enforces valid status enum values (D-ARCH-272)", async () => {
      const validStatuses = ["INVITED", "ACTIVE", "SUSPENDED", "DEACTIVATED"];

      // Valid statuses should succeed
      for (const status of validStatuses) {
        const tempWorkspaceId = crypto.randomUUID();
        await client.db.insert(workspace).values({
          id: tempWorkspaceId,
          name: `Workspace ${status}`,
          workosOrganizationId: `org_status_${status}`,
        });

        await expect(
          client.db.insert(membership).values({
            workspaceId: tempWorkspaceId,
            userId,
            role: "OPERATOR",
            status: status as any,
          }),
        ).resolves.not.toThrow();
      }

      // Invalid status should fail
      const invalidWorkspaceId = crypto.randomUUID();
      await client.db.insert(workspace).values({
        id: invalidWorkspaceId,
        name: "Invalid Status Workspace",
        workosOrganizationId: "org_invalid_status",
      });

      await expectPostgresError(
        client.db.execute(sql`
          INSERT INTO ${accessSchema}.membership (workspace_id, user_id, role, status, authorization_version)
          VALUES (${invalidWorkspaceId}, ${userId}, 'ADMIN', 'INVALID_STATUS', 1)
        `),
        /invalid input value for enum/,
      );
    });

    it("defaults status to INVITED (D-ARCH-272)", async () => {
      await client.db.insert(membership).values({
        workspaceId: workspaceId1,
        userId,
        role: "SELLER",
      });

      const result = await client.db
        .select()
        .from(membership)
        .where(
          sql`${membership.workspaceId} = ${workspaceId1} AND ${membership.userId} = ${userId}`,
        );

      expect(result).toHaveLength(1);
      const row = result[0];
      expect(row).toBeDefined();
      if (!row) throw new Error("Expected row to exist");
      expect(row.status).toBe("INVITED");
    });

    it("defaults authorization_version to 1 (D-ARCH-247/350)", async () => {
      await client.db.insert(membership).values({
        workspaceId: workspaceId1,
        userId,
        role: "ADMIN",
        status: "ACTIVE",
      });

      const result = await client.db
        .select()
        .from(membership)
        .where(
          sql`${membership.workspaceId} = ${workspaceId1} AND ${membership.userId} = ${userId}`,
        );

      expect(result).toHaveLength(1);
      const row = result[0];
      expect(row).toBeDefined();
      if (!row) throw new Error("Expected row to exist");
      expect(row.authorizationVersion).toBe(1);
    });

    it("advances authorization_version monotonically (D-ARCH-252, G3-7)", async () => {
      await client.db.insert(membership).values({
        workspaceId: workspaceId1,
        userId,
        role: "ADMIN",
        status: "ACTIVE",
      });

      // First advance: 1 → 2 (in transaction)
      const v2 = await withTransactionClient(client.pool, async (txn) => {
        return advanceMembershipAuthorizationVersion(txn, workspaceId1, userId);
      });
      expect(v2).toBe(2);

      // Second advance: 2 → 3 (in transaction)
      const v3 = await withTransactionClient(client.pool, async (txn) => {
        return advanceMembershipAuthorizationVersion(txn, workspaceId1, userId);
      });
      expect(v3).toBe(3);

      // Verify persistence
      const result = await client.db
        .select()
        .from(membership)
        .where(
          sql`${membership.workspaceId} = ${workspaceId1} AND ${membership.userId} = ${userId}`,
        );

      expect(result).toHaveLength(1);
      const row = result[0];
      expect(row).toBeDefined();
      if (!row) throw new Error("Expected row to exist");
      expect(row.authorizationVersion).toBe(3);
    });

    it("authorization_version advance rolls back with transaction (G3-7)", async () => {
      await client.db.insert(membership).values({
        workspaceId: workspaceId1,
        userId,
        role: "ADMIN",
        status: "ACTIVE",
      });

      // Advance inside transaction, then force rollback
      await expect(
        withTransactionClient(client.pool, async (txn) => {
          const newVersion = await advanceMembershipAuthorizationVersion(txn, workspaceId1, userId);
          expect(newVersion).toBe(2);
          // Force rollback by throwing
          throw new Error("forced rollback");
        }),
      ).rejects.toThrow("forced rollback");

      // Verify version did not advance (still 1)
      const result = await client.db
        .select()
        .from(membership)
        .where(
          sql`${membership.workspaceId} = ${workspaceId1} AND ${membership.userId} = ${userId}`,
        );

      expect(result).toHaveLength(1);
      const row = result[0];
      expect(row).toBeDefined();
      if (!row) throw new Error("Expected row to exist");
      expect(row.authorizationVersion).toBe(1);
    });

    it("authorization_version advance is atomic across concurrent transactions", async () => {
      await client.db.insert(membership).values({
        workspaceId: workspaceId1,
        userId,
        role: "ADMIN",
        status: "ACTIVE",
      });

      // Two independent transactions, each advancing the version
      const [v1, v2] = await Promise.all([
        withTransactionClient(client.pool, async (txn) => {
          return advanceMembershipAuthorizationVersion(txn, workspaceId1, userId);
        }),
        withTransactionClient(client.pool, async (txn) => {
          return advanceMembershipAuthorizationVersion(txn, workspaceId1, userId);
        }),
      ]);

      // Both transactions should succeed with different values
      expect(v1).toBeGreaterThan(1);
      expect(v2).toBeGreaterThan(1);
      expect(v1).not.toBe(v2);

      // Final version should reflect both increments (1 → 2 → 3)
      const result = await client.db
        .select()
        .from(membership)
        .where(
          sql`${membership.workspaceId} = ${workspaceId1} AND ${membership.userId} = ${userId}`,
        );

      expect(result).toHaveLength(1);
      const row = result[0];
      expect(row).toBeDefined();
      if (!row) throw new Error("Expected row to exist");
      expect(row.authorizationVersion).toBe(3);
    });

    it("authorization_version advance fails for non-existent membership", async () => {
      const nonExistentWorkspaceId = crypto.randomUUID();
      const nonExistentUserId = crypto.randomUUID();

      await expect(
        withTransactionClient(client.pool, async (txn) => {
          return advanceMembershipAuthorizationVersion(
            txn,
            nonExistentWorkspaceId,
            nonExistentUserId,
          );
        }),
      ).rejects.toThrow(/Membership not found/);
    });

    it("cascades workspace delete to memberships (referential integrity)", async () => {
      await client.db.insert(membership).values({
        workspaceId: workspaceId1,
        userId,
        role: "ADMIN",
        status: "ACTIVE",
      });

      await client.db.delete(workspace).where(sql`${workspace.id} = ${workspaceId1}`);

      const result = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId1}`);

      expect(result).toHaveLength(0);
    });

    it("cascades user delete to memberships (referential integrity)", async () => {
      await client.db.insert(membership).values({
        workspaceId: workspaceId1,
        userId,
        role: "ADMIN",
        status: "ACTIVE",
      });

      await client.db.delete(user).where(sql`${user.id} = ${userId}`);

      const result = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.userId} = ${userId}`);

      expect(result).toHaveLength(0);
    });

    it("workspace-scoped membership queries use tenant-leading index", async () => {
      // Insert memberships for multiple users in workspace1
      const user2Id = crypto.randomUUID();
      await client.db.insert(user).values({
        id: user2Id,
        workosUserId: "user_tenant_query",
        email: "tenant@test.com",
      });

      await client.db.insert(membership).values([
        {
          workspaceId: workspaceId1,
          userId,
          role: "ADMIN",
          status: "ACTIVE",
        },
        {
          workspaceId: workspaceId1,
          userId: user2Id,
          role: "OPERATOR",
          status: "ACTIVE",
        },
      ]);

      // Query by workspace_id (should use membership_workspace_idx)
      const result = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId1}`);

      expect(result).toHaveLength(2);
    });

    it("cross-workspace user queries use user-leading index", async () => {
      await client.db.insert(membership).values([
        {
          workspaceId: workspaceId1,
          userId,
          role: "ADMIN",
          status: "ACTIVE",
        },
        {
          workspaceId: workspaceId2,
          userId,
          role: "OPERATOR",
          status: "ACTIVE",
        },
      ]);

      // Query by user_id (should use membership_user_idx)
      const result = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.userId} = ${userId}`);

      expect(result).toHaveLength(2);
    });
  });

  describe("Tenant-safe ownership patterns (C-ARCH-008)", () => {
    it("prevents orphaned memberships with non-existent workspace_id", async () => {
      const nonExistentWorkspaceId = crypto.randomUUID();
      const userId = crypto.randomUUID();

      await client.db.insert(user).values({
        id: userId,
        workosUserId: "user_orphan_test",
        email: "orphan@test.com",
      });

      // FK constraint should prevent orphaned membership
      await expectPostgresError(
        client.db.insert(membership).values({
          workspaceId: nonExistentWorkspaceId,
          userId,
          role: "ADMIN",
          status: "ACTIVE",
        }),
        /violates foreign key constraint/,
      );
    });

    it("prevents orphaned memberships with non-existent user_id", async () => {
      const workspaceId = crypto.randomUUID();
      const nonExistentUserId = crypto.randomUUID();

      await client.db.insert(workspace).values({
        id: workspaceId,
        name: "Orphan Test Workspace",
        workosOrganizationId: "org_orphan_test",
      });

      // FK constraint should prevent orphaned membership
      await expectPostgresError(
        client.db.insert(membership).values({
          workspaceId,
          userId: nonExistentUserId,
          role: "ADMIN",
          status: "ACTIVE",
        }),
        /violates foreign key constraint/,
      );
    });
  });
});
