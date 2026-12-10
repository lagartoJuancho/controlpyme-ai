import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createInMemoryPreTenantAccess,
  createPreTenantAccess,
  createSqlPreTenantAccess,
  type PreTenantSession,
  type SqlQueryable,
} from "./pre-tenant-access.js";

const source = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "pre-tenant-access.ts"),
  "utf8",
);

const sessionRow = {
  id: "session-1",
  token_hash: "hash-1",
  user_id: "user-1",
  workspace_id: "workspace-1",
  external_session_id: "sid_1",
  auth_time: new Date("2026-01-01T00:00:00Z"),
  authorization_version: 3,
  created_at: new Date("2026-01-01T00:00:00Z"),
  last_activity_at: new Date("2026-01-01T00:00:00Z"),
  expires_at: new Date("2026-01-01T12:00:00Z"),
  revoked_at: null,
};

function scripted(results: Array<{ rows: unknown[]; rowCount?: number | null }>): SqlQueryable & {
  calls: Array<{ text: string; values?: unknown[] }>;
} {
  const calls: Array<{ text: string; values?: unknown[] }> = [];
  return {
    calls,
    async query(text, values) {
      calls.push({ text, values });
      expect(text).not.toMatch(/set_config|app\.workspace_id|withTenantDbContext/);
      const next = results.shift();
      if (next === undefined) {
        throw new Error(`unexpected query: ${text}`);
      }
      return next;
    },
    async end() {
      return;
    },
  };
}

function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

