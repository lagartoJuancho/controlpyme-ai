/**
 * Operational dashboard projection (issue #75, stage 1 slice).
 *
 * Every figure is a read of the official tables inside one read-only
 * TenantDbContext. There is no aggregate table. Frozen receivable and payable
 * snapshots stay unused: open amounts are the original minus allocations whose
 * cash date is on or before the cutoff. Cash reuses the confirmed-movement
 * union of treasury.cash_movement and treasury.cash_position_movement, so
 * opening balances, withdrawals and transfers are included. The included total
 * sums only accounts marked included_in_cash. Withdrawal USD sums the stored
 * snapshots and counts withdrawals that have no quote.
 *
 * Sales are confirmed. Their VAT is the estimated debit (D-FIN-005). A sale
 * without invoice (billing_status no_invoice) carries no VAT, so it never adds to
 * the estimate, but it stays in the sales totals. The credit is the VAT of
 * received invoice A expenses. A seller read keeps that seller's sales,
 * the collections allocated to those sales, and the open receivables of those
 * sales. Workspace cash, expenses, payables, VAT, withdrawals and queue counts
 * stay out of a seller read. Commissions are included for both scopes: a seller
 * read keeps only that seller. Accrued and paid follow the range. Pending is
 * the open obligation of commissions on sales dated on or before the cutoff.
 * Checks still in portfolio and withholdings that still stand are stocks at the
 * cutoff. A seller sees only that seller. A bounced check restores the receivable.
 */
import type pg from "pg";
import { CommandInputError } from "./command-runtime.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export class DashboardReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DashboardReadError";
  }
}

export type OperationalDashboardQuery = {
  readonly workspaceId: string;
  readonly from: string;
  readonly to: string;
  readonly sellerPartyId: string | null;
};

export type DashboardCashAccount = {
  readonly accountId: string;
  readonly name: string;
  readonly kind: "bank" | "cash";
  readonly includedInCash: boolean;
  readonly balanceMinor: string;
};

export type OperationalDashboard = {
  readonly currency: "ARS";
  readonly from: string;
  readonly to: string;
  readonly scope: "workspace" | "seller";
  readonly sales: {
    readonly netAmountMinor: string;
    readonly vatAmountMinor: string;
    readonly totalAmountMinor: string;
    readonly invoiced: false;
  };
  readonly collectedAmountMinor: string;
  readonly receivableOpenAmountMinor: string;
  readonly commissions: {
    readonly accruedAmountMinor: string;
    readonly paidAmountMinor: string;
    readonly pendingAmountMinor: string;
  };
  readonly checksInPortfolioAmountMinor: string;
  readonly withholdingsAmountMinor: string;
  readonly economicExpenseAmountMinor?: string;
  readonly paidAmountMinor?: string;
  readonly payableOpenAmountMinor?: string;
  readonly cashAccounts?: readonly DashboardCashAccount[];
  readonly cashIncludedAmountMinor?: string;
  readonly estimatedVat?: {
    readonly basis: "uninvoiced_sales";
    readonly debitAmountMinor: string;
    readonly creditAmountMinor: string;
    readonly netAmountMinor: string;
  };
  readonly partnerWithdrawalsAmountMinor?: string;
  readonly partnerWithdrawalsUsdAmountMinor?: string;
  readonly partnerWithdrawalsMissingQuoteCount?: number;
  readonly pendingReviewCount?: number;
  readonly pendingProposalCount?: number;
};

type ScalarRow = {
  sales_net: string;
  sales_vat: string;
  sales_total: string;
  collected: string;
  receivable_open: string;
  commissions_accrued: string;
  commissions_paid: string;
  commissions_pending: string;
  checks_in_portfolio: string;
  withholdings: string;
  expense_economic: string | null;
  paid: string | null;
  payable_open: string | null;
  vat_credit: string | null;
  withdrawals: string | null;
  withdrawals_usd: string | null;
  withdrawals_missing_quote: string | null;
  pending_review: string | null;
  pending_proposals: string | null;
};

