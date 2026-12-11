/**
 * Catalog reads. The workspace is the ActorContext workspace (INV-SEC-033).
 *
 * Customers, sellers and account names are visible to every operating role.
 * Suppliers, balances and consolidated cash are visible to admin, operator and owner.
 * A seller does not receive the cash position.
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
  NotFoundException,
  Patch,
  Post,
  Req,
  UnprocessableEntityException,
  UseGuards,
} from "@nestjs/common";
import type { ActorContext, MembershipRole } from "@controlpyme/access";
import {
  CommandInputError,
  IdempotencyConflictError,
  MasterDataError,
  type CatalogRead,
} from "@controlpyme/persistence";
import type { FastifyRequest } from "fastify";
import { ZodError, type ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import {
  catalogAccountsSchema,
  catalogBalancesSchema,
  catalogPartiesSchema,
  catalogSellersSchema,
  companyProfileSchema,
  consolidatedCashSchema,
  openAccountBodySchema,
  openAccountResponseSchema,
  registerPartnerBodySchema,
  registerPartyBodySchema,
  registerPartyResponseSchema,
  updateCompanyBodySchema,
  updateCompanyResponseSchema,
} from "./catalog.schema.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CsrfGuard } from "./csrf.guard.js";
import { RequireRole, RoleGuard } from "./role.guard.js";
import { SessionGuard } from "./session.guard.js";

export const CATALOG = Symbol("CATALOG");

const CATALOG_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard] as const;
const OPERATING_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "SELLER",
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
const TREASURY_ROLES = ["ADMIN", "OPERATOR", "OWNER"] as const satisfies readonly MembershipRole[];
const TREASURY_READ_ROLES = [
  ...TREASURY_ROLES,
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
const WRITE_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard, CsrfGuard] as const;
const UNREADABLE = { error: "No pudimos leer el catálogo." };
const INVALID = { error: "Revisá los datos." };
const CONFLICT = { error: "Esa clave ya se usó con otros datos." };
const DUPLICATE = { error: "Ya hay un registro con esos datos." };
const UNPROCESSABLE = { error: "No se pudo guardar." };

@Controller("catalog")
@UseGuards(...CATALOG_GUARDS)
export class CatalogController {
  constructor(@Inject(CATALOG) private readonly catalog: CatalogRead) {}

  @Get("customers")
  @RequireCapability("session.use")
  @RequireRole(...OPERATING_ROLES)
  async customers(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.listCustomers(actor.workspaceId), catalogPartiesSchema);
  }

  @Get("sellers")
  @RequireCapability("session.use")
  @RequireRole(...OPERATING_ROLES)
  async sellers(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.listSellers(actor.workspaceId), catalogSellersSchema);
  }

  @Get("suppliers")
  @RequireCapability("session.use")
  @RequireRole(...TREASURY_READ_ROLES)
  async suppliers(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.listSuppliers(actor.workspaceId), catalogPartiesSchema);
  }

  @Get("accounts")
  @RequireCapability("session.use")
  @RequireRole(...OPERATING_ROLES)
  async accounts(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.listAccounts(actor.workspaceId), catalogAccountsSchema);
  }

  @Get("balances")
  @RequireCapability("session.use")
  @RequireRole(...TREASURY_READ_ROLES)
  async balances(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.listBalances(actor.workspaceId), catalogBalancesSchema);
  }

  @Get("cash")
  @RequireCapability("session.use")
  @RequireRole(...TREASURY_READ_ROLES)
  async cash(@Actor() actor: ActorContext) {
    return this.read(async () => {
      const balanceMinor = await this.catalog.readConsolidatedCash(actor.workspaceId);
      return { balanceMinor };
    }, consolidatedCashSchema);
  }

  @Post("parties")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...TREASURY_ROLES)
  async createParty(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = registerPartyBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.registerParty({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        partyId: input.partyId,
        displayName: input.displayName,
        ...(input.taxId === undefined ? {} : { taxId: input.taxId }),
        customer: input.customer,
        seller: input.seller,
        supplier: input.supplier === true,
        partner: false,
        ...(input.sellerUserId === undefined ? {} : { sellerUserId: input.sellerUserId }),
      });
      return { replayed: saved.replayed, commandId: saved.commandId, party: saved.result };
    }, registerPartyResponseSchema);
  }

  @Post("partners")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole("ADMIN")
  async createPartner(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = registerPartnerBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.registerParty({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        partyId: input.partyId,
        displayName: input.displayName,
        ...(input.taxId === undefined ? {} : { taxId: input.taxId }),
        customer: false,
        seller: false,
        supplier: false,
        partner: true,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, party: saved.result };
    }, registerPartyResponseSchema);
  }

  @Post("accounts")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...TREASURY_ROLES)
  async createAccount(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = openAccountBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.openFinancialAccount({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        accountId: input.accountId,
        name: input.name,
        kind: input.kind,
        currency: input.currency,
        includedInCash: input.includedInCash,
        movesCash: input.kind !== "canje",
      });
      return { replayed: saved.replayed, commandId: saved.commandId, account: saved.result };
    }, openAccountResponseSchema);
  }

  @Get("company")
  @RequireCapability("session.use")
  @RequireRole("ADMIN")
  async company(@Actor() actor: ActorContext) {
    return this.read(async () => {
      const profile = await this.catalog.readCompanyProfile(actor.workspaceId);
      if (profile === null) {
        throw new NotFoundException({ error: "No hay una empresa cargada." });
      }
      return { legalName: profile.legalName, taxId: profile.taxId };
    }, companyProfileSchema);
  }

  @Patch("company")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole("ADMIN")
  async updateCompany(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = updateCompanyBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    return this.command(async () => {
      const saved = await this.catalog.updateCompanyProfile({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        legalName: body.data.legalName,
        taxId: body.data.taxId,
      });
      return {
        replayed: saved.replayed,
        commandId: saved.commandId,
        company: { legalName: saved.result.legalName, taxId: saved.result.taxId },
      };
    }, updateCompanyResponseSchema);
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
      if (error instanceof MasterDataError) {
        throw new UnprocessableEntityException(UNPROCESSABLE);
      }
      if (postgresCode(error) === "23505") {
        throw new ConflictException(DUPLICATE);
      }
      throw new InternalServerErrorException(UNREADABLE);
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
