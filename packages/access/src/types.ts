/**
 * Actor context and session types (D-ARCH-247, D-ARCH-350).
 * Issue #65.
 */

/**
 * Membership role (D-ARCH-244).
 */
export type MembershipRole = "ADMIN" | "OPERATOR" | "SELLER" | "OWNER";

/**
 * Membership lifecycle status (D-ARCH-272).
 */
export type MembershipStatus = "INVITED" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";

/**
 * ActorContext — runtime context for an authenticated and authorized request (D-ARCH-247).
 * Minimal implementation for #65; capabilities/scopes deferred to #66.
 */
export interface ActorContext {
  userId: string;
  workspaceId: string;
  role: MembershipRole;
  membershipStatus: MembershipStatus;
  authorizationVersion: number;
  sessionId: string;
  authTime: Date;
}

/**
 * Session creation parameters.
 */
export interface CreateSessionParams {
  userId: string;
  workspaceId: string;
  externalSessionId?: string;
  authorizationVersion: number;
  authTime: Date;
}

/**
 * Session validation result.
 */
export type SessionValidationResult =
  | { valid: true; context: ActorContext }
  | { valid: false; reason: SessionInvalidReason };

/**
 * Reasons why a session might be invalid (D-ARCH-251, D-ARCH-272).
 */
export type SessionInvalidReason =
  | "not_found"
  | "expired"
  | "revoked"
  | "membership_not_active"
  | "membership_not_found"
  | "authorization_version_mismatch";
