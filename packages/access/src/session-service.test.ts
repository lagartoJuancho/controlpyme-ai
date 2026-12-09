import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createInMemoryPreTenantAccess,
  type InMemoryPreTenantAccess,
  type PreTenantMembership,
} from "@controlpyme/persistence";
import { authorize } from "./authorization.js";
import type { ISellerAssociationValidator } from "./seller-association-validator.js";
import type { ISellerScopeResolver } from "./seller-scope.js";
import { SessionService } from "./session-service.js";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER_USER = "33333333-3333-4333-8333-333333333333";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const SELLER = "44444444-4444-4444-8444-444444444444";
const AUTH_TIME = new Date("2026-01-01T00:00:00.000Z");
const HOUR = 60 * 60 * 1000;

async function seed(
  access: InMemoryPreTenantAccess,
  membership: Partial<PreTenantMembership> = {},
): Promise<void> {
  await access.reset();
  await access.insertWorkspace({
    id: WORKSPACE,
    name: "Acme",
    workosOrganizationId: "org_1",
  });
  await access.insertUser({
    id: USER,
    workosUserId: "user_1",
    email: "ada@example.com",
    name: "Ada",
  });
  await access.insertUser({
    id: OTHER_USER,
    workosUserId: "user_2",
    email: "bea@example.com",
    name: "Bea",
  });
  await access.insertMembership({
    userId: USER,
    workspaceId: WORKSPACE,
    role: "ADMIN",
    status: "ACTIVE",
    authorizationVersion: 1,
    ...membership,
  });
}

function service(
  access: InMemoryPreTenantAccess,
  clock: () => Date,
  sellerValidator?: ISellerAssociationValidator,
): SessionService {
  return new SessionService(access, sellerValidator, clock);
}

