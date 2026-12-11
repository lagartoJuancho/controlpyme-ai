import pg from "pg";
import { CommandInputError } from "./command-runtime.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ListedCollection = {
  readonly collectionId: string;
  readonly collectionDate: string;
  readonly instrument: "cash" | "transfer" | "check" | "canje";
  readonly customerPartyId: string;
  readonly customerName: string;
  readonly financialAccountId: string | null;
  readonly accountName: string | null;
  readonly amountMinor: string;
  readonly withholdingAmountMinor: string;
  readonly withholdingKind: string | null;
  readonly appliedAmountMinor: string;
  readonly saleLabel: string;
};

export type ListedExpensePayment = {
  readonly paymentId: string;
  readonly paymentDate: string;
  readonly supplierPartyId: string;
  readonly supplierName: string;
  readonly financialAccountId: string;
  readonly accountName: string;
  readonly amountMinor: string;
  readonly expenseLabel: string;
};

export type ListedCommissionPaymentRow = {
  readonly paymentId: string;
  readonly paymentDate: string;
  readonly sellerPartyId: string;
  readonly sellerName: string;
  readonly financialAccountId: string;
  readonly accountName: string;
  readonly amountMinor: string;
  readonly saleLabel: string;
};

export type CashbookMovement = {
  readonly movementId: string;
  readonly movementDate: string;
  readonly kind:
    | "opening"
    | "collection"
    | "check_clearance"
    | "expense_payment"
    | "commission_payment"
    | "transfer"
    | "partner_withdrawal"
    | "partner_reimbursement";
  readonly description: string;
  readonly counterparty: string;
  readonly accountId: string;
  readonly accountName: string;
  readonly direction: "in" | "out";
  readonly amountMinor: string;
  readonly balanceMinor: string;
};

export type ActivityRange = {
  readonly year: number | null;
  readonly month: number | null;
};

type CashbookQuery = {
  readonly accountId: string | null;
  readonly from: string | null;
  readonly to: string | null;
};

type MovementSeed = Omit<CashbookMovement, "balanceMinor"> & {
  readonly createdAt: string;
};

export function withRunningBalance(
  rows: readonly MovementSeed[],
  range: { from: string | null; to: string | null },
): CashbookMovement[] {
  const sorted = [...rows].sort(
    (left, right) =>
      left.movementDate.localeCompare(right.movementDate) ||
      left.createdAt.localeCompare(right.createdAt) ||
      directionRank(left.direction) - directionRank(right.direction) ||
      left.movementId.localeCompare(right.movementId),
  );
  let balance = 0n;
  const stamped = sorted.map((row) => {
    const amount = BigInt(row.amountMinor);
    balance += row.direction === "in" ? amount : -amount;
    const { createdAt: _createdAt, ...visible } = row;
    return { ...visible, balanceMinor: balance.toString() };
  });
  return stamped.filter(
    (row) =>
      (range.from === null || row.movementDate >= range.from) &&
      (range.to === null || row.movementDate <= range.to),
  );
}

export async function listCollections(
  pool: pg.Pool,
  workspaceId: string,
  sellerPartyId: string | null,
  range: ActivityRange = { year: null, month: null },
): Promise<ListedCollection[]> {
  const seller = optionalId(sellerPartyId, "sellerPartyId");
  const period = requirePeriod(range);
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: requireId(workspaceId, "workspaceId") }, readOnly: true },
    async (client) => {
      const result = await client.query<CollectionRow>(COLLECTION_SQL, [
        workspaceId,
        seller,
        period.year,
        period.month,
      ]);
      return result.rows.map(collectionFrom);
    },
  );
}

export async function listExpensePayments(
  pool: pg.Pool,
  workspaceId: string,
): Promise<ListedExpensePayment[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: requireId(workspaceId, "workspaceId") }, readOnly: true },
    async (client) => {
      const result = await client.query<ExpensePaymentRow>(EXPENSE_PAYMENT_SQL, [workspaceId]);
      return result.rows.map((row) => ({
        paymentId: row.payment_id,
        paymentDate: row.payment_date,
        supplierPartyId: row.supplier_party_id,
        supplierName: row.supplier_name,
        financialAccountId: row.financial_account_id,
        accountName: row.account_name,
        amountMinor: row.amount_minor,
        expenseLabel: row.expense_label ?? "",
      }));
    },
  );
}

