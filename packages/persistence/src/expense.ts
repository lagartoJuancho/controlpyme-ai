/**
 * Confirmed expense (EP-14-012).
 *
 * An active admin or operator confirms an expense owed to an active supplier.
 * Invoice A keeps the entered net as the economic expense and net plus the
 * entered VAT as the payable. That VAT is computable. Invoice C uses the entered
 * total as both the economic expense and the payable, with no computable VAT.
 * No purchase rate, perception or withholding is calculated. Cash does not move.
 * The live payable is the total minus later payment allocations.
 * An expense a partner paid out of pocket (Bloque 1B) has no payable and moves no
 * cash. The company owes that partner instead, and the monthly result still counts it.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const MAX_MINOR = 9223372036854775807n;
const MAX_DESCRIPTION = 500;
const MAX_CATEGORY = 80;

export class ExpenseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExpenseError";
  }
}

/** A domain rule about fixed costs or templates. The message is shown to the user, in Spanish. */
export class ExpenseRuleError extends ExpenseError {
  constructor(message: string) {
    super(message);
    this.name = "ExpenseRuleError";
  }
}

export const COST_TYPES = ["fixed", "variable"] as const;
export type CostType = (typeof COST_TYPES)[number];

type CommandIdentity = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
};

export type ExpenseConfirmation = CommandIdentity & {
  readonly expenseId: string;
  readonly supplierPartyId: string;
  readonly description: string;
  readonly category?: string;
  readonly expenseDate: string;
  readonly dueDate: string;
  readonly expectedPaymentDate: string;
  readonly currency: string;
  readonly invoiceKind: "A" | "C";
  readonly netAmountMinor?: string;
  readonly vatAmountMinor?: string;
  readonly totalAmountMinor?: string;
  /** Defaults to variable. A recurring template requires fixed. */
  readonly costType?: CostType;
  readonly recurringTemplateId?: string;
  /** The partner who paid the supplier out of pocket. Only ARS. Excludes any payable. */
  readonly paidByPartnerPartyId?: string;
  /** Roles allowed to confirm. Defaults to ADMIN and OPERATOR (the web). */
  readonly allowedRoles?: readonly string[];
};

export type ConfirmedExpense = {
  readonly expenseId: string;
  readonly supplierPartyId: string;
  readonly description: string;
  readonly category: string | null;
  readonly expenseDate: string;
  readonly dueDate: string;
  readonly expectedPaymentDate: string;
  readonly currency: string;
  readonly invoiceKind: "A" | "C";
  readonly vatComputable: boolean;
  readonly netAmountMinor: string;
  readonly vatAmountMinor: string;
  readonly totalAmountMinor: string;
  readonly economicAmountMinor: string;
  readonly paymentState: "pending" | "partial" | "paid" | "paid_by_partner";
  /** Null for an expense a partner paid: it has no payable to the supplier. */
  readonly payableId: string | null;
  readonly payableOpenAmountMinor: string;
  readonly cashMoved: false;
  readonly costType: CostType;
  readonly recurringTemplateId: string | null;
  readonly paidByPartnerId: string | null;
  readonly paidByPartnerName: string | null;
};

type ExpenseRow = {
  expense_id: string;
  supplier_party_id: string;
  description: string;
  category: string | null;
  expense_date: string;
  due_date: string;
  expected_payment_date: string;
  currency: string;
  invoice_kind: string;
  vat_computable: boolean;
  net_amount_minor: string;
  vat_amount_minor: string;
  total_amount_minor: string;
  payment_state: string;
  cost_type: string;
  recurring_template_id: string | null;
  paid_by_partner_id: string | null;
  paid_by_partner_name: string | null;
  payable_id: string | null;
  open_amount_minor: string | null;
  allocated_amount_minor: string;
};