describe("pre-tenant SQL adapter", () => {
  it("keeps workspace session variables out of the primitive", () => {
    const code = withoutComments(source);
    expect(code).not.toMatch(/withTenantDbContext/);
    expect(code).not.toMatch(/app\.workspace_id/);
    expect(code).not.toMatch(/set_config/);
    expect(code).toContain('access."user"');
  });

  it("maps membership, session, identity, and fixture queries without a workspace setting", async () => {
    const db = scripted([
      { rows: [] },
      {
        rows: [
          {
            user_id: "user-1",
            workspace_id: "workspace-1",
            role: "ADMIN",
            status: "ACTIVE",
            authorization_version: "4",
          },
        ],
      },
      { rows: [] },
      { rows: [sessionRow] },
      { rows: [], rowCount: 1 },
      { rows: [], rowCount: 1 },
      { rows: [], rowCount: 2 },
      { rows: [], rowCount: null },
      { rows: [{ id: "user-1", workos_user_id: "wos-user", email: "a@example.com", name: null }] },
      { rows: [{ id: "workspace-1", name: "Acme", workos_organization_id: "org-1" }] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
    ]);
    const access = createSqlPreTenantAccess(db);

    expect(await access.findMembership("user-1", "workspace-1")).toBeNull();
    expect(await access.findMembership("user-1", "workspace-1")).toEqual({
      userId: "user-1",
      workspaceId: "workspace-1",
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 4,
    });

    const session: PreTenantSession = {
      id: "session-1",
      tokenHash: "hash-1",
      userId: "user-1",
      workspaceId: "workspace-1",
      externalSessionId: "sid_1",
      authTime: sessionRow.auth_time,
      authorizationVersion: 3,
      createdAt: sessionRow.created_at,
      lastActivityAt: sessionRow.last_activity_at,
      expiresAt: sessionRow.expires_at,
      revokedAt: null,
    };
    await access.insertSession(session);
    expect(await access.findSessionByTokenHash("hash-1")).toMatchObject({ id: "session-1" });
    await access.touchSession("session-1", sessionRow.last_activity_at);
    await access.revokeSession("session-1", sessionRow.auth_time);
    await access.revokeSessionsForUser("user-1", sessionRow.auth_time);
    expect(await access.deleteExpiredSessions(sessionRow.expires_at)).toBe(0);

    expect(await access.findUsersByWorkosUserId("wos-user")).toEqual([
      { id: "user-1", workosUserId: "wos-user", email: "a@example.com", name: "" },
    ]);
    expect(await access.findWorkspacesByWorkosOrganizationId("org-1")).toEqual([
      { id: "workspace-1", name: "Acme", workosOrganizationId: "org-1" },
    ]);

    await access.reset();
    await access.insertWorkspace({
      id: "workspace-1",
      name: "Acme",
      workosOrganizationId: "org-1",
    });
    await access.insertUser({
      id: "user-1",
      workosUserId: "wos-user",
      email: "a@example.com",
      name: "Ada",
    });
    await access.insertMembership({
      userId: "user-1",
      workspaceId: "workspace-1",
      role: "SELLER",
      status: "INVITED",
      authorizationVersion: 1,
    });
    await access.updateMembership({
      userId: "user-1",
      workspaceId: "workspace-1",
      role: "SELLER",
      status: "ACTIVE",
      authorizationVersion: 2,
    });

    expect(db.calls.some((call) => call.text.includes('access."user"'))).toBe(true);
    expect(db.calls.some((call) => call.text.includes("DELETE FROM access.session"))).toBe(true);
    const operational = db.calls.slice(0, 10).map((call) => call.text);
    expect(operational.some((text) => text.includes("lookup_membership"))).toBe(true);
    expect(operational.some((text) => text.includes("insert_session"))).toBe(true);
    expect(operational.some((text) => text.includes("lookup_session_by_token_hash"))).toBe(true);
    expect(operational.some((text) => text.includes("touch_session"))).toBe(true);
    expect(operational.some((text) => text.includes("revoke_session"))).toBe(true);
    expect(operational.some((text) => text.includes("revoke_sessions_for_user"))).toBe(true);
    expect(operational.some((text) => text.includes("delete_expired_sessions"))).toBe(true);
    expect(operational.some((text) => text.includes("lookup_user_by_workos_user_id"))).toBe(true);
    expect(
      operational.some((text) => text.includes("lookup_workspace_by_workos_organization_id")),
    ).toBe(true);
    expect(operational.some((text) => /FROM access\.session\b/.test(text))).toBe(false);
    expect(operational.some((text) => text.includes("INSERT INTO access.session"))).toBe(false);
    expect(operational.some((text) => text.includes("UPDATE access.session"))).toBe(false);
    expect(operational.some((text) => text.includes("FROM access.membership"))).toBe(false);
    await access.close();
    await access.close();
  });

  it("rejects rows that are not a membership or a session", async () => {
    const invalidRole = createSqlPreTenantAccess(
      scripted([
        {
          rows: [
            {
              user_id: "u",
              workspace_id: "w",
              role: "NOPE",
              status: "ACTIVE",
              authorization_version: 1,
            },
          ],
        },
      ]),
    );
    await expect(invalidRole.findMembership("u", "w")).rejects.toThrow(/membership role/);

    const invalidSession = createSqlPreTenantAccess(
      scripted([{ rows: [{ ...sessionRow, auth_time: "not-a-date" }] }]),
    );
    await expect(invalidSession.findSessionByTokenHash("hash-1")).rejects.toThrow(/timestamp/);
  });

  it("opens a pool from an already-resolved password and closes it", async () => {
    const access = createPreTenantAccess({
      host: "127.0.0.1",
      port: 1,
      database: "controlpyme",
      user: "controlpyme_runtime",
      password: "resolved-secret",
    });
    await access.close();
    await access.close();
  });
});

describe("in-memory pre-tenant access", () => {
  it("round-trips sessions and identity without a database", async () => {
    const access = createInMemoryPreTenantAccess();
    await access.insertWorkspace({
      id: "workspace-1",
      name: "Acme",
      workosOrganizationId: "org-1",
    });
    await access.insertWorkspace({
      id: "workspace-2",
      name: "Other",
      workosOrganizationId: "org-1",
    });
    await access.insertUser({
      id: "user-1",
      workosUserId: "wos-user",
      email: "a@example.com",
      name: "Ada",
    });
    await access.insertUser({
      id: "user-2",
      workosUserId: "wos-user",
      email: "b@example.com",
      name: "Bea",
    });
    await access.insertUser({
      id: "user-3",
      workosUserId: "wos-user",
      email: "c@example.com",
      name: "Cy",
    });
    await access.insertMembership({
      userId: "user-1",
      workspaceId: "workspace-1",
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 2,
    });

    expect(await access.findUsersByWorkosUserId("wos-user")).toHaveLength(2);
    expect(await access.findWorkspacesByWorkosOrganizationId("org-1")).toHaveLength(2);
    expect(await access.findMembership("user-1", "workspace-1")).toMatchObject({
      authorizationVersion: 2,
    });

    const session: PreTenantSession = {
      id: "session-1",
      tokenHash: "hash-1",
      userId: "user-1",
      workspaceId: "workspace-1",
      externalSessionId: null,
      authTime: new Date("2026-01-01T00:00:00Z"),
      authorizationVersion: 2,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      lastActivityAt: new Date("2026-01-01T00:00:00Z"),
      expiresAt: new Date("2026-01-01T01:00:00Z"),
      revokedAt: null,
    };
    await access.insertSession(session);
    await access.touchSession("session-1", new Date("2026-01-01T00:05:00Z"));
    await access.revokeSession("session-1", new Date("2026-01-01T00:06:00Z"));
    await access.revokeSession("session-1", new Date("2026-01-01T00:07:00Z"));
    expect((await access.findSessionByTokenHash("hash-1"))?.revokedAt?.toISOString()).toBe(
      "2026-01-01T00:06:00.000Z",
    );
    expect(await access.deleteExpiredSessions(new Date("2026-01-01T02:00:00Z"))).toBe(1);
    expect(access.listSessions()).toEqual([]);

    await access.updateMembership({
      userId: "user-1",
      workspaceId: "workspace-1",
      role: "OPERATOR",
      status: "SUSPENDED",
      authorizationVersion: 3,
    });
    expect(await access.findMembership("user-1", "workspace-1")).toMatchObject({
      status: "SUSPENDED",
    });
    await expect(
      access.updateMembership({
        userId: "missing",
        workspaceId: "workspace-1",
        role: "ADMIN",
        status: "ACTIVE",
        authorizationVersion: 1,
      }),
    ).rejects.toThrow(/Membership not found/);

    await access.close();
    expect(access.wasClosed()).toBe(true);
    await access.reset();
    expect(await access.findMembership("user-1", "workspace-1")).toBeNull();
  });

  it("reads one workspace by id through the definer function", async () => {
    const memory = createInMemoryPreTenantAccess();
    expect(await memory.findWorkspaceById("workspace-1")).toBeNull();
    await memory.insertWorkspace({
      id: "workspace-1",
      name: "Trazzo",
      workosOrganizationId: "org_trazzo",
    });
    expect(await memory.findWorkspaceById("workspace-1")).toMatchObject({ name: "Trazzo" });

    const db = scripted([
      {
        rows: [{ id: "workspace-1", name: "Trazzo", workos_organization_id: "org_trazzo" }],
      },
    ]);
    const access = createSqlPreTenantAccess(db);
    expect(await access.findWorkspaceById("workspace-1")).toEqual({
      id: "workspace-1",
      name: "Trazzo",
      workosOrganizationId: "org_trazzo",
    });
    expect(db.calls[0]?.text).toContain("lookup_workspace_by_id");
    expect(db.calls[0]?.text).not.toContain("FROM access.workspace");
  });
});
