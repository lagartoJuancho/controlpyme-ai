/**
 * Confirmed sale (EP-14-009).
 *
 * An active admin confirms a sale the seller closed. The caller enters the net
 * amount. VAT is the company profile rate (0.21), rounded half up to the minor
 * unit, and the total is net plus VAT. The same transaction writes the derived
 * receivable for that total and freezes the seller commission percent. A percent
 * above zero accrues a commission on the net. Cash does not move. There is no invoice.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { accrueSaleCommission } from "./commission.js";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const DOCUMENTED_SALES_VAT_RATE = "0.21";
const MAX_MINOR = 9223372036854775807n;
const MAX_DESCRIPTION = 500;

export class SaleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaleError";
  }
}

type CommandIdentity = {
  readonly workspaceId: string;
  readonly actorId?: string;
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly correlationId: string;
  readonly causationId?: string;
};

export type SaleConfirmation = CommandIdentity & {
  readonly saleId: string;
  readonly customerPartyId: string;
  readonly sellerPartyId: string;
  readonly description: string;
  readonly saleDate: string;
  readonly dueDate: string;
  readonly expectedCashDate: string;
  readonly currency: string;
  readonly netAmountMinor: string;
};

export type ConfirmedSale = {
  readonly saleId: string;
  readonly customerPartyId: string;
  readonly sellerPartyId: string;
  readonly description: string;
  readonly saleDate: string;
  readonly dueDate: string;
  readonly expectedCashDate: string;
  readonly currency: string;
  readonly netAmountMinor: string;
  readonly vatAmountMinor: string;
  readonly totalAmountMinor: string;
  readonly salesVatRate: typeof DOCUMENTED_SALES_VAT_RATE;
  readonly commissionRateSnapshot: string | null;
  readonly invoicingState: "not_invoiced";
  readonly collectionState: "pending" | "partial" | "collected";
  readonly receivableId: string;
  readonly receivableOpenAmountMinor: string;
  readonly cashMoved: false;
  readonly commissionGenerated: boolean;
  readonly commissionAmountMinor: string;
};

type SaleRow = {
  sale_id: string;
  customer_party_id: string;
  seller_party_id: string;
  description: string;
  sale_date: string;
  due_date: string;
  expected_cash_date: string;
  currency: string;
  net_amount_minor: string;
  vat_amount_minor: string;
  total_amount_minor: string;
  sales_vat_rate: string;
  commission_rate_snapshot: string | null;
  commission_generated: boolean;
  commission_amount_minor: string;
  invoicing_state: string;
  collection_state: string;
  receivable_id: string;
  open_amount_minor: string;
  allocated_amount_minor: string;
};

export async function confirmSale(
  pool: pg.Pool,
  input: SaleConfirmation,
): Promise<CommandSuccess<ConfirmedSale>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to confirm a sale");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const description = requireDescription(input.description);
  const saleDate = requireDate(input.saleDate, "saleDate");
  const dueDate = requireDate(input.dueDate, "dueDate");
  const expectedCashDate = requireDate(input.expectedCashDate, "expectedCashDate");
  const saleId = requireToken(input.saleId, "saleId");
  const customerPartyId = requireToken(input.customerPartyId, "customerPartyId");
  const sellerPartyId = requireToken(input.sellerPartyId, "sellerPartyId");
  const net = requireMinor(input.netAmountMinor);
  let currency: string;
  try {
    currency = assertIso4217CurrencyCode(input.currency);
  } catch (error) {
    throw new CommandInputError(error instanceof Error ? error.message : "invalid currency");
  }

  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "sales.sale",
      action: "sales.sale.confirm",
      subjectType: "sale",
      subjectId: saleId,
      outboxType: "sales.sale.confirmed",
      payload: {
        saleId,
        customerPartyId,
        sellerPartyId,
        description,
        saleDate,
        dueDate,
        expectedCashDate,
        currency,
        netAmountMinor: net.toString(),
      },
    },
    async (client) => {
      const membership = await client.query(
        `SELECT 1 FROM access.membership
         WHERE workspace_id = $1 AND user_id = $2 AND role = 'ADMIN' AND status = 'ACTIVE'`,
        [input.workspaceId, actorId],
      );
      if ((membership.rowCount ?? 0) !== 1) {
        throw new SaleError("only an active admin can confirm a sale");
      }

      return writeConfirmedSale(client, {
        workspaceId: input.workspaceId,
        saleId,
        customerPartyId,
        sellerPartyId,
        description,
        saleDate,
        dueDate,
        expectedCashDate,
        currency,
        net,
      });
    },
  );
}

/** Writes the official sale and its receivable. A proposal confirm uses the same write. */
export async function writeConfirmedSale(
  client: pg.PoolClient,
  input: {
    workspaceId: string;
    saleId: string;
    customerPartyId: string;
    sellerPartyId: string;
    description: string;
    saleDate: string;
    dueDate: string;
    expectedCashDate: string;
    currency: string;
    net: bigint;
  },
): Promise<ConfirmedSale> {
  const company = await client.query<{ sales_vat_rate: string }>(
    `SELECT sales_vat_rate::text AS sales_vat_rate
         FROM organization.company
         WHERE workspace_id = $1`,
    [input.workspaceId],
  );
  const rate = company.rows[0]?.sales_vat_rate;
  if ((company.rowCount ?? 0) !== 1 || rate === undefined || !isDocumentedVatRate(rate)) {
    throw new SaleError("the company profile with sales VAT 0.21 is required");
  }

  const customer = await client.query(
    `SELECT 1
         FROM parties.customer AS customer
         JOIN parties.party AS party
           ON party.workspace_id = customer.workspace_id AND party.id = customer.party_id
         WHERE customer.workspace_id = $1
           AND customer.party_id = $2
           AND party.status = 'active'`,
    [input.workspaceId, input.customerPartyId],
  );
  if ((customer.rowCount ?? 0) !== 1) {
    throw new SaleError("customer must be an active customer in this workspace");
  }

  const seller = await client.query<{ commission_rate: string }>(
    `SELECT seller.commission_rate::text AS commission_rate
         FROM parties.seller AS seller
         JOIN parties.party AS party
           ON party.workspace_id = seller.workspace_id AND party.id = seller.party_id
         WHERE seller.workspace_id = $1
           AND seller.party_id = $2
           AND party.status = 'active'`,
    [input.workspaceId, input.sellerPartyId],
  );
  const sellerRate = seller.rows[0]?.commission_rate;
  if ((seller.rowCount ?? 0) !== 1 || sellerRate === undefined) {
    throw new SaleError("seller must be an active seller in this workspace");
  }
  let commission: { percent: string; amount: bigint };
  try {
    commission = accrueSaleCommission({ net: input.net, commissionPercent: sellerRate });
  } catch (error) {
    throw new SaleError(
      error instanceof Error ? error.message : "seller commission is not readable",
    );
  }

  const vat = (input.net * 21n + 50n) / 100n;
  const total = input.net + vat;
  if (total > MAX_MINOR) {
    throw new SaleError("sale total does not fit a money amount");
  }
  const receivableId = randomUUID();
  const confirmed = confirmedSale({
    saleId: input.saleId,
    customerPartyId: input.customerPartyId,
    sellerPartyId: input.sellerPartyId,
    description: input.description,
    saleDate: input.saleDate,
    dueDate: input.dueDate,
    expectedCashDate: input.expectedCashDate,
    currency: input.currency,
    net: input.net,
    vat,
    total,
    receivableId,
    commissionPercent: commission.percent,
    commissionAmount: commission.amount,
  });

  await client.query(
    `INSERT INTO sales.sale (
           workspace_id, id, customer_party_id, seller_party_id, description,
           sale_date, due_date, expected_cash_date, currency,
           net_amount_minor, vat_amount_minor, total_amount_minor, sales_vat_rate,
           commission_rate_snapshot, invoicing_state, collection_state
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9,
           $10, $11, $12, $13::numeric,
           $14::numeric, 'not_invoiced', 'pending'
         )`,
    [
      input.workspaceId,
      input.saleId,
      input.customerPartyId,
      input.sellerPartyId,
      input.description,
      input.saleDate,
      input.dueDate,
      input.expectedCashDate,
      input.currency,
      input.net.toString(),
      vat.toString(),
      total.toString(),
      DOCUMENTED_SALES_VAT_RATE,
      commission.percent,
    ],
  );
  await client.query(
    `INSERT INTO sales.receivable (
           workspace_id, id, sale_id, currency,
           original_amount_minor, collected_amount_minor, open_amount_minor
         ) VALUES ($1, $2, $3, $4, $5, 0, $5)`,
    [input.workspaceId, receivableId, input.saleId, input.currency, total.toString()],
  );
  if (commission.amount > 0n) {
    await client.query(
      `INSERT INTO commissions.sale_commission (
           workspace_id, id, sale_id, seller_party_id, currency, accrued_amount_minor
         ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        input.workspaceId,
        randomUUID(),
        input.saleId,
        input.sellerPartyId,
        input.currency,
        commission.amount.toString(),
      ],
    );
  }
  return confirmed;
}

export async function listConfirmedSales(
  pool: pg.Pool,
  workspaceId: string,
  actorId?: string,
): Promise<readonly ConfirmedSale[]> {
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
      const result = await client.query<SaleRow>(
        `${SALE_SELECT}
         WHERE sale.workspace_id = $1
         ORDER BY sale.sale_date, sale.id`,
        [workspaceId],
      );
      return result.rows.map(toConfirmedSale);
    },
  );
}

export async function readConfirmedSale(
  pool: pg.Pool,
  workspaceId: string,
  saleId: string,
  actorId?: string,
): Promise<ConfirmedSale> {
  requireToken(workspaceId, "workspaceId");
  const id = requireToken(saleId, "saleId");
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
      const result = await client.query<SaleRow>(
        `${SALE_SELECT}
         WHERE sale.workspace_id = $1 AND sale.id = $2`,
        [workspaceId, id],
      );
      const row = result.rows[0];
      if (row === undefined) {
        throw new SaleError("confirmed sale was not found");
      }
      return toConfirmedSale(row);
    },
  );
}

const SALE_SELECT = `SELECT
         sale.id::text AS sale_id,
         sale.customer_party_id::text AS customer_party_id,
         sale.seller_party_id::text AS seller_party_id,
         sale.description,
         sale.sale_date::text AS sale_date,
         sale.due_date::text AS due_date,
         sale.expected_cash_date::text AS expected_cash_date,
         sale.currency,
         sale.net_amount_minor::text AS net_amount_minor,
         sale.vat_amount_minor::text AS vat_amount_minor,
         sale.total_amount_minor::text AS total_amount_minor,
         sale.sales_vat_rate::text AS sales_vat_rate,
         sale.commission_rate_snapshot::text AS commission_rate_snapshot,
         (commission.id IS NOT NULL) AS commission_generated,
         COALESCE(commission.accrued_amount_minor, 0)::text AS commission_amount_minor,
         sale.invoicing_state,
         sale.collection_state,
         receivable.id::text AS receivable_id,
         receivable.open_amount_minor::text AS open_amount_minor,
         (
           COALESCE((
             SELECT SUM(allocation.amount_minor)
             FROM reconciliation.collection_sale_allocation AS allocation
             WHERE allocation.workspace_id = sale.workspace_id
               AND allocation.sale_id = sale.id
           ), 0)
           -
           COALESCE((
             SELECT SUM(reversal.amount_minor)
             FROM reconciliation.collection_allocation_reversal AS reversal
             WHERE reversal.workspace_id = sale.workspace_id
               AND reversal.sale_id = sale.id
           ), 0)
         )::text AS allocated_amount_minor
       FROM sales.sale AS sale
       JOIN sales.receivable AS receivable
         ON receivable.workspace_id = sale.workspace_id
        AND receivable.sale_id = sale.id
       LEFT JOIN commissions.sale_commission AS commission
         ON commission.workspace_id = sale.workspace_id
        AND commission.sale_id = sale.id`;

function confirmedSale(input: {
  saleId: string;
  customerPartyId: string;
  sellerPartyId: string;
  description: string;
  saleDate: string;
  dueDate: string;
  expectedCashDate: string;
  currency: string;
  net: bigint;
  vat: bigint;
  total: bigint;
  receivableId: string;
  commissionPercent: string;
  commissionAmount: bigint;
}): ConfirmedSale {
  return {
    saleId: input.saleId,
    customerPartyId: input.customerPartyId,
    sellerPartyId: input.sellerPartyId,
    description: input.description,
    saleDate: input.saleDate,
    dueDate: input.dueDate,
    expectedCashDate: input.expectedCashDate,
    currency: input.currency,
    netAmountMinor: input.net.toString(),
    vatAmountMinor: input.vat.toString(),
    totalAmountMinor: input.total.toString(),
    salesVatRate: DOCUMENTED_SALES_VAT_RATE,
    commissionRateSnapshot: input.commissionPercent,
    invoicingState: "not_invoiced",
    collectionState: "pending",
    receivableId: input.receivableId,
    receivableOpenAmountMinor: input.total.toString(),
    cashMoved: false,
    commissionGenerated: input.commissionAmount > 0n,
    commissionAmountMinor: input.commissionAmount.toString(),
  };
}

function toConfirmedSale(row: SaleRow): ConfirmedSale {
  const originalOpen = BigInt(row.open_amount_minor);
  const allocated = BigInt(row.allocated_amount_minor);
  if (
    !isDocumentedVatRate(row.sales_vat_rate) ||
    !isStoredCommissionPercent(row.commission_rate_snapshot) ||
    row.commission_generated !== BigInt(row.commission_amount_minor) > 0n ||
    row.invoicing_state !== "not_invoiced" ||
    row.collection_state !== "pending" ||
    allocated < 0n ||
    allocated > originalOpen
  ) {
    throw new SaleError("stored sale does not match the confirmed-sale rules");
  }
  const open = originalOpen - allocated;
  const collectionState = open === originalOpen ? "pending" : open === 0n ? "collected" : "partial";
  return {
    saleId: row.sale_id,
    customerPartyId: row.customer_party_id,
    sellerPartyId: row.seller_party_id,
    description: row.description,
    saleDate: row.sale_date,
    dueDate: row.due_date,
    expectedCashDate: row.expected_cash_date,
    currency: row.currency.trim(),
    netAmountMinor: row.net_amount_minor,
    vatAmountMinor: row.vat_amount_minor,
    totalAmountMinor: row.total_amount_minor,
    salesVatRate: DOCUMENTED_SALES_VAT_RATE,
    commissionRateSnapshot: row.commission_rate_snapshot,
    invoicingState: "not_invoiced",
    collectionState,
    receivableId: row.receivable_id,
    receivableOpenAmountMinor: open.toString(),
    cashMoved: false,
    commissionGenerated: row.commission_generated,
    commissionAmountMinor: row.commission_amount_minor,
  };
}

function isStoredCommissionPercent(value: string | null): boolean {
  if (value === null) {
    return true;
  }
  return /^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/.test(value);
}

function isDocumentedVatRate(value: string): boolean {
  return /^0\.210*$/.test(value);
}

function requireMinor(value: string): bigint {
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new CommandInputError("netAmountMinor must be a positive integer minor amount");
  }
  const amount = BigInt(value);
  if (amount > MAX_MINOR) {
    throw new CommandInputError("netAmountMinor must fit a money amount");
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

function requireToken(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 256) {
    throw new CommandInputError(`${field} is required and must be at most 256 characters`);
  }
  return trimmed;
}
