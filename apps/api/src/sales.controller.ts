/**
 * Confirmed sale and collection. The workspace and the actor come from ActorContext.
 * An active admin confirms a sale. An admin, or a seller on that seller's own
 * sales, records a collection. The seller list is limited to that seller.
 */

import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  Inject,
  InternalServerErrorException,
  Post,
  Req,
  UnprocessableEntityException,
  UseGuards,
} from "@nestjs/common";
import type { ActorContext, MembershipRole } from "@controlpyme/access";
import {
  CollectionError,
  CommandInputError,
  IdempotencyConflictError,
  SaleError,
  type CatalogRead,
} from "@controlpyme/persistence";
import type { FastifyRequest } from "fastify";
import { ZodError, type ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CATALOG } from "./catalog.controller.js";
import { CsrfGuard } from "./csrf.guard.js";
import { CATALOG_FORBIDDEN, RequireRole, RoleGuard } from "./role.guard.js";
import {
  confirmedSalesSchema,
  confirmSaleBodySchema,
  confirmSaleResponseSchema,
  recordCollectionBodySchema,
  recordCollectionResponseSchema,
} from "./sales.schema.js";
import { SessionGuard } from "./session.guard.js";

const READ_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard] as const;
const WRITE_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard, CsrfGuard] as const;
const READ_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "SELLER",
] as const satisfies readonly MembershipRole[];
const COLLECT_ROLES = ["ADMIN", "SELLER"] as const satisfies readonly MembershipRole[];
const UNREADABLE = { error: "No pudimos leer las ventas." };
const INVALID = { error: "Revisá los datos." };
const CONFLICT = { error: "Esa clave ya se usó con otros datos." };
const DUPLICATE = { error: "Ya hay un registro con esos datos." };
const UNPROCESSABLE = { error: "No se pudo guardar." };
const FAILED = { error: "No pudimos guardar la operación." };

@Controller("sales")
export class SalesController {
  constructor(@Inject(CATALOG) private readonly catalog: CatalogRead) {}

  @Get()
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async sales(@Actor() actor: ActorContext) {
    return this.read(async () => {
      const rows = await this.catalog.listConfirmedSales(actor.workspaceId, actor.userId);
      if (actor.role !== "SELLER") {
        return rows;
      }
      const sellerId = sellerPartyId(actor);
      if (sellerId === undefined) {
        throw new ForbiddenException(CATALOG_FORBIDDEN);
      }
      return rows.filter((sale) => sale.sellerPartyId === sellerId);
    }, confirmedSalesSchema);
  }

  @Post()
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole("ADMIN")
  async confirm(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = confirmSaleBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.confirmSale({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        saleId: input.saleId,
        customerPartyId: input.customerPartyId,
        sellerPartyId: input.sellerPartyId,
        description: input.description,
        saleDate: input.saleDate,
        dueDate: input.dueDate,
        expectedCashDate: input.expectedCashDate,
        currency: input.currency,
        netAmountMinor: input.netAmountMinor,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, sale: saved.result };
    }, confirmSaleResponseSchema);
  }

  @Post("collections")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...COLLECT_ROLES)
  async collect(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = recordCollectionBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.recordCollection({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        collectionId: input.collectionId,
        customerPartyId: input.customerPartyId,
        financialAccountId: input.financialAccountId,
        amountMinor: input.amountMinor,
        collectionDate: input.collectionDate,
        currency: input.currency,
        ...(input.note === undefined ? {} : { note: input.note }),
        allocations: input.allocations,
      });
      return {
        replayed: saved.replayed,
        commandId: saved.commandId,
        collection: saved.result,
      };
    }, recordCollectionResponseSchema);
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
      if (error instanceof SaleError || error instanceof CollectionError) {
        throw new UnprocessableEntityException(UNPROCESSABLE);
      }
      if (postgresCode(error) === "23505") {
        throw new ConflictException(DUPLICATE);
      }
      throw new InternalServerErrorException(FAILED);
    }
  }
}

function sellerPartyId(actor: ActorContext): string | undefined {
  for (const scope of actor.scopes) {
    if (scope.kind === "seller" && scope.workspaceId === actor.workspaceId) {
      return scope.sellerId;
    }
  }
  return undefined;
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