export async function confirmExpense(
  pool: pg.Pool,
  input: ExpenseConfirmation,
): Promise<CommandSuccess<ConfirmedExpense>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to confirm an expense");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const expenseId = requireToken(input.expenseId, "expenseId");
  const supplierPartyId = requireToken(input.supplierPartyId, "supplierPartyId");
  const description = requireDescription(input.description);
  const category = optionalCategory(input.category);
  const expenseDate = requireDate(input.expenseDate, "expenseDate");
  const dueDate = requireDate(input.dueDate, "dueDate");
  const expectedPaymentDate = requireDate(input.expectedPaymentDate, "expectedPaymentDate");
  let currency: string;
  try {
    currency = assertIso4217CurrencyCode(input.currency);
  } catch (error) {
    throw new CommandInputError(error instanceof Error ? error.message : "invalid currency");
  }
  const amounts = amountsFor(input);
  const costType = input.costType ?? "variable";
  if (!(COST_TYPES as readonly string[]).includes(costType)) {
    throw new CommandInputError("costType must be fixed or variable");
  }
  if (input.recurringTemplateId !== undefined && costType !== "fixed") {
    throw new CommandInputError("a recurring template requires a fixed cost");
  }
  const recurringTemplateId =
    input.recurringTemplateId === undefined
      ? null
      : requireToken(input.recurringTemplateId, "recurringTemplateId");
  const paidByPartnerPartyId =
    input.paidByPartnerPartyId === undefined
      ? null
      : requireToken(input.paidByPartnerPartyId, "paidByPartnerPartyId");
  if (paidByPartnerPartyId !== null && currency !== "ARS") {
    throw new CommandInputError("an expense paid by a partner is recorded in ARS");
  }
  const payload = {
    expenseId,
    supplierPartyId,
    description,
    category,
    expenseDate,
    dueDate,
    expectedPaymentDate,
    currency,
    invoiceKind: input.invoiceKind,
    vatComputable: amounts.vatComputable,
    netAmountMinor: amounts.net.toString(),
    vatAmountMinor: amounts.vat.toString(),
    totalAmountMinor: amounts.total.toString(),
    costType,
    recurringTemplateId,
    paidByPartnerPartyId,
  };

  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "expenses.expense",
      action: "expenses.expense.confirm",
      subjectType: "expense",
      subjectId: expenseId,
      outboxType: "expenses.expense.confirmed",
      payload,
    },
    async (client) => {
      const actor = await client.query(
        `SELECT 1
         FROM access.membership
         WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
        [input.workspaceId, actorId, [...(input.allowedRoles ?? ["ADMIN", "OPERATOR"])]],
      );
      if ((actor.rowCount ?? 0) !== 1) {
        throw new ExpenseError("only an active admin or operator can confirm an expense");
      }
      const supplier = await client.query(
        `SELECT 1
         FROM parties.supplier AS supplier
         JOIN parties.party AS party
           ON party.workspace_id = supplier.workspace_id AND party.id = supplier.party_id
         WHERE supplier.workspace_id = $1 AND supplier.party_id = $2 AND party.status = 'active'`,
        [input.workspaceId, supplierPartyId],
      );
      if ((supplier.rowCount ?? 0) !== 1) {
        throw new ExpenseError("supplier must be an active supplier in this workspace");
      }
      if (recurringTemplateId !== null) {
        const template = await client.query(
          `SELECT 1 FROM expenses.recurring_expense_template
           WHERE workspace_id = $1 AND id = $2 AND active`,
          [input.workspaceId, recurringTemplateId],
        );
        if ((template.rowCount ?? 0) !== 1) {
          throw new ExpenseRuleError("La plantilla de gasto fijo no existe o está inactiva.");
        }
      }
      let paidByPartnerName: string | null = null;
      if (paidByPartnerPartyId !== null) {
        const partner = await client.query<{ display_name: string }>(
          `SELECT party.display_name
           FROM parties.partner AS partner
           JOIN parties.party AS party
             ON party.workspace_id = partner.workspace_id AND party.id = partner.party_id
           WHERE partner.workspace_id = $1 AND partner.party_id = $2 AND party.status = 'active'`,
          [input.workspaceId, paidByPartnerPartyId],
        );
        if ((partner.rowCount ?? 0) !== 1 || partner.rows[0] === undefined) {
          throw new ExpenseRuleError("El socio que pagó no existe o está inactivo.");
        }
        paidByPartnerName = partner.rows[0].display_name;
      }
      const paymentState = paidByPartnerPartyId === null ? "pending" : "paid_by_partner";
      const payableId = paidByPartnerPartyId === null ? randomUUID() : null;
      await client.query(
        `INSERT INTO expenses.expense (
           workspace_id, id, supplier_party_id, description, category, expense_date,
           due_date, expected_payment_date, currency, invoice_kind, vat_computable,
           net_amount_minor, vat_amount_minor, total_amount_minor, payment_state,
           cost_type, recurring_template_id, paid_by_partner_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
        [
          input.workspaceId,
          expenseId,
          supplierPartyId,
          description,
          category,
          expenseDate,
          dueDate,
          expectedPaymentDate,
          currency,
          input.invoiceKind,
          amounts.vatComputable,
          amounts.net.toString(),
          amounts.vat.toString(),
          amounts.total.toString(),
          paymentState,
          costType,
          recurringTemplateId,
          paidByPartnerPartyId,
        ],
      );
      if (payableId !== null) {
        await client.query(
          `INSERT INTO expenses.payable (
             workspace_id, id, expense_id, currency, original_amount_minor,
             paid_amount_minor, open_amount_minor
           ) VALUES ($1, $2, $3, $4, $5, 0, $5)`,
          [input.workspaceId, payableId, expenseId, currency, amounts.total.toString()],
        );
      }
      return confirmedExpense({
        ...payload,
        economicAmountMinor: amounts.net.toString(),
        paymentState,
        payableId,
        payableOpenAmountMinor: payableId === null ? "0" : amounts.total.toString(),
        cashMoved: false,
        costType,
        recurringTemplateId,
        paidByPartnerId: paidByPartnerPartyId,
        paidByPartnerName,
      });
    },
  );
}

