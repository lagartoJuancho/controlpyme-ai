/**
 * Session authentication guard (D-ARCH-250).
 * Extracts session from HttpOnly cookie, validates, attaches ActorContext.
 * Issue #65.
 */

import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
  UnauthorizedException,
  type NestInterceptor,
  type CallHandler,
} from "@nestjs/common";
import { type FastifyRequest } from "fastify";
import { type Observable } from "rxjs";
import { SessionService, type ActorContext } from "@controlpyme/access";

/**
 * Cookie name for session token.
 */
export const SESSION_COOKIE_NAME = "cpy_session";

/**
 * Request with attached ActorContext.
 */
export interface AuthenticatedRequest extends FastifyRequest {
  actor: ActorContext;
}

/**
 * Guard that validates session cookie and attaches ActorContext.
 * Apply with @UseGuards(SessionGuard) on controllers/routes.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  // Explicit token: tsx does not emit design:paramtypes, so a bare type is not injected.
  constructor(@Inject(SessionService) private readonly sessionService: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const token = this.extractTokenFromCookie(request);

    if (!token) {
      throw new UnauthorizedException("Authentication failed");
    }

    let result: Awaited<ReturnType<SessionService["validateSession"]>>;
    try {
      result = await this.sessionService.validateSession(token);
    } catch {
      throw new UnauthorizedException("Authentication failed");
    }

    if (!result.valid) {
      throw new UnauthorizedException("Authentication failed");
    }

    // Attach ActorContext to request
    (request as AuthenticatedRequest).actor = result.context;

    return true;
  }

  private extractTokenFromCookie(request: FastifyRequest): string | undefined {
    return request.cookies?.[SESSION_COOKIE_NAME];
  }
}
