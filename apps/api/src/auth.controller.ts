/**
 * Authentication controller (WorkOS AuthKit boundary).
 * Login starts AuthKit with state and PKCE. The callback rejects a mismatched state.
 * Logout requires the CSRF token (D-ARCH-256). Responses never include provider or database detail.
 * Invitation onboarding (D-ARCH-243) is a later issue: an unknown user or workspace fails closed.
 * Issue #65.
 */

import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import {
  Controller,
  Get,
  HttpStatus,
  Inject,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { RuntimeConfig } from "@controlpyme/config";
import type { ObservabilityRuntime } from "@controlpyme/observability";
import {
  IdentityResolutionError,
  SessionService,
  toActorView,
  WorkOSConfigurationError,
  type ActorContext,
  type IdentityResolutionService,
  type IWorkOSClient,
} from "@controlpyme/access";
import { localDevPilot, type PreTenantAccess } from "@controlpyme/persistence";
import type { FastifyReply, FastifyRequest } from "fastify";
import { Actor } from "./actor.decorator.js";
import {
  CapabilityGuard,
  RequestWorkspaceGuard,
  RequireCapability,
} from "./authorization.guard.js";
import { SESSION_COOKIE_NAME, SessionGuard } from "./session.guard.js";
import {
  OBSERVABILITY_RUNTIME,
  PRE_TENANT,
  RUNTIME_CONFIG,
  WORKSPACE_LOOKUP,
  type WorkspaceLookup,
} from "./tokens.js";

export const WORKOS_CLIENT = Symbol("WORKOS_CLIENT");
export const IDENTITY_RESOLVER = Symbol("IDENTITY_RESOLVER");
export const AUTH_COOKIE_POLICY = Symbol("AUTH_COOKIE_POLICY");

export const CSRF_COOKIE_NAME = "cpy_csrf";
export const OAUTH_STATE_COOKIE = "cpy_oauth_state";
export const PKCE_COOKIE = "cpy_pkce";
export const CSRF_HEADER = "x-csrf-token";

const OAUTH_COOKIE_MAX_AGE_SECONDS = 10 * 60;
const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;
const GENERIC_AUTH_ERROR = { error: "Authentication failed" };

const LOCAL_DEV_LOGIN_HTML = `<!doctype html>
<html lang="es">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ingreso local</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #F8F5EF; color: #1B1726; font-family: Figtree, sans-serif; }
  main { width: min(28rem, calc(100% - 2rem)); background: #fff; border: 1px solid #E5E0D8; border-radius: 16px; padding: 2rem; }
  a { display: block; margin-top: 0.75rem; padding: 0.7rem 1rem; border-radius: 8px; text-align: center; font-weight: 600; text-decoration: none; }
  a.admin { background: #6A4DFF; color: #fff; }
  a.seller { border: 1px solid #D6D0C8; color: #1B1726; }
  p { color: #6B6578; }
</style>
<main>
  <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#6A4DFF"/><rect x="7" y="16" width="4.2" height="9" rx="1.2" fill="#fff"/><rect x="13.9" y="9" width="4.2" height="16" rx="1.2" fill="#fff"/><rect x="20.8" y="13" width="4.2" height="12" rx="1.2" fill="#fff"/></svg>
  <strong style="margin-left:0.5rem">ControlPyme</strong>
  <h1>Ingreso local</h1>
  <p>Este ingreso solo existe con APP_ENV=local y CPY_LOCAL_DEV_AUTH=true. La sesión, la cookie y el CSRF son los de producción.</p>
  <a class="admin" href="/auth/login?as=admin">Entrar como administrador</a>
  <a class="seller" href="/auth/login?as=seller">Entrar como vendedor</a>
</main>
`;

export type AuthCookiePolicy = {
  secure: boolean;
};

function tokensMatch(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length || a.length === 0) {
    return false;
  }
  return timingSafeEqual(a, b);
}

function headerValue(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name];
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value)) {
    return value[0];
  }
  return undefined;
}