export async function listConfirmedExpenses(
  pool: pg.Pool,
  workspaceId: string,
  actorId?: string,
): Promise<readonly ConfirmedExpense[]> {
  requireToken(workspaceId, "workspaceId");
  return withTenantDbContext(
    pool,
    {
      tenantContext: {
        workspaceId,
        ...(actorId === undefined ? {} : { actorId: requireToken(actorId, "actorId") }),
      },
      readOnly: true,
    },
    async (client) => {
      const result = await client.query<ExpenseRow>(
        `${EXPENSE_SELECT} WHERE expense.workspace_id = $1 ORDER BY expense.expense_date, expense.id`,
        [workspaceId],
      );
      return result.rows.map(toConfirmedExpense);
    },
  );
}

export async function readConfirmedExpense(
  pool: pg.Pool,
  workspaceId: string,
  expenseId: string,
  actorId?: string,
): Promise<ConfirmedExpense> {
  requireToken(workspaceId, "workspaceId");
  const id = requireToken(expenseId, "expenseId");
  return withTenantDbContext(
    pool,
    {
      tenantContext: {
        workspaceId,
        ...(actorId === undefined ? {} : { actorId: requireToken(actorId, "actorId") }),
      },
      readOnly: true,
    },
    async (client) => {
      const result = await client.query<ExpenseRow>(
        `${EXPENSE_SELECT} WHERE expense.workspace_id = $1 AND expense.id = $2`,
        [workspaceId, id],
      );
      const row = result.rows[0];
      if (row === undefined) {
        throw new ExpenseError("confirmed expense was not found");
      }
      return toConfirmedExpense(row);
    },
  );
}

