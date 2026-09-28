/**
 * Membership lifecycle mutations integration tests (EP-14-004 / #86).
 *
 * Coverage:
 * - PostgreSQL 18 real integration
 * - State transition matrix (INVITED/ACTIVE/SUSPENDED/DEACTIVATED)
 * - SUSPENDED → ACTIVE reactivation
 * - DEACTIVATED → INVITED controlled return path
 * - Last ACTIVE ADMIN invariant (concurrent-safe)
 * - authorization_version increment in same transaction
 * - No-op does not increment version
 * - INVITED SELLER allowed
 * - ACTIVE SELLER without association fails closed
 * - Rollback behavior
 * - Concurrency under last ADMIN constraint
 */

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  applyMigrations,
  assertPostgreSqlMajor18,
  createPersistenceClient,
  type PersistenceClient,
} from "./client.js";
import { resolveHarnessConnectionString } from "./connection.js";
import { withTransactionClient } from "./locking/transaction.js";
import { membership, user, workspace } from "./schema/access-identity.js";
import {
  createStubSellerValidator,
  reactivateMembership,
  reinviteMembership,
  updateMembershipRole,
  updateMembershipRoleAndStatus,
  updateMembershipStatus,
  type MembershipRole,
  type MembershipStatus,
  type SellerAssociationValidator,
} from "./membership-mutations.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("Membership mutations (EP-14-004 / #86)", () => {
  let client: PersistenceClient;
  let stubValidator: SellerAssociationValidator;

  beforeAll(async () => {
    client = createPersistenceClient({
      connectionString: resolveHarnessConnectionString(process.env),
    });
    await assertPostgreSqlMajor18(client);
    await applyMigrations(client);
    stubValidator = createStubSellerValidator();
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

  async function setupTestMembership(
    role: MembershipRole = "OPERATOR",
    status: MembershipStatus = "ACTIVE",
  ): Promise<{ workspaceId: string; userId: string }> {
    const workspaceId = crypto.randomUUID();
    const userId = crypto.randomUUID();

    await client.db.insert(workspace).values({
      id: workspaceId,
      name: "Test Workspace",
      workosOrganizationId: `org_${crypto.randomUUID()}`,
    });

    await client.db.insert(user).values({
      id: userId,
      workosUserId: `user_${crypto.randomUUID()}`,
      email: "test@example.com",
      name: "Test User",
    });

    await client.db.insert(membership).values({
      workspaceId,
      userId,
      role,
      status,
    });

    return { workspaceId, userId };
  }

  describe("updateMembershipRole", () => {
    it("no-op when role unchanged does not increment authorization_version", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRole(txn, stubValidator, workspaceId, userId, "OPERATOR");
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(1);
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.authorizationVersion).toBe(1);
    });

    it("material role change increments authorization_version", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRole(txn, stubValidator, workspaceId, userId, "ADMIN");
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(2);
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("ADMIN");
      expect(row[0]?.authorizationVersion).toBe(2);
    });

    it("rejects demotion of last ACTIVE ADMIN (G3-4)", async () => {
      const { workspaceId, userId } = await setupTestMembership("ADMIN", "ACTIVE");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRole(txn, stubValidator, workspaceId, userId, "OPERATOR");
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("LAST_ACTIVE_ADMIN");
      }

      // Version not incremented on rejection
      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("ADMIN");
      expect(row[0]?.authorizationVersion).toBe(1);
    });

    it("allows demotion of ADMIN when another ACTIVE ADMIN exists", async () => {
      const workspaceId = crypto.randomUUID();
      const userId1 = crypto.randomUUID();
      const userId2 = crypto.randomUUID();

      await client.db.insert(workspace).values({
        id: workspaceId,
        name: "Test Workspace",
        workosOrganizationId: `org_${crypto.randomUUID()}`,
      });

      await client.db.insert(user).values([
        {
          id: userId1,
          workosUserId: `user_${crypto.randomUUID()}`,
          email: "admin1@example.com",
          name: "Admin 1",
        },
        {
          id: userId2,
          workosUserId: `user_${crypto.randomUUID()}`,
          email: "admin2@example.com",
          name: "Admin 2",
        },
      ]);

      await client.db.insert(membership).values([
        { workspaceId, userId: userId1, role: "ADMIN", status: "ACTIVE" },
        { workspaceId, userId: userId2, role: "ADMIN", status: "ACTIVE" },
      ]);

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRole(txn, stubValidator, workspaceId, userId1, "OPERATOR");
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(2);
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.userId} = ${userId1}`);
      expect(row[0]?.role).toBe("OPERATOR");
    });

    it("rejects ACTIVE SELLER without association (G3-3)", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

      // Stub validator always returns false (Seller table doesn't exist yet)
      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRole(txn, stubValidator, workspaceId, userId, "SELLER");
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("ACTIVE_SELLER_WITHOUT_ASSOCIATION");
      }

      // Version not incremented on rejection
      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("OPERATOR");
      expect(row[0]?.authorizationVersion).toBe(1);
    });

    it("allows role change to SELLER when status is not ACTIVE", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "INVITED");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRole(txn, stubValidator, workspaceId, userId, "SELLER");
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(2);
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("SELLER");
      expect(row[0]?.status).toBe("INVITED");
    });

    it("rolls back role change on transaction failure", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

      await expect(
        withTransactionClient(client.pool, async (txn) => {
          await updateMembershipRole(txn, stubValidator, workspaceId, userId, "ADMIN");
          throw new Error("forced rollback");
        }),
      ).rejects.toThrow("forced rollback");

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("OPERATOR");
      expect(row[0]?.authorizationVersion).toBe(1);
    });
  });

  describe("updateMembershipStatus", () => {
    it("no-op when status unchanged does not increment authorization_version", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "ACTIVE");
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(1);
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.authorizationVersion).toBe(1);
    });

    it("material status change increments authorization_version", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "SUSPENDED");
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(2);
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.status).toBe("SUSPENDED");
      expect(row[0]?.authorizationVersion).toBe(2);
    });

    describe("Transition matrix", () => {
      it("INVITED → ACTIVE allowed", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "INVITED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "ACTIVE");
        });

        expect(result.success).toBe(true);
        const row = await client.db
          .select()
          .from(membership)
          .where(sql`${membership.workspaceId} = ${workspaceId}`);
        expect(row[0]?.status).toBe("ACTIVE");
      });

      it("INVITED → SUSPENDED rejected", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "INVITED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "SUSPENDED");
        });

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.conflict).toBe("INVALID_TRANSITION");
        }
      });

      it("ACTIVE → SUSPENDED allowed (G3-6)", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "SUSPENDED");
        });

        expect(result.success).toBe(true);
        const row = await client.db
          .select()
          .from(membership)
          .where(sql`${membership.workspaceId} = ${workspaceId}`);
        expect(row[0]?.status).toBe("SUSPENDED");
      });

      it("ACTIVE → DEACTIVATED allowed", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "DEACTIVATED");
        });

        expect(result.success).toBe(true);
        const row = await client.db
          .select()
          .from(membership)
          .where(sql`${membership.workspaceId} = ${workspaceId}`);
        expect(row[0]?.status).toBe("DEACTIVATED");
      });

      it("SUSPENDED → ACTIVE via explicit reactivateMembership", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "SUSPENDED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return reactivateMembership(txn, stubValidator, workspaceId, userId);
        });

        expect(result.success).toBe(true);
        const row = await client.db
          .select()
          .from(membership)
          .where(sql`${membership.workspaceId} = ${workspaceId}`);
        expect(row[0]?.status).toBe("ACTIVE");
      });

      it("SUSPENDED → ACTIVE rejected by generic updateMembershipStatus", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "SUSPENDED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "ACTIVE");
        });

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.conflict).toBe("INVALID_TRANSITION");
        }
      });

      it("SUSPENDED → DEACTIVATED allowed", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "SUSPENDED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "DEACTIVATED");
        });

        expect(result.success).toBe(true);
        const row = await client.db
          .select()
          .from(membership)
          .where(sql`${membership.workspaceId} = ${workspaceId}`);
        expect(row[0]?.status).toBe("DEACTIVATED");
      });

      it("DEACTIVATED → ACTIVE rejected (must go through INVITED)", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "DEACTIVATED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "ACTIVE");
        });

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.conflict).toBe("INVALID_TRANSITION");
        }
      });

      it("DEACTIVATED → SUSPENDED rejected", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "DEACTIVATED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "SUSPENDED");
        });

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.conflict).toBe("INVALID_TRANSITION");
        }
      });

      it("DEACTIVATED → INVITED via explicit reinviteMembership", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "DEACTIVATED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return reinviteMembership(txn, workspaceId, userId);
        });

        expect(result.success).toBe(true);
        const row = await client.db
          .select()
          .from(membership)
          .where(sql`${membership.workspaceId} = ${workspaceId}`);
        expect(row[0]?.status).toBe("INVITED");
      });

      it("DEACTIVATED → INVITED rejected by generic updateMembershipStatus", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "DEACTIVATED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "INVITED");
        });

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.conflict).toBe("INVALID_TRANSITION");
        }
      });

      it("ACTIVE/SUSPENDED → INVITED allowed via generic update", async () => {
        for (const fromStatus of ["ACTIVE", "SUSPENDED"] as MembershipStatus[]) {
          const { workspaceId, userId } = await setupTestMembership("OPERATOR", fromStatus);

          const result = await withTransactionClient(client.pool, async (txn) => {
            return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "INVITED");
          });

          expect(result.success).toBe(true);
          const row = await client.db
            .select()
            .from(membership)
            .where(sql`${membership.workspaceId} = ${workspaceId}`);
          expect(row[0]?.status).toBe("INVITED");

          // Clean up for next iteration
          await client.db.delete(membership).where(sql`${membership.workspaceId} = ${workspaceId}`);
          await client.db.delete(workspace).where(sql`${workspace.id} = ${workspaceId}`);
        }
      });
    });

    it("rejects suspension/deactivation of last ACTIVE ADMIN (G3-4)", async () => {
      const { workspaceId, userId } = await setupTestMembership("ADMIN", "ACTIVE");

      const suspendResult = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "SUSPENDED");
      });

      expect(suspendResult.success).toBe(false);
      if (!suspendResult.success) {
        expect(suspendResult.conflict).toBe("LAST_ACTIVE_ADMIN");
      }

      const deactivateResult = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "DEACTIVATED");
      });

      expect(deactivateResult.success).toBe(false);
      if (!deactivateResult.success) {
        expect(deactivateResult.conflict).toBe("LAST_ACTIVE_ADMIN");
      }

      // Version not incremented on rejection
      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.status).toBe("ACTIVE");
      expect(row[0]?.authorizationVersion).toBe(1);
    });

    it("rejects activating SELLER without association (G3-3)", async () => {
      const { workspaceId, userId } = await setupTestMembership("SELLER", "INVITED");

      // Stub validator always returns false (Seller table doesn't exist yet)
      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "ACTIVE");
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("ACTIVE_SELLER_WITHOUT_ASSOCIATION");
      }

      // Version not incremented on rejection
      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.status).toBe("INVITED");
      expect(row[0]?.authorizationVersion).toBe(1);
    });

    it("rolls back status change on transaction failure", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

      await expect(
        withTransactionClient(client.pool, async (txn) => {
          await updateMembershipStatus(txn, stubValidator, workspaceId, userId, "SUSPENDED");
          throw new Error("forced rollback");
        }),
      ).rejects.toThrow("forced rollback");

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.status).toBe("ACTIVE");
      expect(row[0]?.authorizationVersion).toBe(1);
    });
  });

  describe("updateMembershipRoleAndStatus", () => {
    it("no-op when both unchanged does not increment authorization_version", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRoleAndStatus(
          txn,
          stubValidator,
          workspaceId,
          userId,
          "OPERATOR",
          "ACTIVE",
        );
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(1);
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.authorizationVersion).toBe(1);
    });

    it("increments authorization_version exactly once for combined change", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "INVITED");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRoleAndStatus(
          txn,
          stubValidator,
          workspaceId,
          userId,
          "ADMIN",
          "ACTIVE",
        );
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(2);
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("ADMIN");
      expect(row[0]?.status).toBe("ACTIVE");
      expect(row[0]?.authorizationVersion).toBe(2);
    });

    it("rejects combined change that violates last ACTIVE ADMIN", async () => {
      const { workspaceId, userId } = await setupTestMembership("ADMIN", "ACTIVE");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRoleAndStatus(
          txn,
          stubValidator,
          workspaceId,
          userId,
          "OPERATOR",
          "SUSPENDED",
        );
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("LAST_ACTIVE_ADMIN");
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("ADMIN");
      expect(row[0]?.status).toBe("ACTIVE");
      expect(row[0]?.authorizationVersion).toBe(1);
    });

    it("rejects combined change to ACTIVE SELLER without association", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "INVITED");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRoleAndStatus(
          txn,
          stubValidator,
          workspaceId,
          userId,
          "SELLER",
          "ACTIVE",
        );
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("ACTIVE_SELLER_WITHOUT_ASSOCIATION");
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("OPERATOR");
      expect(row[0]?.status).toBe("INVITED");
      expect(row[0]?.authorizationVersion).toBe(1);
    });

    it("allows INVITED SELLER (G3-3)", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRoleAndStatus(
          txn,
          stubValidator,
          workspaceId,
          userId,
          "SELLER",
          "INVITED",
        );
      });

      expect(result.success).toBe(true);
      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("SELLER");
      expect(row[0]?.status).toBe("INVITED");
    });

    it("rejects invalid transition in combined update", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "DEACTIVATED");

      const result = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRoleAndStatus(
          txn,
          stubValidator,
          workspaceId,
          userId,
          "ADMIN",
          "ACTIVE",
        );
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.role).toBe("OPERATOR");
      expect(row[0]?.status).toBe("DEACTIVATED");
    });
  });

  describe("Explicit lifecycle Commands", () => {
    describe("reactivateMembership", () => {
      it("reactivates SUSPENDED membership", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "SUSPENDED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return reactivateMembership(txn, stubValidator, workspaceId, userId);
        });

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.newAuthorizationVersion).toBe(2);
        }

        const row = await client.db
          .select()
          .from(membership)
          .where(sql`${membership.workspaceId} = ${workspaceId}`);
        expect(row[0]?.status).toBe("ACTIVE");
        expect(row[0]?.authorizationVersion).toBe(2);
      });

      it("rejects reactivation from non-SUSPENDED status", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return reactivateMembership(txn, stubValidator, workspaceId, userId);
        });

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.conflict).toBe("INVALID_TRANSITION");
        }
      });

      it("rejects reactivation of SUSPENDED SELLER without association", async () => {
        const { workspaceId, userId } = await setupTestMembership("SELLER", "SUSPENDED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return reactivateMembership(txn, stubValidator, workspaceId, userId);
        });

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.conflict).toBe("ACTIVE_SELLER_WITHOUT_ASSOCIATION");
        }
      });
    });

    describe("reinviteMembership", () => {
      it("reinvites DEACTIVATED membership", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "DEACTIVATED");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return reinviteMembership(txn, workspaceId, userId);
        });

        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.newAuthorizationVersion).toBe(2);
        }

        const row = await client.db
          .select()
          .from(membership)
          .where(sql`${membership.workspaceId} = ${workspaceId}`);
        expect(row[0]?.status).toBe("INVITED");
        expect(row[0]?.authorizationVersion).toBe(2);
      });

      it("rejects reinvitation from non-DEACTIVATED status", async () => {
        const { workspaceId, userId } = await setupTestMembership("OPERATOR", "ACTIVE");

        const result = await withTransactionClient(client.pool, async (txn) => {
          return reinviteMembership(txn, workspaceId, userId);
        });

        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.conflict).toBe("INVALID_TRANSITION");
        }
      });
    });
  });

  describe("Concurrency and last ACTIVE ADMIN invariant", () => {
    it("prevents concurrent demotion/suspension of last two ACTIVE ADMINs", async () => {
      const workspaceId = crypto.randomUUID();
      const userId1 = crypto.randomUUID();
      const userId2 = crypto.randomUUID();

      await client.db.insert(workspace).values({
        id: workspaceId,
        name: "Concurrency Test",
        workosOrganizationId: `org_${crypto.randomUUID()}`,
      });

      await client.db.insert(user).values([
        {
          id: userId1,
          workosUserId: `user_${crypto.randomUUID()}`,
          email: "admin1@example.com",
          name: "Admin 1",
        },
        {
          id: userId2,
          workosUserId: `user_${crypto.randomUUID()}`,
          email: "admin2@example.com",
          name: "Admin 2",
        },
      ]);

      await client.db.insert(membership).values([
        { workspaceId, userId: userId1, role: "ADMIN", status: "ACTIVE" },
        { workspaceId, userId: userId2, role: "ADMIN", status: "ACTIVE" },
      ]);

      // Attempt concurrent demotion of both admins
      const [result1, result2] = await Promise.all([
        withTransactionClient(client.pool, async (txn) => {
          return updateMembershipRole(txn, stubValidator, workspaceId, userId1, "OPERATOR");
        }),
        withTransactionClient(client.pool, async (txn) => {
          return updateMembershipRole(txn, stubValidator, workspaceId, userId2, "OPERATOR");
        }),
      ]);

      // Exactly one should succeed, one should fail
      const successes = [result1.success, result2.success].filter(Boolean).length;
      expect(successes).toBe(1);

      const failures = [result1, result2].filter((r) => !r.success);
      expect(failures).toHaveLength(1);
      const failure = failures[0];
      expect(failure).toBeDefined();
      expect(failure?.success).toBe(false);
      if (failure && !failure.success) {
        expect(failure.conflict).toBe("LAST_ACTIVE_ADMIN");
      }

      // Verify at least one ACTIVE ADMIN remains
      const admins = await client.db
        .select()
        .from(membership)
        .where(
          sql`${membership.workspaceId} = ${workspaceId} AND ${membership.role} = 'ADMIN' AND ${membership.status} = 'ACTIVE'`,
        );
      expect(admins).toHaveLength(1);
    });
  });

  describe("authorization_version increment behavior", () => {
    it("successive mutations increment version monotonically", async () => {
      const { workspaceId, userId } = await setupTestMembership("OPERATOR", "INVITED");

      // First mutation: INVITED → ACTIVE
      const r1 = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "ACTIVE");
      });
      expect(r1.success).toBe(true);
      if (r1.success) {
        expect(r1.newAuthorizationVersion).toBe(2);
      }

      // Second mutation: OPERATOR → OWNER
      const r2 = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipRole(txn, stubValidator, workspaceId, userId, "OWNER");
      });
      expect(r2.success).toBe(true);
      if (r2.success) {
        expect(r2.newAuthorizationVersion).toBe(3);
      }

      // Third mutation: ACTIVE → SUSPENDED (OWNER can be suspended without last-ADMIN check)
      const r3 = await withTransactionClient(client.pool, async (txn) => {
        return updateMembershipStatus(txn, stubValidator, workspaceId, userId, "SUSPENDED");
      });
      expect(r3.success).toBe(true);
      if (r3.success) {
        expect(r3.newAuthorizationVersion).toBe(4);
      }

      const row = await client.db
        .select()
        .from(membership)
        .where(sql`${membership.workspaceId} = ${workspaceId}`);
      expect(row[0]?.authorizationVersion).toBe(4);
    });
  });
});
