/**
 * Month-end dashboard (Bloque 3): real profit of a month and the cash the
 * partners can withdraw. Every figure is a read of the official tables inside
 * one read-only TenantDbContext, so RLS keeps it inside the workspace.
 *
 * Profit follows R-KPI-001 and R-KPI-004: sales and expenses count at their net
 * (economic) amount, without VAT. Sales are the confirmed ARS sales of the month
 * split by billing status. A sale without invoice (no_invoice) adds to sales and
 * accrues commission, but never to the VAT estimate. Expenses split by cost type.
 * Partner-paid expenses count like any other, because they cost the company.
 * Commissions are the accrued commissions of the sales of the month.
 *
 * Available for withdrawals is a stock at the cutoff, the last day of the month
 * or today when the month is still open: liquid cash (bank and cash accounts in
 * the cash total, never checks) minus the debt to partners for expenses they
 * advanced, the expected fixed costs of the month still not loaded, the VAT the
 * month owes (only invoiced sales; a credit balance subtracts nothing) and the
 * commissions still unpaid. Checks not yet credited are reported apart.
 */
import type pg from "pg";
import { CommandInputError } from "./command-runtime.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class MonthEndDashboardReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MonthEndDashboardReadError";
  }
}

export type MonthEndDashboardQuery = {
  readonly workspaceId: string;
  readonly year: number;
  readonly month: number;
  /** Today in Argentina (YYYY-MM-DD). Stocks are read at min(month end, asOf). */
  readonly asOf: string;
};

export type MissingFixedExpense = {
  readonly templateId: string;
  readonly name: string;
  readonly expectedAmountMinor: string | null;
};

export type MonthEndDashboard = {
  readonly currency: "ARS";
  readonly year: number;
  readonly month: number;
  readonly from: string;
  readonly to: string;
  readonly cutoff: string;
  readonly profitability: {
    readonly basis: "net";
    readonly sales: {
      readonly invoicedAmountMinor: string;
      readonly pendingInvoiceAmountMinor: string;
      readonly noInvoiceAmountMinor: string;
      readonly totalAmountMinor: string;
    };
    readonly fixedExpensesAmountMinor: string;
    readonly variableExpensesAmountMinor: string;
    readonly partnerPaidExpensesAmountMinor: string;
    readonly commissionsAmountMinor: string;
    readonly netProfitAmountMinor: string;
  };
  readonly missingFixedExpenses: {
    readonly count: number;
    readonly expectedAmountMinor: string;
    readonly withoutAmountCount: number;
    readonly items: readonly MissingFixedExpense[];
  };
  readonly availableForWithdrawals: {
    readonly liquidCashAmountMinor: string;
    readonly partnerDebtAmountMinor: string;
    readonly pendingFixedExpensesAmountMinor: string;
    readonly pendingFixedWithoutAmountCount: number;
    readonly estimatedVat: {
      readonly basis: "invoiced_sales";
      readonly debitAmountMinor: string;
      readonly creditAmountMinor: string;
      readonly netAmountMinor: string;
      readonly payableAmountMinor: string;
    };
    readonly pendingCommissionsAmountMinor: string;
    readonly availableAmountMinor: string;
  };
  readonly checksReceivable: {
    readonly amountMinor: string;
    readonly count: number;
  };
};

type ScalarRow = {
  sales_invoiced: string;
  sales_pending_invoice: string;
  sales_no_invoice: string;
  expenses_fixed: string;
  expenses_variable: string;
  expenses_partner_paid: string;
  commissions_accrued: string;
  commissions_pending: string;
  vat_debit: string;
  vat_credit: string;
  liquid_cash: string;
  partner_advanced: string;
  partner_reimbursed: string;
  checks_amount: string;
  checks_count: string;
};

type TemplateRow = {
  template_id: string;
  name: string;
  expected_amount_minor: string | null;
};

