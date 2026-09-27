/**
 * Identity resolution service: WorkOS external IDs -> ControlPyme internal IDs.
 * Issue #65 security review finding 1.
 * Maps WorkOS user_id/organization_id to persisted User/Workspace/Membership.
 */

import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq, and } from "drizzle-orm";
import { user, workspace, membership } from "@controlpyme/persistence";

/**
 * Resolved identity from WorkOS authentication.
 */
export interface ResolvedIdentity {
  userId: string;
  workspaceId: string;
  role: "ADMIN" | "OPERATOR" | "SELLER" | "OWNER";
  membershipStatus: "INVITED" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
  authorizationVersion: number;
}

/**
 * Identity resolution errors (fail closed).
 */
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

/**
 * Identity resolution service.
 * Resolves WorkOS external IDs to internal ControlPyme entities.
 */
export class IdentityResolutionService {
  constructor(private readonly db: NodePgDatabase<any>) {}

  /**
   * Resolve WorkOS user_id + organization_id to ControlPyme User/Workspace/Membership.
   * Fails closed on missing or ambiguous mappings.
   */
  async resolveIdentity(
    workosUserId: string,
    workosOrganizationId: string,
  ): Promise<ResolvedIdentity> {
    // Step 1: Resolve WorkOS user_id -> ControlPyme User
    const users = await this.db
      .select()
      .from(user)
      .where(eq(user.workosUserId, workosUserId))
      .limit(2); // Detect ambiguous (should be impossible with unique constraint, but explicit)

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

    const resolvedUser = users[0]!; // Safe after length checks

    // Step 2: Resolve WorkOS organization_id -> ControlPyme Workspace
    const workspaces = await this.db
      .select()
      .from(workspace)
      .where(eq(workspace.workosOrganizationId, workosOrganizationId))
      .limit(2);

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

    const resolvedWorkspace = workspaces[0]!; // Safe after length checks

    // Step 3: Load Membership(user, workspace)
    const memberships = await this.db
      .select()
      .from(membership)
      .where(
        and(
          eq(membership.userId, resolvedUser.id),
          eq(membership.workspaceId, resolvedWorkspace.id),
        ),
      )
      .limit(1);

    if (memberships.length === 0) {
      throw new IdentityResolutionError(
        `Membership not found for user ${resolvedUser.id} in workspace ${resolvedWorkspace.id}`,
        "membership_not_found",
      );
    }

    const resolvedMembership = memberships[0]!; // Safe after length check

    // Return resolved identity with actual authorization_version from DB
    return {
      userId: resolvedUser.id,
      workspaceId: resolvedWorkspace.id,
      role: resolvedMembership.role,
      membershipStatus: resolvedMembership.status,
      authorizationVersion: resolvedMembership.authorizationVersion,
    };
  }
}
