import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createInMemoryPreTenantAccess } from "./pre-tenant-access.js";

const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const ADMIN = "11111111-1111-4111-8111-111111111111";
const OTHER = "33333333-3333-4333-8333-333333333333";

describe("workspace invitations", () => {
  it("keeps the invitation functions behind the auth definer", () => {
    const sql = readFileSync(
      new URL("../migrations/0020_workspace_invitation_functions.sql", import.meta.url),
      "utf8",
    );
    expect(sql).toContain("SECURITY DEFINER");
    expect(sql).toContain("last_active_admin");
    expect(sql).toContain("FROM parties.seller");
    expect(sql).toContain("OWNER TO controlpyme_auth_definer");
    expect(
      readFileSync(
        new URL("../migrations/0019_workspace_invitations.sql", import.meta.url),
        "utf8",
      ),
    ).toContain('ALTER TABLE "access"."workspace_invitation" FORCE ROW LEVEL SECURITY;');
  });

  it("creates, accepts and refuses to remove the last active admin", async () => {
    const access = createInMemoryPreTenantAccess();
    await access.insertWorkspace({
      id: WORKSPACE,
      name: "Trazzo",
      workosOrganizationId: "org_1",
    });
    await access.insertUser({
      id: ADMIN,
      workosUserId: "user_admin",
      email: "juan@example.com",
      name: "Juan",
    });
    await access.insertMembership({
      userId: ADMIN,
      workspaceId: WORKSPACE,
      role: "ADMIN",
      status: "ACTIVE",
      authorizationVersion: 1,
    });

    const created = await access.createWorkspaceInvitation({
      id: OTHER,
      workspaceId: WORKSPACE,
      email: " Sofia@Example.com ",
      displayName: "Sofía",
      role: "ACCOUNTANT",
      workosInvitationId: "local-1",
      invitedByUserId: ADMIN,
    });
    expect(created.ok).toBe(true);
    const duplicate = await access.createWorkspaceInvitation({
      id: "44444444-4444-4444-8444-444444444444",
      workspaceId: WORKSPACE,
      email: "sofia@example.com",
      role: "SELLER",
      workosInvitationId: "local-2",
      invitedByUserId: ADMIN,
    });
    expect(duplicate).toEqual({ ok: false, conflict: "exists" });

    const accepted = await access.acceptPendingInvitation({
      userId: "55555555-5555-4555-8555-555555555555",
      workosUserId: "user_sofia",
      email: "sofia@example.com",
      name: "Sofía",
      workosOrganizationId: "org_1",
    });
    expect(accepted).toMatchObject({ role: "ACCOUNTANT", status: "ACTIVE" });
    const again = await access.acceptPendingInvitation({
      userId: "66666666-6666-4666-8666-666666666666",
      workosUserId: "user_sofia",
      email: "sofia@example.com",
      name: "Sofía",
      workosOrganizationId: "org_1",
    });
    expect(again).toBeNull();

    const demote = await access.setWorkspaceMemberRole(WORKSPACE, ADMIN, "ACCOUNTANT");
    expect(demote).toEqual({ ok: false, conflict: "last_active_admin" });
    const suspend = await access.setWorkspaceMemberStatus(WORKSPACE, ADMIN, "SUSPENDED");
    expect(suspend).toEqual({ ok: false, conflict: "last_active_admin" });
    const seller = await access.setWorkspaceMemberRole(WORKSPACE, accepted?.userId ?? "", "SELLER");
    expect(seller).toEqual({ ok: false, conflict: "active_seller_without_association" });
    access.linkSeller(WORKSPACE, accepted?.userId ?? "");
    const linked = await access.setWorkspaceMemberRole(WORKSPACE, accepted?.userId ?? "", "SELLER");
    expect(linked.ok).toBe(true);
  });
});
