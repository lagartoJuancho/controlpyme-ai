/**
 * Received-check portfolio.
 *
 * A check is created with the collection, in portfolio, and does not move cash.
 * Deposit keeps it out of cash. Clear writes one incoming cash movement for the
 * face amount on a bank account. Bounce, only before clear, restores the
 * receivable by reversing that collection's allocations. A cleared check cannot
 * bounce. Admin and operator advance the check. The list is the whole company,
 * or one seller's checks.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import type { WithholdingKind } from "./collection.js";
import { withTenantDbContext } from "./tenant-db-context.js";

export class CheckError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CheckError";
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

export type CheckStatus = "in_portfolio" | "deposited" | "cleared" | "bounced";

export type ListedReceivedCheck = {
  readonly checkId: string;
  readonly collectionId: string;
  readonly customerPartyId: string;
  readonly customerName: string;
  readonly sellerName: string;
  readonly saleLabel: string;
  readonly checkNumber: string;
  readonly issuerBank: string;
  readonly issueDate: string | null;
  readonly dueDate: string;
  readonly currency: string;
  readonly amountMinor: string;
  readonly withholdingAmountMinor: string;
  readonly withholdingKind: WithholdingKind | null;
  readonly receivableAppliedAmountMinor: string;
  readonly status: CheckStatus;
  readonly collectionDate: string;
  readonly depositDate: string | null;
  readonly clearDate: string | null;
  readonly bounceDate: string | null;
  readonly clearedFinancialAccountId: string | null;
};

export type CheckDeposit = CommandIdentity & {
  readonly checkId: string;
  readonly depositDate: string;
};

export type DepositedCheck = {
  readonly checkId: string;
  readonly status: "deposited";
  readonly depositDate: string;
  readonly cashMoved: false;
};

export type CheckClearance = CommandIdentity & {
  readonly checkId: string;
  readonly financialAccountId: string;
  readonly clearDate: string;
};

export type ClearedCheck = {
  readonly checkId: string;
  readonly status: "cleared";
  readonly financialAccountId: string;
  readonly clearDate: string;
  readonly amountMinor: string;
  readonly cashMovementId: string;
  readonly cashMoved: true;
};

export type CheckBounce = CommandIdentity & {
  readonly checkId: string;
  readonly bounceDate: string;
};

export type BouncedCheck = {
  readonly checkId: string;
  readonly status: "bounced";
  readonly bounceDate: string;
  readonly reversedAmountMinor: string;
  readonly cashMoved: false;
};

const STATUSES = new Set<CheckStatus>(["in_portfolio", "deposited", "cleared", "bounced"]);
const KINDS = new Set<WithholdingKind>(["iibb", "ganancias", "suss", "iva", "otra"]);

const SELLER_FILTER = `AND (
  $SELLER::uuid IS NULL
  OR (
    EXISTS (
      SELECT 1
      FROM reconciliation.collection_sale_allocation AS allocation
      JOIN sales.sale AS sale
        ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
      WHERE allocation.workspace_id = cheque.workspace_id
        AND allocation.collection_id = cheque.collection_id
        AND sale.seller_party_id = $SELLER::uuid
    )
    AND NOT EXISTS (
      SELECT 1
      FROM reconciliation.collection_sale_allocation AS allocation
      JOIN sales.sale AS sale
        ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
      WHERE allocation.workspace_id = cheque.workspace_id
        AND allocation.collection_id = cheque.collection_id
        AND sale.seller_party_id <> $SELLER::uuid
    )
  )
)`;

export async function listReceivedChecks(
  pool: pg.Pool,
  workspaceId: string,
  sellerPartyId: string | null,
  status: CheckStatus | null,
): Promise<readonly ListedReceivedCheck[]> {
  const workspace = requireToken(workspaceId, "workspaceId");
  const seller = sellerPartyId === null ? null : requireToken(sellerPartyId, "sellerPartyId");
  if (status !== null && !STATUSES.has(status)) {
    throw new CommandInputError("check status is not readable");
  }
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId: workspace }, readOnly: true },
    async (client) => {
      const result = await client.query<CheckRow>(
        `SELECT cheque.id::text AS check_id,
                cheque.collection_id::text AS collection_id,
                collection.customer_party_id::text AS customer_party_id,
                party.display_name AS customer_name,
                COALESCE(sellers.seller_name, '') AS seller_name,
                COALESCE(sales.sale_label, '') AS sale_label,
                cheque.check_number,
                cheque.issuer_bank,
                cheque.issue_date::text AS issue_date,
                cheque.due_date::text AS due_date,
                cheque.currency,
                cheque.amount_minor::text AS amount_minor,
                collection.withholding_amount_minor::text AS withholding_amount_minor,
                collection.withholding_kind,
                CASE
                  WHEN cheque.status = 'bounced' THEN '0'
                  ELSE (cheque.amount_minor + collection.withholding_amount_minor)::text
                END AS receivable_applied_amount_minor,
                cheque.status,
                collection.collection_date::text AS collection_date,
                cheque.deposit_date::text AS deposit_date,
                cheque.clear_date::text AS clear_date,
                cheque.bounce_date::text AS bounce_date,
                cheque.cleared_financial_account_id::text AS cleared_financial_account_id
         FROM treasury.received_check AS cheque
         JOIN treasury.collection AS collection
           ON collection.workspace_id = cheque.workspace_id
          AND collection.id = cheque.collection_id
         JOIN parties.party AS party
           ON party.workspace_id = collection.workspace_id
          AND party.id = collection.customer_party_id
         LEFT JOIN LATERAL (
           SELECT string_agg(DISTINCT seller_party.display_name, ', ' ORDER BY seller_party.display_name) AS seller_name
           FROM reconciliation.collection_sale_allocation AS allocation
           JOIN sales.sale AS sale
             ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
           JOIN parties.party AS seller_party
             ON seller_party.workspace_id = sale.workspace_id
            AND seller_party.id = sale.seller_party_id
           WHERE allocation.workspace_id = cheque.workspace_id
             AND allocation.collection_id = cheque.collection_id
         ) AS sellers ON true
         LEFT JOIN LATERAL (
           SELECT string_agg(sale.description, ', ' ORDER BY sale.id::text) AS sale_label
           FROM reconciliation.collection_sale_allocation AS allocation
           JOIN sales.sale AS sale
             ON sale.workspace_id = allocation.workspace_id AND sale.id = allocation.sale_id
           WHERE allocation.workspace_id = cheque.workspace_id
             AND allocation.collection_id = cheque.collection_id
         ) AS sales ON true
         WHERE cheque.workspace_id = $1
           AND ($2::text IS NULL OR cheque.status = $2)
           ${SELLER_FILTER.replaceAll("$SELLER", "$3")}
         ORDER BY cheque.due_date, cheque.id`,
        [workspace, status, seller],
      );
      return result.rows.map(toListedCheck);
    },
  );
}

export async function depositReceivedCheck(
  pool: pg.Pool,
  input: CheckDeposit,
): Promise<CommandSuccess<DepositedCheck>> {
  const actorId = requireActor(input.actorId);
  const checkId = requireToken(input.checkId, "checkId");
  const depositDate = requireDate(input.depositDate, "depositDate");
  return executeCommand(
    pool,
    command(
      input,
      actorId,
      checkId,
      "treasury.received_check.deposit",
      "treasury.received_check.deposited",
      {
        checkId,
        depositDate,
      },
    ),
    async (client) => {
      await requireWriter(client, input.workspaceId, actorId);
      const row = await lockCheck(client, input.workspaceId, checkId);
      if (row.status !== "in_portfolio") {
        throw new CheckError("only a check in portfolio can be deposited");
      }
      await client.query(
        `UPDATE treasury.received_check
         SET status = 'deposited', deposit_date = $3
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, checkId, depositDate],
      );
      return { checkId, status: "deposited" as const, depositDate, cashMoved: false as const };
    },
  );
}

export async function clearReceivedCheck(
  pool: pg.Pool,
  input: CheckClearance,
): Promise<CommandSuccess<ClearedCheck>> {
  const actorId = requireActor(input.actorId);
  const checkId = requireToken(input.checkId, "checkId");
  const financialAccountId = requireToken(input.financialAccountId, "financialAccountId");
  const clearDate = requireDate(input.clearDate, "clearDate");
  return executeCommand(
    pool,
    command(
      input,
      actorId,
      checkId,
      "treasury.received_check.clear",
      "treasury.received_check.cleared",
      {
        checkId,
        financialAccountId,
        clearDate,
      },
    ),
    async (client) => {
      await requireWriter(client, input.workspaceId, actorId);
      const row = await lockCheck(client, input.workspaceId, checkId);
      if (row.status !== "deposited") {
        throw new CheckError("only a deposited check can be cleared");
      }
      const account = await client.query<{
        kind: string;
        currency: string;
        moves_cash: boolean;
        status: string;
      }>(
        `SELECT kind, currency, moves_cash, status
         FROM treasury.financial_account
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, financialAccountId],
      );
      const accountRow = account.rows[0];
      if (
        (account.rowCount ?? 0) !== 1 ||
        accountRow === undefined ||
        accountRow.status !== "active"
      ) {
        throw new CheckError("financial account must be active in this workspace");
      }
      if (accountRow.kind !== "bank" || !accountRow.moves_cash) {
        throw new CheckError("a check clears into a bank account that moves cash");
      }
      if (accountRow.currency.trim() !== row.currency.trim()) {
        throw new CheckError("clearance currency must match the check");
      }
      const cashMovementId = randomUUID();
      await client.query(
        `INSERT INTO treasury.cash_movement (
           workspace_id, id, financial_account_id, collection_id, direction,
           currency, amount_minor, movement_date
         ) VALUES ($1, $2, $3, $4, 'in', $5, $6, $7)`,
        [
          input.workspaceId,
          cashMovementId,
          financialAccountId,
          row.collection_id,
          row.currency.trim(),
          row.amount_minor,
          clearDate,
        ],
      );
      await client.query(
        `UPDATE treasury.received_check
         SET status = 'cleared', clear_date = $3, cleared_financial_account_id = $4
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, checkId, clearDate, financialAccountId],
      );
      return {
        checkId,
        status: "cleared" as const,
        financialAccountId,
        clearDate,
        amountMinor: row.amount_minor,
        cashMovementId,
        cashMoved: true as const,
      };
    },
  );
}

export async function bounceReceivedCheck(
  pool: pg.Pool,
  input: CheckBounce,
): Promise<CommandSuccess<BouncedCheck>> {
  const actorId = requireActor(input.actorId);
  const checkId = requireToken(input.checkId, "checkId");
  const bounceDate = requireDate(input.bounceDate, "bounceDate");
  return executeCommand(
    pool,
    command(
      input,
      actorId,
      checkId,
      "treasury.received_check.bounce",
      "treasury.received_check.bounced",
      {
        checkId,
        bounceDate,
      },
    ),
    async (client) => {
      await requireWriter(client, input.workspaceId, actorId);
      const row = await lockCheck(client, input.workspaceId, checkId);
      if (row.status === "cleared") {
        throw new CheckError("a cleared check cannot bounce");
      }
      if (row.status === "bounced") {
        throw new CheckError("the check is already bounced");
      }
      if (row.status !== "in_portfolio" && row.status !== "deposited") {
        throw new CheckError("the check cannot bounce");
      }
      const allocations = await client.query<{
        allocation_id: string;
        sale_id: string;
        amount_minor: string;
      }>(
        `SELECT id::text AS allocation_id, sale_id::text AS sale_id, amount_minor::text AS amount_minor
         FROM reconciliation.collection_sale_allocation
         WHERE workspace_id = $1 AND collection_id = $2
         ORDER BY sale_id
         FOR UPDATE`,
        [input.workspaceId, row.collection_id],
      );
      const saleIds = allocations.rows.map((allocation) => allocation.sale_id);
      if (saleIds.length > 0) {
        const locked = await client.query(
          `SELECT sale_id
           FROM sales.receivable
           WHERE workspace_id = $1 AND sale_id = ANY($2::uuid[])
           ORDER BY sale_id
           FOR UPDATE`,
          [input.workspaceId, saleIds],
        );
        if ((locked.rowCount ?? 0) !== saleIds.length) {
          throw new CheckError("allocation sale must be a confirmed sale in this workspace");
        }
      }
      let reversed = 0n;
      for (const allocation of allocations.rows) {
        const amount = BigInt(allocation.amount_minor);
        reversed += amount;
        await client.query(
          `INSERT INTO reconciliation.collection_allocation_reversal (
             workspace_id, id, allocation_id, collection_id, sale_id, currency,
             amount_minor, reversal_date, reason
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'check_bounced')`,
          [
            input.workspaceId,
            randomUUID(),
            allocation.allocation_id,
            row.collection_id,
            allocation.sale_id,
            row.currency.trim(),
            allocation.amount_minor,
            bounceDate,
          ],
        );
      }
      await client.query(
        `UPDATE treasury.received_check
         SET status = 'bounced', bounce_date = $3
         WHERE workspace_id = $1 AND id = $2`,
        [input.workspaceId, checkId, bounceDate],
      );
      return {
        checkId,
        status: "bounced" as const,
        bounceDate,
        reversedAmountMinor: reversed.toString(),
        cashMoved: false as const,
      };
    },
  );
}

type CheckRow = {
  check_id: string;
  collection_id: string;
  customer_party_id: string;
  customer_name: string;
  seller_name: string;
  sale_label: string;
  check_number: string;
  issuer_bank: string;
  issue_date: string | null;
  due_date: string;
  currency: string;
  amount_minor: string;
  withholding_amount_minor: string;
  withholding_kind: string | null;
  receivable_applied_amount_minor: string;
  status: string;
  collection_date: string;
  deposit_date: string | null;
  clear_date: string | null;
  bounce_date: string | null;
  cleared_financial_account_id: string | null;
};

type LockedCheck = {
  collection_id: string;
  status: string;
  currency: string;
  amount_minor: string;
};

function toListedCheck(row: CheckRow): ListedReceivedCheck {
  if (!STATUSES.has(row.status as CheckStatus)) {
    throw new CheckError("stored check is not readable");
  }
  const kind = row.withholding_kind;
  if (kind !== null && !KINDS.has(kind as WithholdingKind)) {
    throw new CheckError("stored withholding is not readable");
  }
  let currency: string;
  try {
    currency = assertIso4217CurrencyCode(row.currency.trim());
  } catch (error) {
    throw new CheckError(error instanceof Error ? error.message : "stored check is not readable");
  }
  return {
    checkId: row.check_id,
    collectionId: row.collection_id,
    customerPartyId: row.customer_party_id,
    customerName: row.customer_name,
    sellerName: row.seller_name,
    saleLabel: row.sale_label,
    checkNumber: row.check_number,
    issuerBank: row.issuer_bank,
    issueDate: row.issue_date,
    dueDate: row.due_date,
    currency,
    amountMinor: row.amount_minor,
    withholdingAmountMinor: row.withholding_amount_minor,
    withholdingKind: kind as WithholdingKind | null,
    receivableAppliedAmountMinor: row.receivable_applied_amount_minor,
    status: row.status as CheckStatus,
    collectionDate: row.collection_date,
    depositDate: row.deposit_date,
    clearDate: row.clear_date,
    bounceDate: row.bounce_date,
    clearedFinancialAccountId: row.cleared_financial_account_id,
  };
}

function command(
  input: CommandIdentity,
  actorId: string,
  checkId: string,
  action: string,
  outboxType: string,
  payload: Readonly<Record<string, string>>,
) {
  return {
    workspaceId: input.workspaceId,
    actorId,
    idempotencyKey: input.idempotencyKey,
    commandId: input.commandId,
    correlationId: input.correlationId,
    ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
    scope: "treasury.received_check",
    action,
    subjectType: "received_check",
    subjectId: checkId,
    outboxType,
    payload,
  };
}

async function requireWriter(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
): Promise<void> {
  const actor = await client.query(
    `SELECT 1
     FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role IN ('ADMIN', 'OPERATOR')`,
    [workspaceId, actorId],
  );
  if ((actor.rowCount ?? 0) !== 1) {
    throw new CheckError("only an active admin or operator can move a received check");
  }
}

async function lockCheck(
  client: pg.PoolClient,
  workspaceId: string,
  checkId: string,
): Promise<LockedCheck> {
  const result = await client.query<LockedCheck>(
    `SELECT collection_id::text AS collection_id, status, currency, amount_minor::text AS amount_minor
     FROM treasury.received_check
     WHERE workspace_id = $1 AND id = $2
     FOR UPDATE`,
    [workspaceId, checkId],
  );
  const row = result.rows[0];
  if ((result.rowCount ?? 0) !== 1 || row === undefined) {
    throw new CheckError("received check was not found");
  }
  return row;
}

function requireActor(actorId: string | undefined): string {
  if (actorId === undefined) {
    throw new CommandInputError("actorId is required to move a received check");
  }
  return requireToken(actorId, "actorId");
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
