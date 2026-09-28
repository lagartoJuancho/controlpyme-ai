/**
 * Membership lifecycle mutation service (EP-14-004 / #86).
 *
 * Implements state transitions (INVITED/ACTIVE/SUSPENDED/DEACTIVATED) with
 * domain invariants:
 * - SUSPENDED → ACTIVE only via explicit reactivation
 * - DEACTIVATED cannot return directly to ACTIVE (must go through INVITED)
 * - At least one ACTIVE ADMIN per workspace (concurrent-safe)
 * - Material role/status changes increment authorization_version in same transaction
 * - Rejection/no-op does not increment version
 * - INVITED SELLER allowed; ACTIVE SELLER requires exactly one Seller association
 * - Seller association validation via port (fails closed when not satisfied)
 *
 * Baseline: D-ARCH-272, G3-3, G3-4, G3-6, G3-7.
 *
 * Out of scope: WorkOS, sessions, ActorContext, RLS, MFA, UI, financial rules.
 */

import type { membershipRoleEnum, membershipStatusEnum } from "./schema/access-identity.js";
import { advanceMembershipAuthorizationVersion } from "./client.js";
import type { Queryable } from "./locking/transaction.js";

export type MembershipRole = (typeof membershipRoleEnum.enumValues)[number];
export type MembershipStatus = (typeof membershipStatusEnum.enumValues)[number];

/**
 * Port: Seller association validation (EP-14-008 deferred).
 *
 * ACTIVE SELLER requires exactly one valid Seller association in the same workspace.
 * Since Seller/Party table doesn't exist yet (belongs to EP-14-008), this port
 * models the contract explicitly. The implementation will fail closed until
 * EP-14-008 provides the canonical Seller persistence.
 */
export type SellerAssociationValidator = {
  /**
   * Verify that the user has exactly one active Seller association in the workspace.
   *
   * @returns true if exactly one valid association exists, false otherwise
   * @throws Never throws; returns false for any violation or error
   */
  hasExactlyOneActiveSellerAssociation(
    txn: Queryable,
    workspaceId: string,
    userId: string,
  ): Promise<boolean>;
};

/**
 * Domain conflict reasons for rejected mutations.
 */
export type MembershipMutationConflict =
  | "LAST_ACTIVE_ADMIN" // Cannot remove/suspend/deactivate the last ACTIVE ADMIN
  | "INVALID_TRANSITION" // State transition not allowed by lifecycle rules
  | "ACTIVE_SELLER_WITHOUT_ASSOCIATION"; // ACTIVE SELLER without exactly one Seller association

/**
 * Result of a mutation operation.
 */
export type MembershipMutationResult =
  | { success: true; newAuthorizationVersion: number }
  | { success: false; conflict: MembershipMutationConflict };

/**
 * Update role for an existing Membership.
 *
 * Material change increments authorization_version in the same transaction.
 * No-op (same role) does not increment version.
 *
 * Validates:
 * - Last ACTIVE ADMIN invariant (concurrent-safe)
 * - ACTIVE SELLER requires Seller association (via port)
 *
 * @param txn - Transaction-bound client
 * @param sellerValidator - Seller association validation port
 * @param workspaceId - Target workspace
 * @param userId - Target user
 * @param newRole - Desired role
 * @returns Mutation result with new version or conflict reason
 */
