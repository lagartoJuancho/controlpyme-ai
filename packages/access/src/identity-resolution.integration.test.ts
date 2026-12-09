import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createHarnessPreTenantAccess, type PreTenantHandle } from "@controlpyme/persistence";
import { IdentityResolutionService } from "./identity-resolution.js";

describe("IdentityResolutionService PostgreSQL 18", () => {
  let access: PreTenantHandle | undefined;

  afterEach(async () => {
    await access?.close();
    access = undefined;
  });

  it("resolves a persisted identity and fails closed when a row is missing", async () => {
    const db = createHarnessPreTenantAccess();
    access = db;
    await db.reset();
    const userId = randomUUID();
    const workspaceId = randomUUID();
    const service = new IdentityResolutionService(db);

    await expect(
      service.resolveIdentity(`user_${userId}`, `org_${workspaceId}`),
    ).rejects.toMatchObject({
      reason: "user_not_found",
    });

    await db.insertUser({
      id: userId,
      workosUserId: `user_${userId}`,
      email: "ada@example.com",
      name: "Ada",
    });
    await expect(
      service.resolveIdentity(`user_${userId}`, `org_${workspaceId}`),
    ).rejects.toMatchObject({
      reason: "workspace_not_found",
    });

    await db.insertWorkspace({
      id: workspaceId,
      name: "Acme",
      workosOrganizationId: `org_${workspaceId}`,
    });
    await expect(
      service.resolveIdentity(`user_${userId}`, `org_${workspaceId}`),
    ).rejects.toMatchObject({
      reason: "membership_not_found",
    });

    await db.insertMembership({
      userId,
      workspaceId,
      role: "OPERATOR",
      status: "INVITED",
      authorizationVersion: 8,
    });
    expect(await service.resolveIdentity(`user_${userId}`, `org_${workspaceId}`)).toEqual({
      userId,
      workspaceId,
      role: "OPERATOR",
      membershipStatus: "INVITED",
      authorizationVersion: 8,
    });
  });
});
