/**
 * Role gate for catalog reads.
 * SessionGuard authenticates. CapabilityGuard requires session.use.
 * This guard reads the role already stored on ActorContext. It does not add
 * financial capabilities to the M0 set.
 */

import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { MembershipRole } from "@controlpyme/access";
import type { AuthenticatedRequest } from "./session.guard.js";

export const REQUIRE_ROLE = "controlpyme:role";

export const CATALOG_FORBIDDEN = { error: "No tenés permiso para ver este dato." };

export const RequireRole = (...roles: readonly MembershipRole[]) =>
  SetMetadata(REQUIRE_ROLE, roles);

@Injectable()
export class RoleGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.actor) {
      throw new UnauthorizedException("Authentication failed");
    }
    const allowed = this.reflector.get<readonly MembershipRole[] | undefined>(
      REQUIRE_ROLE,
      context.getHandler(),
    );
    if (allowed === undefined || allowed.length === 0) {
      throw new UnprocessableEntityException({
        outcome: "domain_invalid",
        reason: "role_not_declared",
      });
    }
    if (!allowed.includes(request.actor.role)) {
      throw new ForbiddenException(CATALOG_FORBIDDEN);
    }
    return true;
  }
}