const EXPENSE_SELECT = `SELECT
         expense.id::text AS expense_id,
         expense.supplier_party_id::text AS supplier_party_id,
         expense.description,
         expense.category,
         expense.expense_date::text AS expense_date,
         expense.due_date::text AS due_date,
         expense.expected_payment_date::text AS expected_payment_date,
         expense.currency,
         expense.invoice_kind,
         expense.vat_computable,
         expense.net_amount_minor::text AS net_amount_minor,
         expense.vat_amount_minor::text AS vat_amount_minor,
         expense.total_amount_minor::text AS total_amount_minor,
         expense.payment_state,
         expense.cost_type,
         expense.recurring_template_id::text AS recurring_template_id,
         expense.paid_by_partner_id::text AS paid_by_partner_id,
         partner_party.display_name AS paid_by_partner_name,
         payable.id::text AS payable_id,
         payable.open_amount_minor::text AS open_amount_minor,
         COALESCE((
           SELECT SUM(allocation.amount_minor)
           FROM reconciliation.payment_expense_allocation AS allocation
           WHERE allocation.workspace_id = expense.workspace_id
             AND allocation.expense_id = expense.id
         ), 0)::text AS allocated_amount_minor
       FROM expenses.expense AS expense
       LEFT JOIN expenses.payable AS payable
         ON payable.workspace_id = expense.workspace_id
        AND payable.expense_id = expense.id
       LEFT JOIN parties.party AS partner_party
         ON partner_party.workspace_id = expense.workspace_id
        AND partner_party.id = expense.paid_by_partner_id`;

function toConfirmedExpense(row: ExpenseRow): ConfirmedExpense {
  if (row.invoice_kind !== "A" && row.invoice_kind !== "C") {
    throw new ExpenseError("confirmed expense invoice kind is not A or C");
  }
  const common = {
    expenseId: row.expense_id,
    supplierPartyId: row.supplier_party_id,
    description: row.description,
    category: row.category,
    expenseDate: row.expense_date,
    dueDate: row.due_date,
    expectedPaymentDate: row.expected_payment_date,
    currency: row.currency.trim(),
    invoiceKind: row.invoice_kind as "A" | "C",
    vatComputable: row.vat_computable,
    netAmountMinor: row.net_amount_minor,
    vatAmountMinor: row.vat_amount_minor,
    totalAmountMinor: row.total_amount_minor,
    economicAmountMinor: row.net_amount_minor,
    cashMoved: false as const,
    costType: row.cost_type === "fixed" ? ("fixed" as const) : ("variable" as const),
    recurringTemplateId: row.recurring_template_id,
    paidByPartnerId: row.paid_by_partner_id,
    paidByPartnerName: row.paid_by_partner_name,
  };
  if (row.paid_by_partner_id !== null) {
    if (row.payment_state !== "paid_by_partner" || row.payable_id !== null) {
      throw new ExpenseError("expense paid by a partner keeps no payable");
    }
    return confirmedExpense({
      ...common,
      paymentState: "paid_by_partner",
      payableId: null,
      payableOpenAmountMinor: "0",
    });
  }
  if (
    row.payment_state !== "pending" ||
    row.payable_id === null ||
    row.open_amount_minor === null
  ) {
    throw new ExpenseError("confirmed expense keeps the pending payment snapshot");
  }
  const original = BigInt(row.open_amount_minor);
  const allocated = BigInt(row.allocated_amount_minor);
  if (allocated < 0n || allocated > original) {
    throw new ExpenseError("expense allocations are outside the payable");
  }
  const open = original - allocated;
  return confirmedExpense({
    ...common,
    paymentState: open === original ? "pending" : open === 0n ? "paid" : "partial",
    payableId: row.payable_id,
    payableOpenAmountMinor: open.toString(),
  });
}

function confirmedExpense(value: ConfirmedExpense): ConfirmedExpense {
  return value;
}

function amountsFor(input: ExpenseConfirmation): {
  net: bigint;
  vat: bigint;
  total: bigint;
  vatComputable: boolean;
} {
  if (input.invoiceKind === "A") {
    if (input.netAmountMinor === undefined || input.vatAmountMinor === undefined) {
      throw new CommandInputError("invoice A requires the entered net and VAT");
    }
    if (input.totalAmountMinor !== undefined) {
      throw new CommandInputError("invoice A total is net plus the entered VAT");
    }
    const net = requirePositiveMinor(input.netAmountMinor, "netAmountMinor");
    const vat = requireNonNegativeMinor(input.vatAmountMinor, "vatAmountMinor");
    const total = net + vat;
    if (total > MAX_MINOR) {
      throw new CommandInputError("invoice A total must fit a money amount");
    }
    return { net, vat, total, vatComputable: true };
  }
  if (input.invoiceKind === "C") {
    if (input.totalAmountMinor === undefined) {
      throw new CommandInputError("invoice C requires the entered total");
    }
    if (input.netAmountMinor !== undefined || input.vatAmountMinor !== undefined) {
      throw new CommandInputError("invoice C total is the expense and has no computable VAT");
    }
    const total = requirePositiveMinor(input.totalAmountMinor, "totalAmountMinor");
    return { net: total, vat: 0n, total, vatComputable: false };
  }
  throw new CommandInputError("invoiceKind must be A or C");
}