// $1 workspace, $2 month start, $3 month end, $4 cutoff (<= month end).
const SCALAR_SQL = `SELECT
  (
    SELECT COALESCE(SUM(net_amount_minor), 0)::bigint::text
    FROM sales.sale
    WHERE workspace_id = $1 AND currency = 'ARS' AND status = 'confirmed'
      AND billing_status = 'invoiced'
      AND sale_date >= $2::date AND sale_date <= $3::date
  ) AS sales_invoiced,
  (
    SELECT COALESCE(SUM(net_amount_minor), 0)::bigint::text
    FROM sales.sale
    WHERE workspace_id = $1 AND currency = 'ARS' AND status = 'confirmed'
      AND billing_status = 'pending_invoice'
      AND sale_date >= $2::date AND sale_date <= $3::date
  ) AS sales_pending_invoice,
  (
    SELECT COALESCE(SUM(net_amount_minor), 0)::bigint::text
    FROM sales.sale
    WHERE workspace_id = $1 AND currency = 'ARS' AND status = 'confirmed'
      AND billing_status = 'no_invoice'
      AND sale_date >= $2::date AND sale_date <= $3::date
  ) AS sales_no_invoice,
  (
    SELECT COALESCE(SUM(net_amount_minor), 0)::bigint::text
    FROM expenses.expense
    WHERE workspace_id = $1 AND currency = 'ARS' AND cost_type = 'fixed'
      AND expense_date >= $2::date AND expense_date <= $3::date
  ) AS expenses_fixed,
  (
    SELECT COALESCE(SUM(net_amount_minor), 0)::bigint::text
    FROM expenses.expense
    WHERE workspace_id = $1 AND currency = 'ARS' AND cost_type <> 'fixed'
      AND expense_date >= $2::date AND expense_date <= $3::date
  ) AS expenses_variable,
  (
    SELECT COALESCE(SUM(net_amount_minor), 0)::bigint::text
    FROM expenses.expense
    WHERE workspace_id = $1 AND currency = 'ARS' AND paid_by_partner_id IS NOT NULL
      AND expense_date >= $2::date AND expense_date <= $3::date
  ) AS expenses_partner_paid,
  (
    SELECT COALESCE(SUM(commission.accrued_amount_minor), 0)::bigint::text
    FROM commissions.sale_commission AS commission
    JOIN sales.sale AS sale
      ON sale.workspace_id = commission.workspace_id AND sale.id = commission.sale_id
    WHERE commission.workspace_id = $1 AND sale.currency = 'ARS'
      AND sale.status = 'confirmed'
      AND sale.sale_date >= $2::date AND sale.sale_date <= $3::date
  ) AS commissions_accrued,
  (
    SELECT GREATEST(
      COALESCE(SUM(commission.accrued_amount_minor), 0) - COALESCE(SUM(paid.paid_minor), 0),
      0
    )::bigint::text
    FROM commissions.sale_commission AS commission
    JOIN sales.sale AS sale
      ON sale.workspace_id = commission.workspace_id AND sale.id = commission.sale_id
    LEFT JOIN (
      SELECT sale_commission_id, SUM(amount_minor) AS paid_minor
      FROM commissions.commission_payment
      WHERE workspace_id = $1 AND payment_date <= $4::date
      GROUP BY sale_commission_id
    ) AS paid ON paid.sale_commission_id = commission.id
    WHERE commission.workspace_id = $1 AND sale.currency = 'ARS'
      AND sale.status = 'confirmed'
      AND sale.sale_date <= $4::date
  ) AS commissions_pending,
  (
    SELECT COALESCE(SUM(vat_amount_minor), 0)::bigint::text
    FROM sales.sale
    WHERE workspace_id = $1 AND currency = 'ARS' AND status = 'confirmed'
      AND billing_status = 'invoiced'
      AND sale_date >= $2::date AND sale_date <= $3::date
  ) AS vat_debit,
  (
    SELECT COALESCE(SUM(vat_amount_minor), 0)::bigint::text
    FROM expenses.expense
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND invoice_kind = 'A' AND vat_computable = true
      AND expense_date >= $2::date AND expense_date <= $3::date
  ) AS vat_credit,
  (
    SELECT COALESCE(SUM(
      CASE
        WHEN movement.direction = 'in' THEN movement.amount_minor
        WHEN movement.direction = 'out' THEN -movement.amount_minor
        ELSE 0
      END
    ), 0)::bigint::text
    FROM treasury.financial_account AS account
    JOIN (
      SELECT workspace_id, financial_account_id, direction, amount_minor, movement_date
      FROM treasury.cash_movement
      UNION ALL
      SELECT workspace_id, financial_account_id, direction, amount_minor, movement_date
      FROM treasury.cash_position_movement
      UNION ALL
      SELECT workspace_id, financial_account_id, direction, amount_minor, movement_date
      FROM treasury.commission_cash_movement
    ) AS movement
      ON movement.workspace_id = account.workspace_id
     AND movement.financial_account_id = account.id
     AND movement.movement_date <= $4::date
    WHERE account.workspace_id = $1
      AND account.currency = 'ARS'
      AND account.moves_cash = true
      AND account.included_in_cash = true
      AND account.kind IN ('bank', 'cash')
  ) AS liquid_cash,
  (
    SELECT COALESCE(SUM(total_amount_minor), 0)::bigint::text
    FROM expenses.expense
    WHERE workspace_id = $1 AND currency = 'ARS' AND paid_by_partner_id IS NOT NULL
      AND expense_date <= $4::date
  ) AS partner_advanced,
  (
    SELECT COALESCE(SUM(amount_minor), 0)::bigint::text
    FROM treasury.partner_reimbursement
    WHERE workspace_id = $1 AND currency = 'ARS' AND reimbursed_on <= $4::date
  ) AS partner_reimbursed,
  (
    SELECT COALESCE(SUM(cheque.amount_minor), 0)::bigint::text
    FROM treasury.received_check AS cheque
    JOIN treasury.collection AS collection
      ON collection.workspace_id = cheque.workspace_id AND collection.id = cheque.collection_id
    WHERE cheque.workspace_id = $1 AND cheque.currency = 'ARS'
      AND cheque.status IN ('in_portfolio', 'deposited')
      AND collection.collection_date <= $4::date
  ) AS checks_amount,
  (
    SELECT COUNT(*)::bigint::text
    FROM treasury.received_check AS cheque
    JOIN treasury.collection AS collection
      ON collection.workspace_id = cheque.workspace_id AND collection.id = cheque.collection_id
    WHERE cheque.workspace_id = $1 AND cheque.currency = 'ARS'
      AND cheque.status IN ('in_portfolio', 'deposited')
      AND collection.collection_date <= $4::date
  ) AS checks_count`;