export async function updateMembershipRole(
  txn: Queryable,
  sellerValidator: SellerAssociationValidator,
  workspaceId: string,
  userId: string,
  newRole: MembershipRole,
): Promise<MembershipMutationResult> {
  // Load current membership with row lock
  const current = await txn.query(
    `
    SELECT role, status, authorization_version
    FROM access.membership
    WHERE workspace_id = $1 AND user_id = $2
    FOR UPDATE
    `,
    [workspaceId, userId],
  );

  if (current.rowCount === 0) {
    throw new Error(`Membership not found for workspace ${workspaceId} and user ${userId}`);
  }

  const row = current.rows[0] as {
    role: MembershipRole;
    status: MembershipStatus;
    authorization_version: number;
  };

  // No-op: same role
  if (row.role === newRole) {
    return { success: true, newAuthorizationVersion: row.authorization_version };
  }

  // Check ACTIVE SELLER association requirement (G3-3)
  if (newRole === "SELLER" && row.status === "ACTIVE") {
    const hasAssociation = await sellerValidator.hasExactlyOneActiveSellerAssociation(
      txn,
      workspaceId,
      userId,
    );
    if (!hasAssociation) {
      return { success: false, conflict: "ACTIVE_SELLER_WITHOUT_ASSOCIATION" };
    }
  }

  // Check last ACTIVE ADMIN invariant when demoting from ADMIN (G3-4)
  if (row.role === "ADMIN" && row.status === "ACTIVE") {
    const adminCount = await lockWorkspaceAndCountActiveAdmins(txn, workspaceId);
    if (adminCount <= 1) {
      return { success: false, conflict: "LAST_ACTIVE_ADMIN" };
    }
  }

  // Material change: update role and increment authorization_version
  const newVersion = await advanceMembershipAuthorizationVersion(txn, workspaceId, userId);

  await txn.query(
    `
    UPDATE access.membership
    SET role = $3
    WHERE workspace_id = $1 AND user_id = $2
    `,
    [workspaceId, userId, newRole],
  );

  return { success: true, newAuthorizationVersion: newVersion };
}

/**
 * Update status for an existing Membership.
 *
 * Enforces lifecycle transition rules:
 * - SUSPENDED → ACTIVE only via explicit reactivation (allowed)
 * - DEACTIVATED → ACTIVE not allowed (must go through INVITED)
 * - Any status → SUSPENDED allowed (preserves Membership and history, G3-6)
 * - Any status → DEACTIVATED allowed
 * - INVITED → ACTIVE allowed
 *
 * Material change increments authorization_version in the same transaction.
 * No-op (same status) does not increment version.
 *
 * Validates:
 * - Last ACTIVE ADMIN invariant (concurrent-safe, G3-4)
 * - ACTIVE SELLER requires Seller association (G3-3)
 *
 * @param txn - Transaction-bound client
 * @param sellerValidator - Seller association validation port
 * @param workspaceId - Target workspace
 * @param userId - Target user
 * @param newStatus - Desired status
 * @returns Mutation result with new version or conflict reason
 */
export async function updateMembershipStatus(
  txn: Queryable,
  sellerValidator: SellerAssociationValidator,
  workspaceId: string,
  userId: string,
  newStatus: MembershipStatus,
): Promise<MembershipMutationResult> {
  // Load current membership with row lock
  const current = await txn.query(
    `
    SELECT role, status, authorization_version
    FROM access.membership
    WHERE workspace_id = $1 AND user_id = $2
    FOR UPDATE
    `,
    [workspaceId, userId],
  );

  if (current.rowCount === 0) {
    throw new Error(`Membership not found for workspace ${workspaceId} and user ${userId}`);
  }

  const row = current.rows[0] as {
    role: MembershipRole;
    status: MembershipStatus;
    authorization_version: number;
  };

  // No-op: same status
  if (row.status === newStatus) {
    return { success: true, newAuthorizationVersion: row.authorization_version };
  }

  // Validate transition (generic status update rejects privileged transitions)
  const transitionAllowed = isGenericTransitionAllowed(row.status, newStatus);
  if (!transitionAllowed) {
    return { success: false, conflict: "INVALID_TRANSITION" };
  }

  // Check ACTIVE SELLER association requirement (G3-3)
  if (row.role === "SELLER" && newStatus === "ACTIVE") {
    const hasAssociation = await sellerValidator.hasExactlyOneActiveSellerAssociation(
      txn,
      workspaceId,
      userId,
    );
    if (!hasAssociation) {
      return { success: false, conflict: "ACTIVE_SELLER_WITHOUT_ASSOCIATION" };
    }
  }

  // Check last ACTIVE ADMIN invariant when leaving ACTIVE (G3-4)
  if (row.role === "ADMIN" && row.status === "ACTIVE" && newStatus !== "ACTIVE") {
    const adminCount = await lockWorkspaceAndCountActiveAdmins(txn, workspaceId);
    if (adminCount <= 1) {
      return { success: false, conflict: "LAST_ACTIVE_ADMIN" };
    }
  }

  // Material change: update status and increment authorization_version
  const newVersion = await advanceMembershipAuthorizationVersion(txn, workspaceId, userId);

  await txn.query(
    `
    UPDATE access.membership
    SET status = $3
    WHERE workspace_id = $1 AND user_id = $2
    `,
    [workspaceId, userId, newStatus],
  );

  return { success: true, newAuthorizationVersion: newVersion };
}

