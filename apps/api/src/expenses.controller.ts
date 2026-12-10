/**
 * Confirmed expense and payment. The workspace and the actor come from ActorContext.
 * An active admin or operator confirms a supplier expense and records a payment
 * from a bank or cash account. Invoice A keeps the entered VAT as a fiscal credit.
 * Invoice C uses the entered total as the expense. Canje is not a payment.
 */

import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  HttpCode,
  HttpException,
  Inject,
  InternalServerErrorException,
  Get,
  Post,
  Req,
  UnprocessableEntityException,
  UseGuards,
} from "@nestjs/common";
import type { ActorContext, MembershipRole } from "@controlpyme/access";
import {
  CommandInputError,
  ExpenseError,
  IdempotencyConflictError,
  PaymentError,
  type CatalogRead,
} from "@controlpyme/persistence";
import type { FastifyRequest } from "fastify";
import { ZodError, type ZodType } from "zod";
import { Actor } from "./actor.decorator.js";
import { CapabilityGuard, RequireCapability } from "./authorization.guard.js";
import { CATALOG } from "./catalog.controller.js";
import { CsrfGuard } from "./csrf.guard.js";
import { RequireRole, RoleGuard } from "./role.guard.js";
import {
  confirmedExpensesSchema,
  confirmExpenseBodySchema,
  listedExpensePaymentsSchema,
  confirmExpenseResponseSchema,
  recordPaymentBodySchema,
  recordPaymentResponseSchema,
} from "./expenses.schema.js";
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
const PAYMENT_READ_ROLES = [
  "ADMIN",
  "OPERATOR",
  "OWNER",
  "ACCOUNTANT",
] as const satisfies readonly MembershipRole[];
const WRITE_ROLES = ["ADMIN", "OPERATOR"] as const satisfies readonly MembershipRole[];
const UNREADABLE = { error: "No pudimos leer los gastos." };
const INVALID = { error: "Revisá los datos." };
const CONFLICT = { error: "Esa clave ya se usó con otros datos." };
const DUPLICATE = { error: "Ya hay un registro con esos datos." };
const UNPROCESSABLE = { error: "No se pudo guardar." };
const FAILED = { error: "No pudimos guardar la operación." };

@Controller("expenses")
export class ExpensesController {
  constructor(@Inject(CATALOG) private readonly catalog: CatalogRead) {}

  @Get()
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...READ_ROLES)
  async expenses(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listConfirmedExpenses(actor.workspaceId, actor.userId),
      confirmedExpensesSchema,
    );
  }

  @Get("payments")
  @UseGuards(...READ_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...PAYMENT_READ_ROLES)
  async payments(@Actor() actor: ActorContext) {
    return this.read(
      () => this.catalog.listExpensePayments(actor.workspaceId),
      listedExpensePaymentsSchema,
    );
  }

  @Post()
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async confirm(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = confirmExpenseBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.confirmExpense({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        expenseId: input.expenseId,
        supplierPartyId: input.supplierPartyId,
        description: input.description,
        ...(input.category === undefined ? {} : { category: input.category }),
        expenseDate: input.expenseDate,
        dueDate: input.dueDate,
        expectedPaymentDate: input.expectedPaymentDate,
        currency: input.currency,
        invoiceKind: input.invoiceKind,
        ...(input.invoiceKind === "A"
          ? { netAmountMinor: input.netAmountMinor, vatAmountMinor: input.vatAmountMinor }
          : { totalAmountMinor: input.totalAmountMinor }),
      });
      return { replayed: saved.replayed, commandId: saved.commandId, expense: saved.result };
    }, confirmExpenseResponseSchema);
  }

  @Post("payments")
  @HttpCode(200)
  @UseGuards(...WRITE_GUARDS)
  @RequireCapability("session.use")
  @RequireRole(...WRITE_ROLES)
  async pay(@Actor() actor: ActorContext, @Req() request: FastifyRequest) {
    const body = recordPaymentBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new BadRequestException(INVALID);
    }
    const input = body.data;
    return this.command(async () => {
      const saved = await this.catalog.recordPayment({
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        idempotencyKey: idempotencyKey(request),
        commandId: randomUUID(),
        correlationId: randomUUID(),
        paymentId: input.paymentId,
        supplierPartyId: input.supplierPartyId,
        financialAccountId: input.financialAccountId,
        amountMinor: input.amountMinor,
        paymentDate: input.paymentDate,
        currency: input.currency,
        ...(input.note === undefined ? {} : { note: input.note }),
        allocations: input.allocations,
      });
      return { replayed: saved.replayed, commandId: saved.commandId, payment: saved.result };
    }, recordPaymentResponseSchema);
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
      if (error instanceof ExpenseError || error instanceof PaymentError) {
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
