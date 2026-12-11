/**
 * Seller commissions accrued on a confirmed sale net (Juan, this cut).
 *
 * The seller percent is 0 until an admin or operator sets it. Confirming a sale
 * freezes that percent. A percent above zero accrues half-up cents of the net.
 * Paying a commission, in full or in part, writes one outgoing cash movement
 * and does not create an expense or a VAT credit. A seller reads only the
 * commissions of that seller.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { commissionMinorFromNet, parseCommissionPercent } from "./commission-math.js";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const MAX_MINOR = 9223372036854775807n;

export class CommissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommissionError";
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

export type SellerCommissionRateChange = CommandIdentity & {
  readonly sellerPartyId: string;
  readonly commissionPercent: string;
};

export type SellerCommissionRate = {
  readonly sellerPartyId: string;
  readonly displayName: string;
  readonly commissionPercent: string;
};

export type CommissionPaymentRecording = CommandIdentity & {
  readonly paymentId: string;
  readonly saleCommissionId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly paymentDate: string;
  readonly currency: string;
};

export type RecordedCommissionPayment = {
  readonly paymentId: string;
  readonly saleCommissionId: string;
  readonly sellerPartyId: string;
  readonly financialAccountId: string;
  readonly accountKind: "bank" | "cash";
  readonly currency: string;
  readonly amountMinor: string;
  readonly paymentDate: string;
  readonly accruedAmountMinor: string;
  readonly paidAmountMinor: string;
  readonly pendingAmountMinor: string;
  readonly cashMoved: true;
  readonly cashMovementId: string;
  readonly expenseGenerated: false;
  readonly vatCreditGenerated: false;
};

export type ListedSaleCommission = {
  readonly saleCommissionId: string;
  readonly saleId: string;
  readonly saleDate: string;
  readonly description: string;
  readonly sellerPartyId: string;
  readonly sellerName: string;
  readonly netAmountMinor: string;
  readonly commissionPercent: string;
  readonly accruedAmountMinor: string;
  readonly paidAmountMinor: string;
  readonly pendingAmountMinor: string;
};

export async function setSellerCommissionRate(
  pool: pg.Pool,
  input: SellerCommissionRateChange,
): Promise<CommandSuccess<SellerCommissionRate>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to set a commission percent");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const sellerPartyId = requireToken(input.sellerPartyId, "sellerPartyId");
  let commissionPercent: string;
  try {
    commissionPercent = parseCommissionPercent(input.commissionPercent);
  } catch (error) {
    throw new CommandInputError(
      error instanceof Error ? error.message : "invalid commission percent",
    );
  }
  const payload = { sellerPartyId, commissionPercent };
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "parties.seller",
      action: "parties.seller.set_commission_rate",
      subjectType: "seller",
      subjectId: sellerPartyId,
      outboxType: "parties.seller.commission_rate_set",
      payload,
    },
    async (client) => {
      await requireWriter(client, input.workspaceId, actorId);
      const seller = await client.query<{ display_name: string }>(
        `SELECT party.display_name
         FROM parties.seller AS seller
         JOIN parties.party AS party
           ON party.workspace_id = seller.workspace_id AND party.id = seller.party_id
         WHERE seller.workspace_id = $1 AND seller.party_id = $2 AND party.status = 'active'`,
        [input.workspaceId, sellerPartyId],
      );
      const name = seller.rows[0]?.display_name;
      if ((seller.rowCount ?? 0) !== 1 || name === undefined) {
        throw new CommissionError("seller must be an active seller in this workspace");
      }
      await client.query(
        `UPDATE parties.seller
         SET commission_rate = $3::numeric
         WHERE workspace_id = $1 AND party_id = $2`,
        [input.workspaceId, sellerPartyId, commissionPercent],
      );
      return { sellerPartyId, displayName: name, commissionPercent };
    },
  );
}

export async function recordCommissionPayment(
  pool: pg.Pool,
  input: CommissionPaymentRecording,
): Promise<CommandSuccess<RecordedCommissionPayment>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to pay a commission");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const paymentId = requireToken(input.paymentId, "paymentId");
  const saleCommissionId = requireToken(input.saleCommissionId, "saleCommissionId");
  const financialAccountId = requireToken(input.financialAccountId, "financialAccountId");
  const amount = requireMinor(input.amountMinor);
  const paymentDate = requireDate(input.paymentDate, "paymentDate");
  let currency: string;
  try {
    currency = assertIso4217CurrencyCode(input.currency);
  } catch (error) {
    throw new CommandInputError(error instanceof Error ? error.message : "invalid currency");
  }
  const payload = {
    paymentId,
    saleCommissionId,
    financialAccountId,
    currency,
    amountMinor: amount.toString(),
    paymentDate,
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
      scope: "commissions.commission_payment",
      action: "commissions.commission_payment.record",
      subjectType: "commission_payment",
      subjectId: paymentId,
      outboxType: "commissions.commission_payment.recorded",
      payload,
    },
    async (client) => {
      await requireWriter(client, input.workspaceId, actorId);
      const account = await client.query<{ kind: string; currency: string; status: string }>(
        `SELECT kind, currency, status
         FROM treasury.financial_account
         WHERE workspace_id = $1 AND id = $2 AND moves_cash = true`,
        [input.workspaceId, financialAccountId],
      );
      const accountRow = account.rows[0];
      if (
        (account.rowCount ?? 0) !== 1 ||
        accountRow === undefined ||
        accountRow.status !== "active" ||
        (accountRow.kind !== "bank" && accountRow.kind !== "cash")
      ) {
        throw new CommissionError("commission payment leaves an active bank or cash account");
      }
      if (accountRow.currency.trim() !== currency) {
        throw new CommissionError("payment currency must match the financial account");
      }
      const accountKind = accountRow.kind === "bank" ? "bank" : "cash";
      const locked = await client.query<{
        seller_party_id: string;
        currency: string;
        accrued_amount_minor: string;
        paid_amount_minor: string;
      }>(
        `SELECT commission.seller_party_id::text AS seller_party_id,
                commission.currency,
                commission.accrued_amount_minor::text AS accrued_amount_minor,
                COALESCE((
                  SELECT SUM(existing.amount_minor)
                  FROM commissions.commission_payment AS existing
                  WHERE existing.workspace_id = commission.workspace_id
                    AND existing.sale_commission_id = commission.id
                ), 0)::text AS paid_amount_minor
         FROM commissions.sale_commission AS commission
         WHERE commission.workspace_id = $1 AND commission.id = $2
         FOR UPDATE`,
        [input.workspaceId, saleCommissionId],
      );
      const row = locked.rows[0];
      if ((locked.rowCount ?? 0) !== 1 || row === undefined) {
        throw new CommissionError("commission was not found in this workspace");
      }
      if (row.currency.trim() !== currency) {
        throw new CommissionError("payment currency must match the commission");
      }
      const accrued = BigInt(row.accrued_amount_minor);
      const alreadyPaid = BigInt(row.paid_amount_minor);
      if (amount > accrued - alreadyPaid) {
        throw new CommissionError("payment cannot exceed the pending commission");
      }
      await client.query(
        `INSERT INTO commissions.commission_payment (
           workspace_id, id, sale_commission_id, financial_account_id, currency,
           amount_minor, payment_date
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          input.workspaceId,
          paymentId,
          saleCommissionId,
          financialAccountId,
          currency,
          amount.toString(),
          paymentDate,
        ],
      );
      const cashMovementId = randomUUID();
      await client.query(
        `INSERT INTO treasury.commission_cash_movement (
           workspace_id, id, financial_account_id, commission_payment_id, direction,
           currency, amount_minor, movement_date
         ) VALUES ($1, $2, $3, $4, 'out', $5, $6, $7)`,
        [
          input.workspaceId,
          cashMovementId,
          financialAccountId,
          paymentId,
          currency,
          amount.toString(),
          paymentDate,
        ],
      );
      const paid = alreadyPaid + amount;
      return {
        paymentId,
        saleCommissionId,
        sellerPartyId: row.seller_party_id,
        financialAccountId,
        accountKind,
        currency,
        amountMinor: amount.toString(),
        paymentDate,
        accruedAmountMinor: accrued.toString(),
        paidAmountMinor: paid.toString(),
        pendingAmountMinor: (accrued - paid).toString(),
        cashMoved: true,
        cashMovementId,
        expenseGenerated: false,
        vatCreditGenerated: false,
      };
    },
  );
}

export async function listSellerCommissionRates(
  pool: pg.Pool,
  workspaceId: string,
  sellerPartyId: string | null,
): Promise<readonly SellerCommissionRate[]> {
  requireToken(workspaceId, "workspaceId");
  const sellerFilter = optionalSeller(sellerPartyId);
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        seller_party_id: string;
        display_name: string;
        commission_rate: string;
      }>(
        `SELECT seller.party_id::text AS seller_party_id,
                party.display_name,
                seller.commission_rate::text AS commission_rate
         FROM parties.seller AS seller
         JOIN parties.party AS party
           ON party.workspace_id = seller.workspace_id AND party.id = seller.party_id
         WHERE seller.workspace_id = $1
           AND party.status = 'active'
           AND ($2::uuid IS NULL OR seller.party_id = $2::uuid)
         ORDER BY party.display_name, seller.party_id`,
        [workspaceId, sellerFilter],
      );
      return result.rows.map((row) => ({
        sellerPartyId: row.seller_party_id,
        displayName: row.display_name,
        commissionPercent: readablePercent(row.commission_rate),
      }));
    },
  );
}

export async function listSaleCommissions(
  pool: pg.Pool,
  workspaceId: string,
  sellerPartyId: string | null,
): Promise<readonly ListedSaleCommission[]> {
  requireToken(workspaceId, "workspaceId");
  const sellerFilter = optionalSeller(sellerPartyId);
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        sale_commission_id: string;
        sale_id: string;
        sale_date: string;
        description: string;
        seller_party_id: string;
        seller_name: string;
        net_amount_minor: string;
        commission_percent: string;
        accrued_amount_minor: string;
        paid_amount_minor: string;
      }>(
        `SELECT commission.id::text AS sale_commission_id,
                sale.id::text AS sale_id,
                sale.sale_date::text AS sale_date,
                sale.description,
                sale.seller_party_id::text AS seller_party_id,
                party.display_name AS seller_name,
                sale.net_amount_minor::text AS net_amount_minor,
                sale.commission_rate_snapshot::text AS commission_percent,
                commission.accrued_amount_minor::text AS accrued_amount_minor,
                COALESCE(SUM(payment.amount_minor), 0)::text AS paid_amount_minor
         FROM commissions.sale_commission AS commission
         JOIN sales.sale AS sale
           ON sale.workspace_id = commission.workspace_id AND sale.id = commission.sale_id
         JOIN parties.party AS party
           ON party.workspace_id = sale.workspace_id AND party.id = sale.seller_party_id
         LEFT JOIN commissions.commission_payment AS payment
           ON payment.workspace_id = commission.workspace_id
          AND payment.sale_commission_id = commission.id
         WHERE commission.workspace_id = $1
           AND sale.status = 'confirmed'
           AND ($2::uuid IS NULL OR sale.seller_party_id = $2::uuid)
         GROUP BY commission.id, sale.id, sale.sale_date, sale.description,
                  sale.seller_party_id, party.display_name, sale.net_amount_minor,
                  sale.commission_rate_snapshot, commission.accrued_amount_minor
         ORDER BY sale.sale_date, commission.id`,
        [workspaceId, sellerFilter],
      );
      return result.rows.map(listedFrom);
    },
  );
}

export function accrueSaleCommission(input: { net: bigint; commissionPercent: string }): {
  percent: string;
  amount: bigint;
} {
  let percent: string;
  try {
    percent = parseCommissionPercent(input.commissionPercent);
  } catch (error) {
    throw new CommissionError(
      error instanceof Error ? error.message : "seller commission percent is not readable",
    );
  }
  let amount: bigint;
  try {
    amount = commissionMinorFromNet(input.net, percent);
  } catch (error) {
    throw new CommissionError(
      error instanceof Error ? error.message : "commission is not readable",
    );
  }
  return { percent, amount };
}

async function requireWriter(client: pg.PoolClient, workspaceId: string, actorId: string) {
  const actor = await client.query(
    `SELECT 1
     FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role IN ('ADMIN', 'OPERATOR')`,
    [workspaceId, actorId],
  );
  if ((actor.rowCount ?? 0) !== 1) {
    throw new CommissionError("only an active admin or operator can change commissions");
  }
}

function listedFrom(row: {
  sale_commission_id: string;
  sale_id: string;
  sale_date: string;
  description: string;
  seller_party_id: string;
  seller_name: string;
  net_amount_minor: string;
  commission_percent: string | null;
  accrued_amount_minor: string;
  paid_amount_minor: string;
}): ListedSaleCommission {
  if (row.commission_percent === null) {
    throw new CommissionError("commission percent snapshot is not readable");
  }
  const accrued = BigInt(row.accrued_amount_minor);
  const paid = BigInt(row.paid_amount_minor);
  if (paid < 0n || paid > accrued) {
    throw new CommissionError("commission payments are not readable");
  }
  return {
    saleCommissionId: row.sale_commission_id,
    saleId: row.sale_id,
    saleDate: row.sale_date,
    description: row.description,
    sellerPartyId: row.seller_party_id,
    sellerName: row.seller_name,
    netAmountMinor: row.net_amount_minor,
    commissionPercent: readablePercent(row.commission_percent),
    accruedAmountMinor: accrued.toString(),
    paidAmountMinor: paid.toString(),
    pendingAmountMinor: (accrued - paid).toString(),
  };
}

function readablePercent(value: string): string {
  try {
    return parseCommissionPercent(value);
  } catch (error) {
    throw new CommissionError(
      error instanceof Error ? error.message : "commission percent is not readable",
    );
  }
}

function optionalSeller(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  return requireToken(value, "sellerPartyId");
}

function requireMinor(value: string): bigint {
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new CommandInputError("amountMinor must be a positive integer minor amount");
  }
  const amount = BigInt(value);
  if (amount > MAX_MINOR) {
    throw new CommandInputError("amountMinor must fit a money amount");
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

function requireToken(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 256) {
    throw new CommandInputError(`${field} is required and must be at most 256 characters`);
  }
  return trimmed;
}