type AccountRow = {
  account_id: string;
  name: string;
  kind: string;
  included_in_cash: boolean;
  balance_minor: string;
};

const SCALAR_SQL = `SELECT
  (
    SELECT COALESCE(SUM(net_amount_minor), 0)::bigint::text
    FROM sales.sale
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND status = 'confirmed'
      AND sale_date >= $2::date AND sale_date <= $3::date
      AND ($4::uuid IS NULL OR seller_party_id = $4::uuid)
  ) AS sales_net,
  (
    SELECT COALESCE(SUM(vat_amount_minor), 0)::bigint::text
    FROM sales.sale
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND status = 'confirmed'
      AND billing_status <> 'no_invoice'
      AND sale_date >= $2::date AND sale_date <= $3::date
      AND ($4::uuid IS NULL OR seller_party_id = $4::uuid)
  ) AS sales_vat,
  (
    SELECT COALESCE(SUM(total_amount_minor), 0)::bigint::text
    FROM sales.sale
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND status = 'confirmed'
      AND sale_date >= $2::date AND sale_date <= $3::date
      AND ($4::uuid IS NULL OR seller_party_id = $4::uuid)
  ) AS sales_total,
  (
    SELECT COALESCE(SUM(commission.accrued_amount_minor), 0)::bigint::text
    FROM commissions.sale_commission AS commission
    JOIN sales.sale AS sale
      ON sale.workspace_id = commission.workspace_id AND sale.id = commission.sale_id
    WHERE commission.workspace_id = $1 AND sale.currency = 'ARS'
      AND sale.status = 'confirmed'
      AND sale.sale_date >= $2::date AND sale.sale_date <= $3::date
      AND ($4::uuid IS NULL OR sale.seller_party_id = $4::uuid)
  ) AS commissions_accrued,
  (
    SELECT COALESCE(SUM(payment.amount_minor), 0)::bigint::text
    FROM commissions.commission_payment AS payment
    JOIN commissions.sale_commission AS commission
      ON commission.workspace_id = payment.workspace_id
     AND commission.id = payment.sale_commission_id
    JOIN sales.sale AS sale
      ON sale.workspace_id = commission.workspace_id AND sale.id = commission.sale_id
    WHERE payment.workspace_id = $1 AND payment.currency = 'ARS'
      AND payment.payment_date >= $2::date AND payment.payment_date <= $3::date
      AND ($4::uuid IS NULL OR sale.seller_party_id = $4::uuid)
  ) AS commissions_paid,
  (
    SELECT (
      COALESCE(SUM(commission.accrued_amount_minor), 0)
      - COALESCE(SUM(paid.paid_minor), 0)
    )::bigint::text
    FROM commissions.sale_commission AS commission
    JOIN sales.sale AS sale
      ON sale.workspace_id = commission.workspace_id AND sale.id = commission.sale_id
    LEFT JOIN (
      SELECT sale_commission_id, SUM(amount_minor) AS paid_minor
      FROM commissions.commission_payment
      WHERE workspace_id = $1 AND payment_date <= $3::date
      GROUP BY sale_commission_id
    ) AS paid ON paid.sale_commission_id = commission.id
    WHERE commission.workspace_id = $1 AND sale.currency = 'ARS'
      AND sale.status = 'confirmed'
      AND sale.sale_date <= $3::date
      AND ($4::uuid IS NULL OR sale.seller_party_id = $4::uuid)
  ) AS commissions_pending,
  (
    SELECT COALESCE(SUM(cheque.amount_minor), 0)::bigint::text
    FROM treasury.received_check AS cheque
    JOIN treasury.collection AS collection
      ON collection.workspace_id = cheque.workspace_id
     AND collection.id = cheque.collection_id
    WHERE cheque.workspace_id = $1 AND cheque.currency = 'ARS'
      AND cheque.status IN ('in_portfolio', 'deposited')
      AND collection.collection_date <= $3::date
      AND (
        $4::uuid IS NULL
        OR (
          EXISTS (
            SELECT 1
            FROM reconciliation.collection_sale_allocation AS allocation
            JOIN sales.sale AS sale
              ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
            WHERE allocation.workspace_id = cheque.workspace_id
              AND allocation.collection_id = cheque.collection_id
              AND sale.seller_party_id = $4::uuid
          )
          AND NOT EXISTS (
            SELECT 1
            FROM reconciliation.collection_sale_allocation AS allocation
            JOIN sales.sale AS sale
              ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
            WHERE allocation.workspace_id = cheque.workspace_id
              AND allocation.collection_id = cheque.collection_id
              AND sale.seller_party_id <> $4::uuid
          )
        )
      )
  ) AS checks_in_portfolio,
  (
    SELECT COALESCE(SUM(collection.withholding_amount_minor), 0)::bigint::text
    FROM treasury.collection AS collection
    WHERE collection.workspace_id = $1 AND collection.currency = 'ARS'
      AND collection.collection_date <= $3::date
      AND collection.withholding_amount_minor > 0
      AND NOT EXISTS (
        SELECT 1
        FROM treasury.received_check AS cheque
        WHERE cheque.workspace_id = collection.workspace_id
          AND cheque.collection_id = collection.id
          AND cheque.status = 'bounced'
          AND cheque.bounce_date <= $3::date
      )
      AND (
        $4::uuid IS NULL
        OR (
          EXISTS (
            SELECT 1
            FROM reconciliation.collection_sale_allocation AS allocation
            JOIN sales.sale AS sale
              ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
            WHERE allocation.workspace_id = collection.workspace_id
              AND allocation.collection_id = collection.id
              AND sale.seller_party_id = $4::uuid
          )
          AND NOT EXISTS (
            SELECT 1
            FROM reconciliation.collection_sale_allocation AS allocation
            JOIN sales.sale AS sale
              ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
            WHERE allocation.workspace_id = collection.workspace_id
              AND allocation.collection_id = collection.id
              AND sale.seller_party_id <> $4::uuid
          )
        )
      )
  ) AS withholdings,
  CASE
    WHEN $4::uuid IS NULL THEN (
      SELECT COALESCE(SUM(collection.amount_minor), 0)::bigint::text
      FROM treasury.collection AS collection
      WHERE collection.workspace_id = $1 AND collection.currency = 'ARS'
        AND collection.collection_date >= $2::date AND collection.collection_date <= $3::date
        AND NOT EXISTS (
          SELECT 1
          FROM treasury.received_check AS cheque
          WHERE cheque.workspace_id = collection.workspace_id
            AND cheque.collection_id = collection.id
            AND cheque.status = 'bounced'
            AND cheque.bounce_date >= $2::date
            AND cheque.bounce_date <= $3::date
        )
    )
    ELSE (
      SELECT COALESCE(SUM(allocation.amount_minor), 0)::bigint::text
      FROM reconciliation.collection_sale_allocation AS allocation
      JOIN treasury.collection AS collection
        ON collection.workspace_id = allocation.workspace_id
       AND collection.id = allocation.collection_id
      JOIN sales.sale AS sale
        ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
      WHERE allocation.workspace_id = $1
        AND collection.currency = 'ARS'
        AND collection.collection_date >= $2::date
        AND collection.collection_date <= $3::date
        AND sale.seller_party_id = $4::uuid
        AND NOT EXISTS (
          SELECT 1
          FROM treasury.received_check AS cheque
          WHERE cheque.workspace_id = collection.workspace_id
            AND cheque.collection_id = collection.id
            AND cheque.status = 'bounced'
            AND cheque.bounce_date >= $2::date
            AND cheque.bounce_date <= $3::date
        )
    )
  END AS collected,
  (
    SELECT COALESCE(SUM(
      receivable.original_amount_minor - (
        COALESCE((
          SELECT SUM(allocation.amount_minor)::bigint
          FROM reconciliation.collection_sale_allocation AS allocation
          JOIN treasury.collection AS collection
            ON collection.workspace_id = allocation.workspace_id
           AND collection.id = allocation.collection_id
          WHERE allocation.workspace_id = receivable.workspace_id
            AND allocation.sale_id = receivable.sale_id
            AND collection.collection_date <= $3::date
            AND collection.currency = 'ARS'
        ), 0)
        - COALESCE((
          SELECT SUM(reversal.amount_minor)::bigint
          FROM reconciliation.collection_allocation_reversal AS reversal
          WHERE reversal.workspace_id = receivable.workspace_id
            AND reversal.sale_id = receivable.sale_id
            AND reversal.reversal_date <= $3::date
            AND reversal.currency = 'ARS'
        ), 0)
      )
    ), 0)::bigint::text
    FROM sales.receivable AS receivable
    JOIN sales.sale AS sale
      ON sale.workspace_id = receivable.workspace_id AND sale.id = receivable.sale_id
    WHERE receivable.workspace_id = $1
      AND receivable.currency = 'ARS'
      AND sale.currency = 'ARS'
      AND sale.status = 'confirmed'
      AND sale.sale_date <= $3::date
      AND ($4::uuid IS NULL OR sale.seller_party_id = $4::uuid)
  ) AS receivable_open,
  CASE WHEN $4::uuid IS NULL THEN (
    SELECT COALESCE(SUM(net_amount_minor), 0)::bigint::text
    FROM expenses.expense
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND expense_date >= $2::date AND expense_date <= $3::date
  ) ELSE NULL END AS expense_economic,
  CASE WHEN $4::uuid IS NULL THEN (
    SELECT COALESCE(SUM(amount_minor), 0)::bigint::text
    FROM treasury.payment
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND payment_date >= $2::date AND payment_date <= $3::date
  ) ELSE NULL END AS paid,
  CASE WHEN $4::uuid IS NULL THEN (
    SELECT COALESCE(SUM(
      payable.original_amount_minor - COALESCE((
        SELECT SUM(allocation.amount_minor)::bigint
        FROM reconciliation.payment_expense_allocation AS allocation
        JOIN treasury.payment AS payment
          ON payment.workspace_id = allocation.workspace_id
         AND payment.id = allocation.payment_id
        WHERE allocation.workspace_id = payable.workspace_id
          AND allocation.expense_id = payable.expense_id
          AND payment.payment_date <= $3::date
          AND payment.currency = 'ARS'
      ), 0)
    ), 0)::bigint::text
    FROM expenses.payable AS payable
    JOIN expenses.expense AS expense
      ON expense.workspace_id = payable.workspace_id AND expense.id = payable.expense_id
    WHERE payable.workspace_id = $1
      AND payable.currency = 'ARS'
      AND expense.currency = 'ARS'
      AND expense.expense_date <= $3::date
  ) ELSE NULL END AS payable_open,
  CASE WHEN $4::uuid IS NULL THEN (
    SELECT COALESCE(SUM(vat_amount_minor), 0)::bigint::text
    FROM expenses.expense
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND invoice_kind = 'A' AND vat_computable = true
      AND expense_date >= $2::date AND expense_date <= $3::date
  ) ELSE NULL END AS vat_credit,
  CASE WHEN $4::uuid IS NULL THEN (
    SELECT COALESCE(SUM(amount_minor), 0)::bigint::text
    FROM treasury.partner_withdrawal
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND withdrawal_date >= $2::date AND withdrawal_date <= $3::date
  ) ELSE NULL END AS withdrawals,
  CASE WHEN $4::uuid IS NULL THEN (
    SELECT COALESCE(SUM(usd_amount_minor) FILTER (WHERE usd_amount_minor IS NOT NULL), 0)::bigint::text
    FROM treasury.partner_withdrawal
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND withdrawal_date >= $2::date AND withdrawal_date <= $3::date
  ) ELSE NULL END AS withdrawals_usd,
  CASE WHEN $4::uuid IS NULL THEN (
    SELECT COUNT(*) FILTER (WHERE blue_rate_ars_per_usd IS NULL)::bigint::text
    FROM treasury.partner_withdrawal
    WHERE workspace_id = $1 AND currency = 'ARS'
      AND withdrawal_date >= $2::date AND withdrawal_date <= $3::date
  ) ELSE NULL END AS withdrawals_missing_quote,
  CASE WHEN $4::uuid IS NULL THEN (
    SELECT COUNT(*)::bigint::text
    FROM documents.review_item
    WHERE workspace_id = $1 AND status = 'pending'
  ) ELSE NULL END AS pending_review,
  CASE WHEN $4::uuid IS NULL THEN (
    SELECT COUNT(*)::bigint::text
    FROM sales.sale_proposal
    WHERE workspace_id = $1 AND status = 'pending_review'
  ) ELSE NULL END AS pending_proposals`;

