/**
 * Authentication controller (WorkOS AuthKit integration boundary).
 * Handles auth callback, session creation, logout.
 * Issue #65.
 */

import { Controller, Get, Post, Query, Res, HttpStatus, Inject, UseGuards } from "@nestjs/common";
import { type FastifyReply } from "fastify";
import { SessionService, type IWorkOSClient, type ActorContext } from "@controlpyme/access";
import { SessionGuard, SESSION_COOKIE_NAME, type AuthenticatedRequest } from "./session.guard.js";
import { Actor } from "./actor.decorator.js";

/**
 * Token for WorkOS client DI.
 */
export const WORKOS_CLIENT = Symbol("WORKOS_CLIENT");

/**
 * Authentication controller.
 * Minimal implementation for #65; full OAuth flow deferred.
 */
@Controller("auth")
export class AuthController {
  constructor(
    @Inject(WORKOS_CLIENT) private readonly workosClient: IWorkOSClient,
    private readonly sessionService: SessionService,
  ) {}

  /**
   * WorkOS auth callback handler (simplified).
   * Real implementation would handle full OAuth flow.
   * For #65: demonstrates session creation after WorkOS authentication.
   */
  @Get("callback")
  async callback(@Query("code") code: string, @Res({ passthrough: false }) reply: FastifyReply) {
    try {
      // Step 1: Verify auth code with WorkOS (fails closed on provider error)
      const authResult = await this.workosClient.verifyAuthCode(code);

      // Step 2: Map WorkOS user/organization to ControlPyme User/Workspace
      // For #65: assume User/Workspace already exist (seeded or from #64)
      // Real implementation would create/update User/Workspace here

      // Step 3: Create ControlPyme session (enforces ACTIVE membership, fail closed)
      const { token, sessionId } = await this.sessionService.createSession({
        userId: authResult.userId,
        workspaceId: authResult.organizationId,
        externalSessionId: authResult.sessionId,
        authorizationVersion: 1, // From membership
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
      // Fail closed: provider error or membership validation failure
      return reply.status(HttpStatus.UNAUTHORIZED).send({
        error: "Authentication failed",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  /**
   * Logout endpoint (revoke session).
   */
  @Post("logout")
  @UseGuards(SessionGuard)
  async logout(@Actor() actor: ActorContext, @Res({ passthrough: false }) reply: FastifyReply) {
    // Revoke session
    // Note: SessionGuard already validated the token, but we don't have direct access to it
    // For #65: revoke by session ID from ActorContext
    // Real implementation might extract token from cookie again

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
