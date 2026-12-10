/**
 * Identity resolution: WorkOS external ids to ControlPyme User, Workspace, and Membership.
 * Reads go through the pre-tenant port. This module does not import pg or drizzle.
 * Issue #65.
 */

import type { PreTenantAccess } from "@controlpyme/persistence";

export interface ResolvedIdentity {
  userId: string;
  workspaceId: string;
  role: "ADMIN" | "OPERATOR" | "SELLER" | "OWNER" | "ACCOUNTANT";
  membershipStatus: "INVITED" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
  authorizationVersion: number;
}

export class IdentityResolutionError extends Error {
  constructor(
    message: string,
    public readonly reason:
      "user_not_found" | "workspace_not_found" | "membership_not_found" | "ambiguous_mapping",
  ) {
    super(message);
    this.name = "IdentityResolutionError";
  }
}

export class IdentityResolutionService {
  constructor(private readonly access: PreTenantAccess) {}

  async resolveIdentity(
    workosUserId: string,
    workosOrganizationId: string,
  ): Promise<ResolvedIdentity> {
    const users = await this.access.findUsersByWorkosUserId(workosUserId);
    if (users.length === 0) {
      throw new IdentityResolutionError(
        `User not found for WorkOS user_id: ${workosUserId}`,
        "user_not_found",
      );
    }
    if (users.length > 1) {
      throw new IdentityResolutionError(
        `Ambiguous user mapping for WorkOS user_id: ${workosUserId}`,
        "ambiguous_mapping",
      );
    }
    const resolvedUser = users[0];
    if (resolvedUser === undefined) {
      throw new IdentityResolutionError(
        `User not found for WorkOS user_id: ${workosUserId}`,
        "user_not_found",
      );
    }

    const workspaces = await this.access.findWorkspacesByWorkosOrganizationId(workosOrganizationId);
    if (workspaces.length === 0) {
      throw new IdentityResolutionError(
        `Workspace not found for WorkOS organization_id: ${workosOrganizationId}`,
        "workspace_not_found",
      );
    }
    if (workspaces.length > 1) {
      throw new IdentityResolutionError(
        `Ambiguous workspace mapping for WorkOS organization_id: ${workosOrganizationId}`,
        "ambiguous_mapping",
      );
    }
    const resolvedWorkspace = workspaces[0];
    if (resolvedWorkspace === undefined) {
      throw new IdentityResolutionError(
        `Workspace not found for WorkOS organization_id: ${workosOrganizationId}`,
        "workspace_not_found",
      );
    }

    const membership = await this.access.findMembership(resolvedUser.id, resolvedWorkspace.id);
    if (!membership) {
      throw new IdentityResolutionError(
        `Membership not found for user ${resolvedUser.id} in workspace ${resolvedWorkspace.id}`,
        "membership_not_found",
      );
    }

    return {
      userId: resolvedUser.id,
      workspaceId: resolvedWorkspace.id,
      role: membership.role,
      membershipStatus: membership.status,
      authorizationVersion: membership.authorizationVersion,
    };
  }
}
