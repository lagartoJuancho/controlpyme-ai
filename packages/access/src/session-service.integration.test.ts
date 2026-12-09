import { createHash, randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createHarnessPreTenantAccess, type PreTenantHandle } from "@controlpyme/persistence";
import { authorize } from "./authorization.js";
import { SessionService } from "./session-service.js";

describe("SessionService PostgreSQL 18", () => {
  let access: PreTenantHandle | undefined;

  afterEach(async () => {
    await access?.close();
    access = undefined;
  });

  async function seed(status: "INVITED" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED" = "ACTIVE") {
    const db = createHarnessPreTenantAccess();
    access = db;
    await db.reset();
    const userId = randomUUID();
    const workspaceId = randomUUID();
    await db.insertWorkspace({
      id: workspaceId,
      name: "Acme",
      workosOrganizationId: `org_${workspaceId}`,
    });
    await db.insertUser({
      id: userId,
      workosUserId: `user_${userId}`,
      email: "ada@example.com",
      name: "Ada",
    });
    await db.insertMembership({
      userId,
      workspaceId,
      role: "ADMIN",
      status,
      authorizationVersion: 2,
    });
    return { db, userId, workspaceId, sessions: new SessionService(db) };
  }

  it("creates a session only for an ACTIVE membership and stores the hash", async () => {
    const invited = await seed("INVITED");
    await expect(
      invited.sessions.createSession({
        userId: invited.userId,
        workspaceId: invited.workspaceId,
        authorizationVersion: 2,
        authTime: new Date(),
      }),
    ).rejects.toThrow(/not ACTIVE/);
    await invited.db.close();

    for (const status of ["SUSPENDED", "DEACTIVATED"] as const) {
      const blocked = await seed(status);
      await expect(
        blocked.sessions.createSession({
          userId: blocked.userId,
          workspaceId: blocked.workspaceId,
          authorizationVersion: 2,
          authTime: new Date(),
        }),
      ).rejects.toThrow(/not ACTIVE/);
      await blocked.db.close();
    }

    const missing = createHarnessPreTenantAccess();
    access = missing;
    await expect(
      new SessionService(missing).createSession({
        userId: randomUUID(),
        workspaceId: randomUUID(),
        authorizationVersion: 1,
        authTime: new Date(),
      }),
    ).rejects.toThrow(/Membership not found/);
    await missing.close();

    const active = await seed("ACTIVE");
    const created = await active.sessions.createSession({
      userId: active.userId,
      workspaceId: active.workspaceId,
      externalSessionId: "sid_db_1",
      authorizationVersion: 2,
      authTime: new Date(),
    });
    const valid = await active.sessions.validateSession(created.token);
    expect(valid.valid).toBe(true);
    if (valid.valid) {
      expect(valid.context.authorizationVersion).toBe(2);
    }
    const stored = await active.db.findSessionByTokenHash(
      createHash("sha256").update(created.token).digest("hex"),
    );
    expect(stored?.externalSessionId).toBe("sid_db_1");
    expect(stored?.tokenHash).not.toContain(created.token);
    if (valid.valid) {
      expect(valid.context.capabilities).toEqual([
        "session.use",
        "access.membership.read",
        "access.membership.mutate",
      ]);
      expect(valid.context.scopes).toEqual([
        { kind: "workspace", workspaceId: active.workspaceId },
      ]);
      expect(authorize(valid.context, "sale.create")).toEqual({
        outcome: "unauthorized",
        reason: "unknown_capability",
      });
    }
  });

  it("denies seller scope when no Seller association is stored", async () => {
    const db = createHarnessPreTenantAccess();
    access = db;
    await db.reset();
    const userId = randomUUID();
    const workspaceId = randomUUID();
    await db.insertWorkspace({
      id: workspaceId,
      name: "Acme",
      workosOrganizationId: `org_${workspaceId}`,
    });
    await db.insertUser({
      id: userId,
      workosUserId: `user_${userId}`,
      email: "ada@example.com",
      name: "Ada",
    });
    await db.insertMembership({
      userId,
      workspaceId,
      role: "SELLER",
      status: "ACTIVE",
      authorizationVersion: 1,
    });
    const sessions = new SessionService(db);
    const created = await sessions.createSession({
      userId,
      workspaceId,
      authorizationVersion: 1,
      authTime: new Date(),
    });
    const valid = await sessions.validateSession(created.token);
    expect(valid.valid).toBe(true);
    if (valid.valid) {
      expect(valid.context.capabilities).toEqual([]);
      expect(authorize(valid.context, "session.use")).toEqual({
        outcome: "unauthorized",
        reason: "seller_scope_unresolved",
      });
    }
  });

  it("invalidates a session when it is revoked, the membership is suspended, or the version changes", async () => {
    const { db, userId, workspaceId, sessions } = await seed("ACTIVE");
    const created = await sessions.createSession({
      userId,
      workspaceId,
      authorizationVersion: 2,
      authTime: new Date(),
    });
    await sessions.revokeSession(created.token);
    expect(await sessions.validateSession(created.token)).toEqual({
      valid: false,
      reason: "revoked",
    });

    const second = await sessions.createSession({
      userId,
      workspaceId,
      authorizationVersion: 2,
      authTime: new Date(),
    });
    await db.updateMembership({
      userId,
      workspaceId,
      role: "ADMIN",
      status: "SUSPENDED",
      authorizationVersion: 2,
    });
    expect(await sessions.validateSession(second.token)).toEqual({
      valid: false,
      reason: "membership_not_active",
    });
    await db.updateMembership({
      userId,
      workspaceId,
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 3,
    });
    expect(await sessions.validateSession(second.token)).toEqual({
      valid: false,
      reason: "authorization_version_mismatch",
    });

    const third = await sessions.createSession({
      userId,
      workspaceId,
      authorizationVersion: 3,
      authTime: new Date(),
    });
    await sessions.revokeAllUserSessions(userId);
    expect(await sessions.validateSession(third.token)).toEqual({
      valid: false,
      reason: "revoked",
    });
    expect(await sessions.validateSession("missing")).toEqual({
      valid: false,
      reason: "not_found",
    });
  });
});