describe("SessionService", () => {
  it("rejects a missing membership and every non-ACTIVE status", async () => {
    const access = createInMemoryPreTenantAccess();
    let now = AUTH_TIME;
    const sessions = service(access, () => now);
    await expect(
      sessions.createSession({
        userId: USER,
        workspaceId: WORKSPACE,
        authorizationVersion: 1,
        authTime: AUTH_TIME,
      }),
    ).rejects.toThrow(/Membership not found/);

    for (const status of ["INVITED", "SUSPENDED", "DEACTIVATED"] as const) {
      await seed(access, { status });
      await expect(
        sessions.createSession({
          userId: USER,
          workspaceId: WORKSPACE,
          authorizationVersion: 1,
          authTime: AUTH_TIME,
        }),
      ).rejects.toThrow(/not ACTIVE/);
    }
  });

  it("stores an opaque token hash, a stable external id, and a 12 hour absolute expiry", async () => {
    const access = createInMemoryPreTenantAccess();
    let now = AUTH_TIME;
    await seed(access, { authorizationVersion: 7 });
    const created = await service(access, () => now).createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      externalSessionId: "sid_workos_1",
      authorizationVersion: 7,
      authTime: AUTH_TIME,
    });
    expect(created.token).not.toContain(".");
    expect(created.token).not.toMatch(/eyJ/);
    const stored = access.listSessions()[0];
    expect(stored?.tokenHash).toBe(createHash("sha256").update(created.token).digest("hex"));
    expect(stored?.externalSessionId).toBe("sid_workos_1");
    expect(stored?.authorizationVersion).toBe(7);
    expect(stored?.expiresAt.toISOString()).toBe("2026-01-01T12:00:00.000Z");
    expect(stored?.tokenHash).not.toBe(created.token);
  });

  it("refuses provider tokens and a mismatched authorization version", async () => {
    const access = createInMemoryPreTenantAccess();
    await seed(access, { authorizationVersion: 2 });
    const sessions = service(access, () => AUTH_TIME);
    await expect(
      sessions.createSession({
        userId: USER,
        workspaceId: WORKSPACE,
        externalSessionId: "header.payload.sig",
        authorizationVersion: 2,
        authTime: AUTH_TIME,
      }),
    ).rejects.toThrow(/provider token/);
    await expect(
      sessions.createSession({
        userId: USER,
        workspaceId: WORKSPACE,
        authorizationVersion: 9,
        authTime: AUTH_TIME,
      }),
    ).rejects.toThrow(/authorization_version/);
    expect(access.listSessions()).toEqual([]);
  });

  it("issues unique opaque tokens for ACTIVE memberships only", async () => {
    const access = createInMemoryPreTenantAccess();
    await seed(access);
    const sessions = service(access, () => AUTH_TIME);
    const first = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    const second = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    expect(first.token).not.toBe(second.token);
    expect(access.listSessions()).toHaveLength(2);
  });

  it("validates, refreshes idle activity, and reports not_found", async () => {
    const access = createInMemoryPreTenantAccess();
    let now = AUTH_TIME;
    await seed(access, { role: "OPERATOR", authorizationVersion: 3 });
    const sessions = service(access, () => now);
    const created = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 3,
      authTime: AUTH_TIME,
    });
    now = new Date(AUTH_TIME.getTime() + 5 * 60 * 1000);
    const valid = await sessions.validateSession(created.token);
    expect(valid).toMatchObject({
      valid: true,
      context: {
        userId: USER,
        workspaceId: WORKSPACE,
        role: "OPERATOR",
        membershipStatus: "ACTIVE",
        authorizationVersion: 3,
        sessionId: created.sessionId,
        capabilities: ["session.use"],
        scopes: [{ kind: "workspace", workspaceId: WORKSPACE }],
        authAssurance: { level: "session", authTime: AUTH_TIME },
      },
    });
    expect(access.listSessions()[0]?.lastActivityAt.toISOString()).toBe(now.toISOString());
    expect(await sessions.validateSession("missing-token")).toEqual({
      valid: false,
      reason: "not_found",
    });
  });

  it("enforces idle and absolute boundaries and prefers revoked over expired", async () => {
    const access = createInMemoryPreTenantAccess();
    let now = AUTH_TIME;
    await seed(access);
    const sessions = service(access, () => now);
    const created = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });

    now = new Date(AUTH_TIME.getTime() + 30 * 60 * 1000);
    expect((await sessions.validateSession(created.token)).valid).toBe(true);

    now = AUTH_TIME;
    const idle = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    now = new Date(AUTH_TIME.getTime() + 30 * 60 * 1000 + 1);
    expect(await sessions.validateSession(idle.token)).toEqual({
      valid: false,
      reason: "expired",
    });

    now = AUTH_TIME;
    const absolute = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    await access.touchSession(
      absolute.sessionId,
      new Date(AUTH_TIME.getTime() + 12 * HOUR - 60 * 1000),
    );
    now = new Date(AUTH_TIME.getTime() + 12 * HOUR);
    expect((await sessions.validateSession(absolute.token)).valid).toBe(true);
    now = new Date(AUTH_TIME.getTime() + 12 * HOUR + 1);
    expect(await sessions.validateSession(absolute.token)).toEqual({
      valid: false,
      reason: "expired",
    });

    now = AUTH_TIME;
    const revoked = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    await sessions.revokeSession(revoked.token);
    now = new Date(AUTH_TIME.getTime() + 13 * HOUR);
    expect(await sessions.validateSession(revoked.token)).toEqual({
      valid: false,
      reason: "revoked",
    });
  });

  it("fails closed when membership disappears, is suspended, or its version changes", async () => {
    const access = createInMemoryPreTenantAccess();
    const now = AUTH_TIME;
    await seed(access, { authorizationVersion: 1 });
    const sessions = service(access, () => now);
    const created = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    await access.updateMembership({
      userId: USER,
      workspaceId: WORKSPACE,
      role: "ADMIN",
      status: "SUSPENDED",
      authorizationVersion: 1,
    });
    expect(await sessions.validateSession(created.token)).toEqual({
      valid: false,
      reason: "membership_not_active",
    });
    await access.updateMembership({
      userId: USER,
      workspaceId: WORKSPACE,
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 2,
    });
    expect(await sessions.validateSession(created.token)).toEqual({
      valid: false,
      reason: "authorization_version_mismatch",
    });
    await access.reset();
    expect(await sessions.validateSession(created.token)).toEqual({
      valid: false,
      reason: "not_found",
    });
  });

  it("revokes by token and by id idempotently, revokes one user, and deletes only expired rows", async () => {
    const access = createInMemoryPreTenantAccess();
    let now = AUTH_TIME;
    await seed(access);
    await access.insertMembership({
      userId: OTHER_USER,
      workspaceId: WORKSPACE,
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 1,
    });
    const sessions = service(access, () => now);
    const first = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    const second = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: new Date(AUTH_TIME.getTime() - 13 * HOUR),
    });
    const other = await sessions.createSession({
      userId: OTHER_USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    now = new Date(AUTH_TIME.getTime() + 60 * 1000);
    await sessions.revokeSession(first.token);
    await sessions.revokeSession(first.token);
    await sessions.revokeSessionById(other.sessionId);
    await sessions.revokeSessionById(other.sessionId);
    await sessions.revokeSession("missing");
    expect(await sessions.validateSession(first.token)).toEqual({
      valid: false,
      reason: "revoked",
    });
    expect(await sessions.validateSession(other.token)).toEqual({
      valid: false,
      reason: "revoked",
    });

    const kept = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: now,
    });
    await sessions.revokeAllUserSessions(USER);
    expect(await sessions.validateSession(kept.token)).toEqual({ valid: false, reason: "revoked" });
    expect(await sessions.cleanupExpiredSessions()).toBe(1);
    expect(access.listSessions().some((session) => session.id === second.sessionId)).toBe(false);
    expect(access.listSessions().some((session) => session.id === kept.sessionId)).toBe(true);
  });

  it("accepts a future auth_time and fail-closes SELLER without a proven association", async () => {
    const access = createInMemoryPreTenantAccess();
    const future = new Date(AUTH_TIME.getTime() + HOUR);
    await seed(access);
    const sessions = service(access, () => AUTH_TIME);
    const created = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: future,
    });
    expect((await sessions.validateSession(created.token)).valid).toBe(true);

    await seed(access, { role: "SELLER" });
    const deny: ISellerAssociationValidator = {
      async validateSellerAssociation() {
        return false;
      },
    };
    const allow: ISellerAssociationValidator = {
      async validateSellerAssociation() {
        return true;
      },
    };
    await expect(
      service(access, () => AUTH_TIME, deny).createSession({
        userId: USER,
        workspaceId: WORKSPACE,
        authorizationVersion: 1,
        authTime: AUTH_TIME,
      }),
    ).rejects.toThrow(/SELLER/);
    const seller = await service(access, () => AUTH_TIME, allow).createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    expect(seller.token).not.toContain(".");
    const withoutValidator = await service(access, () => AUTH_TIME).createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    const unresolved = await sessions.validateSession(withoutValidator.token);
    expect(unresolved.valid).toBe(true);
    if (unresolved.valid) {
      expect(unresolved.context.capabilities).toEqual([]);
      expect(authorize(unresolved.context, "session.use")).toEqual({
        outcome: "unauthorized",
        reason: "seller_scope_unresolved",
      });
    }
  });

  it("grants seller scope only when the resolver returns one seller id", async () => {
    const access = createInMemoryPreTenantAccess();
    await seed(access, { role: "SELLER" });
    const resolved: ISellerScopeResolver = {
      async resolveSellerScope() {
        return { outcome: "resolved", sellerId: SELLER };
      },
    };
    const ambiguous: ISellerScopeResolver = {
      async resolveSellerScope() {
        return { outcome: "ambiguous" };
      },
    };
    const sessions = new SessionService(access, undefined, () => AUTH_TIME, resolved);
    const created = await sessions.createSession({
      userId: USER,
      workspaceId: WORKSPACE,
      authorizationVersion: 1,
      authTime: AUTH_TIME,
    });
    const valid = await sessions.validateSession(created.token);
    expect(valid.valid).toBe(true);
    if (valid.valid) {
      expect(valid.context.scopes).toEqual([
        { kind: "seller", workspaceId: WORKSPACE, sellerId: SELLER },
      ]);
      expect(authorize(valid.context, "session.use", { sellerId: SELLER }).outcome).toBe("allow");
      expect(authorize(valid.context, "access.membership.read")).toEqual({
        outcome: "unauthorized",
        reason: "missing_capability",
      });
    }
    const denied = new SessionService(access, undefined, () => AUTH_TIME, ambiguous);
    const ambiguousSession = await denied.validateSession(created.token);
    expect(ambiguousSession.valid).toBe(true);
    if (ambiguousSession.valid) {
      expect(authorize(ambiguousSession.context, "session.use")).toEqual({
        outcome: "unauthorized",
        reason: "seller_scope_unresolved",
      });
    }
  });
});
