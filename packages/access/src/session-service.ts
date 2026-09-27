/**
 * Session lifecycle service (D-ARCH-250, D-ARCH-251, D-ARCH-350).
 * Opaque server-side sessions with idle 30min / absolute 12h timeouts.
 * Issue #65.
 */

import crypto from "node:crypto";
import { eq, and, lte } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { membership, session, user, workspace } from "@controlpyme/persistence";
import type {
  ActorContext,
  CreateSessionParams,
  SessionValidationResult,
  MembershipStatus,
  MembershipRole,
} from "./types.js";
import type { ISellerAssociationValidator } from "./seller-association-validator.js";

/**
 * Session timeouts per D-ARCH-251.
 */
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const ABSOLUTE_LIFETIME_MS = 12 * 60 * 60 * 1000; // 12 hours

/**
 * Session lifecycle service.
 */
export class SessionService {
  constructor(
    private db: NodePgDatabase<any>,
    private sellerValidator?: ISellerAssociationValidator,
  ) {}

  /**
   * Create a new session after successful WorkOS authentication.
   * Enforces ACTIVE membership requirement (D-ARCH-272, D-ARCH requirement).
   * Enforces ACTIVE SELLER association requirement (security review finding 3).
   * Returns opaque session token (not a JWT).
   */
  async createSession(params: CreateSessionParams): Promise<{ token: string; sessionId: string }> {
    const now = new Date();

    // Verify membership exists and is ACTIVE (fail closed)
    const mbr = await this.db
      .select()
      .from(membership)
      .where(
        and(eq(membership.userId, params.userId), eq(membership.workspaceId, params.workspaceId)),
      )
      .limit(1)
      .then((rows) => rows[0]);

    if (!mbr) {
      throw new Error("Membership not found");
    }

    if (mbr.status !== "ACTIVE") {
      throw new Error(`Membership status ${mbr.status} is not ACTIVE (fail closed)`);
    }

    // ACTIVE SELLER requires valid Seller association (security review finding 3)
    if (mbr.role === "SELLER" && this.sellerValidator) {
      const hasValidAssociation = await this.sellerValidator.validateSellerAssociation(
        params.userId,
        params.workspaceId,
      );

      if (!hasValidAssociation) {
        throw new Error(
          "ACTIVE SELLER requires valid Seller association (fail closed until EP-14-008)",
        );
      }
    }

    // Generate session ID and token
    const sessionId = crypto.randomUUID();
    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    // Calculate expiry (absolute lifetime from auth_time)
    const expiresAt = new Date(params.authTime.getTime() + ABSOLUTE_LIFETIME_MS);

    // Insert session
    await this.db.insert(session).values({
      id: sessionId,
      tokenHash,
      userId: params.userId,
      workspaceId: params.workspaceId,
      externalSessionId: params.externalSessionId || null,
      authTime: params.authTime,
      authorizationVersion: params.authorizationVersion,
      createdAt: now,
      lastActivityAt: now,
      expiresAt,
      revokedAt: null,
    });

    return { token, sessionId };
  }

  /**
   * Validate session token and build ActorContext.
   * Checks:
   * - Token exists and not revoked
   * - Not expired (idle or absolute)
   * - Membership is ACTIVE
   * - Authorization version matches
   * Updates last_activity_at on successful validation.
   */
  async validateSession(token: string): Promise<SessionValidationResult> {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const now = new Date();

    // Find session (include revoked sessions so we can report correct reason)
    const sess = await this.db
      .select()
      .from(session)
      .where(eq(session.tokenHash, tokenHash))
      .limit(1)
      .then((rows) => rows[0]);

    if (!sess) {
      return { valid: false, reason: "not_found" };
    }

    // Check revoked (must be before other checks for correct failure reason)
    if (sess.revokedAt) {
      return { valid: false, reason: "revoked" };
    }

    // Check absolute expiry
    if (now > sess.expiresAt) {
      return { valid: false, reason: "expired" };
    }

    // Check idle timeout
    const idleDeadline = new Date(sess.lastActivityAt.getTime() + IDLE_TIMEOUT_MS);
    if (now > idleDeadline) {
      return { valid: false, reason: "expired" };
    }

    // Get membership
    const mbr = await this.db
      .select()
      .from(membership)
      .where(and(eq(membership.userId, sess.userId), eq(membership.workspaceId, sess.workspaceId)))
      .limit(1)
      .then((rows) => rows[0]);

    if (!mbr) {
      return { valid: false, reason: "membership_not_found" };
    }

    // Enforce ACTIVE status (INVITED/SUSPENDED/DEACTIVATED fail closed)
    if (mbr.status !== "ACTIVE") {
      return { valid: false, reason: "membership_not_active" };
    }

    // Check authorization version (invalidation on membership changes)
    if (mbr.authorizationVersion !== sess.authorizationVersion) {
      return { valid: false, reason: "authorization_version_mismatch" };
    }

    // Update last activity (refresh idle timeout)
    await this.db.update(session).set({ lastActivityAt: now }).where(eq(session.id, sess.id));

    // Build ActorContext
    const context: ActorContext = {
      userId: sess.userId,
      workspaceId: sess.workspaceId,
      role: mbr.role as MembershipRole,
      membershipStatus: mbr.status as MembershipStatus,
      authorizationVersion: mbr.authorizationVersion,
      sessionId: sess.id,
      authTime: sess.authTime,
    };

    return { valid: true, context };
  }

  /**
   * Revoke session by token.
   */
  async revokeSession(token: string): Promise<void> {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const now = new Date();

    await this.db.update(session).set({ revokedAt: now }).where(eq(session.tokenHash, tokenHash));
  }

  /**
   * Revoke session by session ID.
   * Used by logout endpoint (security review finding 5).
   */
  async revokeSessionById(sessionId: string): Promise<void> {
    const now = new Date();

    await this.db.update(session).set({ revokedAt: now }).where(eq(session.id, sessionId));
  }

  /**
   * Revoke all sessions for a user (e.g., on membership deactivation).
   */
  async revokeAllUserSessions(userId: string): Promise<void> {
    const now = new Date();

    await this.db.update(session).set({ revokedAt: now }).where(eq(session.userId, userId));
  }

  /**
   * Clean up expired sessions (maintenance task).
   */
  async cleanupExpiredSessions(): Promise<number> {
    const now = new Date();

    const result = await this.db.delete(session).where(lte(session.expiresAt, now));

    return result.rowCount || 0;
  }
}
