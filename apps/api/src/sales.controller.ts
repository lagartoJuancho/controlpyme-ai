/**
 * Confirmed sale and collection. The workspace and the actor come from ActorContext.
 * An active admin confirms a sale. An admin, an operator, or a seller on that
 * seller's own sales, records a collection. The seller list is limited to that seller.
 * A seller or an admin can also submit a sale proposal. That proposal is not a
 * sale: VAT and the receivable appear only when an admin confirms the current
 * version. An admin can correct that version or reject it.
 */

import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  HttpException,
  Inject,
  InternalServerErrorException,
  Patch,
  Post,
  Query,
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
  SaleLockedError,
  SaleProposalError,
  SaleTransitionError,
  type CatalogRead,
  type ConfirmedSale,
} from "@controlpyme/persistence";
import type { FastifyRequest } from "fastify";
import { ZodError, type ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CATALOG } from "./catalog.controller.js";
import { CsrfGuard } from "./csrf.guard.js";
import { CATALOG_FORBIDDEN, RequireRole, RoleGuard } from "./role.guard.js";
import {
  confirmedSaleProposalResponseSchema,
  confirmedSalesSchema,
  confirmSaleBodySchema,
  confirmSaleResponseSchema,
  correctSaleBodySchema,
  registerInvoiceBodySchema,
  saleChangeResponseSchema,
  saleInvoiceResponseSchema,
  salesListQuerySchema,
  salesPeriodQuerySchema,
  voidSaleBodySchema,
  listedCollectionsSchema,
  recordCollectionBodySchema,
  recordCollectionResponseSchema,
  saleProposalResolutionBodySchema,
  saleProposalResponseSchema,
  saleProposalsSchema,
  saleProposalVersionBodySchema,
  submitSaleProposalBodySchema,
} from "./sales.schema.js";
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
const COLLECT_ROLES = ["ADMIN", "OPERATOR", "SELLER"] as const satisfies readonly MembershipRole[];
const PROPOSE_ROLES = ["ADMIN", "SELLER"] as const satisfies readonly MembershipRole[];
const INVOICE_ROLES = ["ADMIN", "OPERATOR"] as const satisfies readonly MembershipRole[];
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
  async sales(@Actor() actor: ActorContext, @Query() query: unknown) {
    const filters = salesListFilters(query);
    return this.read(async () => {
      const rows = await this.catalog.listConfirmedSales(
        actor.workspaceId,
        actor.userId,
        filters.range,
      );
      const scoped =
        actor.role !== "SELLER"
          ? rows
          : rows.filter((sale) => sale.sellerPartyId === requiredSellerPartyId(actor));
      return scoped.filter(
        (sale) =>
          (filters.billingStatus === undefined || sale.billingStatus === filters.billingStatus) &&
          (filters.collectionStatus === undefined ||
            sale.collectionState === filters.collectionStatus),
      );
    }, confirmedSalesSchema);
  }

  @Get("collections")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async collections(@Actor() actor: ActorContext, @Query() query: unknown) {
    const range = periodRange(query);
    const sellerId = actor.role === "SELLER" ? sellerPartyId(actor) : null;
    if (actor.role === "SELLER" && sellerId === undefined) {
      throw new ForbiddenException(CATALOG_FORBIDDEN);
    }
    return this.read(
      () => this.catalog.listCollections(actor.workspaceId, sellerId ?? null, range),
      listedCollectionsSchema,
    );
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
        billingStatus: input.billingStatus ?? "pending_invoice",
        ...(input.invoice === undefined ? {} : { invoice: input.invoice }),
      });
      return { replayed: saved.replayed, commandId: saved.commandId, sale: saved.result };
    }, confirmSaleResponseSchema);
  }

  @Patch(":saleId")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole("ADMIN")
  async correct(
    @Actor() actor: ActorContext,
    @Param("saleId") saleId: string,
    @Req() request: FastifyRequest,
  ) {
    if (!zUuid(saleId)) {
      throw new BadRequestException(INVALID);
    }
    const body = correctSaleBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.correctConfirmedSale({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        saleId,
        customerPartyId: input.customerPartyId,
        sellerPartyId: input.sellerPartyId,
        description: input.description,
        saleDate: input.saleDate,
        dueDate: input.dueDate,
        expectedCashDate: input.expectedCashDate,
        currency: input.currency,
        netAmountMinor: input.netAmountMinor,
      });
      return {
        replayed: saved.replayed,
        commandId: saved.commandId,
        sale: saved.result.sale,
        before: saved.result.before,
        after: saved.result.after,
      };
    }, saleChangeResponseSchema);
  }

  @Post(":saleId/invoice")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...INVOICE_ROLES)
  async registerInvoice(
    @Actor() actor: ActorContext,
    @Param("saleId") saleId: string,
    @Req() request: FastifyRequest,
  ) {
    if (!zUuid(saleId)) {
      throw new BadRequestException(INVALID);
    }
    const body = registerInvoiceBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.invoiceConfirmedSale({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        saleId,
        invoice: {
          invoiceType: input.invoiceType,
          pointOfSale: input.pointOfSale,
          invoiceNumber: input.invoiceNumber,
          ...(input.cae === undefined ? {} : { cae: input.cae }),
        },
      });
      return { replayed: saved.replayed, commandId: saved.commandId, sale: saved.result };
    }, saleInvoiceResponseSchema);
  }

  @Post(":saleId/void")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole("ADMIN")
  async voidSale(
    @Actor() actor: ActorContext,
    @Param("saleId") saleId: string,
    @Req() request: FastifyRequest,
  ) {
    if (!zUuid(saleId)) {
      throw new BadRequestException(INVALID);
    }
    const body = voidSaleBodySchema.safeParse(request.body ?? {});
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    return this.command(async () => {
      const saved = await this.catalog.voidConfirmedSale({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        saleId,
        ...(body.data.reason === undefined ? {} : { reason: body.data.reason }),
      });
      return {
        replayed: saved.replayed,
        commandId: saved.commandId,
        sale: saved.result.sale,
        before: saved.result.before,
        after: saved.result.after,
      };
    }, saleChangeResponseSchema);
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
        ...(input.financialAccountId === undefined
          ? {}
          : { financialAccountId: input.financialAccountId }),
        amountMinor: input.amountMinor,
        ...(input.withholdingAmountMinor === undefined
          ? {}
          : { withholdingAmountMinor: input.withholdingAmountMinor }),
        ...(input.withholdingKind === undefined ? {} : { withholdingKind: input.withholdingKind }),
        ...(input.check === undefined ? {} : { check: input.check }),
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

  @Get("proposals")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async proposals(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listPendingSaleProposals(actor.workspaceId, actor.userId),
      saleProposalsSchema,
    );
  }

  @Post("proposals")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...PROPOSE_ROLES)
  async submitProposal(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = submitSaleProposalBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.submitSaleProposal({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        proposalId: input.proposalId,
        customerPartyId: input.customerPartyId,
        sellerPartyId: input.sellerPartyId,
        description: input.description,
        saleDate: input.saleDate,
        dueDate: input.dueDate,
        expectedCashDate: input.expectedCashDate,
        currency: input.currency,
        netAmountMinor: input.netAmountMinor,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, proposal: saved.result };
    }, saleProposalResponseSchema);
  }

  @Post("proposals/:proposalId/corrections")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole("ADMIN")
  async correctProposal(
    @Actor() actor: ActorContext,
    @Param("proposalId") proposalId: string,
    @Req() request: FastifyRequest,
  ) {
    return this.versionedProposal(actor, proposalId, request, (input) =>
      this.catalog.correctSaleProposal(input),
    );
  }

  @Post("proposals/:proposalId/confirm")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole("ADMIN")
  async confirmProposal(
    @Actor() actor: ActorContext,
    @Param("proposalId") proposalId: string,
    @Req() request: FastifyRequest,
  ) {
    if (!zUuid(proposalId)) {
      throw new BadRequestException(INVALID);
    }
    const body = saleProposalResolutionBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    return this.command(async () => {
      const saved = await this.catalog.confirmSaleProposal({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        proposalId,
        expectedVersion: body.data.expectedVersion,
      });
      return {
        replayed: saved.replayed,
        commandId: saved.commandId,
        proposal: saved.result.proposal,
        sale: saved.result.sale,
      };
    }, confirmedSaleProposalResponseSchema);
  }

  @Post("proposals/:proposalId/reject")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole("ADMIN")
  async rejectProposal(
    @Actor() actor: ActorContext,
    @Param("proposalId") proposalId: string,
    @Req() request: FastifyRequest,
  ) {
    if (!zUuid(proposalId)) {
      throw new BadRequestException(INVALID);
    }
    const body = saleProposalResolutionBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    return this.command(async () => {
      const saved = await this.catalog.rejectSaleProposal({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        proposalId,
        expectedVersion: body.data.expectedVersion,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, proposal: saved.result };
    }, saleProposalResponseSchema);
  }

  private async versionedProposal(
    actor: ActorContext,
    proposalId: string,
    request: FastifyRequest,
    save: (
      input: Parameters<CatalogRead["correctSaleProposal"]>[0],
    ) => ReturnType<CatalogRead["correctSaleProposal"]>,
  ) {
    if (!zUuid(proposalId)) {
      throw new BadRequestException(INVALID);
    }
    const body = saleProposalVersionBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await save({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        proposalId,
        expectedVersion: input.expectedVersion,
        customerPartyId: input.customerPartyId,
        sellerPartyId: input.sellerPartyId,
        description: input.description,
        saleDate: input.saleDate,
        dueDate: input.dueDate,
        expectedCashDate: input.expectedCashDate,
        currency: input.currency,
        netAmountMinor: input.netAmountMinor,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, proposal: saved.result };
    }, saleProposalResponseSchema);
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
      if (error instanceof SaleLockedError || error instanceof SaleTransitionError) {
        throw new ConflictException({ error: error.message });
      }
      if (error instanceof IdempotencyConflictError) {
        throw new ConflictException(CONFLICT);
      }
      if (
        error instanceof SaleError ||
        error instanceof SaleProposalError ||
        error instanceof CollectionError
      ) {
        throw new UnprocessableEntityException(UNPROCESSABLE);
      }
      if (postgresCode(error) === "23505") {
        throw new ConflictException(DUPLICATE);
      }
      throw new InternalServerErrorException(FAILED);
    }
  }
}

