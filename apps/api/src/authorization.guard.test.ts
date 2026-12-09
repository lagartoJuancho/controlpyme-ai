import {
  ForbiddenException,
  UnauthorizedException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { describe, expect, it } from "vitest";
import { buildActorContext } from "@controlpyme/access";
import { CapabilityGuard, RequestWorkspaceGuard } from "./authorization.guard.js";

const USER = "11111111-1111-4111-8111-111111111111";
const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";

const actor = buildActorContext({
  userId: USER,
  workspaceId: WORKSPACE,
  role: "OPERATOR",
  membershipStatus: "ACTIVE",
  authorizationVersion: 1,
  sessionId: "55555555-5555-4555-8555-555555555555",
  authTime: new Date("2026-01-01T00:00:00.000Z"),
  sellerScope: null,
});

function contextFor(
  request: Record<string, unknown>,
  capability?: string,
): { context: ExecutionContext; reflector: Reflector } {
  const handler = function handler() {};
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => handler,
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
  const reflector = { get: () => capability } as unknown as Reflector;
  return { context, reflector };
}

describe("authorization guards", () => {
  it("separates unauthenticated, unauthorized and domain-invalid outcomes", () => {
    const missing = contextFor({});
    expect(() => new RequestWorkspaceGuard().canActivate(missing.context)).toThrow(
      UnauthorizedException,
    );
    expect(() => new CapabilityGuard(missing.reflector).canActivate(missing.context)).toThrow(
      UnauthorizedException,
    );

    const undeclared = contextFor({ actor, headers: {}, query: {} });
    expect(() => new CapabilityGuard(undeclared.reflector).canActivate(undeclared.context)).toThrow(
      UnprocessableEntityException,
    );

    const denied = contextFor({ actor, headers: {}, query: {} }, "access.membership.mutate");
    expect(() => new CapabilityGuard(denied.reflector).canActivate(denied.context)).toThrow(
      ForbiddenException,
    );

    const conflict = contextFor(
      { actor, headers: { "x-workspace-id": OTHER }, query: {} },
      "session.use",
    );
    expect(() => new RequestWorkspaceGuard().canActivate(conflict.context)).toThrow(
      ForbiddenException,
    );

    const malformed = contextFor(
      { actor, headers: {}, query: { workspaceId: "not-a-uuid" } },
      "session.use",
    );
    try {
      new CapabilityGuard(malformed.reflector).canActivate(malformed.context);
      throw new Error("expected domain invalid");
    } catch (error) {
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect((error as UnprocessableEntityException).getResponse()).toMatchObject({
        outcome: "domain_invalid",
        reason: "workspace_id_malformed",
      });
    }

    const allowed = contextFor(
      {
        actor,
        headers: { "x-workspace-id": [WORKSPACE] },
        query: { workspaceId: [WORKSPACE] },
        body: { workspaceId: WORKSPACE },
      },
      "session.use",
    );
    expect(new CapabilityGuard(allowed.reflector).canActivate(allowed.context)).toBe(true);
  });
});
