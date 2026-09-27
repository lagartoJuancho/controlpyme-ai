/**
 * Identity resolution service tests (DB-free with mocks).
 * Security review finding 1: External -> internal ID resolution.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { IdentityResolutionService, IdentityResolutionError } from "../src/identity-resolution.js";

describe("IdentityResolutionService (DB-free unit tests)", () => {
  let service: IdentityResolutionService;
  let mockDb: any;

  beforeEach(() => {
    mockDb = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
    };
    service = new IdentityResolutionService(mockDb);
  });

  it("should resolve valid WorkOS IDs to internal identity", async () => {
    // Mock user query
    const userSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          id: "user-uuid-1",
          workosUserId: "workos_user_123",
          email: "test@example.com",
        },
      ]),
    };

    // Mock workspace query
    const workspaceSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          id: "workspace-uuid-1",
          workosOrganizationId: "workos_org_456",
          name: "Test Workspace",
        },
      ]),
    };

    // Mock membership query
    const membershipSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          userId: "user-uuid-1",
          workspaceId: "workspace-uuid-1",
          role: "ADMIN",
          status: "ACTIVE",
          authorizationVersion: 5,
        },
      ]),
    };

    mockDb.select
      .mockReturnValueOnce(userSelect)
      .mockReturnValueOnce(workspaceSelect)
      .mockReturnValueOnce(membershipSelect);

    const result = await service.resolveIdentity("workos_user_123", "workos_org_456");

    expect(result).toEqual({
      userId: "user-uuid-1",
      workspaceId: "workspace-uuid-1",
      role: "ADMIN",
      membershipStatus: "ACTIVE",
      authorizationVersion: 5,
    });
  });

  it("should fail closed when WorkOS user_id not found", async () => {
    const userSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([]),
    };

    mockDb.select.mockReturnValueOnce(userSelect);

    await expect(service.resolveIdentity("unknown_user", "workos_org_456")).rejects.toThrow(
      IdentityResolutionError,
    );

    await expect(service.resolveIdentity("unknown_user", "workos_org_456")).rejects.toMatchObject({
      reason: "user_not_found",
    });
  });

  it("should fail closed when WorkOS organization_id not found", async () => {
    const userSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          id: "user-uuid-1",
          workosUserId: "workos_user_123",
        },
      ]),
    };

    const workspaceSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([]),
    };

    mockDb.select.mockReturnValueOnce(userSelect).mockReturnValueOnce(workspaceSelect);

    await expect(service.resolveIdentity("workos_user_123", "unknown_org")).rejects.toThrow(
      IdentityResolutionError,
    );

    await expect(service.resolveIdentity("workos_user_123", "unknown_org")).rejects.toMatchObject({
      reason: "workspace_not_found",
    });
  });

  it("should fail closed when membership not found", async () => {
    const userSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          id: "user-uuid-1",
          workosUserId: "workos_user_123",
        },
      ]),
    };

    const workspaceSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          id: "workspace-uuid-1",
          workosOrganizationId: "workos_org_456",
        },
      ]),
    };

    const membershipSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([]),
    };

    mockDb.select
      .mockReturnValueOnce(userSelect)
      .mockReturnValueOnce(workspaceSelect)
      .mockReturnValueOnce(membershipSelect);

    await expect(service.resolveIdentity("workos_user_123", "workos_org_456")).rejects.toThrow(
      IdentityResolutionError,
    );

    await expect(
      service.resolveIdentity("workos_user_123", "workos_org_456"),
    ).rejects.toMatchObject({
      reason: "membership_not_found",
    });
  });

  it("should fail closed on ambiguous user mapping", async () => {
    const userSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        { id: "user-1", workosUserId: "workos_user_123" },
        { id: "user-2", workosUserId: "workos_user_123" },
      ]),
    };

    mockDb.select.mockReturnValueOnce(userSelect);

    await expect(service.resolveIdentity("workos_user_123", "workos_org_456")).rejects.toThrow(
      IdentityResolutionError,
    );

    await expect(
      service.resolveIdentity("workos_user_123", "workos_org_456"),
    ).rejects.toMatchObject({
      reason: "ambiguous_mapping",
    });
  });

  it("should fail closed on ambiguous workspace mapping", async () => {
    const userSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          id: "user-uuid-1",
          workosUserId: "workos_user_123",
        },
      ]),
    };

    const workspaceSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        { id: "workspace-1", workosOrganizationId: "workos_org_456" },
        { id: "workspace-2", workosOrganizationId: "workos_org_456" },
      ]),
    };

    mockDb.select.mockReturnValueOnce(userSelect).mockReturnValueOnce(workspaceSelect);

    await expect(service.resolveIdentity("workos_user_123", "workos_org_456")).rejects.toThrow(
      IdentityResolutionError,
    );

    await expect(
      service.resolveIdentity("workos_user_123", "workos_org_456"),
    ).rejects.toMatchObject({
      reason: "ambiguous_mapping",
    });
  });

  it("should snapshot actual authorization_version from Membership", async () => {
    const userSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          id: "user-uuid-1",
          workosUserId: "workos_user_123",
        },
      ]),
    };

    const workspaceSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          id: "workspace-uuid-1",
          workosOrganizationId: "workos_org_456",
        },
      ]),
    };

    const membershipSelect = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValueOnce([
        {
          userId: "user-uuid-1",
          workspaceId: "workspace-uuid-1",
          role: "OPERATOR",
          status: "ACTIVE",
          authorizationVersion: 42,
        },
      ]),
    };

    mockDb.select
      .mockReturnValueOnce(userSelect)
      .mockReturnValueOnce(workspaceSelect)
      .mockReturnValueOnce(membershipSelect);

    const result = await service.resolveIdentity("workos_user_123", "workos_org_456");

    expect(result.authorizationVersion).toBe(42);
  });
});