function periodRange(query: unknown): { year: number | null; month: number | null } {
  const parsed = salesPeriodQuerySchema.safeParse(query);
  if (!parsed.success) {
    throw new BadRequestException(INVALID);
  }
  return {
    year: parsed.data.year === undefined ? null : Number(parsed.data.year),
    month: parsed.data.month === undefined ? null : Number(parsed.data.month),
  };
}

function salesListFilters(query: unknown): {
  range: { year: number | null; month: number | null };
  billingStatus: ConfirmedSale["billingStatus"] | undefined;
  collectionStatus: ConfirmedSale["collectionState"] | undefined;
} {
  const parsed = salesListQuerySchema.safeParse(query);
  if (!parsed.success) {
    throw new BadRequestException(INVALID);
  }
  return {
    range: {
      year: parsed.data.year === undefined ? null : Number(parsed.data.year),
      month: parsed.data.month === undefined ? null : Number(parsed.data.month),
    },
    billingStatus: parsed.data.billingStatus,
    collectionStatus: parsed.data.collectionStatus,
  };
}

function requiredSellerPartyId(actor: ActorContext): string {
  const sellerId = sellerPartyId(actor);
  if (sellerId === undefined) {
    throw new ForbiddenException(CATALOG_FORBIDDEN);
  }
  return sellerId;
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

function zUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function postgresCode(error: unknown): string | undefined {
  if (error !== null && typeof error === "object" && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}
