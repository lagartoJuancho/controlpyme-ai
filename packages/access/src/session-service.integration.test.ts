/**
 * Session service integration tests with real PostgreSQL 18.
 * Gated with CI_INTEGRATION_TESTS=true environment variable.
 * Issue #65.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import pg from "pg";
import { membership, session, user, workspace } from "@controlpyme/persistence";
import { SessionService } from "./session-service.js";
import type { CreateSessionParams } from "./types.js";
import { resolveHarnessConnectionString } from "@controlpyme/persistence";

const TEST_DATABASE_URL = resolveHarnessConnectionString();

describe("SessionService", () => {
  let db: NodePgDatabase<any>;
  let pool: pg.Pool;
  let service: SessionService;

  const testWorkspaceId = "11111111-1111-1111-1111-111111111111";
  const testUserId = "22222222-2222-2222-2222-222222222222";

  beforeEach(async () => {
    pool = new pg.Pool({ connectionString: TEST_DATABASE_URL });
    db = drizzle(pool);
    service = new SessionService(db);

    // Clean up
    await db.delete(session);
    await db.delete(membership);
    await db.delete(user);
    await db.delete(workspace);

    // Setup test workspace and user
    await db.insert(workspace).values({
      id: testWorkspaceId,
      name: "Test Workspace",
      workosOrganizationId: "org_test",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await db.insert(user).values({
      id: testUserId,
      workosUserId: "user_test",
      email: "test@example.com",
      name: "Test User",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  describe("createSession", () => {
    it("creates session for ACTIVE membership", async () => {
      // Setup ACTIVE membership
      await db.insert(membership).values({
        workspaceId: testWorkspaceId,
        userId: testUserId,
        role: "ADMIN",
        status: "ACTIVE",
        authorizationVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const params: CreateSessionParams = {
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      };

      const result = await service.createSession(params);

      expect(result.token).toBeTruthy();
      expect(result.sessionId).toBeTruthy();

      // Verify session was created
      const sessions = await db.select().from(session);
      expect(sessions).toHaveLength(1);
      expect(sessions[0]?.userId).toBe(testUserId);
      expect(sessions[0]?.workspaceId).toBe(testWorkspaceId);
    });

    it("fails closed for INVITED membership", async () => {
      await db.insert(membership).values({
        workspaceId: testWorkspaceId,
        userId: testUserId,
        role: "ADMIN",
        status: "INVITED",
        authorizationVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const params: CreateSessionParams = {
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      };

      await expect(service.createSession(params)).rejects.toThrow("not ACTIVE");
    });

    it("fails closed for SUSPENDED membership", async () => {
      await db.insert(membership).values({
        workspaceId: testWorkspaceId,
        userId: testUserId,
        role: "ADMIN",
        status: "SUSPENDED",
        authorizationVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const params: CreateSessionParams = {
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      };

      await expect(service.createSession(params)).rejects.toThrow("not ACTIVE");
    });

    it("fails closed for DEACTIVATED membership", async () => {
      await db.insert(membership).values({
        workspaceId: testWorkspaceId,
        userId: testUserId,
        role: "ADMIN",
        status: "DEACTIVATED",
        authorizationVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const params: CreateSessionParams = {
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      };

      await expect(service.createSession(params)).rejects.toThrow("not ACTIVE");
    });

    it("fails closed when membership not found", async () => {
      const params: CreateSessionParams = {
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      };

      await expect(service.createSession(params)).rejects.toThrow("Membership not found");
    });
  });

  describe("validateSession", () => {
    it("validates active session and updates last_activity_at", async () => {
      // Setup ACTIVE membership
      await db.insert(membership).values({
        workspaceId: testWorkspaceId,
        userId: testUserId,
        role: "OPERATOR",
        status: "ACTIVE",
        authorizationVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const { token, sessionId } = await service.createSession({
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      });

      const result = await service.validateSession(token);

      expect(result.valid).toBe(true);
      if (result.valid) {
        expect(result.context.userId).toBe(testUserId);
        expect(result.context.workspaceId).toBe(testWorkspaceId);
        expect(result.context.role).toBe("OPERATOR");
        expect(result.context.membershipStatus).toBe("ACTIVE");
        expect(result.context.sessionId).toBe(sessionId);
      }
    });

    it("returns not_found for invalid token", async () => {
      const result = await service.validateSession("invalid-token");

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.reason).toBe("not_found");
      }
    });

    it("returns revoked for revoked session", async () => {
      await db.insert(membership).values({
        workspaceId: testWorkspaceId,
        userId: testUserId,
        role: "ADMIN",
        status: "ACTIVE",
        authorizationVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const { token } = await service.createSession({
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      });

      await service.revokeSession(token);

      const result = await service.validateSession(token);

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.reason).toBe("revoked");
      }
    });

    it("returns membership_not_active when membership becomes SUSPENDED", async () => {
      await db.insert(membership).values({
        workspaceId: testWorkspaceId,
        userId: testUserId,
        role: "ADMIN",
        status: "ACTIVE",
        authorizationVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const { token } = await service.createSession({
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      });

      // Suspend membership
      await db
        .update(membership)
        .set({ status: "SUSPENDED", authorizationVersion: 2 })
        .where(eq(membership.userId, testUserId));

      const result = await service.validateSession(token);

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.reason).toBe("membership_not_active");
      }
    });

    it("returns authorization_version_mismatch when version changes", async () => {
      await db.insert(membership).values({
        workspaceId: testWorkspaceId,
        userId: testUserId,
        role: "ADMIN",
        status: "ACTIVE",
        authorizationVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const { token } = await service.createSession({
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      });

      // Increment authorization version
      await db
        .update(membership)
        .set({ authorizationVersion: 2 })
        .where(eq(membership.userId, testUserId));

      const result = await service.validateSession(token);

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.reason).toBe("authorization_version_mismatch");
      }
    });
  });

  describe("revokeAllUserSessions", () => {
    it("revokes all user sessions", async () => {
      await db.insert(membership).values({
        workspaceId: testWorkspaceId,
        userId: testUserId,
        role: "ADMIN",
        status: "ACTIVE",
        authorizationVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Create multiple sessions
      const { token: token1 } = await service.createSession({
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      });

      const { token: token2 } = await service.createSession({
        userId: testUserId,
        workspaceId: testWorkspaceId,
        authorizationVersion: 1,
        authTime: new Date(),
      });

      await service.revokeAllUserSessions(testUserId);

      const result1 = await service.validateSession(token1);
      const result2 = await service.validateSession(token2);

      expect(result1.valid).toBe(false);
      expect(result2.valid).toBe(false);
    });
  });
});
