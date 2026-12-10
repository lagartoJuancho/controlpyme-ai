/**
 * ActorContext construction and capability authorization (D-ARCH-244…247, D-ARCH-252).
 * Issue #66.
 *
 * Roles choose a closed M0 capability set. Decisions read capabilities and scopes.
 * ADMIN is not a wildcard. Financial module permissions are not invented here.
 * Membership mutation invariants stay in #86.
 */

import type {
  ActorContext,
  ActorScope,
  AuthAssurance,
  FoundationCapability,
  MembershipRole,
  MembershipStatus,
} from "./types.js";
import { foundationCapabilities } from "./types.js";
import type { SellerScopeResolution } from "./seller-scope.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Closed M0 grants. Changing this list is a code change, not stored configuration.
 * SELLER receives session.use only after seller scope resolves.
 */
const ROLE_CAPABILITIES: Record<MembershipRole, readonly FoundationCapability[]> = {
  ADMIN: foundationCapabilities,
  OPERATOR: ["session.use"],
  OWNER: ["session.use"],
  SELLER: ["session.use"],
  // Read-only workspace profile. It can open a session. It cannot mutate access.
  ACCOUNTANT: ["session.use"],
};

export type UnauthorizedReason =
  | "unknown_capability"
  | "missing_capability"
  | "missing_scope"
  | "seller_scope_unresolved"
  | "stale_authorization"
  | "membership_inactive"
  | "workspace_conflict";

export type DomainInvalidReason = "workspace_id_malformed" | "workspace_id_ambiguous";

export type AccessOutcome =
  | { readonly outcome: "allow" }
  | { readonly outcome: "unauthenticated" }
  | { readonly outcome: "unauthorized"; readonly reason: UnauthorizedReason }
  | { readonly outcome: "domain_invalid"; readonly reason: DomainInvalidReason };

export class UnauthenticatedError extends Error {
  readonly outcome = "unauthenticated" as const;

  constructor() {
    super("unauthenticated");
    this.name = "UnauthenticatedError";
  }
}

export class AccessDeniedError extends Error {
  readonly outcome = "unauthorized" as const;

  constructor(readonly reason: UnauthorizedReason) {
    super(reason);
    this.name = "AccessDeniedError";
  }
}

export class DomainValidationError extends Error {
  readonly outcome = "domain_invalid" as const;

  constructor(readonly reason: DomainInvalidReason) {
    super(reason);
    this.name = "DomainValidationError";
  }
}

export interface ActorContextInput {
  userId: string;
  workspaceId: string;
  role: MembershipRole;
  membershipStatus: MembershipStatus;
  authorizationVersion: number;
  sessionId: string;
  authTime: Date;
  /** Null when the membership is not SELLER. */
  sellerScope: SellerScopeResolution | null;
}

export interface CurrentMembership {
  status: MembershipStatus;
  authorizationVersion: number;
}

export interface AuthorizationTarget {
  workspaceId?: string;
  sellerId?: string;
}

function isFoundationCapability(value: string): value is FoundationCapability {
  return (foundationCapabilities as readonly string[]).includes(value);
}

function sellerScopeFrom(input: ActorContextInput): readonly ActorScope[] {
  const resolution = input.sellerScope;
  if (resolution === null || resolution.outcome === "absent") {
    return [{ kind: "unresolved", reason: "absent" }];
  }
  if (resolution.outcome === "ambiguous") {
    return [{ kind: "unresolved", reason: "ambiguous" }];
  }
  if (!UUID.test(resolution.sellerId)) {
    return [{ kind: "unresolved", reason: "invalid_seller" }];
  }
  return [
    {
      kind: "seller",
      workspaceId: input.workspaceId,
      sellerId: resolution.sellerId.toLowerCase(),
    },
  ];
}

/**
 * Builds one actor from the current membership and session.
 * Inactive memberships receive no capabilities.
 */
export function buildActorContext(input: ActorContextInput): ActorContext {
  const active = input.membershipStatus === "ACTIVE";
  const seller = input.role === "SELLER";
  const scopes: readonly ActorScope[] = !active
    ? []
    : seller
      ? sellerScopeFrom(input)
      : [{ kind: "workspace", workspaceId: input.workspaceId }];
  const sellerReady = scopes.some((scope) => scope.kind === "seller");
  const capabilities: readonly FoundationCapability[] =
    active && (!seller || sellerReady) ? [...ROLE_CAPABILITIES[input.role]] : [];
  const authAssurance: AuthAssurance = { level: "session", authTime: input.authTime };
  return {
    userId: input.userId,
    workspaceId: input.workspaceId,
    membership: { userId: input.userId, workspaceId: input.workspaceId },
    role: input.role,
    membershipStatus: input.membershipStatus,
    authorizationVersion: input.authorizationVersion,
    capabilities,
    scopes,
    authAssurance,
    session: { sessionId: input.sessionId },
    sessionId: input.sessionId,
    authTime: input.authTime,
  };
}