export async function listCommissionPayments(
  pool: pg.Pool,
  workspaceId: string,
  sellerPartyId: string | null,
): Promise<ListedCommissionPaymentRow[]> {
  const seller = optionalId(sellerPartyId, "sellerPartyId");
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: requireId(workspaceId, "workspaceId") }, readOnly: true },
    async (client) => {
      const result = await client.query<CommissionPaymentRow>(COMMISSION_PAYMENT_SQL, [
        workspaceId,
        seller,
      ]);
      return result.rows.map((row) => ({
        paymentId: row.payment_id,
        paymentDate: row.payment_date,
        sellerPartyId: row.seller_party_id,
        sellerName: row.seller_name,
        financialAccountId: row.financial_account_id,
        accountName: row.account_name,
        amountMinor: row.amount_minor,
        saleLabel: row.sale_label,
      }));
    },
  );
}

export async function listCashbook(
  pool: pg.Pool,
  workspaceId: string,
  query: CashbookQuery,
): Promise<CashbookMovement[]> {
  const accountId = optionalId(query.accountId, "accountId");
  const from = optionalDay(query.from, "from");
  const to = optionalDay(query.to, "to");
  if (from !== null && to !== null && from > to) {
    throw new CommandInputError("from must not be after to");
  }
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: requireId(workspaceId, "workspaceId") }, readOnly: true },
    async (client) => {
      const result = await client.query<CashbookRow>(CASHBOOK_SQL, [workspaceId, accountId]);
      return withRunningBalance(result.rows.map(movementFrom), { from, to });
    },
  );
}

const COLLECTION_SQL = `
SELECT collection.id::text AS collection_id,
       collection.collection_date::text AS collection_date,
       collection.instrument,
       collection.amount_minor::text AS amount_minor,
       collection.withholding_amount_minor::text AS withholding_amount_minor,
       collection.withholding_kind,
       collection.customer_party_id::text AS customer_party_id,
       customer_party.display_name AS customer_name,
       collection.financial_account_id::text AS financial_account_id,
       account.name AS account_name,
       account.kind AS account_kind,
       COALESCE(applied.applied_minor, 0)::text AS applied_amount_minor,
       COALESCE(applied.sale_label, '') AS sale_label
FROM treasury.collection AS collection
JOIN parties.party AS customer_party
  ON customer_party.workspace_id = collection.workspace_id
 AND customer_party.id = collection.customer_party_id
LEFT JOIN treasury.financial_account AS account
  ON account.workspace_id = collection.workspace_id
 AND account.id = collection.financial_account_id
LEFT JOIN LATERAL (
  SELECT SUM(allocation.amount_minor) AS applied_minor,
         string_agg(sale.description, ' · ' ORDER BY sale.sale_date, sale.id::text) AS sale_label
  FROM reconciliation.collection_sale_allocation AS allocation
  JOIN sales.sale AS sale
    ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
  WHERE allocation.workspace_id = collection.workspace_id
    AND allocation.collection_id = collection.id
    AND ($2::uuid IS NULL OR sale.seller_party_id = $2::uuid)
) AS applied ON true
WHERE collection.workspace_id = $1
  AND ($2::uuid IS NULL OR applied.applied_minor IS NOT NULL)
  AND ($3::int IS NULL OR EXTRACT(YEAR FROM collection.collection_date) = $3)
  AND ($4::int IS NULL OR EXTRACT(MONTH FROM collection.collection_date) = $4)
ORDER BY collection.collection_date DESC, collection.id`;

