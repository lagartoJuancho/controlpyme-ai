/**
 * Authorization guards (D-ARCH-247, INV-SEC-033).
 * Issue #66.
 *
 * Authentication stays in SessionGuard. These guards decide capability, scope
 * and whether a caller-supplied workspace id matches the ActorContext.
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
import type { FastifyRequest } from "fastify";
import {
  authorize,
  bindRequestWorkspace,
  type AccessOutcome,
  type ActorContext,
} from "@controlpyme/access";
import type { AuthenticatedRequest } from "./session.guard.js";

export const REQUIRE_CAPABILITY = "controlpyme:capability";

export const RequireCapability = (capability: string) =>
  SetMetadata(REQUIRE_CAPABILITY, capability);

function fail(decision: Exclude<AccessOutcome, { outcome: "allow" }>): never {
  if (decision.outcome === "unauthenticated") {
    throw new UnauthorizedException("Authentication failed");
  }
  if (decision.outcome === "domain_invalid") {
    throw new UnprocessableEntityException({
      outcome: decision.outcome,
      reason: decision.reason,
    });
  }
  throw new ForbiddenException({
    outcome: decision.outcome,
    reason: decision.reason,
  });
}

export function suppliedWorkspaceCandidates(request: FastifyRequest): unknown[] {
  const values: unknown[] = [];
  const header = request.headers["x-workspace-id"];
  if (Array.isArray(header)) {
    values.push(...header);
  } else if (header !== undefined) {
    values.push(header);
  }
  const query = request.query;
  if (query && typeof query === "object" && "workspaceId" in query) {
    const workspaceId = (query as { workspaceId?: unknown }).workspaceId;
    if (Array.isArray(workspaceId)) {
      values.push(...workspaceId);
    } else {
      values.push(workspaceId);
    }
  }
  const body = request.body;
  if (body && typeof body === "object" && !Array.isArray(body) && "workspaceId" in body) {
    values.push((body as { workspaceId?: unknown }).workspaceId);
  }
  return values;
}

function actorFrom(context: ExecutionContext): ActorContext | undefined {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  return request.actor;
}

@Injectable()
export class RequestWorkspaceGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const actor = actorFrom(context);
    if (!actor) {
      fail({ outcome: "unauthenticated" });
    }
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const decision = bindRequestWorkspace(actor, suppliedWorkspaceCandidates(request));
    if (decision.outcome !== "allow") {
      fail(decision);
    }
    return true;
  }
}

@Injectable()
export class CapabilityGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const actor = actorFrom(context);
    if (!actor) {
      fail({ outcome: "unauthenticated" });
    }
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const workspace = bindRequestWorkspace(actor, suppliedWorkspaceCandidates(request));
    if (workspace.outcome !== "allow") {
      fail(workspace);
    }
    const required = this.reflector.get<string | undefined>(
      REQUIRE_CAPABILITY,
      context.getHandler(),
    );
    if (required === undefined) {
      throw new UnprocessableEntityException({
        outcome: "domain_invalid",
        reason: "capability_not_declared",
      });
    }
    const decision = authorize(actor, required);
    if (decision.outcome !== "allow") {
      fail(decision);
    }
    return true;
  }
}
