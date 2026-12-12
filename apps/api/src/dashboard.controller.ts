/**
 * Operational dashboard. The workspace is the ActorContext workspace.
 * Admin, operator and owner see the company. A seller sees only that
 * seller's sales, allocated collections and open receivables.
 */

import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  HttpException,
  Inject,
  InternalServerErrorException,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { ActorContext, MembershipRole } from "@controlpyme/access";
import { CommandInputError, type CatalogRead } from "@controlpyme/persistence";
import type { FastifyRequest } from "fastify";
import type { ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CATALOG } from "./catalog.controller.js";
import {
  dashboardQuerySchema,
  dashboardResponseSchema,
  monthEndQuerySchema,
  monthEndResponseSchema,
} from "./dashboard.schema.js";
import { RequireRole, RoleGuard } from "./role.guard.js";
import { SessionGuard } from "./session.guard.js";

const GUARDS = [SessionGuard, CapabilityGuard, RoleGuard] as const;
const OPERATING_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "SELLER",
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
/** The month-end close is a company view: a seller does not see cash or profit. */
const MONTH_END_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
const ARGENTINA = "America/Argentina/Buenos_Aires";
const INVALID_MONTH = { error: "Revisá el mes elegido." };
const INVALID_RANGE = { error: "Revisá el rango de fechas." };
const UNREADABLE = { error: "No pudimos leer el inicio." };
const SELLER_UNRESOLVED = { error: "No hay un vendedor asociado a tu usuario." };

@Controller("dashboard")
@UseGuards(...GUARDS)
export class DashboardController {
  constructor(@Inject(CATALOG) private readonly catalog: CatalogRead) {}

  @Get()
  @RequireCapability("session.use")
  @RequireRole(...OPERATING_ROLES)
  async dashboard(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const query = dashboardQuerySchema.safeParse(request.query);
    if (!query.success) {
      throw new BadRequestException(INVALID_RANGE);
    }
    return this.read(() => {
      const sellerPartyId = this.sellerParty(actor);
      return this.catalog.readOperationalDashboard({
        workspaceId: actor.workspaceId,
        from: query.data.from,
        to: query.data.to,
        sellerPartyId,
      });
    }, dashboardResponseSchema);
  }

  @Get("month-end")
  @RequireCapability("session.use")
  @RequireRole(...MONTH_END_ROLES)
  async monthEnd(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const query = monthEndQuerySchema.safeParse(request.query);
    if (!query.success) {
      throw new BadRequestException(INVALID_MONTH);
    }
    return this.read(
      () =>
        this.catalog.readMonthEndDashboard({
          workspaceId: actor.workspaceId,
          year: query.data.year,
          month: query.data.month,
          asOf: argentinaToday(),
        }),
      monthEndResponseSchema,
      INVALID_MONTH,
    );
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
    throw new ForbiddenException(SELLER_UNRESOLVED);
  }

  private async read<T>(
    load: () => Promise<T>,
    schema: ZodType<T>,
    invalid: { error: string } = INVALID_RANGE,
  ): Promise<T> {
    try {
      return schema.parse(await load());
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      if (error instanceof CommandInputError) {
        throw new BadRequestException(invalid);
      }
      throw new InternalServerErrorException(UNREADABLE);
    }
  }
}

/** Today in Argentina as YYYY-MM-DD: the month-end stocks never read past it. */
export function argentinaToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ARGENTINA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return value("year") + "-" + value("month") + "-" + value("day");
}
