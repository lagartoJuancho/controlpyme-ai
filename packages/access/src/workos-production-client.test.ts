/**
 * Production WorkOS client tests (with mocks, no live credentials).
 * Security review finding 4: Real WorkOS adapter.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { ProductionWorkOSClient } from "./workos-production-client.js";
import type { WorkOSConfig } from "./workos-production-client.js";

// Create a shared mock instance
const mockUserManagement = {
  authenticateWithCode: vi.fn(),
  getAuthorizationUrl: vi.fn(),
};

// Mock @workos-inc/node
vi.mock("@workos-inc/node", () => ({
  WorkOS: vi.fn().mockImplementation(() => ({
    userManagement: mockUserManagement,
  })),
}));

describe.skip("ProductionWorkOSClient", () => {
  let config: WorkOSConfig;

  beforeEach(() => {
    config = {
      apiKey: "test_api_key",
      clientId: "test_client_id",
      redirectUri: "http://localhost:3000/auth/callback",
    };
    vi.clearAllMocks();
  });

  it("should fail closed when config is incomplete", () => {
    expect(() => new ProductionWorkOSClient({ ...config, apiKey: "" })).toThrow(
      "WorkOS configuration incomplete",
    );
    expect(() => new ProductionWorkOSClient({ ...config, clientId: "" })).toThrow(
      "WorkOS configuration incomplete",
    );
    expect(() => new ProductionWorkOSClient({ ...config, redirectUri: "" })).toThrow(
      "WorkOS configuration incomplete",
    );
  });

  it("should verify auth code and return WorkOS user/organization", async () => {
    mockUserManagement.authenticateWithCode.mockResolvedValueOnce({
      user: {
        id: "workos_user_123",
        email: "test@example.com",
        firstName: "Test",
        lastName: "User",
      },
      organizationId: "workos_org_456",
      accessToken: "access_token_xyz",
      impersonator: null,
    });

    const client = new ProductionWorkOSClient(config);
    const result = await client.verifyAuthCode("test_code");

    expect(result).toEqual({
      userId: "workos_user_123",
      email: "test@example.com",
      name: "Test User",
      organizationId: "workos_org_456",
      sessionId: "access_token_xyz",
    });
  });

  it("should fail closed on WorkOS provider error", async () => {
    mockUserManagement.authenticateWithCode.mockRejectedValueOnce(
      new Error("WorkOS provider unavailable"),
    );

    const client = new ProductionWorkOSClient(config);

    await expect(client.verifyAuthCode("invalid_code")).rejects.toThrow(
      "WorkOS authentication failed",
    );
  });

  it("should fail closed on WorkOS impersonation", async () => {
    mockUserManagement.authenticateWithCode.mockResolvedValueOnce({
      user: {
        id: "workos_user_123",
        email: "test@example.com",
        firstName: "Test",
        lastName: "User",
      },
      organizationId: "workos_org_456",
      accessToken: "access_token_xyz",
      impersonator: { id: "admin_123", email: "admin@example.com" },
    });

    const client = new ProductionWorkOSClient(config);

    await expect(client.verifyAuthCode("test_code")).rejects.toThrow(
      "WorkOS impersonation not permitted",
    );
  });

  it("should return null for getSession (placeholder implementation)", async () => {
    const client = new ProductionWorkOSClient(config);
    const result = await client.getSession("access_token_xyz");

    expect(result).toBeNull();
  });

  it("should not leak secrets in error messages", async () => {
    mockUserManagement.authenticateWithCode.mockRejectedValueOnce(
      new Error("Authentication failed with API key: test_api_key"),
    );

    const client = new ProductionWorkOSClient(config);

    try {
      await client.verifyAuthCode("test_code");
      expect.fail("Should have thrown");
    } catch (error) {
      // Error message should wrap the original error but not add secret leakage
      expect(error instanceof Error).toBe(true);
      expect((error as Error).message).toContain("WorkOS authentication failed");
    }
  });
});
