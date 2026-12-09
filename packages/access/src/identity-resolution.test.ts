import { describe, expect, it } from "vitest";
import { createInMemoryPreTenantAccess } from "@controlpyme/persistence";
import { IdentityResolutionError, IdentityResolutionService } from "./identity-resolution.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";

describe("IdentityResolutionService", () => {
  it("resolves one user, workspace, and membership, including a non-active status", async () => {
    const access = createInMemoryPreTenantAccess();
    await access.insertWorkspace({ id: WORKSPACE, name: "Acme", workosOrganizationId: "org_1" });
    await access.insertUser({
      id: USER,
      workosUserId: "user_1",
      email: "ada@example.com",
      name: "Ada",
    });
    await access.insertMembership({
      userId: USER,
      workspaceId: WORKSPACE,
      role: "OWNER",
      status: "INVITED",
      authorizationVersion: 6,
    });
    const resolved = await new IdentityResolutionService(access).resolveIdentity("user_1", "org_1");
    expect(resolved).toEqual({
      userId: USER,
      workspaceId: WORKSPACE,
      role: "OWNER",
      membershipStatus: "INVITED",
      authorizationVersion: 6,
    });
  });

  it("fails closed when the user, workspace, or membership is missing or ambiguous", async () => {
    const access = createInMemoryPreTenantAccess();
    const service = new IdentityResolutionService(access);
    await expect(service.resolveIdentity("missing", "org_1")).rejects.toMatchObject({
      reason: "user_not_found",
    });

    await access.insertUser({
      id: USER,
      workosUserId: "user_1",
      email: "ada@example.com",
      name: "Ada",
    });
    await access.insertUser({
      id: "44444444-4444-4444-8444-444444444444",
      workosUserId: "user_1",
      email: "other@example.com",
      name: "Other",
    });
    await expect(service.resolveIdentity("user_1", "org_1")).rejects.toBeInstanceOf(
      IdentityResolutionError,
    );
    await expect(service.resolveIdentity("user_1", "org_1")).rejects.toMatchObject({
      reason: "ambiguous_mapping",
    });

    await access.reset();
    await access.insertUser({
      id: USER,
      workosUserId: "user_1",
      email: "ada@example.com",
      name: "Ada",
    });
    await expect(service.resolveIdentity("user_1", "org_1")).rejects.toMatchObject({
      reason: "workspace_not_found",
    });

    await access.insertWorkspace({ id: WORKSPACE, name: "Acme", workosOrganizationId: "org_1" });
    await access.insertWorkspace({
      id: "55555555-5555-4555-8555-555555555555",
      name: "Other",
      workosOrganizationId: "org_1",
    });
    await expect(service.resolveIdentity("user_1", "org_1")).rejects.toMatchObject({
      reason: "ambiguous_mapping",
    });

    await access.reset();
    await access.insertUser({
      id: USER,
      workosUserId: "user_1",
      email: "ada@example.com",
      name: "Ada",
    });
    await access.insertWorkspace({ id: WORKSPACE, name: "Acme", workosOrganizationId: "org_1" });
    await expect(service.resolveIdentity("user_1", "org_1")).rejects.toMatchObject({
      reason: "membership_not_found",
    });
  });
});