// $2 is typed here so PostgreSQL accepts the shared parameter list. The caller
// already rejects a range whose start is after its end.
const ACCOUNT_SQL = `SELECT account.id::text AS account_id,
       account.name,
       account.kind,
       account.included_in_cash,
       COALESCE(SUM(
         CASE
           WHEN movement.direction = 'in' THEN movement.amount_minor
           WHEN movement.direction = 'out' THEN -movement.amount_minor
           ELSE 0
         END
       ), 0)::bigint::text AS balance_minor
FROM treasury.financial_account AS account
LEFT JOIN (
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
 AND movement.movement_date <= $3::date
WHERE account.workspace_id = $1
  AND account.currency = 'ARS'
  AND account.moves_cash = true
  AND $2::date <= $3::date
  AND $4::uuid IS NULL
GROUP BY account.id, account.name, account.kind, account.included_in_cash
ORDER BY account.name, account.id`;

export async function readOperationalDashboard(
  pool: pg.Pool,
  input: OperationalDashboardQuery,
): Promise<OperationalDashboard> {
  const workspaceId = requireWorkspace(input.workspaceId);
  const from = requireDay(input.from, "from");
  const to = requireDay(input.to, "to");
  if (from > to) {
    throw new CommandInputError("from must be on or before to");
  }
  const sellerPartyId = sellerFrom(input.sellerPartyId);
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const values = [workspaceId, from, to, sellerPartyId];
      const scalar = await client.query<ScalarRow>(SCALAR_SQL, values);
      const accounts = await client.query<AccountRow>(ACCOUNT_SQL, values);
      const row = scalar.rows[0];
      if ((scalar.rowCount ?? 0) !== 1 || row === undefined) {
        throw new DashboardReadError("dashboard is not readable");
      }
      return dashboardFrom(row, accounts.rows, { from, to, sellerPartyId });
    },
  );
}

