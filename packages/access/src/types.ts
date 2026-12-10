/**
 * Actor context and session types (D-ARCH-247, D-ARCH-350).
 * Issue #65 established the session fields. Issue #66 adds capabilities, scopes
 * and auth assurance. The capability catalog is the M0 foundation set only.
 */

/**
 * Closed foundation capabilities. Not a permission builder and not module permissions.
 * session.use — enter an authorized session.
 * access.membership.read — read workspace access state.
 * access.membership.mutate — attempt a membership role/status change. #86 still enforces invariants.
 */
export const foundationCapabilities = [
  "session.use",
  "access.membership.read",
  "access.membership.mutate",
] as const;

export type FoundationCapability = (typeof foundationCapabilities)[number];

export type ActorScope =
  | { readonly kind: "workspace"; readonly workspaceId: string }
  | { readonly kind: "seller"; readonly workspaceId: string; readonly sellerId: string }
  | { readonly kind: "unresolved"; readonly reason: "absent" | "ambiguous" | "invalid_seller" };

/**
 * What this session has actually proven. MFA and step-up are #69 and are not claimed here.
 */
export interface AuthAssurance {
  readonly level: "session";
  readonly authTime: Date;
}

/**
 * Membership role (D-ARCH-244).
 */
export type MembershipRole = "ADMIN" | "OPERATOR" | "SELLER" | "OWNER" | "ACCOUNTANT";

/**
 * Membership lifecycle status (D-ARCH-272).
 */
export type MembershipStatus = "INVITED" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";

/**
 * ActorContext — one user, workspace, membership, role, capability set, scope,
 * auth assurance and session (D-ARCH-247). Rebuilt on each valid session check.
 */
export interface ActorContext {
  userId: string;
  workspaceId: string;
  membership: { readonly userId: string; readonly workspaceId: string };
  role: MembershipRole;
  membershipStatus: MembershipStatus;
  authorizationVersion: number;
  capabilities: readonly FoundationCapability[];
  scopes: readonly ActorScope[];
  authAssurance: AuthAssurance;
  session: { readonly sessionId: string };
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
  { valid: true; context: ActorContext } | { valid: false; reason: SessionInvalidReason };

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