@Controller("auth")
export class AuthController {
  constructor(
    @Inject(WORKOS_CLIENT) private readonly workosClient: IWorkOSClient,
    @Inject(IDENTITY_RESOLVER) private readonly identityResolver: IdentityResolutionService,
    @Inject(SessionService) private readonly sessionService: SessionService,
    @Inject(OBSERVABILITY_RUNTIME) private readonly observability: ObservabilityRuntime,
    @Inject(AUTH_COOKIE_POLICY) private readonly cookies: AuthCookiePolicy,
    @Inject(RUNTIME_CONFIG) private readonly config: RuntimeConfig,
    @Inject(WORKSPACE_LOOKUP) private readonly workspaces: WorkspaceLookup,
    @Inject(PRE_TENANT) private readonly preTenant: PreTenantAccess,
  ) {}

  @Get("login")
  async login(
    @Query("as") asRole: string | undefined,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    if (this.config.localDevAuth) {
      if (this.config.environment !== "local") {
        this.logAuthFailure(
          new WorkOSConfigurationError("CPY_LOCAL_DEV_AUTH=true is refused outside APP_ENV=local"),
        );
        return reply.status(HttpStatus.UNAUTHORIZED).send(GENERIC_AUTH_ERROR);
      }
      return this.localDevLogin(asRole, reply);
    }
    try {
      const state = randomBytes(32).toString("base64url");
      const verifier = randomBytes(32).toString("base64url");
      const challenge = createHash("sha256").update(verifier).digest("base64url");
      const options = this.oauthCookieOptions();
      reply.setCookie(OAUTH_STATE_COOKIE, state, options);
      reply.setCookie(PKCE_COOKIE, verifier, options);
      const url = this.workosClient.getAuthorizationUrl({ state, codeChallenge: challenge });
      return reply.redirect(url, 302);
    } catch (error) {
      this.logAuthFailure(error);
      return reply.status(HttpStatus.UNAUTHORIZED).send(GENERIC_AUTH_ERROR);
    }
  }

  @Get("callback")
  async callback(
    @Query("code") code: string | undefined,
    @Query("state") state: string | undefined,
    @Req() request: FastifyRequest,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    const stateCookie = request.cookies?.[OAUTH_STATE_COOKIE];
    const verifier = request.cookies?.[PKCE_COOKIE];
    this.clearOauthCookies(reply);
    if (!code || !state || !stateCookie || !verifier || !tokensMatch(stateCookie, state)) {
      this.logAuthFailure(new Error("authentication_failed"));
      return reply.status(HttpStatus.UNAUTHORIZED).send(GENERIC_AUTH_ERROR);
    }

    try {
      const authResult = await this.workosClient.verifyAuthCode(code, verifier);
      const resolved = await this.resolveOrAcceptInvitation(authResult);
      if (resolved.membershipStatus !== "ACTIVE") {
        throw new IdentityResolutionError("Membership is not active", "membership_not_found");
      }
      await this.openSession(reply, resolved, authResult.sessionId);
      return reply.redirect("/", 302);
    } catch (error) {
      this.logAuthFailure(error);
      return reply.status(HttpStatus.UNAUTHORIZED).send(GENERIC_AUTH_ERROR);
    }
  }

  @Post("logout")
  @UseGuards(SessionGuard, RequestWorkspaceGuard)
  async logout(
    @Actor() actor: ActorContext,
    @Req() request: FastifyRequest,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    const csrfCookie = request.cookies?.[CSRF_COOKIE_NAME];
    const csrfHeader = headerValue(request, CSRF_HEADER);
    if (!csrfCookie || !csrfHeader || !tokensMatch(csrfCookie, csrfHeader)) {
      return reply.status(HttpStatus.FORBIDDEN).send({ error: "Forbidden" });
    }
    await this.sessionService.revokeSessionById(actor.sessionId);
    reply.clearCookie(SESSION_COOKIE_NAME, this.sessionCookieOptions("lax"));
    reply.clearCookie(CSRF_COOKIE_NAME, this.sessionCookieOptions("strict"));
    return reply.status(HttpStatus.OK).send({ success: true });
  }

  @Get("me")
  @UseGuards(SessionGuard, CapabilityGuard)
  @RequireCapability("session.use")
  async me(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const csrfCookie = request.cookies?.[CSRF_COOKIE_NAME];
    const workspace = await this.workspaces.findWorkspaceById(actor.workspaceId);
    return {
      ...toActorView(actor),
      workspaceName: workspace?.name ?? null,
      csrfToken: typeof csrfCookie === "string" && csrfCookie.length > 0 ? csrfCookie : null,
    };
  }

