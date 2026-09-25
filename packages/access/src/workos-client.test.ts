/**
 * WorkOS client tests (fake implementation, no live credentials).
 * Issue #65.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { FakeWorkOSClient } from "./workos-client.js";

describe("FakeWorkOSClient", () => {
  let client: FakeWorkOSClient;

  beforeEach(() => {
    client = new FakeWorkOSClient();
  });

  describe("verifyAuthCode", () => {
    it("returns result for registered code", async () => {
      client.registerCode("test-code", {
        userId: "user_123",
        email: "test@example.com",
        name: "Test User",
        organizationId: "org_123",
        sessionId: "sess_123",
      });

      const result = await client.verifyAuthCode("test-code");

      expect(result.userId).toBe("user_123");
      expect(result.email).toBe("test@example.com");
      expect(result.organizationId).toBe("org_123");
    });

    it("throws for invalid code", async () => {
      await expect(client.verifyAuthCode("invalid-code")).rejects.toThrow("Invalid auth code");
    });

    it("fails closed when provider unavailable", async () => {
      client.setFailClosed(true);
      client.registerCode("test-code", {
        userId: "user_123",
        email: "test@example.com",
        organizationId: "org_123",
      });

      await expect(client.verifyAuthCode("test-code")).rejects.toThrow(
        "WorkOS provider unavailable",
      );
    });
  });

  describe("getSession", () => {
    it("returns session for registered session ID", async () => {
      client.registerCode("test-code", {
        userId: "user_123",
        email: "test@example.com",
        name: "Test User",
        organizationId: "org_123",
        sessionId: "sess_123",
      });

      const result = await client.getSession("sess_123");

      expect(result).not.toBeNull();
      expect(result?.userId).toBe("user_123");
    });

    it("returns null for unknown session", async () => {
      const result = await client.getSession("unknown-session");

      expect(result).toBeNull();
    });

    it("fails closed when provider unavailable", async () => {
      client.setFailClosed(true);

      await expect(client.getSession("any-session")).rejects.toThrow("WorkOS provider unavailable");
    });
  });

  describe("provider outage simulation", () => {
    it("consistently fails closed when setFailClosed is true", async () => {
      client.registerCode("code", {
        userId: "user_123",
        email: "test@example.com",
        organizationId: "org_123",
        sessionId: "sess_123",
      });

      client.setFailClosed(true);

      // Both operations should fail
      await expect(client.verifyAuthCode("code")).rejects.toThrow("unavailable");
      await expect(client.getSession("sess_123")).rejects.toThrow("unavailable");

      // Re-enable and verify it works
      client.setFailClosed(false);
      await expect(client.verifyAuthCode("code")).resolves.toBeTruthy();
      await expect(client.getSession("sess_123")).resolves.toBeTruthy();
    });
  });
});
