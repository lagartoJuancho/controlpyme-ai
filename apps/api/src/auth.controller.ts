/**
 * Authentication controller (WorkOS AuthKit integration boundary).
 * Handles auth callback, session creation, logout.
 * Issue #65 - security review updates.
 */

import { Controller, Get, Post, Query, Res, HttpStatus, Inject, UseGuards } from "@nestjs/common";
import { type FastifyReply } from "fastify";
import {
  SessionService,
  IdentityResolutionService,
  type IWorkOSClient,
  type ActorContext,
} from "@controlpyme/access";
import { SessionGuard, SESSION_COOKIE_NAME, type AuthenticatedRequest } from "./session.guard.js";
import { Actor } from "./actor.decorator.js";

/**
 * Token for WorkOS client DI.
 */
export const WORKOS_CLIENT = Symbol("WORKOS_CLIENT");

/**
 * Token for identity resolution service DI.
 */
export const IDENTITY_RESOLVER = Symbol("IDENTITY_RESOLVER");

/**
 * Authentication controller.
 * Implements WorkOS AuthKit integration boundary with identity resolution.
 */
@Controller("auth")
export class AuthController {
  constructor(
    @Inject(WORKOS_CLIENT) private readonly workosClient: IWorkOSClient,
    @Inject(IDENTITY_RESOLVER) private readonly identityResolver: IdentityResolutionService,
    private readonly sessionService: SessionService,
  ) {}

  /**
   * WorkOS auth callback handler.
   * Security review finding 1: External ID resolution.
   * Security review finding 2: Snapshot actual authorization_version.
   */
  @Get("callback")
  async callback(@Query("code") code: string, @Res({ passthrough: false }) reply: FastifyReply) {
    try {
      // Step 1: Verify auth code with WorkOS (fails closed on provider error)
      const authResult = await this.workosClient.verifyAuthCode(code);

      // Step 2: Resolve WorkOS external IDs to ControlPyme internal IDs (security review finding 1)
      const resolvedIdentity = await this.identityResolver.resolveIdentity(
        authResult.userId,
        authResult.organizationId,
      );

      // Step 3: Create ControlPyme session with resolved identity
      // Uses actual authorization_version from Membership (security review finding 2)
      // Enforces ACTIVE membership and SELLER association (security review finding 3)
      const { token, sessionId } = await this.sessionService.createSession({
        userId: resolvedIdentity.userId,
        workspaceId: resolvedIdentity.workspaceId,
        externalSessionId: authResult.sessionId,
        authorizationVersion: resolvedIdentity.authorizationVersion,
        authTime: new Date(),
      });

      // Step 4: Set HttpOnly cookie (D-ARCH-250)
      reply.setCookie(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        secure: true, // HTTPS only
        sameSite: "lax",
        path: "/",
        maxAge: 12 * 60 * 60, // 12 hours (absolute lifetime)
      });

      return reply.status(HttpStatus.OK).send({
        success: true,
        sessionId,
      });
    } catch (error) {
      // Fail closed: provider error, identity resolution failure, or membership validation failure
      return reply.status(HttpStatus.UNAUTHORIZED).send({
        error: "Authentication failed",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  /**
   * Logout endpoint (revoke session).
   * Security review finding 5: Revoke server-side session before clearing cookie.
   */
  @Post("logout")
  @UseGuards(SessionGuard)
  async logout(@Actor() actor: ActorContext, @Res({ passthrough: false }) reply: FastifyReply) {
    // Revoke session by sessionId (security review finding 5)
    await this.sessionService.revokeSessionById(actor.sessionId);

    // Clear cookie
    reply.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });

    return reply.status(HttpStatus.OK).send({
      success: true,
    });
  }

  /**
   * Current user endpoint (demonstrates ActorContext usage).
   */
  @Get("me")
  @UseGuards(SessionGuard)
  async me(@Actor() actor: ActorContext) {
    return {
      userId: actor.userId,
      workspaceId: actor.workspaceId,
      role: actor.role,
      membershipStatus: actor.membershipStatus,
      authorizationVersion: actor.authorizationVersion,
    };
  }
}