function dashboardFrom(
  row: ScalarRow,
  accounts: readonly AccountRow[],
  input: { from: string; to: string; sellerPartyId: string | null },
): OperationalDashboard {
  const sales = {
    netAmountMinor: nonNegative(row.sales_net, "sales net"),
    vatAmountMinor: nonNegative(row.sales_vat, "sales vat"),
    totalAmountMinor: nonNegative(row.sales_total, "sales total"),
    invoiced: false as const,
  };
  const collectedAmountMinor = nonNegative(row.collected, "collected");
  const receivableOpenAmountMinor = signed(row.receivable_open, "receivable");
  const shared = {
    currency: "ARS" as const,
    from: input.from,
    to: input.to,
    sales,
    collectedAmountMinor,
    receivableOpenAmountMinor,
    commissions: {
      accruedAmountMinor: nonNegative(row.commissions_accrued, "commissions accrued"),
      paidAmountMinor: nonNegative(row.commissions_paid, "commissions paid"),
      pendingAmountMinor: nonNegative(row.commissions_pending, "commissions pending"),
    },
    checksInPortfolioAmountMinor: nonNegative(row.checks_in_portfolio, "checks in portfolio"),
    withholdingsAmountMinor: nonNegative(row.withholdings, "withholdings"),
  };
  if (input.sellerPartyId !== null) {
    if (accounts.length > 0) {
      throw new DashboardReadError("seller dashboard included workspace cash");
    }
    return { ...shared, scope: "seller" };
  }
  const cashAccounts = accounts.map(accountFrom);
  const vatCredit = nonNegative(row.vat_credit, "vat credit");
  return {
    ...shared,
    scope: "workspace",
    economicExpenseAmountMinor: nonNegative(row.expense_economic, "expenses"),
    paidAmountMinor: nonNegative(row.paid, "paid"),
    payableOpenAmountMinor: signed(row.payable_open, "payable"),
    cashAccounts,
    cashIncludedAmountMinor: includedCash(cashAccounts),
    estimatedVat: {
      basis: "uninvoiced_sales",
      debitAmountMinor: sales.vatAmountMinor,
      creditAmountMinor: vatCredit,
      netAmountMinor: (BigInt(sales.vatAmountMinor) - BigInt(vatCredit)).toString(),
    },
    partnerWithdrawalsAmountMinor: nonNegative(row.withdrawals, "withdrawals"),
    partnerWithdrawalsUsdAmountMinor: nonNegative(row.withdrawals_usd, "withdrawal usd"),
    partnerWithdrawalsMissingQuoteCount: countFrom(
      row.withdrawals_missing_quote,
      "withdrawals without quote",
    ),
    pendingReviewCount: countFrom(row.pending_review, "pending review"),
    pendingProposalCount: countFrom(row.pending_proposals, "pending proposals"),
  };
}