function requirePositiveMinor(value: string, field: string): bigint {
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new CommandInputError(`${field} must be a positive integer minor amount`);
  }
  const amount = BigInt(value);
  if (amount > MAX_MINOR) {
    throw new CommandInputError(`${field} must fit a money amount`);
  }
  return amount;
}

function requireNonNegativeMinor(value: string, field: string): bigint {
  if (!/^(0|[1-9][0-9]*)$/.test(value)) {
    throw new CommandInputError(`${field} must be a non-negative integer minor amount`);
  }
  const amount = BigInt(value);
  if (amount > MAX_MINOR) {
    throw new CommandInputError(`${field} must fit a money amount`);
  }
  return amount;
}

function requireDate(value: string, field: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new CommandInputError(`${field} must be an explicit calendar date`);
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new CommandInputError(`${field} must be an explicit calendar date`);
  }
  return value;
}

function requireDescription(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > MAX_DESCRIPTION) {
    throw new CommandInputError(
      `description is required and must be at most ${MAX_DESCRIPTION} characters`,
    );
  }
  return trimmed;
}

function optionalCategory(value: string | undefined): string | null {
  if (value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > MAX_CATEGORY) {
    throw new CommandInputError(`category must be at most ${MAX_CATEGORY} characters`);
  }
  return trimmed;
}

function requireToken(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 256) {
    throw new CommandInputError(`${field} is required and must be at most 256 characters`);
  }
  return trimmed;
}

export type ChatExpenseVoid = CommandIdentity & {
  readonly expenseId: string;
  /** The payment the chat recorded for this expense, if it was paid from an account. */
  readonly paymentId?: string;
  readonly allowedRoles?: readonly string[];
};

export type VoidedChatExpense = {
  readonly expenseId: string;
  readonly paymentId: string | null;
  readonly removed: true;
};

/**
 * Anular from Telegram (Bloque 2B). Removes an expense the chat just created,
 * with the payment and cash movement the same chat recorded for it. It refuses
 * when anything else touched the expense (another payment, a linked receipt), so
 * the web stays the place for real corrections. The command itself is audited.
 */
