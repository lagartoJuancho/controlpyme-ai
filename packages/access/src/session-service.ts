/**
 * Session lifecycle service (D-ARCH-250, D-ARCH-251, D-ARCH-350).
 * Opaque server-side sessions with idle 30 min / absolute 12 h timeouts.
 * Persistence goes through the pre-tenant port. This module does not import pg or drizzle.
 * Issue #65.
 */

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { PreTenantAccess } from "@controlpyme/persistence";
import { buildActorContext } from "./authorization.js";
import type { ISellerAssociationValidator } from "./seller-association-validator.js";
import { FailClosedSellerScopeResolver, type ISellerScopeResolver } from "./seller-scope.js";
import type { CreateSessionParams, SessionValidationResult } from "./types.js";

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ABSOLUTE_LIFETIME_MS = 12 * 60 * 60 * 1000;
const EXTERNAL_SESSION_ID = /^[A-Za-z0-9_-]{1,128}$/;

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function externalSessionIdOrNull(value: string | undefined): string | null {
  if (value === undefined || value.length === 0) {
    return null;
  }
  if (value.split(".").length >= 3 || !EXTERNAL_SESSION_ID.test(value)) {
    throw new Error("Refusing to persist a provider token as external_session_id");
  }
  return value;
}

/**
 * Session lifecycle. Optional clock is for timeout tests; production uses the system clock.
 */
export class SessionService {
  constructor(
    private readonly access: PreTenantAccess,
    private readonly sellerValidator?: ISellerAssociationValidator,
    private readonly clock: () => Date = () => new Date(),
    private readonly sellerScope: ISellerScopeResolver = new FailClosedSellerScopeResolver(),
  ) {}

  async createSession(params: CreateSessionParams): Promise<{ token: string; sessionId: string }> {
    const now = this.clock();
    const membership = await this.access.findMembership(params.userId, params.workspaceId);
    if (!membership) {
      throw new Error("Membership not found");
    }
    if (membership.status !== "ACTIVE") {
      throw new Error(`Membership status ${membership.status} is not ACTIVE (fail closed)`);
    }
    if (membership.authorizationVersion !== params.authorizationVersion) {
      throw new Error("authorization_version does not match membership");
    }
    if (membership.role === "SELLER" && this.sellerValidator) {
      const allowed = await this.sellerValidator.validateSellerAssociation(
        params.userId,
        params.workspaceId,
      );
      if (!allowed) {
        throw new Error(
          "ACTIVE SELLER requires valid Seller association (fail closed until EP-14-008)",
        );
      }
    }

    const sessionId = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const externalSessionId = externalSessionIdOrNull(params.externalSessionId);
    await this.access.insertSession({
      id: sessionId,
      tokenHash: tokenHash(token),
      userId: params.userId,
      workspaceId: params.workspaceId,
      externalSessionId,
      authTime: params.authTime,
      authorizationVersion: membership.authorizationVersion,
      createdAt: now,
      lastActivityAt: now,
      expiresAt: new Date(params.authTime.getTime() + ABSOLUTE_LIFETIME_MS),
      revokedAt: null,
    });
    return { token, sessionId };
  }

  async validateSession(token: string): Promise<SessionValidationResult> {
    const now = this.clock();
    const session = await this.access.findSessionByTokenHash(tokenHash(token));
    if (!session) {
      return { valid: false, reason: "not_found" };
    }
    if (session.revokedAt) {
      return { valid: false, reason: "revoked" };
    }
    if (now.getTime() > session.expiresAt.getTime()) {
      return { valid: false, reason: "expired" };
    }
    if (now.getTime() > session.lastActivityAt.getTime() + IDLE_TIMEOUT_MS) {
      return { valid: false, reason: "expired" };
    }

    const membership = await this.access.findMembership(session.userId, session.workspaceId);
    if (!membership) {
      return { valid: false, reason: "membership_not_found" };
    }
    if (membership.status !== "ACTIVE") {
      return { valid: false, reason: "membership_not_active" };
    }
    if (membership.authorizationVersion !== session.authorizationVersion) {
      return { valid: false, reason: "authorization_version_mismatch" };
    }

    await this.access.touchSession(session.id, now);
    const sellerScope =
      membership.role === "SELLER"
        ? await this.sellerScope.resolveSellerScope(session.userId, session.workspaceId)
        : null;
    const context = buildActorContext({
      userId: session.userId,
      workspaceId: session.workspaceId,
      role: membership.role,
      membershipStatus: membership.status,
      authorizationVersion: membership.authorizationVersion,
      sessionId: session.id,
      authTime: session.authTime,
      sellerScope,
    });
    return { valid: true, context };
  }

  async revokeSession(token: string): Promise<void> {
    const session = await this.access.findSessionByTokenHash(tokenHash(token));
    if (!session) {
      return;
    }
    await this.access.revokeSession(session.id, this.clock());
  }

  async revokeSessionById(sessionId: string): Promise<void> {
    await this.access.revokeSession(sessionId, this.clock());
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.access.revokeSessionsForUser(userId, this.clock());
  }

  async cleanupExpiredSessions(): Promise<number> {
    return this.access.deleteExpiredSessions(this.clock());
  }
}
