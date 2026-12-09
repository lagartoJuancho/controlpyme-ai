/**
 * Double-submit CSRF for catalog writes (D-ARCH-256).
 * The HttpOnly cpy_csrf cookie must match the x-csrf-token header.
 */

import { timingSafeEqual } from "node:crypto";
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { CSRF_COOKIE_NAME, CSRF_HEADER } from "./auth.controller.js";

export const CSRF_FORBIDDEN = { error: "Forbidden" };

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

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const csrfCookie = request.cookies?.[CSRF_COOKIE_NAME];
    const csrfHeader = headerValue(request, CSRF_HEADER);
    if (!csrfCookie || !csrfHeader || !tokensMatch(csrfCookie, csrfHeader)) {
      throw new ForbiddenException(CSRF_FORBIDDEN);
    }
    return true;
  }
}