const EXPENSE_PAYMENT_SQL = `
SELECT payment.id::text AS payment_id,
       payment.payment_date::text AS payment_date,
       payment.amount_minor::text AS amount_minor,
       payment.supplier_party_id::text AS supplier_party_id,
       supplier_party.display_name AS supplier_name,
       payment.financial_account_id::text AS financial_account_id,
       account.name AS account_name,
       expense_label.label AS expense_label
FROM treasury.payment AS payment
JOIN parties.party AS supplier_party
  ON supplier_party.workspace_id = payment.workspace_id
 AND supplier_party.id = payment.supplier_party_id
JOIN treasury.financial_account AS account
  ON account.workspace_id = payment.workspace_id AND account.id = payment.financial_account_id
LEFT JOIN LATERAL (
  SELECT string_agg(expense.description, ' · ' ORDER BY expense.expense_date, expense.id::text) AS label
  FROM reconciliation.payment_expense_allocation AS allocation
  JOIN expenses.expense AS expense
    ON expense.workspace_id = allocation.workspace_id AND expense.id = allocation.expense_id
  WHERE allocation.workspace_id = payment.workspace_id AND allocation.payment_id = payment.id
) AS expense_label ON true
WHERE payment.workspace_id = $1
ORDER BY payment.payment_date DESC, payment.id`;

const COMMISSION_PAYMENT_SQL = `
SELECT payment.id::text AS payment_id,
       payment.payment_date::text AS payment_date,
       payment.amount_minor::text AS amount_minor,
       commission.seller_party_id::text AS seller_party_id,
       seller_party.display_name AS seller_name,
       payment.financial_account_id::text AS financial_account_id,
       account.name AS account_name,
       sale.description AS sale_label
FROM commissions.commission_payment AS payment
JOIN commissions.sale_commission AS commission
  ON commission.workspace_id = payment.workspace_id AND commission.id = payment.sale_commission_id
JOIN sales.sale AS sale
  ON sale.workspace_id = commission.workspace_id AND sale.id = commission.sale_id
JOIN parties.party AS seller_party
  ON seller_party.workspace_id = commission.workspace_id AND seller_party.id = commission.seller_party_id
JOIN treasury.financial_account AS account
  ON account.workspace_id = payment.workspace_id AND account.id = payment.financial_account_id
WHERE payment.workspace_id = $1
  AND ($2::uuid IS NULL OR commission.seller_party_id = $2::uuid)
ORDER BY payment.payment_date DESC, payment.id`;

