import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveHarnessConnectionString } from "./connection.js";
import { createSqlPreTenantAccess, type PreTenantHandle } from "./pre-tenant-access.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("pre-tenant access against PostgreSQL 18", () => {
  let client: pg.Client | undefined;
  let access: PreTenantHandle;

  beforeEach(async () => {
    const next = new pg.Client({ connectionString: resolveHarnessConnectionString() });
    await next.connect();
    client = next;
    access = createSqlPreTenantAccess(next);
    await access.reset();
  });

  afterEach(async () => {
    await client?.end();
    client = undefined;
  });

  it("reads identity and sessions without setting a workspace variable", async () => {
    const userId = randomUUID();
    const workspaceId = randomUUID();
    const sessionId = randomUUID();
    await access.insertWorkspace({
      id: workspaceId,
      name: "Acme",
      workosOrganizationId: `org_${workspaceId}`,
    });
    await access.insertUser({
      id: userId,
      workosUserId: `user_${userId}`,
      email: "ada@example.com",
      name: "Ada",
    });
    await access.insertMembership({
      userId,
      workspaceId,
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 4,
    });

    const authTime = new Date("2026-01-01T00:00:00Z");
    const expiresAt = new Date("2026-01-01T12:00:00Z");
    await access.insertSession({
      id: sessionId,
      tokenHash: `hash_${sessionId}`,
      userId,
      workspaceId,
      externalSessionId: "sid_stable",
      authTime,
      authorizationVersion: 4,
      createdAt: authTime,
      lastActivityAt: authTime,
      expiresAt,
      revokedAt: null,
    });

    expect(await access.findMembership(userId, workspaceId)).toMatchObject({
      role: "ADMIN",
      authorizationVersion: 4,
    });
    expect((await access.findSessionByTokenHash(`hash_${sessionId}`))?.externalSessionId).toBe(
      "sid_stable",
    );
    expect(await access.findUsersByWorkosUserId(`user_${userId}`)).toHaveLength(1);
    expect(await access.findWorkspacesByWorkosOrganizationId(`org_${workspaceId}`)).toHaveLength(1);

    const setting = await client!.query(
      "SELECT current_setting('app.workspace_id', true) AS value",
    );
    expect(setting.rows[0]?.value ?? "").toBe("");

    await access.touchSession(sessionId, new Date("2026-01-01T00:10:00Z"));
    await access.revokeSession(sessionId, new Date("2026-01-01T00:11:00Z"));
    expect((await access.findSessionByTokenHash(`hash_${sessionId}`))?.revokedAt).toBeInstanceOf(
      Date,
    );

    const expiredId = randomUUID();
    await access.insertSession({
      id: expiredId,
      tokenHash: `hash_${expiredId}`,
      userId,
      workspaceId,
      externalSessionId: null,
      authTime,
      authorizationVersion: 4,
      createdAt: authTime,
      lastActivityAt: authTime,
      expiresAt: new Date("2026-01-01T00:01:00Z"),
      revokedAt: null,
    });
    expect(await access.deleteExpiredSessions(new Date("2026-01-01T00:02:00Z"))).toBe(1);
    expect(await access.findSessionByTokenHash(`hash_${expiredId}`)).toBeNull();
    await access.revokeSessionsForUser(userId, new Date("2026-01-01T00:12:00Z"));
  });
});
