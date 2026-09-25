/**
 * Decorators for session authentication and ActorContext injection.
 * Issue #65.
 */

import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { AuthenticatedRequest } from "./session.guard.js";

/**
 * Decorator to inject ActorContext into controller method.
 * Use with @Actor() decorator parameter.
 *
 * Example:
 *   @Get()
 *   @UseGuards(SessionGuard)
 *   async getProfile(@Actor() actor: ActorContext) {
 *     return { userId: actor.userId, role: actor.role };
 *   }
 */
export const Actor = createParamDecorator((data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
  return request.actor;
});