function workspaceTarget(actor: ActorContext, workspaceId: string): AccessOutcome {
  const trimmed = workspaceId.trim();
  if (!UUID.test(trimmed)) {
    return { outcome: "domain_invalid", reason: "workspace_id_malformed" };
  }
  if (trimmed.toLowerCase() !== actor.workspaceId.toLowerCase()) {
    return { outcome: "unauthorized", reason: "workspace_conflict" };
  }
  return { outcome: "allow" };
}

/**
 * Capability decision. The role field is ignored; grants live on the context.
 */
export function authorize(
  actor: ActorContext,
  capability: string,
  target: AuthorizationTarget = {},
): AccessOutcome {
  if (actor.membershipStatus !== "ACTIVE") {
    return { outcome: "unauthorized", reason: "membership_inactive" };
  }
  if (!isFoundationCapability(capability)) {
    return { outcome: "unauthorized", reason: "unknown_capability" };
  }
  if (actor.scopes.some((scope) => scope.kind === "unresolved")) {
    return { outcome: "unauthorized", reason: "seller_scope_unresolved" };
  }
  if (!actor.capabilities.includes(capability)) {
    return { outcome: "unauthorized", reason: "missing_capability" };
  }
  if (target.workspaceId !== undefined) {
    const workspace = workspaceTarget(actor, target.workspaceId);
    if (workspace.outcome !== "allow") {
      return workspace;
    }
  }
  const sellerScope = actor.scopes.find((scope) => scope.kind === "seller");
  if (sellerScope && target.sellerId !== undefined) {
    if (!UUID.test(target.sellerId) || target.sellerId.toLowerCase() !== sellerScope.sellerId) {
      return { outcome: "unauthorized", reason: "missing_scope" };
    }
  }
  return { outcome: "allow" };
}

/**
 * Rejects a held ActorContext after access changes (D-ARCH-252, G3-7).
 * Does not mutate membership. #86 owns the version increment.
 */
export function revalidateActor(
  actor: ActorContext,
  membership: CurrentMembership | null,
): AccessOutcome {
  if (membership === null || membership.status !== "ACTIVE") {
    return { outcome: "unauthorized", reason: "membership_inactive" };
  }
  if (membership.authorizationVersion !== actor.authorizationVersion) {
    return { outcome: "unauthorized", reason: "stale_authorization" };
  }
  return { outcome: "allow" };
}

/**
 * A workspace id supplied by the caller is accepted only when it is the actor workspace.
 * Absent values mean "use the actor". Conflicting or malformed values fail closed.
 */
export function bindRequestWorkspace(
  actor: ActorContext,
  supplied: readonly unknown[],
): AccessOutcome {
  const ids: string[] = [];
  for (const value of supplied) {
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value !== "string") {
      return { outcome: "domain_invalid", reason: "workspace_id_malformed" };
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      continue;
    }
    if (!UUID.test(trimmed)) {
      return { outcome: "domain_invalid", reason: "workspace_id_malformed" };
    }
    ids.push(trimmed.toLowerCase());
  }
  if (new Set(ids).size > 1) {
    return { outcome: "domain_invalid", reason: "workspace_id_ambiguous" };
  }
  const only = ids[0];
  if (only !== undefined && only !== actor.workspaceId.toLowerCase()) {
    return { outcome: "unauthorized", reason: "workspace_conflict" };
  }
  return { outcome: "allow" };
}

export function assertAuthorized(
  actor: ActorContext,
  capability: string,
  target?: AuthorizationTarget,
): void {
  const decision = authorize(actor, capability, target);
  if (decision.outcome === "allow") {
    return;
  }
  if (decision.outcome === "domain_invalid") {
    throw new DomainValidationError(decision.reason);
  }
  if (decision.outcome === "unauthorized") {
    throw new AccessDeniedError(decision.reason);
  }
  throw new UnauthenticatedError();
}

export interface ActorView {
  userId: string;
  workspaceId: string;
  role: MembershipRole;
  membershipStatus: MembershipStatus;
  authorizationVersion: number;
  capabilities: FoundationCapability[];
  scopes: ActorScope[];
  authAssurance: { level: "session"; authTime: string };
}

export function toActorView(actor: ActorContext): ActorView {
  return {
    userId: actor.userId,
    workspaceId: actor.workspaceId,
    role: actor.role,
    membershipStatus: actor.membershipStatus,
    authorizationVersion: actor.authorizationVersion,
    capabilities: [...actor.capabilities],
    scopes: actor.scopes.map((scope) => ({ ...scope })),
    authAssurance: {
      level: actor.authAssurance.level,
      authTime: actor.authAssurance.authTime.toISOString(),
    },
  };
}
