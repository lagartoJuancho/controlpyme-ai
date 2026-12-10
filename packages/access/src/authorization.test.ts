import { describe, expect, it } from "vitest";
import {
  AccessDeniedError,
  assertAuthorized,
  authorize,
  bindRequestWorkspace,
  buildActorContext,
  DomainValidationError,
  revalidateActor,
  toActorView,
  type ActorContextInput,
} from "./authorization.js";
import { foundationCapabilities, type MembershipRole } from "./types.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const SELLER = "44444444-4444-4444-8444-444444444444";
const AUTH_TIME = new Date("2026-01-01T00:00:00.000Z");

const GRANTS: Record<MembershipRole, readonly string[]> = {
  ADMIN: [...foundationCapabilities],
  OPERATOR: ["session.use"],
  OWNER: ["session.use"],
  SELLER: ["session.use"],
  ACCOUNTANT: ["session.use"],
};

function input(overrides: Partial<ActorContextInput> = {}): ActorContextInput {
  return {
    userId: USER,
    workspaceId: WORKSPACE,
    role: "ADMIN",
    membershipStatus: "ACTIVE",
    authorizationVersion: 4,
    sessionId: "55555555-5555-4555-8555-555555555555",
    authTime: AUTH_TIME,
    sellerScope: null,
    ...overrides,
  };
}