function accountFrom(row: AccountRow): DashboardCashAccount {
  if (!UUID.test(row.account_id)) {
    throw new DashboardReadError("cash account is not readable");
  }
  const name = row.name.trim();
  if (name === "" || name.length > 200) {
    throw new DashboardReadError("cash account is not readable");
  }
  if (row.kind !== "bank" && row.kind !== "cash") {
    throw new DashboardReadError("cash account is not readable");
  }
  if (typeof row.included_in_cash !== "boolean") {
    throw new DashboardReadError("cash account is not readable");
  }
  return {
    accountId: row.account_id,
    name,
    kind: row.kind,
    includedInCash: row.included_in_cash,
    balanceMinor: signed(row.balance_minor, "cash balance"),
  };
}

function includedCash(accounts: readonly DashboardCashAccount[]): string {
  return accounts
    .reduce(
      (total, account) => (account.includedInCash ? total + BigInt(account.balanceMinor) : total),
      0n,
    )
    .toString();
}

function nonNegative(value: string | null, field: string): string {
  const amount = signed(value, field);
  if (amount.startsWith("-")) {
    throw new DashboardReadError(`${field} is not readable`);
  }
  return amount;
}

function signed(value: string | null, field: string): string {
  if (value === null || !/^-?\d+$/.test(value)) {
    throw new DashboardReadError(`${field} is not readable`);
  }
  return value;
}

function countFrom(value: string | null, field: string): number {
  if (value === null || !/^\d+$/.test(value)) {
    throw new DashboardReadError(`${field} is not readable`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new DashboardReadError(`${field} is not readable`);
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

function sellerFrom(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim().toLowerCase();
  if (!UUID.test(trimmed)) {
    throw new CommandInputError("sellerPartyId is not a valid id");
  }
  return trimmed;
}