  private async resolveOrAcceptInvitation(authResult: {
    userId: string;
    email: string;
    name?: string;
    organizationId: string;
    emailVerified?: boolean;
  }) {
    try {
      return await this.identityResolver.resolveIdentity(
        authResult.userId,
        authResult.organizationId,
      );
    } catch (error) {
      const acceptable =
        error instanceof IdentityResolutionError &&
        (error.reason === "user_not_found" || error.reason === "membership_not_found");
      const remote =
        this.config.environment === "staging" || this.config.environment === "production";
      if (!acceptable || (remote && authResult.emailVerified !== true)) {
        throw error;
      }
      const accepted = await this.preTenant.acceptPendingInvitation({
        userId: randomUUID(),
        workosUserId: authResult.userId,
        email: authResult.email,
        name: authResult.name ?? "",
        workosOrganizationId: authResult.organizationId,
      });
      if (accepted === null) {
        throw error;
      }
      return this.identityResolver.resolveIdentity(authResult.userId, authResult.organizationId);
    }
  }

  private async localDevLogin(asRole: string | undefined, reply: FastifyReply) {
    if (asRole === undefined || asRole === "") {
      return reply.type("text/html; charset=utf-8").send(LOCAL_DEV_LOGIN_HTML);
    }
    const workosUserId =
      asRole === "admin"
        ? localDevPilot.adminWorkosUserId
        : asRole === "seller"
          ? localDevPilot.sellerWorkosUserId
          : null;
    if (workosUserId === null) {
      this.logAuthFailure(new Error("authentication_failed"));
      return reply.status(HttpStatus.UNAUTHORIZED).send(GENERIC_AUTH_ERROR);
    }
    try {
      const resolved = await this.identityResolver.resolveIdentity(
        workosUserId,
        localDevPilot.workosOrganizationId,
      );
      if (resolved.membershipStatus !== "ACTIVE") {
        throw new IdentityResolutionError("Membership is not active", "membership_not_found");
      }
      await this.openSession(
        reply,
        resolved,
        asRole === "admin" ? "local-dev-admin" : "local-dev-seller",
      );
      return reply.redirect("/", 302);
    } catch (error) {
      this.logAuthFailure(error);
      return reply.status(HttpStatus.UNAUTHORIZED).send(GENERIC_AUTH_ERROR);
    }
  }

  private async openSession(
    reply: FastifyReply,
    resolved: {
      userId: string;
      workspaceId: string;
      authorizationVersion: number;
    },
    externalSessionId: string | undefined,
  ): Promise<string> {
    const { token } = await this.sessionService.createSession({
      userId: resolved.userId,
      workspaceId: resolved.workspaceId,
      externalSessionId,
      authorizationVersion: resolved.authorizationVersion,
      authTime: new Date(),
    });
    const csrfToken = randomBytes(32).toString("base64url");
    reply.setCookie(SESSION_COOKIE_NAME, token, this.sessionCookieOptions("lax"));
    reply.setCookie(CSRF_COOKIE_NAME, csrfToken, this.sessionCookieOptions("strict"));
    return csrfToken;
  }

  private oauthCookieOptions() {
    return {
      httpOnly: true,
      secure: this.cookies.secure,
      sameSite: "lax" as const,
      path: "/auth",
      maxAge: OAUTH_COOKIE_MAX_AGE_SECONDS,
    };
  }

  private sessionCookieOptions(sameSite: "lax" | "strict") {
    return {
      httpOnly: true,
      secure: this.cookies.secure,
      sameSite,
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    };
  }

  private clearOauthCookies(reply: FastifyReply): void {
    const options = this.oauthCookieOptions();
    reply.clearCookie(OAUTH_STATE_COOKIE, options);
    reply.clearCookie(PKCE_COOKIE, options);
  }

  private logAuthFailure(error: unknown): void {
    const reason =
      error instanceof IdentityResolutionError
        ? error.reason
        : error instanceof WorkOSConfigurationError
          ? "workos_configuration"
          : "authentication_failed";
    this.observability.errorTracker.captureException(new Error("Authentication failed"), {
      reason,
    });
  }
}
