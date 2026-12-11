/**
 * Confirmed expense (EP-14-012).
 *
 * An active admin or operator confirms an expense owed to an active supplier.
 * Invoice A keeps the entered net as the economic expense and net plus the
 * entered VAT as the payable. That VAT is computable. Invoice C uses the entered
 * total as both the economic expense and the payable, with no computable VAT.
 * No purchase rate, perception or withholding is calculated. Cash does not move.
 * The live payable is the total minus later payment allocations.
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
  readonly paymentState: "pending" | "partial" | "paid";
  readonly payableId: string;
  readonly payableOpenAmountMinor: string;
  readonly cashMoved: false;
  readonly costType: CostType;
  readonly recurringTemplateId: string | null;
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
  payable_id: string;
  open_amount_minor: string;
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
         WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role IN ('ADMIN', 'OPERATOR')`,
        [input.workspaceId, actorId],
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
      const payableId = randomUUID();
      await client.query(
        `INSERT INTO expenses.expense (
           workspace_id, id, supplier_party_id, description, category, expense_date,
           due_date, expected_payment_date, currency, invoice_kind, vat_computable,
           net_amount_minor, vat_amount_minor, total_amount_minor, payment_state,
           cost_type, recurring_template_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'pending', $15, $16)`,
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
          costType,
          recurringTemplateId,
        ],
      );
      await client.query(
        `INSERT INTO expenses.payable (
           workspace_id, id, expense_id, currency, original_amount_minor,
           paid_amount_minor, open_amount_minor
         ) VALUES ($1, $2, $3, $4, $5, 0, $5)`,
        [input.workspaceId, payableId, expenseId, currency, amounts.total.toString()],
      );
      return confirmedExpense({
        ...payload,
        economicAmountMinor: amounts.net.toString(),
        paymentState: "pending",
        payableId,
        payableOpenAmountMinor: amounts.total.toString(),
        cashMoved: false,
        costType,
        recurringTemplateId,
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
         payable.id::text AS payable_id,
         payable.open_amount_minor::text AS open_amount_minor,
         COALESCE((
           SELECT SUM(allocation.amount_minor)
           FROM reconciliation.payment_expense_allocation AS allocation
           WHERE allocation.workspace_id = expense.workspace_id
             AND allocation.expense_id = expense.id
         ), 0)::text AS allocated_amount_minor
       FROM expenses.expense AS expense
       JOIN expenses.payable AS payable
         ON payable.workspace_id = expense.workspace_id
        AND payable.expense_id = expense.id`;

function toConfirmedExpense(row: ExpenseRow): ConfirmedExpense {
  if (row.invoice_kind !== "A" && row.invoice_kind !== "C") {
    throw new ExpenseError("confirmed expense invoice kind is not A or C");
  }
  if (row.payment_state !== "pending") {
    throw new ExpenseError("confirmed expense keeps the pending payment snapshot");
  }
  const original = BigInt(row.open_amount_minor);
  const allocated = BigInt(row.allocated_amount_minor);
  if (allocated < 0n || allocated > original) {
    throw new ExpenseError("expense allocations are outside the payable");
  }
  const open = original - allocated;
  return confirmedExpense({
    expenseId: row.expense_id,
    supplierPartyId: row.supplier_party_id,
    description: row.description,
    category: row.category,
    expenseDate: row.expense_date,
    dueDate: row.due_date,
    expectedPaymentDate: row.expected_payment_date,
    currency: row.currency.trim(),
    invoiceKind: row.invoice_kind,
    vatComputable: row.vat_computable,
    netAmountMinor: row.net_amount_minor,
    vatAmountMinor: row.vat_amount_minor,
    totalAmountMinor: row.total_amount_minor,
    economicAmountMinor: row.net_amount_minor,
    paymentState: open === original ? "pending" : open === 0n ? "paid" : "partial",
    payableId: row.payable_id,
    payableOpenAmountMinor: open.toString(),
    cashMoved: false,
    costType: row.cost_type === "fixed" ? "fixed" : "variable",
    recurringTemplateId: row.recurring_template_id,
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
