/**
 * Identity resolution service tests (DB-free with mocks).
 * Security review finding 1: External -> internal ID resolution.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  IdentityResolutionService,
  IdentityResolutionError,
} from "./identity-resolution.js";

describe("IdentityResolutionService (DB-free unit tests)", () => {
  let service: IdentityResolutionService;
  let mockDb: any;

  beforeEach(() => {
    // Simple mock that returns a chainable query builder
    const createQueryBuilder = (result: any) => ({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve(result),
        }),
      }),
    });

    mockDb = {
      select: vi.fn(),
    };

    service = new IdentityResolutionService(mockDb);
  });

  it("should resolve valid WorkOS IDs to internal identity", async () => {
    // Mock: user found, workspace found, membership found
    mockDb.select
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: "user-uuid-1",
                  workosUserId: "workos_user_123",
                  email: "test@example.com",
                },
              ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: "workspace-uuid-1",
                  workosOrganizationId: "workos_org_456",
                  name: "Test Workspace",
                },
              ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  userId: "user-uuid-1",
                  workspaceId: "workspace-uuid-1",
                  role: "ADMIN",
                  status: "ACTIVE",
                  authorizationVersion: 5,
                },
              ]),
          }),
        }),
      });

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
    // Mock: user NOT found
    mockDb.select.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve([]),
        }),
      }),
    });

    try {
      await service.resolveIdentity("unknown_user", "workos_org_456");
      expect.fail("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityResolutionError);
      expect((error as Error).message).toContain("User not found");
    }
  });

  it("should fail closed when WorkOS organization_id not found", async () => {
    // Mock: user found, workspace NOT found
    mockDb.select
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: "user-uuid-1",
                  workosUserId: "workos_user_123",
                },
              ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([]),
          }),
        }),
      });

    try {
      await service.resolveIdentity("workos_user_123", "unknown_org");
      expect.fail("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityResolutionError);
      expect((error as Error).message).toContain("Workspace not found");
    }
  });

  it("should fail closed when membership not found", async () => {
    // Mock: user found, workspace found, membership NOT found
    mockDb.select
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: "user-uuid-1",
                  workosUserId: "workos_user_123",
                },
              ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: "workspace-uuid-1",
                  workosOrganizationId: "workos_org_456",
                },
              ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([]),
          }),
        }),
      });

    try {
      await service.resolveIdentity("workos_user_123", "workos_org_456");
      expect.fail("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityResolutionError);
      expect((error as Error).message).toContain("Membership not found");
    }
  });

  it("should fail closed on ambiguous user mapping", async () => {
    // Mock: multiple users found
    mockDb.select.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: () =>
            Promise.resolve([
              { id: "user-1", workosUserId: "workos_user_123" },
              { id: "user-2", workosUserId: "workos_user_123" },
            ]),
        }),
      }),
    });

    try {
      await service.resolveIdentity("workos_user_123", "workos_org_456");
      expect.fail("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityResolutionError);
      expect((error as Error).message).toContain("Ambiguous user mapping");
    }
  });

  it("should fail closed on ambiguous workspace mapping", async () => {
    // Mock: user found, multiple workspaces found
    mockDb.select
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: "user-uuid-1",
                  workosUserId: "workos_user_123",
                },
              ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                { id: "workspace-1", workosOrganizationId: "workos_org_456" },
                { id: "workspace-2", workosOrganizationId: "workos_org_456" },
              ]),
          }),
        }),
      });

    try {
      await service.resolveIdentity("workos_user_123", "workos_org_456");
      expect.fail("Should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityResolutionError);
      expect((error as Error).message).toContain("Ambiguous workspace mapping");
    }
  });

  it("should snapshot actual authorization_version from Membership", async () => {
    // Mock: all found with authorization_version = 42
    mockDb.select
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: "user-uuid-1",
                  workosUserId: "workos_user_123",
                },
              ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  id: "workspace-uuid-1",
                  workosOrganizationId: "workos_org_456",
                },
              ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () =>
              Promise.resolve([
                {
                  userId: "user-uuid-1",
                  workspaceId: "workspace-uuid-1",
                  role: "OPERATOR",
                  status: "ACTIVE",
                  authorizationVersion: 42,
                },
              ]),
          }),
        }),
      });

    const result = await service.resolveIdentity("workos_user_123", "workos_org_456");

    expect(result.authorizationVersion).toBe(42);
  });
});