/**
 * Update both role and status atomically.
 *
 * Validates all invariants for the target state combination.
 * authorization_version is incremented exactly once if any material change occurs.
 *
 * @param txn - Transaction-bound client
 * @param sellerValidator - Seller association validation port
 * @param workspaceId - Target workspace
 * @param userId - Target user
 * @param newRole - Desired role
 * @param newStatus - Desired status
 * @returns Mutation result with new version or conflict reason
 */
export async function updateMembershipRoleAndStatus(
  txn: Queryable,
  sellerValidator: SellerAssociationValidator,
  workspaceId: string,
  userId: string,
  newRole: MembershipRole,
  newStatus: MembershipStatus,
): Promise<MembershipMutationResult> {
  // Load current membership with row lock
  const current = await txn.query(
    `
    SELECT role, status, authorization_version
    FROM access.membership
    WHERE workspace_id = $1 AND user_id = $2
    FOR UPDATE
    `,
    [workspaceId, userId],
  );

  if (current.rowCount === 0) {
    throw new Error(`Membership not found for workspace ${workspaceId} and user ${userId}`);
  }

  const row = current.rows[0] as {
    role: MembershipRole;
    status: MembershipStatus;
    authorization_version: number;
  };

  // No-op: same role and status
  const isMaterialChange = row.role !== newRole || row.status !== newStatus;
  if (!isMaterialChange) {
    return { success: true, newAuthorizationVersion: row.authorization_version };
  }

  // Validate transition if status changes (generic update rejects privileged transitions)
  if (row.status !== newStatus) {
    const transitionAllowed = isGenericTransitionAllowed(row.status, newStatus);
    if (!transitionAllowed) {
      return { success: false, conflict: "INVALID_TRANSITION" };
    }
  }

  // Check ACTIVE SELLER association requirement (G3-3)
  if (newRole === "SELLER" && newStatus === "ACTIVE") {
    const hasAssociation = await sellerValidator.hasExactlyOneActiveSellerAssociation(
      txn,
      workspaceId,
      userId,
    );
    if (!hasAssociation) {
      return { success: false, conflict: "ACTIVE_SELLER_WITHOUT_ASSOCIATION" };
    }
  }

  // Check last ACTIVE ADMIN invariant (G3-4)
  // Triggered when currently ACTIVE ADMIN and either role or status changes away from that
  if (row.role === "ADMIN" && row.status === "ACTIVE") {
    const leavingActiveAdmin = newRole !== "ADMIN" || newStatus !== "ACTIVE";
    if (leavingActiveAdmin) {
      const adminCount = await lockWorkspaceAndCountActiveAdmins(txn, workspaceId);
      if (adminCount <= 1) {
        return { success: false, conflict: "LAST_ACTIVE_ADMIN" };
      }
    }
  }

  // Material change: update role/status and increment authorization_version exactly once
  const newVersion = await advanceMembershipAuthorizationVersion(txn, workspaceId, userId);

  await txn.query(
    `
    UPDATE access.membership
    SET role = $3, status = $4
    WHERE workspace_id = $1 AND user_id = $2
    `,
    [workspaceId, userId, newRole, newStatus],
  );

  return { success: true, newAuthorizationVersion: newVersion };
}

