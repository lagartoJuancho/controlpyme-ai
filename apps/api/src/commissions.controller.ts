/**
 * Seller commission percent, accrued commissions and their payments.
 * Admin and operator write. Owner reads the company. A seller reads only
 * that seller. A payment is cash out and is not an expense or a VAT credit.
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
  Post,
  Req,
  UnprocessableEntityException,
  UseGuards,
} from "@nestjs/common";
import type { ActorContext, MembershipRole } from "@controlpyme/access";
import {
  CommandInputError,
  CommissionError,
  IdempotencyConflictError,
  type CatalogRead,
} from "@controlpyme/persistence";
import type { FastifyRequest } from "fastify";
import { ZodError, type ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CATALOG } from "./catalog.controller.js";
import {
  listedCommissionPaymentsSchema,
  recordCommissionPaymentBodySchema,
  recordCommissionPaymentResponseSchema,
  saleCommissionsSchema,
  sellerRatesSchema,
  setSellerRateBodySchema,
  setSellerRateResponseSchema,
} from "./commissions.schema.js";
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
const UNREADABLE = { error: "No pudimos leer las comisiones." };
const INVALID = { error: "Revisá los datos." };
const CONFLICT = { error: "Esa clave ya se usó con otros datos." };
const DUPLICATE = { error: "Ya hay un registro con esos datos." };
const UNPROCESSABLE = { error: "No se pudo guardar." };
const FAILED = { error: "No pudimos guardar la operación." };
const SELLER_UNRESOLVED = { error: "No hay un vendedor asociado a tu usuario." };

@Controller("commissions")
export class CommissionsController {
  constructor(@Inject(CATALOG) private readonly catalog: CatalogRead) {}

  @Get("rates")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async rates(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listSellerCommissionRates(actor.workspaceId, this.sellerParty(actor)),
      sellerRatesSchema,
    );
  }

  @Post("rates")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async setRate(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = setSellerRateBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    return this.command(async () => {
      const saved = await this.catalog.setSellerCommissionRate({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        sellerPartyId: body.data.sellerPartyId,
        commissionPercent: body.data.commissionPercent,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, seller: saved.result };
    }, setSellerRateResponseSchema);
  }

  @Get()
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async list(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listSaleCommissions(actor.workspaceId, this.sellerParty(actor)),
      saleCommissionsSchema,
    );
  }

  @Get("payments")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async payments(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listCommissionPayments(actor.workspaceId, this.sellerParty(actor)),
      listedCommissionPaymentsSchema,
    );
  }

  @Post("payments")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async pay(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = recordCommissionPaymentBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.recordCommissionPayment({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        paymentId: input.paymentId,
        saleCommissionId: input.saleCommissionId,
        financialAccountId: input.financialAccountId,
        amountMinor: input.amountMinor,
        paymentDate: input.paymentDate,
        currency: input.currency,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, payment: saved.result };
    }, recordCommissionPaymentResponseSchema);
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
      if (error instanceof CommissionError) {
        throw new UnprocessableEntityException(UNPROCESSABLE);
      }
      if (postgresCode(error) === "23505") {
        throw new ConflictException(DUPLICATE);
      }
      throw new InternalServerErrorException(FAILED);
    }
  }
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