// Active templates with no expense of the month that names them.
const MISSING_TEMPLATES_SQL = `SELECT template.id::text AS template_id,
       template.name,
       template.expected_amount_minor::text AS expected_amount_minor
FROM expenses.recurring_expense_template AS template
WHERE template.workspace_id = $1
  AND template.active
  AND NOT EXISTS (
    SELECT 1
    FROM expenses.expense AS expense
    WHERE expense.workspace_id = template.workspace_id
      AND expense.recurring_template_id = template.id
      AND expense.expense_date >= $2::date AND expense.expense_date <= $3::date
  )
ORDER BY template.name, template.id`;

export async function readMonthEndDashboard(
  pool: pg.Pool,
  input: MonthEndDashboardQuery,
): Promise<MonthEndDashboard> {
  const workspaceId = requireWorkspace(input.workspaceId);
  const period = monthPeriod(input.year, input.month, requireDay(input.asOf, "asOf"));
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const scalar = await client.query<ScalarRow>(SCALAR_SQL, [
        workspaceId,
        period.from,
        period.to,
        period.cutoff,
      ]);
      const templates = await client.query<TemplateRow>(MISSING_TEMPLATES_SQL, [
        workspaceId,
        period.from,
        period.to,
      ]);
      const row = scalar.rows[0];
      if ((scalar.rowCount ?? 0) !== 1 || row === undefined) {
        throw new MonthEndDashboardReadError("month-end dashboard is not readable");
      }
      return monthEndFrom(row, templates.rows, { year: input.year, month: input.month, ...period });
    },
  );
}

export type MonthPeriod = { readonly from: string; readonly to: string; readonly cutoff: string };