/**
 * Validate state transition for generic updateMembershipStatus.
 *
 * Generic status updates allow:
 * - Any → INVITED (except privileged DEACTIVATED→INVITED via reinviteMembership)
 * - INVITED → ACTIVE
 * - ACTIVE → SUSPENDED
 * - ACTIVE → DEACTIVATED
 * - SUSPENDED → DEACTIVATED
 *
 * Forbidden (require explicit lifecycle Commands):
 * - SUSPENDED → ACTIVE (use reactivateMembership)
 * - DEACTIVATED → INVITED (use reinviteMembership)
 * - DEACTIVATED → ACTIVE (must go through INVITED)
 * - DEACTIVATED → SUSPENDED
 * - INVITED → SUSPENDED
 * - INVITED → DEACTIVATED
 *
 * @param from - Current status
 * @param to - Target status
 * @returns true if transition is allowed for generic status update
 */
function isGenericTransitionAllowed(from: MembershipStatus, to: MembershipStatus): boolean {
  if (from === to) return true;

  switch (from) {
    case "INVITED":
      return to === "ACTIVE";
    case "ACTIVE":
      return to === "INVITED" || to === "SUSPENDED" || to === "DEACTIVATED";
    case "SUSPENDED":
      // SUSPENDED → ACTIVE requires explicit reactivateMembership
      return to === "INVITED" || to === "DEACTIVATED";
    case "DEACTIVATED":
      // DEACTIVATED → INVITED requires explicit reinviteMembership
      return false;
    default:
      return false;
  }
}

/**
 * Lock workspace row and count ACTIVE ADMINs.
 *
 * Acquires workspace-level serialization via `SELECT ... FOR UPDATE` on the
 * canonical workspace row before evaluating/mutating Membership state.
 * This ensures deterministic last-ADMIN protection under concurrency.
 *
 * @param txn - Transaction-bound client
 * @param workspaceId - Target workspace
 * @returns Number of ACTIVE ADMIN memberships
 */
async function lockWorkspaceAndCountActiveAdmins(
  txn: Queryable,
  workspaceId: string,
): Promise<number> {
  // Lock the workspace row for serialization (D-ARCH-272, G3-4)
  await txn.query(
    `
    SELECT id
    FROM access.workspace
    WHERE id = $1
    FOR UPDATE
    `,
    [workspaceId],
  );

  // Count ACTIVE ADMINs (aggregate cannot use FOR UPDATE)
  const result = await txn.query(
    `
    SELECT COUNT(*) as count
    FROM access.membership
    WHERE workspace_id = $1
      AND role = 'ADMIN'
      AND status = 'ACTIVE'
    `,
    [workspaceId],
  );

  const row = result.rows[0] as { count: string };
  return parseInt(row.count, 10);
}

/**
 * Explicit reactivation: SUSPENDED → ACTIVE.
 *
 * Privileged lifecycle Command for explicit reactivation (B3, #86).
 * Generic updateMembershipStatus rejects SUSPENDED→ACTIVE to ensure this
 * explicit path is always used.
 *
 * Validates:
 * - Current status is SUSPENDED
 * - ACTIVE SELLER requires association (G3-3)
 *
 * @param txn - Transaction-bound client
 * @param sellerValidator - Seller association validation port
 * @param workspaceId - Target workspace
 * @param userId - Target user
 * @returns Mutation result with new version or conflict reason
 */
