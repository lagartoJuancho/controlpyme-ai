/**
 * Catalog reads. The workspace is the ActorContext workspace (INV-SEC-033).
 *
 * Customers, sellers and account names are visible to every operating role.
 * Suppliers, balances and consolidated cash are visible to admin, operator and owner.
 * A seller does not receive the cash position.
 */

import {
  Controller,
  Get,
  HttpException,
  Inject,
  InternalServerErrorException,
  UseGuards,
} from "@nestjs/common";
import type { ActorContext, MembershipRole } from "@controlpyme/access";
import type { CatalogRead } from "@controlpyme/persistence";
import type { ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import {
  catalogAccountsSchema,
  catalogBalancesSchema,
  catalogPartiesSchema,
  catalogSellersSchema,
  consolidatedCashSchema,
} from "./catalog.schema.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { RequireRole, RoleGuard } from "./role.guard.js";
import { SessionGuard } from "./session.guard.js";

export const CATALOG = Symbol("CATALOG");

const CATALOG_GUARDS = [SessionGuard, CapabilityGuard, RoleGuard] as const;
const OPERATING_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "SELLER",
] as const satisfies readonly MembershipRole[];
const TREASURY_ROLES = ["ADMIN", "OPERATOR", "OWNER"] as const satisfies readonly MembershipRole[];
const UNREADABLE = { error: "No pudimos leer el catálogo." };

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
  @RequireRole(...TREASURY_ROLES)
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
  @RequireRole(...TREASURY_ROLES)
  async balances(@Actor() actor: ActorContext) {
    return this.read(() => this.catalog.listBalances(actor.workspaceId), catalogBalancesSchema);
  }

  @Get("cash")
  @RequireCapability("session.use")
  @RequireRole(...TREASURY_ROLES)
  async cash(@Actor() actor: ActorContext) {
    return this.read(async () => {
      const balanceMinor = await this.catalog.readConsolidatedCash(actor.workspaceId);
      return { balanceMinor };
    }, consolidatedCashSchema);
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
}