const CASHBOOK_SQL = `
SELECT movement.movement_id, movement.movement_date, movement.created_at, movement.kind,
       movement.description, movement.counterparty, movement.account_id, movement.account_name,
       movement.direction, movement.amount_minor
FROM (
  SELECT cash.id::text AS movement_id,
         cash.movement_date::text AS movement_date,
         cash.created_at::text AS created_at,
         CASE
           WHEN cash.collection_id IS NOT NULL AND collection.instrument = 'check' THEN 'check_clearance'
           WHEN cash.collection_id IS NOT NULL THEN 'collection'
           ELSE 'expense_payment'
         END AS kind,
         CASE
           WHEN cash.collection_id IS NOT NULL THEN COALESCE(collection_sales.label, 'Cobro')
           ELSE COALESCE(expense_label.label, 'Pago')
         END AS description,
         CASE
           WHEN cash.collection_id IS NOT NULL THEN customer_party.display_name
           ELSE supplier_party.display_name
         END AS counterparty,
         cash.financial_account_id::text AS account_id,
         account.name AS account_name,
         cash.direction,
         cash.amount_minor::text AS amount_minor,
         account.included_in_cash
  FROM treasury.cash_movement AS cash
  JOIN treasury.financial_account AS account
    ON account.workspace_id = cash.workspace_id AND account.id = cash.financial_account_id
  LEFT JOIN treasury.collection AS collection
    ON collection.workspace_id = cash.workspace_id AND collection.id = cash.collection_id
  LEFT JOIN parties.party AS customer_party
    ON customer_party.workspace_id = collection.workspace_id
   AND customer_party.id = collection.customer_party_id
  LEFT JOIN treasury.payment AS payment
    ON payment.workspace_id = cash.workspace_id AND payment.id = cash.payment_id
  LEFT JOIN parties.party AS supplier_party
    ON supplier_party.workspace_id = payment.workspace_id AND supplier_party.id = payment.supplier_party_id
  LEFT JOIN LATERAL (
    SELECT string_agg(sale.description, ' · ' ORDER BY sale.id::text) AS label
    FROM reconciliation.collection_sale_allocation AS allocation
    JOIN sales.sale AS sale
      ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
    WHERE allocation.workspace_id = cash.workspace_id AND allocation.collection_id = cash.collection_id
  ) AS collection_sales ON true
  LEFT JOIN LATERAL (
    SELECT string_agg(expense.description, ' · ' ORDER BY expense.id::text) AS label
    FROM reconciliation.payment_expense_allocation AS allocation
    JOIN expenses.expense AS expense
      ON expense.workspace_id = allocation.workspace_id AND expense.id = allocation.expense_id
    WHERE allocation.workspace_id = cash.workspace_id AND allocation.payment_id = cash.payment_id
  ) AS expense_label ON true
  WHERE cash.workspace_id = $1
  UNION ALL
  SELECT position.id::text,
         position.movement_date::text,
         position.created_at::text,
         CASE
           WHEN position.opening_balance_id IS NOT NULL THEN 'opening'
           WHEN position.partner_withdrawal_id IS NOT NULL THEN 'partner_withdrawal'
           WHEN position.partner_reimbursement_id IS NOT NULL THEN 'partner_reimbursement'
           ELSE 'transfer'
         END,
         CASE
           WHEN position.opening_balance_id IS NOT NULL THEN COALESCE(opening.provenance, 'Saldo inicial')
           WHEN position.partner_withdrawal_id IS NOT NULL THEN 'Retiro de socio'
           WHEN position.partner_reimbursement_id IS NOT NULL THEN 'Reembolso a socio'
           WHEN position.direction = 'out' THEN 'Salida a ' || destination.name
           ELSE 'Entrada desde ' || source.name
         END,
         CASE
           WHEN position.partner_withdrawal_id IS NOT NULL THEN partner_party.display_name
           WHEN position.partner_reimbursement_id IS NOT NULL THEN reimbursement_party.display_name
           ELSE ''
         END,
         position.financial_account_id::text,
         account.name,
         position.direction,
         position.amount_minor::text,
         account.included_in_cash
  FROM treasury.cash_position_movement AS position
  JOIN treasury.financial_account AS account
    ON account.workspace_id = position.workspace_id AND account.id = position.financial_account_id
  LEFT JOIN treasury.opening_balance AS opening
    ON opening.workspace_id = position.workspace_id AND opening.id = position.opening_balance_id
  LEFT JOIN treasury.partner_withdrawal AS withdrawal
    ON withdrawal.workspace_id = position.workspace_id AND withdrawal.id = position.partner_withdrawal_id
  LEFT JOIN parties.party AS partner_party
    ON partner_party.workspace_id = withdrawal.workspace_id AND partner_party.id = withdrawal.partner_party_id
  LEFT JOIN treasury.partner_reimbursement AS reimbursement
    ON reimbursement.workspace_id = position.workspace_id AND reimbursement.id = position.partner_reimbursement_id
  LEFT JOIN parties.party AS reimbursement_party
    ON reimbursement_party.workspace_id = reimbursement.workspace_id
   AND reimbursement_party.id = reimbursement.partner_party_id
  LEFT JOIN treasury.account_transfer AS transfer
    ON transfer.workspace_id = position.workspace_id AND transfer.id = position.account_transfer_id
  LEFT JOIN treasury.financial_account AS source
    ON source.workspace_id = transfer.workspace_id AND source.id = transfer.source_account_id
  LEFT JOIN treasury.financial_account AS destination
    ON destination.workspace_id = transfer.workspace_id AND destination.id = transfer.destination_account_id
  WHERE position.workspace_id = $1
  UNION ALL
  SELECT cash.id::text,
         cash.movement_date::text,
         cash.created_at::text,
         'commission_payment',
         COALESCE(sale.description, 'Comisión'),
         seller_party.display_name,
         cash.financial_account_id::text,
         account.name,
         cash.direction,
         cash.amount_minor::text,
         account.included_in_cash
  FROM treasury.commission_cash_movement AS cash
  JOIN treasury.financial_account AS account
    ON account.workspace_id = cash.workspace_id AND account.id = cash.financial_account_id
  JOIN commissions.commission_payment AS payment
    ON payment.workspace_id = cash.workspace_id AND payment.id = cash.commission_payment_id
  JOIN commissions.sale_commission AS commission
    ON commission.workspace_id = payment.workspace_id AND commission.id = payment.sale_commission_id
  JOIN sales.sale AS sale
    ON sale.workspace_id = commission.workspace_id AND sale.id = commission.sale_id
  JOIN parties.party AS seller_party
    ON seller_party.workspace_id = commission.workspace_id AND seller_party.id = commission.seller_party_id
  WHERE cash.workspace_id = $1
) AS movement
WHERE ($2::uuid IS NULL AND movement.included_in_cash = true)
   OR movement.account_id = $2::uuid::text`;