export async function reactivateMembership(
  txn: Queryable,
  sellerValidator: SellerAssociationValidator,
  workspaceId: string,
  userId: string,
): Promise<MembershipMutationResult> {
  // Load current membership with row lock
  const current = await txn.query(
    `
    SELECT role, status, authorization_version
    FROM access.membership
    WHERE workspace_id = $1 AND user_id = $2
    FOR UPDATE
    `,
    [workspaceId, userId],
  );

  if (current.rowCount === 0) {
    throw new Error(`Membership not found for workspace ${workspaceId} and user ${userId}`);
  }

  const row = current.rows[0] as {
    role: MembershipRole;
    status: MembershipStatus;
    authorization_version: number;
  };

  // Reactivation only from SUSPENDED
  if (row.status !== "SUSPENDED") {
    return { success: false, conflict: "INVALID_TRANSITION" };
  }

  // Check ACTIVE SELLER association requirement (G3-3)
  if (row.role === "SELLER") {
    const hasAssociation = await sellerValidator.hasExactlyOneActiveSellerAssociation(
      txn,
      workspaceId,
      userId,
    );
    if (!hasAssociation) {
      return { success: false, conflict: "ACTIVE_SELLER_WITHOUT_ASSOCIATION" };
    }
  }

  // Material change: update status and increment authorization_version
  const newVersion = await advanceMembershipAuthorizationVersion(txn, workspaceId, userId);

  await txn.query(
    `
    UPDATE access.membership
    SET status = 'ACTIVE'
    WHERE workspace_id = $1 AND user_id = $2
    `,
    [workspaceId, userId],
  );

  return { success: true, newAuthorizationVersion: newVersion };
}

/**
 * Controlled reinvitation: DEACTIVATED → INVITED.
 *
 * Privileged lifecycle Command for controlled reinvitation (B3, #86).
 * Generic updateMembershipStatus rejects DEACTIVATED→INVITED to ensure this
 * explicit path is always used.
 *
 * Validates:
 * - Current status is DEACTIVATED
 *
 * @param txn - Transaction-bound client
 * @param workspaceId - Target workspace
 * @param userId - Target user
 * @returns Mutation result with new version or conflict reason
 */
export async function reinviteMembership(
  txn: Queryable,
  workspaceId: string,
  userId: string,
): Promise<MembershipMutationResult> {
  // Load current membership with row lock
  const current = await txn.query(
    `
    SELECT role, status, authorization_version
    FROM access.membership
    WHERE workspace_id = $1 AND user_id = $2
    FOR UPDATE
    `,
    [workspaceId, userId],
  );

  if (current.rowCount === 0) {
    throw new Error(`Membership not found for workspace ${workspaceId} and user ${userId}`);
  }

  const row = current.rows[0] as {
    role: MembershipRole;
    status: MembershipStatus;
    authorization_version: number;
  };

  // Reinvitation only from DEACTIVATED
  if (row.status !== "DEACTIVATED") {
    return { success: false, conflict: "INVALID_TRANSITION" };
  }

  // Material change: update status and increment authorization_version
  const newVersion = await advanceMembershipAuthorizationVersion(txn, workspaceId, userId);

  await txn.query(
    `
    UPDATE access.membership
    SET status = 'INVITED'
    WHERE workspace_id = $1 AND user_id = $2
    `,
    [workspaceId, userId],
  );

  return { success: true, newAuthorizationVersion: newVersion };
}

/**
 * Stub implementation of SellerAssociationValidator (EP-14-008 deferred).
 *
 * Fails closed: always returns false because Seller table doesn't exist yet.
 * This ensures ACTIVE SELLER transitions are blocked until EP-14-008 provides
 * the canonical Seller persistence and validator implementation.
 */
export function createStubSellerValidator(): SellerAssociationValidator {
  return {
    async hasExactlyOneActiveSellerAssociation(): Promise<boolean> {
      // Fail closed: Seller/Party belongs to EP-14-008 and doesn't exist yet
      return false;
    },
  };
}
