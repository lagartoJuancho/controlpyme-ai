/**
 * Membership lifecycle mutations unit tests (EP-14-004 / #86).
 *
 * Coverage:
 * - Deterministic lifecycle/decision branches with mocked dependencies
 * - Transition validation logic
 * - No-op detection
 * - Conflict detection (pre-DB validation)
 *
 * Concurrency/locking semantics tested in integration suite.
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Queryable } from "./locking/transaction.js";
import {
  createStubSellerValidator,
  updateMembershipRole,
  updateMembershipStatus,
  updateMembershipRoleAndStatus,
  reactivateMembership,
  reinviteMembership,
  type SellerAssociationValidator,
  type MembershipRole,
  type MembershipStatus,
} from "./membership-mutations.js";

type MockQueryResult = {
  rows: Array<{
    role: MembershipRole;
    status: MembershipStatus;
    authorization_version: number;
  }>;
};

describe("Membership mutations (unit)", () => {
  let mockTxn: Queryable;
  let mockValidator: SellerAssociationValidator;
  const workspaceId = "workspace-123";
  const userId = "user-456";

  beforeEach(() => {
    mockTxn = {
      query: vi.fn(),
    } as unknown as Queryable;

    mockValidator = {
      hasExactlyOneActiveSellerAssociation: vi.fn().mockResolvedValue(true),
    };
  });

  describe("updateMembershipRole", () => {
    it("throws when membership not found", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

      await expect(
        updateMembershipRole(mockTxn, mockValidator, workspaceId, userId, "ADMIN"),
      ).rejects.toThrow(/Membership not found/);
    });

    it("returns no-op when role unchanged", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "ADMIN", status: "ACTIVE", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipRole(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ADMIN",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(5);
      }
      // Should not call update query
      expect(mockTxn.query).toHaveBeenCalledTimes(1);
    });

    it("succeeds for valid role change", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "ACTIVE", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await updateMembershipRole(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "OWNER",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
    });

    it("rejects ACTIVE SELLER without association", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "ACTIVE", authorization_version: 5 }],
        rowCount: 1,
      } as any);
      vi.mocked(mockValidator.hasExactlyOneActiveSellerAssociation).mockResolvedValue(false);

      const result = await updateMembershipRole(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "SELLER",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("ACTIVE_SELLER_WITHOUT_ASSOCIATION");
      }
    });

    it("allows INVITED SELLER without association", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "INVITED", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);
      vi.mocked(mockValidator.hasExactlyOneActiveSellerAssociation).mockResolvedValue(false);

      const result = await updateMembershipRole(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "SELLER",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
    });

    it("prevents demoting last ACTIVE ADMIN", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "ADMIN", status: "ACTIVE", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({} as any)
        .mockResolvedValueOnce({ rows: [{ count: "1" }] } as any);

      const result = await updateMembershipRole(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "OPERATOR",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("LAST_ACTIVE_ADMIN");
      }
    });

    it("allows demoting ADMIN when others exist", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "ADMIN", status: "ACTIVE", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({} as any)
        .mockResolvedValueOnce({ rows: [{ count: "2" }] } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await updateMembershipRole(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "OPERATOR",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
    });

    it("does not check last ADMIN when promoting to ADMIN", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "ACTIVE", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await updateMembershipRole(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ADMIN",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
      // Should not query for admin count
      expect(mockTxn.query).toHaveBeenCalledTimes(3);
    });
  });

  describe("updateMembershipStatus", () => {
    it("throws when membership not found", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

      await expect(
        updateMembershipStatus(mockTxn, mockValidator, workspaceId, userId, "ACTIVE"),
      ).rejects.toThrow(/Membership not found/);
    });

    it("returns no-op when status unchanged", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "ACTIVE", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ACTIVE",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(5);
      }
    });

    it("allows INVITED → ACTIVE", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "INVITED", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ACTIVE",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
    });

    it("allows ACTIVE → SUSPENDED", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "ACTIVE", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "SUSPENDED",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
    });

    it("allows ACTIVE → DEACTIVATED", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "ACTIVE", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "DEACTIVATED",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
    });

    it("allows SUSPENDED → DEACTIVATED", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "SUSPENDED", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "DEACTIVATED",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
    });

    it("rejects SUSPENDED → ACTIVE (requires explicit reactivation)", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "SUSPENDED", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ACTIVE",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }
    });

    it("rejects DEACTIVATED → INVITED (requires explicit reinvitation)", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "DEACTIVATED", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "INVITED",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }
    });

    it("rejects DEACTIVATED → ACTIVE", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "DEACTIVATED", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ACTIVE",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }
    });

    it("rejects DEACTIVATED → SUSPENDED", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "DEACTIVATED", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "SUSPENDED",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }
    });

    it("rejects INVITED → SUSPENDED", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "INVITED", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "SUSPENDED",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }
    });

    it("rejects INVITED → DEACTIVATED", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "INVITED", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "DEACTIVATED",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }
    });

    it("rejects ACTIVE SELLER without association when transitioning to ACTIVE", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "SELLER", status: "INVITED", authorization_version: 5 }],
        rowCount: 1,
      } as any);
      vi.mocked(mockValidator.hasExactlyOneActiveSellerAssociation).mockResolvedValue(false);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ACTIVE",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("ACTIVE_SELLER_WITHOUT_ASSOCIATION");
      }
    });

    it("prevents suspending last ACTIVE ADMIN", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "ADMIN", status: "ACTIVE", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({} as any)
        .mockResolvedValueOnce({ rows: [{ count: "1" }] } as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "SUSPENDED",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("LAST_ACTIVE_ADMIN");
      }
    });

    it("prevents deactivating last ACTIVE ADMIN", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "ADMIN", status: "ACTIVE", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({} as any)
        .mockResolvedValueOnce({ rows: [{ count: "1" }] } as any);

      const result = await updateMembershipStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "DEACTIVATED",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("LAST_ACTIVE_ADMIN");
      }
    });
  });

  describe("updateMembershipRoleAndStatus", () => {
    it("throws when membership not found", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

      await expect(
        updateMembershipRoleAndStatus(
          mockTxn,
          mockValidator,
          workspaceId,
          userId,
          "ADMIN",
          "ACTIVE",
        ),
      ).rejects.toThrow(/Membership not found/);
    });

    it("returns no-op when both role and status unchanged", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "ADMIN", status: "ACTIVE", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipRoleAndStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ADMIN",
        "ACTIVE",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(5);
      }
    });

    it("succeeds for combined role and status change with single version increment", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "INVITED", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await updateMembershipRoleAndStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ADMIN",
        "ACTIVE",
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
      // Version should only increment once despite two changes
      expect(mockTxn.query).toHaveBeenCalledTimes(3);
    });

    it("rejects invalid status transition even with role change", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "DEACTIVATED", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await updateMembershipRoleAndStatus(
        mockTxn,
        mockValidator,
        workspaceId,
        userId,
        "ADMIN",
        "ACTIVE",
      );

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }
    });
  });

  describe("reactivateMembership", () => {
    it("throws when membership not found", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

      await expect(
        reactivateMembership(mockTxn, mockValidator, workspaceId, userId),
      ).rejects.toThrow(/Membership not found/);
    });

    it("succeeds for SUSPENDED → ACTIVE", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "SUSPENDED", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await reactivateMembership(mockTxn, mockValidator, workspaceId, userId);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
    });

    it("rejects when not SUSPENDED", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "ACTIVE", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await reactivateMembership(mockTxn, mockValidator, workspaceId, userId);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }
    });

    it("rejects SUSPENDED SELLER without association", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "SELLER", status: "SUSPENDED", authorization_version: 5 }],
        rowCount: 1,
      } as any);
      vi.mocked(mockValidator.hasExactlyOneActiveSellerAssociation).mockResolvedValue(false);

      const result = await reactivateMembership(mockTxn, mockValidator, workspaceId, userId);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("ACTIVE_SELLER_WITHOUT_ASSOCIATION");
      }
    });
  });

  describe("reinviteMembership", () => {
    it("throws when membership not found", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

      await expect(reinviteMembership(mockTxn, workspaceId, userId)).rejects.toThrow(
        /Membership not found/,
      );
    });

    it("succeeds for DEACTIVATED → INVITED", async () => {
      vi.mocked(mockTxn.query)
        .mockResolvedValueOnce({
          rows: [{ role: "OPERATOR", status: "DEACTIVATED", authorization_version: 5 }],
          rowCount: 1,
        } as any)
        .mockResolvedValueOnce({ rows: [{ authorization_version: 6 }] } as any)
        .mockResolvedValueOnce({} as any);

      const result = await reinviteMembership(mockTxn, workspaceId, userId);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.newAuthorizationVersion).toBe(6);
      }
    });

    it("rejects when not DEACTIVATED", async () => {
      vi.mocked(mockTxn.query).mockResolvedValueOnce({
        rows: [{ role: "OPERATOR", status: "ACTIVE", authorization_version: 5 }],
        rowCount: 1,
      } as any);

      const result = await reinviteMembership(mockTxn, workspaceId, userId);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.conflict).toBe("INVALID_TRANSITION");
      }
    });
  });

  describe("createStubSellerValidator", () => {
    it("fails closed (always returns false)", async () => {
      const validator = createStubSellerValidator();
      const mockTxn = { query: vi.fn() } as unknown as Queryable;

      const result = await validator.hasExactlyOneActiveSellerAssociation(
        mockTxn,
        "workspace-1",
        "user-1",
      );

      expect(result).toBe(false);
      expect(mockTxn.query).not.toHaveBeenCalled();
    });
  });
});
