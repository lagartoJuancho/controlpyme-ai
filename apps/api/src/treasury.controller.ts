/**
 * Opening balance, partner withdrawal and account transfer.
 * The workspace and the actor come from ActorContext.
 * An active admin or operator writes. Seller and owner can read.
 * The opening date is the date submitted with the command.
 * Capital contributions are not accepted here.
 */

import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Query,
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
  IdempotencyConflictError,
  PartnerReimbursementError,
  TreasuryPositionError,
  type CatalogRead,
} from "@controlpyme/persistence";
import type { FastifyRequest } from "fastify";
import { ZodError, type ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CATALOG } from "./catalog.controller.js";
import { CsrfGuard } from "./csrf.guard.js";
import { RequireRole, RoleGuard } from "./role.guard.js";
import { SessionGuard } from "./session.guard.js";
import {
  cashbookQuerySchema,
  cashbookSchema,
  openingResponseSchema,
  openingsSchema,
  partnerDebtsSchema,
  partnersSchema,
  recordOpeningBodySchema,
  recordReimbursementBodySchema,
  recordTransferBodySchema,
  recordWithdrawalBodySchema,
  reimbursementResponseSchema,
  reimbursementsSchema,
  transferResponseSchema,
  transfersSchema,
  withdrawalResponseSchema,
  withdrawalsSchema,
} from "./treasury.schema.js";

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
const CASHBOOK_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
const UNREADABLE = { error: "No pudimos leer la caja." };
const INVALID = { error: "Revisá los datos." };
const CONFLICT = { error: "Esa clave ya se usó con otros datos." };
const DUPLICATE = { error: "Ya hay un registro con esos datos." };
const UNPROCESSABLE = { error: "No se pudo guardar." };
const FAILED = { error: "No pudimos guardar la operación." };

@Controller("treasury")
export class TreasuryController {
  constructor(@Inject(CATALOG) private readonly catalog: CatalogRead) {}

  @Get("movements")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...CASHBOOK_ROLES)
  async movements(@Actor() actor: ActorContext, @Query() query: Record<string, unknown>) {
    const parsed = cashbookQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException(INVALID);
    }
    return this.read(
      () =>
        this.catalog.listCashbook(actor.workspaceId, {
          accountId: parsed.data.accountId ?? null,
          from: parsed.data.from ?? null,
          to: parsed.data.to ?? null,
        }),
      cashbookSchema,
    );
  }

  @Get("partners")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async partners(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.listPartners(actor.workspaceId), partnersSchema);
  }

  @Get("openings")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async openings(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.listOpeningBalances(actor.workspaceId), openingsSchema);
  }

  @Post("openings")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async open(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = recordOpeningBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.recordOpeningBalance({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        openingBalanceId: input.openingBalanceId,
        financialAccountId: input.financialAccountId,
        amountMinor: input.amountMinor,
        balanceDate: input.balanceDate,
        currency: input.currency,
        provenance: input.provenance,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, opening: saved.result };
    }, openingResponseSchema);
  }

  @Get("withdrawals")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async withdrawals(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listPartnerWithdrawals(actor.workspaceId),
      withdrawalsSchema,
    );
  }

  @Post("withdrawals")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async withdraw(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = recordWithdrawalBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.recordPartnerWithdrawal({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        withdrawalId: input.withdrawalId,
        partnerPartyId: input.partnerPartyId,
        financialAccountId: input.financialAccountId,
        amountMinor: input.amountMinor,
        withdrawalDate: input.withdrawalDate,
        currency: input.currency,
        ...(input.reference === undefined ? {} : { reference: input.reference }),
        ...(input.blueRateArsPerUsd === undefined
          ? {}
          : { blueRateArsPerUsd: input.blueRateArsPerUsd }),
      });
      return { replayed: saved.replayed, commandId: saved.commandId, withdrawal: saved.result };
    }, withdrawalResponseSchema);
  }

  @Get("partner-debts")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async partnerDebts(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.readPartnerDebts(actor.workspaceId), partnerDebtsSchema);
  }

  @Get("reimbursements")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async reimbursements(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listPartnerReimbursements(actor.workspaceId),
      reimbursementsSchema,
    );
  }

  @Post("reimbursements")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async reimburse(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = recordReimbursementBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.recordPartnerReimbursement({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        reimbursementId: input.reimbursementId,
        partnerPartyId: input.partnerPartyId,
        financialAccountId: input.financialAccountId,
        amountMinor: input.amountMinor,
        reimbursedOn: input.reimbursedOn,
        currency: input.currency,
        ...(input.note === undefined ? {} : { note: input.note }),
      });
      return {
        replayed: saved.replayed,
        commandId: saved.commandId,
        reimbursement: saved.result,
      };
    }, reimbursementResponseSchema);
  }

  @Get("transfers")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async transfers(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.listAccountTransfers(actor.workspaceId), transfersSchema);
  }

  @Post("transfers")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async transfer(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = recordTransferBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.recordAccountTransfer({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        transferId: input.transferId,
        sourceAccountId: input.sourceAccountId,
        destinationAccountId: input.destinationAccountId,
        amountMinor: input.amountMinor,
        transferDate: input.transferDate,
        currency: input.currency,
        ...(input.reference === undefined ? {} : { reference: input.reference }),
      });
      return { replayed: saved.replayed, commandId: saved.commandId, transfer: saved.result };
    }, transferResponseSchema);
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
      if (error instanceof PartnerReimbursementError) {
        throw new UnprocessableEntityException({ error: error.message });
      }
      if (error instanceof TreasuryPositionError) {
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
