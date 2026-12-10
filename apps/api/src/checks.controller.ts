/**
 * Received checks. Admin and operator deposit, clear and bounce them.
 * Owner reads the company. A seller reads only that seller's checks.
 * Clear is the moment the face amount enters a bank account. Bounce before
 * clear restores the receivable. A cleared check cannot bounce.
 */

import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Inject,
  InternalServerErrorException,
  Param,
  Post,
  Query,
  Req,
  UnprocessableEntityException,
  UseGuards,
} from "@nestjs/common";
import type { ActorContext, MembershipRole } from "@controlpyme/access";
import {
  CheckError,
  CommandInputError,
  IdempotencyConflictError,
  type CatalogRead,
  type CheckStatus,
} from "@controlpyme/persistence";
import type { FastifyRequest } from "fastify";
import { ZodError, type ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CATALOG } from "./catalog.controller.js";
import {
  bounceCheckBodySchema,
  bounceCheckResponseSchema,
  checksQuerySchema,
  clearCheckBodySchema,
  clearCheckResponseSchema,
  depositCheckBodySchema,
  depositCheckResponseSchema,
  receivedChecksSchema,
} from "./checks.schema.js";
import { CsrfGuard } from "./csrf.guard.js";
import { RequireRole, RoleGuard } from "./role.guard.js";
import { SessionGuard } from "./session.guard.js";

const READ_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard] as const;
const WRITE_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard, CsrfGuard] as const;
const READ_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "SELLER",
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
const WRITE_ROLES = ["ADMIN", "OPERATOR"] as const satisfies readonly MembershipRole[];
const UNREADABLE = { error: "No pudimos leer los cheques." };
const INVALID = { error: "Revisá los datos." };
const CONFLICT = { error: "Esa clave ya se usó con otros datos." };
const DUPLICATE = { error: "Ya hay un registro con esos datos." };
const UNPROCESSABLE = { error: "No se pudo guardar." };
const FAILED = { error: "No pudimos guardar la operación." };
const SELLER_UNRESOLVED = { error: "No hay un vendedor asociado a tu usuario." };

@Controller("checks")
export class ChecksController {
  constructor(@Inject(CATALOG) private readonly catalog: CatalogRead) {}

  @Get()
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async list(@Actor() actor: ActorContext, @Query() query: unknown) {
    const parsed = checksQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException(INVALID);
    }
    const status = (parsed.data.status ?? null) as CheckStatus | null;
    return this.read(
      () => this.catalog.listReceivedChecks(actor.workspaceId, this.sellerParty(actor), status),
      receivedChecksSchema,
    );
  }

  @Post(":checkId/deposit")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async deposit(
    @Actor() actor: ActorContext,
    @Param("checkId") checkId: string,
    @Req() request: FastifyRequest,
  ) {
    const body = depositCheckBodySchema.safeParse(request.body);
    if (!body.success || !isUuid(checkId)) {
      throw new BadRequestException(INVALID);
    }
    return this.command(async () => {
      const saved = await this.catalog.depositReceivedCheck({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        checkId,
        depositDate: body.data.depositDate,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, check: saved.result };
    }, depositCheckResponseSchema);
  }

  @Post(":checkId/clear")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async clear(
    @Actor() actor: ActorContext,
    @Param("checkId") checkId: string,
    @Req() request: FastifyRequest,
  ) {
    const body = clearCheckBodySchema.safeParse(request.body);
    if (!body.success || !isUuid(checkId)) {
      throw new BadRequestException(INVALID);
    }
    return this.command(async () => {
      const saved = await this.catalog.clearReceivedCheck({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        checkId,
        financialAccountId: body.data.financialAccountId,
        clearDate: body.data.clearDate,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, check: saved.result };
    }, clearCheckResponseSchema);
  }

  @Post(":checkId/bounce")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async bounce(
    @Actor() actor: ActorContext,
    @Param("checkId") checkId: string,
    @Req() request: FastifyRequest,
  ) {
    const body = bounceCheckBodySchema.safeParse(request.body);
    if (!body.success || !isUuid(checkId)) {
      throw new BadRequestException(INVALID);
    }
    return this.command(async () => {
      const saved = await this.catalog.bounceReceivedCheck({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        checkId,
        bounceDate: body.data.bounceDate,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, check: saved.result };
    }, bounceCheckResponseSchema);
  }

  private sellerParty(actor: ActorContext): string | null {
    if (actor.role !== "SELLER") {
      return null;
    }
    for (const scope of actor.scopes) {
      if (scope.kind === "seller") {
        return scope.sellerId;
      }
    }
    throw new HttpException(SELLER_UNRESOLVED, 403);
  }

  private async read<T>(load: () => Promise<T>, schema: ZodType<T>): Promise<T> {
    try {
      return schema.parse(await load());
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new InternalServerErrorException(UNREADABLE);
    }
  }

  private async command<T>(load: () => Promise<T>, schema: ZodType<T>): Promise<T> {
    try {
      return schema.parse(await load());
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      if (error instanceof CommandInputError || error instanceof ZodError) {
        throw new BadRequestException(INVALID);
      }
      if (error instanceof IdempotencyConflictError) {
        throw new ConflictException(CONFLICT);
      }
      if (error instanceof CheckError) {
        throw new UnprocessableEntityException(UNPROCESSABLE);
      }
      if (postgresCode(error) === "23505") {
        throw new ConflictException(DUPLICATE);
      }
      throw new InternalServerErrorException(FAILED);
    }
  }
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function idempotencyKey(request: FastifyRequest): string {
  const value = request.headers["idempotency-key"];
  const key = Array.isArray(value) ? value[0] : value;
  if (typeof key !== "string" || key.trim() === "" || key.length > 256) {
    throw new BadRequestException({ error: "La clave de idempotencia no es válida." });
  }
  return key.trim();
}

function postgresCode(error: unknown): string | undefined {
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}