type CollectionRow = {
  collection_id: string;
  collection_date: string;
  instrument: string;
  amount_minor: string;
  withholding_amount_minor: string;
  withholding_kind: string | null;
  customer_party_id: string;
  customer_name: string;
  financial_account_id: string | null;
  account_name: string | null;
  account_kind: string | null;
  applied_amount_minor: string;
  sale_label: string;
};

type ExpensePaymentRow = {
  payment_id: string;
  payment_date: string;
  amount_minor: string;
  supplier_party_id: string;
  supplier_name: string;
  financial_account_id: string;
  account_name: string;
  expense_label: string | null;
};

type CommissionPaymentRow = {
  payment_id: string;
  payment_date: string;
  amount_minor: string;
  seller_party_id: string;
  seller_name: string;
  financial_account_id: string;
  account_name: string;
  sale_label: string;
};

type CashbookRow = {
  movement_id: string;
  movement_date: string;
  created_at: string;
  kind: CashbookMovement["kind"];
  description: string;
  counterparty: string | null;
  account_id: string;
  account_name: string;
  direction: "in" | "out";
  amount_minor: string;
};

function collectionFrom(row: CollectionRow): ListedCollection {
  return {
    collectionId: row.collection_id,
    collectionDate: row.collection_date,
    instrument: instrumentOf(row),
    customerPartyId: row.customer_party_id,
    customerName: row.customer_name,
    financialAccountId: row.financial_account_id,
    accountName: row.account_name,
    amountMinor: row.amount_minor,
    withholdingAmountMinor: row.withholding_amount_minor,
    withholdingKind: row.withholding_kind,
    appliedAmountMinor: row.applied_amount_minor,
    saleLabel: row.sale_label,
  };
}

function instrumentOf(row: CollectionRow): ListedCollection["instrument"] {
  if (row.instrument === "check") {
    return "check";
  }
  if (row.account_kind === "canje") {
    return "canje";
  }
  if (row.account_kind === "cash") {
    return "cash";
  }
  return "transfer";
}

function movementFrom(row: CashbookRow): MovementSeed {
  return {
    movementId: row.movement_id,
    movementDate: row.movement_date,
    createdAt: row.created_at,
    kind: row.kind,
    description: row.description,
    counterparty: row.counterparty ?? "",
    accountId: row.account_id,
    accountName: row.account_name,
    direction: row.direction,
    amountMinor: row.amount_minor,
  };
}

function directionRank(direction: "in" | "out"): number {
  return direction === "out" ? 0 : 1;
}

function requirePeriod(range: ActivityRange): { year: number | null; month: number | null } {
  const year = range.year;
  const month = range.month;
  if (year !== null && (!Number.isInteger(year) || year < 1 || year > 9999)) {
    throw new CommandInputError("year must be a calendar year");
  }
  if (month !== null && (!Number.isInteger(month) || month < 1 || month > 12)) {
    throw new CommandInputError("month must be from 1 to 12");
  }
  if (month !== null && year === null) {
    throw new CommandInputError("month requires a year");
  }
  return { year, month };
}

function requireId(value: string, field: string): string {
  const trimmed = value.trim();
  if (!UUID.test(trimmed)) {
    throw new CommandInputError(`${field} must be a uuid`);
  }
  return trimmed;
}

function optionalId(value: string | null, field: string): string | null {
  if (value === null) {
    return null;
  }
  return requireId(value, field);
}

function optionalDay(value: string | null, field: string): string | null {
  if (value === null || value === "") {
    return null;
  }
  if (!DAY.test(value)) {
    throw new CommandInputError(`${field} must be a calendar date`);
  }
  return value;
}