describe("authorization matrix", () => {
  it("grants only the closed foundation set and ignores the role name at decision time", () => {
    for (const role of ["ADMIN", "OPERATOR", "OWNER", "SELLER", "ACCOUNTANT"] as const) {
      const actor = buildActorContext(
        input({
          role,
          sellerScope: role === "SELLER" ? { outcome: "resolved", sellerId: SELLER } : null,
        }),
      );
      for (const capability of foundationCapabilities) {
        const decision = authorize(actor, capability);
        if (GRANTS[role].includes(capability)) {
          expect(decision).toEqual({ outcome: "allow" });
        } else {
          expect(decision).toEqual({ outcome: "unauthorized", reason: "missing_capability" });
        }
      }
      expect(authorize(actor, "sale.create")).toEqual({
        outcome: "unauthorized",
        reason: "unknown_capability",
      });
      expect(authorize(actor, "*")).toEqual({
        outcome: "unauthorized",
        reason: "unknown_capability",
      });
    }

    const admin = buildActorContext(input());
    expect(authorize({ ...admin, capabilities: [] }, "session.use")).toEqual({
      outcome: "unauthorized",
      reason: "missing_capability",
    });
    const operator = buildActorContext(input({ role: "OPERATOR" }));
    expect(
      authorize(
        { ...operator, capabilities: ["access.membership.mutate"] },
        "access.membership.mutate",
      ).outcome,
    ).toBe("allow");
  });

  it("fails closed for inactive membership, unresolved seller scope and a foreign seller", () => {
    for (const membershipStatus of ["INVITED", "SUSPENDED", "DEACTIVATED"] as const) {
      const inactive = buildActorContext(input({ membershipStatus }));
      expect(inactive.capabilities).toEqual([]);
      expect(authorize(inactive, "session.use")).toEqual({
        outcome: "unauthorized",
        reason: "membership_inactive",
      });
    }

    for (const sellerScope of [
      { outcome: "absent" as const },
      { outcome: "ambiguous" as const },
      { outcome: "resolved" as const, sellerId: "not-a-seller" },
    ]) {
      const unresolved = buildActorContext(input({ role: "SELLER", sellerScope }));
      expect(unresolved.capabilities).toEqual([]);
      expect(authorize(unresolved, "session.use")).toEqual({
        outcome: "unauthorized",
        reason: "seller_scope_unresolved",
      });
      expect(authorize(unresolved, "not-a-capability")).toEqual({
        outcome: "unauthorized",
        reason: "unknown_capability",
      });
    }

    const seller = buildActorContext(
      input({
        role: "SELLER",
        sellerScope: { outcome: "resolved", sellerId: SELLER.toUpperCase() },
      }),
    );
    expect(seller.scopes).toEqual([{ kind: "seller", workspaceId: WORKSPACE, sellerId: SELLER }]);
    expect(authorize(seller, "session.use", { sellerId: SELLER }).outcome).toBe("allow");
    expect(authorize(seller, "session.use", { sellerId: OTHER })).toEqual({
      outcome: "unauthorized",
      reason: "missing_scope",
    });
    expect(authorize(seller, "session.use", { sellerId: "seller-name" })).toEqual({
      outcome: "unauthorized",
      reason: "missing_scope",
    });
    expect(authorize(seller, "access.membership.mutate")).toEqual({
      outcome: "unauthorized",
      reason: "missing_capability",
    });
  });

  it("rejects a conflicting or malformed workspace and a stale authorization version", () => {
    const actor = buildActorContext(input());
    expect(authorize(actor, "session.use", { workspaceId: WORKSPACE }).outcome).toBe("allow");
    expect(authorize(actor, "session.use", { workspaceId: OTHER })).toEqual({
      outcome: "unauthorized",
      reason: "workspace_conflict",
    });
    expect(authorize(actor, "session.use", { workspaceId: "workspace-from-the-query" })).toEqual({
      outcome: "domain_invalid",
      reason: "workspace_id_malformed",
    });
    expect(authorize(actor, "session.use", { sellerId: SELLER }).outcome).toBe("allow");

    expect(bindRequestWorkspace(actor, [])).toEqual({ outcome: "allow" });
    expect(bindRequestWorkspace(actor, [undefined, null, "", "  "])).toEqual({ outcome: "allow" });
    expect(bindRequestWorkspace(actor, [WORKSPACE.toUpperCase()]).outcome).toBe("allow");
    expect(bindRequestWorkspace(actor, [WORKSPACE, WORKSPACE])).toEqual({ outcome: "allow" });
    expect(bindRequestWorkspace(actor, [OTHER])).toEqual({
      outcome: "unauthorized",
      reason: "workspace_conflict",
    });
    expect(bindRequestWorkspace(actor, [WORKSPACE, OTHER])).toEqual({
      outcome: "domain_invalid",
      reason: "workspace_id_ambiguous",
    });
    expect(bindRequestWorkspace(actor, ["nope"])).toEqual({
      outcome: "domain_invalid",
      reason: "workspace_id_malformed",
    });
    expect(bindRequestWorkspace(actor, [1])).toEqual({
      outcome: "domain_invalid",
      reason: "workspace_id_malformed",
    });

    expect(revalidateActor(actor, { status: "ACTIVE", authorizationVersion: 4 })).toEqual({
      outcome: "allow",
    });
    expect(revalidateActor(actor, { status: "ACTIVE", authorizationVersion: 5 })).toEqual({
      outcome: "unauthorized",
      reason: "stale_authorization",
    });
    expect(revalidateActor(actor, null)).toEqual({
      outcome: "unauthorized",
      reason: "membership_inactive",
    });
    expect(revalidateActor(actor, { status: "SUSPENDED", authorizationVersion: 4 })).toEqual({
      outcome: "unauthorized",
      reason: "membership_inactive",
    });

    expect(() => assertAuthorized(actor, "sale.create")).toThrow(AccessDeniedError);
    expect(() => assertAuthorized(actor, "session.use", { workspaceId: "bad" })).toThrow(
      DomainValidationError,
    );
    expect(() => assertAuthorized(actor, "session.use")).not.toThrow();
  });

  it("projects a JSON view without treating auth assurance as MFA", () => {
    const actor = buildActorContext(input());
    expect(actor.membership).toEqual({ userId: USER, workspaceId: WORKSPACE });
    expect(actor.session).toEqual({ sessionId: actor.sessionId });
    expect(actor.authAssurance).toEqual({ level: "session", authTime: AUTH_TIME });
    expect(toActorView(actor).authAssurance).toEqual({
      level: "session",
      authTime: "2026-01-01T00:00:00.000Z",
    });
  });
});