/** Month bounds and the stock cutoff. A month that starts after asOf is refused. */
export function monthPeriod(year: number, month: number, asOf: string): MonthPeriod {
  if (!Number.isInteger(year) || year < 2000 || year > 2999) {
    throw new CommandInputError("year is not valid");
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new CommandInputError("month is not valid");
  }
  const mm = String(month).padStart(2, "0");
  const from = `${year}-${mm}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const to = `${year}-${mm}-${String(lastDay).padStart(2, "0")}`;
  if (from > asOf) {
    throw new CommandInputError("month has not started yet");
  }
  return { from, to, cutoff: to < asOf ? to : asOf };
}

export function monthEndFrom(
  row: ScalarRow,
  templates: readonly TemplateRow[],
  input: { year: number; month: number } & MonthPeriod,
): MonthEndDashboard {
  const invoiced = nonNegative(row.sales_invoiced, "invoiced sales");
  const pendingInvoice = nonNegative(row.sales_pending_invoice, "pending invoice sales");
  const noInvoice = nonNegative(row.sales_no_invoice, "no invoice sales");
  const salesTotal = invoiced + pendingInvoice + noInvoice;
  const fixed = nonNegative(row.expenses_fixed, "fixed expenses");
  const variable = nonNegative(row.expenses_variable, "variable expenses");
  const partnerPaid = nonNegative(row.expenses_partner_paid, "partner paid expenses");
  const commissions = nonNegative(row.commissions_accrued, "commissions");
  const netProfit = salesTotal - fixed - variable - commissions;

  const items = templates.map(templateFrom);
  let expected = 0n;
  let withoutAmount = 0;
  for (const item of items) {
    if (item.expectedAmountMinor === null) {
      withoutAmount += 1;
    } else {
      expected += BigInt(item.expectedAmountMinor);
    }
  }

  const vatDebit = nonNegative(row.vat_debit, "vat debit");
  const vatCredit = nonNegative(row.vat_credit, "vat credit");
  const vatNet = vatDebit - vatCredit;
  const vatPayable = vatNet > 0n ? vatNet : 0n;
  const liquidCash = signed(row.liquid_cash, "liquid cash");
  const partnerDebtRaw =
    nonNegative(row.partner_advanced, "partner advanced") -
    nonNegative(row.partner_reimbursed, "partner reimbursed");
  const partnerDebt = partnerDebtRaw > 0n ? partnerDebtRaw : 0n;
  const pendingCommissions = nonNegative(row.commissions_pending, "pending commissions");
  const available = liquidCash - partnerDebt - expected - vatPayable - pendingCommissions;

  return {
    currency: "ARS",
    year: input.year,
    month: input.month,
    from: input.from,
    to: input.to,
    cutoff: input.cutoff,
    profitability: {
      basis: "net",
      sales: {
        invoicedAmountMinor: invoiced.toString(),
        pendingInvoiceAmountMinor: pendingInvoice.toString(),
        noInvoiceAmountMinor: noInvoice.toString(),
        totalAmountMinor: salesTotal.toString(),
      },
      fixedExpensesAmountMinor: fixed.toString(),
      variableExpensesAmountMinor: variable.toString(),
      partnerPaidExpensesAmountMinor: partnerPaid.toString(),
      commissionsAmountMinor: commissions.toString(),
      netProfitAmountMinor: netProfit.toString(),
    },
    missingFixedExpenses: {
      count: items.length,
      expectedAmountMinor: expected.toString(),
      withoutAmountCount: withoutAmount,
      items,
    },
    availableForWithdrawals: {
      liquidCashAmountMinor: liquidCash.toString(),
      partnerDebtAmountMinor: partnerDebt.toString(),
      pendingFixedExpensesAmountMinor: expected.toString(),
      pendingFixedWithoutAmountCount: withoutAmount,
      estimatedVat: {
        basis: "invoiced_sales",
        debitAmountMinor: vatDebit.toString(),
        creditAmountMinor: vatCredit.toString(),
        netAmountMinor: vatNet.toString(),
        payableAmountMinor: vatPayable.toString(),
      },
      pendingCommissionsAmountMinor: pendingCommissions.toString(),
      availableAmountMinor: available.toString(),
    },
    checksReceivable: {
      amountMinor: nonNegative(row.checks_amount, "checks").toString(),
      count: countFrom(row.checks_count, "checks count"),
    },
  };
}

function templateFrom(row: TemplateRow): MissingFixedExpense {
  if (!UUID.test(row.template_id)) {
    throw new MonthEndDashboardReadError("fixed expense template is not readable");
  }
  const name = row.name.trim();
  if (name === "") {
    throw new MonthEndDashboardReadError("fixed expense template is not readable");
  }
  return {
    templateId: row.template_id,
    name,
    expectedAmountMinor:
      row.expected_amount_minor === null
        ? null
        : nonNegative(row.expected_amount_minor, "expected amount").toString(),
  };
}

function nonNegative(value: string | null, field: string): bigint {
  const amount = signed(value, field);
  if (amount < 0n) {
    throw new MonthEndDashboardReadError(`${field} is not readable`);
  }
  return amount;
}

function signed(value: string | null, field: string): bigint {
  if (value === null || !/^-?\d+$/.test(value)) {
    throw new MonthEndDashboardReadError(`${field} is not readable`);
  }
  return BigInt(value);
}

function countFrom(value: string | null, field: string): number {
  const parsed = Number(nonNegative(value, field));
  if (!Number.isSafeInteger(parsed)) {
    throw new MonthEndDashboardReadError(`${field} is not readable`);
  }
  return parsed;
}

function requireWorkspace(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 256) {
    throw new CommandInputError("workspaceId is required and must be at most 256 characters");
  }
  return trimmed;
}

function requireDay(value: string, field: string): string {
  const match = DAY.exec(value);
  if (match === null) {
    throw new CommandInputError(`${field} is not a calendar date`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new CommandInputError(`${field} is not a calendar date`);
  }
  return value;
}