export async function voidChatExpense(
  pool: pg.Pool,
  input: ChatExpenseVoid,
): Promise<CommandSuccess<VoidedChatExpense>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to void an expense");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const expenseId = requireToken(input.expenseId, "expenseId");
  const paymentId =
    input.paymentId === undefined ? null : requireToken(input.paymentId, "paymentId");
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "expenses.expense",
      action: "expenses.expense.void_from_chat",
      subjectType: "expense",
      subjectId: expenseId,
      outboxType: "expenses.expense.voided_from_chat",
      payload: { expenseId, paymentId },
    },
    async (client) => {
      await requireExpenseActor(client, input.workspaceId, actorId, input.allowedRoles);
      const expense = await client.query(
        `SELECT 1 FROM expenses.expense WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
        [input.workspaceId, expenseId],
      );
      if ((expense.rowCount ?? 0) !== 1) {
        throw new ExpenseRuleError("El gasto ya no existe.");
      }
      const allocations = await client.query<{ payment_id: string }>(
        `SELECT payment_id::text AS payment_id
         FROM reconciliation.payment_expense_allocation
         WHERE workspace_id = $1 AND expense_id = $2`,
        [input.workspaceId, expenseId],
      );
      for (const row of allocations.rows) {
        if (row.payment_id !== paymentId) {
          throw new ExpenseRuleError("El gasto tiene otros pagos. Anulalo desde la web.");
        }
      }
      if (paymentId !== null) {
        const others = await client.query(
          `SELECT 1 FROM reconciliation.payment_expense_allocation
           WHERE workspace_id = $1 AND payment_id = $2 AND expense_id <> $3`,
          [input.workspaceId, paymentId, expenseId],
        );
        if ((others.rowCount ?? 0) > 0) {
          throw new ExpenseRuleError("El pago cubre otros gastos. Anulalo desde la web.");
        }
      }
      const linked = await client.query(
        `SELECT 1 FROM documents.review_item
         WHERE workspace_id = $1 AND subject_type = 'expense' AND subject_id = $2`,
        [input.workspaceId, expenseId],
      );
      if ((linked.rowCount ?? 0) > 0) {
        throw new ExpenseRuleError(
          "El gasto tiene un comprobante vinculado. Anulalo desde la web.",
        );
      }
      if (paymentId !== null) {
        await client.query(
          `DELETE FROM reconciliation.payment_expense_allocation
           WHERE workspace_id = $1 AND payment_id = $2`,
          [input.workspaceId, paymentId],
        );
        await client.query(
          `DELETE FROM treasury.cash_movement WHERE workspace_id = $1 AND payment_id = $2`,
          [input.workspaceId, paymentId],
        );
        await client.query(`DELETE FROM treasury.payment WHERE workspace_id = $1 AND id = $2`, [
          input.workspaceId,
          paymentId,
        ]);
      }
      await client.query(
        `DELETE FROM expenses.payable WHERE workspace_id = $1 AND expense_id = $2`,
        [input.workspaceId, expenseId],
      );
      await client.query(`DELETE FROM expenses.expense WHERE workspace_id = $1 AND id = $2`, [
        input.workspaceId,
        expenseId,
      ]);
      return { expenseId, paymentId, removed: true as const };
    },
  );
}

export type ExpenseFixedMarking = CommandIdentity & {
  readonly expenseId: string;
  readonly recurringTemplateId?: string;
  readonly allowedRoles?: readonly string[];
};

export type MarkedFixedExpense = {
  readonly expenseId: string;
  readonly costType: "fixed";
  readonly recurringTemplateId: string | null;
};

/** "Marcar como fijo" from Telegram: a variable expense becomes fixed, optionally on a template. */
export async function markExpenseFixed(
  pool: pg.Pool,
  input: ExpenseFixedMarking,
): Promise<CommandSuccess<MarkedFixedExpense>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to change an expense");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const expenseId = requireToken(input.expenseId, "expenseId");
  const recurringTemplateId =
    input.recurringTemplateId === undefined
      ? null
      : requireToken(input.recurringTemplateId, "recurringTemplateId");
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "expenses.expense",
      action: "expenses.expense.mark_fixed",
      subjectType: "expense",
      subjectId: expenseId,
      outboxType: "expenses.expense.marked_fixed",
      payload: { expenseId, recurringTemplateId },
    },
    async (client) => {
      await requireExpenseActor(client, input.workspaceId, actorId, input.allowedRoles);
      if (recurringTemplateId !== null) {
        const template = await client.query(
          `SELECT 1 FROM expenses.recurring_expense_template
           WHERE workspace_id = $1 AND id = $2 AND active`,
          [input.workspaceId, recurringTemplateId],
        );
        if ((template.rowCount ?? 0) !== 1) {
          throw new ExpenseRuleError("La plantilla de gasto fijo no existe o está inactiva.");
        }
      }
      const updated = await client.query(
        `UPDATE expenses.expense
         SET cost_type = 'fixed', recurring_template_id = COALESCE($3::uuid, recurring_template_id)
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, expenseId, recurringTemplateId],
      );
      if ((updated.rowCount ?? 0) !== 1) {
        throw new ExpenseRuleError("El gasto ya no existe.");
      }
      return { expenseId, costType: "fixed" as const, recurringTemplateId };
    },
  );
}

async function requireExpenseActor(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
  allowedRoles: readonly string[] | undefined,
): Promise<void> {
  const actor = await client.query(
    `SELECT 1
     FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
    [workspaceId, actorId, [...(allowedRoles ?? ["ADMIN", "OPERATOR"])]],
  );
  if ((actor.rowCount ?? 0) !== 1) {
    throw new ExpenseError("only an active admin or operator can change an expense");
  }
}
