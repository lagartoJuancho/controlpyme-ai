/**
 * Collection (EP-14-010).
 *
 * An active admin, operator, or a seller on that seller's own sales records money
 * received, a canje, or a check. Bank and cash write one incoming movement for the
 * received amount. A withholding reduces the receivable and never enters cash.
 * A check reduces the receivable and stays out of cash until it clears. The
 * allocated part is what reduces the receivable. A canje, a check and a withholding
 * must be fully allocated. No commission is generated here. The live receivable is
 * the sale total minus allocations plus reversals of a bounced check.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const MAX_MINOR = 9223372036854775807n;
const MAX_NOTE = 200;

export class CollectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CollectionError";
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

export type WithholdingKind = "iibb" | "ganancias" | "suss" | "iva" | "otra";

export type CollectionAllocationInput = {
  readonly saleId: string;
  readonly amountMinor: string;
};

export type ReceivedCheckInput = {
  readonly checkNumber: string;
  readonly issuerBank: string;
  readonly issueDate?: string;
  readonly dueDate: string;
};

export type CollectionRecording = CommandIdentity & {
  readonly collectionId: string;
  readonly customerPartyId: string;
  readonly financialAccountId?: string;
  readonly amountMinor: string;
  readonly withholdingAmountMinor?: string;
  readonly withholdingKind?: WithholdingKind;
  readonly check?: ReceivedCheckInput;
  readonly collectionDate: string;
  readonly currency: string;
  readonly note?: string;
  readonly allocations: readonly CollectionAllocationInput[];
  /** Roles allowed to record. Defaults to ADMIN, OPERATOR and SELLER (the web). */
  readonly allowedRoles?: readonly string[];
};

export type RecordedAllocation = {
  readonly saleId: string;
  readonly amountMinor: string;
  readonly receivableOpenAmountMinor: string;
  readonly collectionState: "pending" | "partial" | "collected";
};

export type RecordedCollection = {
  readonly collectionId: string;
  readonly customerPartyId: string;
  readonly financialAccountId: string | null;
  readonly accountKind: "bank" | "cash" | "canje" | "check";
  readonly instrument: "account" | "check";
  readonly currency: string;
  readonly amountMinor: string;
  readonly withholdingAmountMinor: string;
  readonly withholdingKind: WithholdingKind | null;
  readonly allocatedAmountMinor: string;
  readonly unallocatedAmountMinor: string;
  readonly collectionDate: string;
  readonly note: string | null;
  readonly cashMoved: boolean;
  readonly cashMovementId: string | null;
  readonly checkId: string | null;
  readonly commissionGenerated: false;
  readonly allocations: readonly RecordedAllocation[];
};

const WITHHOLDING_KINDS = new Set<WithholdingKind>(["iibb", "ganancias", "suss", "iva", "otra"]);

type LockedSale = {
  readonly saleId: string;
  readonly amount: bigint;
  readonly customerPartyId: string;
  readonly sellerPartyId: string;
  readonly currency: string;
  readonly original: bigint;
  readonly collected: bigint;
};

export async function recordCollection(
  pool: pg.Pool,
  input: CollectionRecording,
): Promise<CommandSuccess<RecordedCollection>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to record a collection");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const collectionId = requireToken(input.collectionId, "collectionId");
  const customerPartyId = requireToken(input.customerPartyId, "customerPartyId");
  const amount = requireMinor(input.amountMinor, "amountMinor");
  const withholding = optionalMinor(input.withholdingAmountMinor);
  const withholdingKind = withholdingKindOf(withholding, input.withholdingKind);
  const check = input.check === undefined ? null : normalizeCheck(input.check);
  const instrument = check === null ? "account" : "check";
  if (instrument === "check" && input.financialAccountId !== undefined) {
    throw new CommandInputError("a check collection has no cash account until it clears");
  }
  const financialAccountId =
    instrument === "account"
      ? requireToken(input.financialAccountId ?? "", "financialAccountId")
      : null;
  const collectionDate = requireDate(input.collectionDate, "collectionDate");
  const note = optionalNote(input.note);
  let currency: string;
  try {
    currency = assertIso4217CurrencyCode(input.currency);
  } catch (error) {
    throw new CommandInputError(error instanceof Error ? error.message : "invalid currency");
  }
  const allocations = normalizeAllocations(input.allocations);
  const allocated = allocations.reduce((sum, allocation) => sum + allocation.amount, 0n);
  const applied = amount + withholding;
  if (allocated > applied) {
    throw new CommandInputError("allocations cannot exceed the received amount plus withholdings");
  }
  if ((check !== null || withholding > 0n) && allocated !== applied) {
    throw new CommandInputError("a check or a withholding must be fully applied to the receivable");
  }

  const payload = {
    collectionId,
    customerPartyId,
    financialAccountId,
    instrument,
    currency,
    amountMinor: amount.toString(),
    withholdingAmountMinor: withholding.toString(),
    withholdingKind,
    check,
    collectionDate,
    note,
    allocations: allocations.map((allocation) => ({
      saleId: allocation.saleId,
      amountMinor: allocation.amount.toString(),
    })),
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
      scope: "treasury.collection",
      action: "treasury.collection.record",
      subjectType: "collection",
      subjectId: collectionId,
      outboxType: "treasury.collection.recorded",
      payload,
    },
    async (client) => {
      const actor = await client.query<{ role: string }>(
        `SELECT role
         FROM access.membership
         WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
        [input.workspaceId, actorId, [...(input.allowedRoles ?? ["ADMIN", "OPERATOR", "SELLER"])]],
      );
      const role = actor.rows[0]?.role;
      if ((actor.rowCount ?? 0) !== 1 || role === undefined) {
        throw new CollectionError(
          "only an active admin, operator, or a seller on that seller's sales, can record a collection",
        );
      }

      let sellerPartyId: string | null = null;
      if (role === "SELLER") {
        const seller = await client.query<{ party_id: string }>(
          `SELECT party_id::text AS party_id
           FROM parties.seller
           WHERE workspace_id = $1 AND user_id = $2`,
          [input.workspaceId, actorId],
        );
        const partyId = seller.rows[0]?.party_id;
        if ((seller.rowCount ?? 0) !== 1 || partyId === undefined) {
          throw new CollectionError(
            "the seller has no single active association in this workspace",
          );
        }
        sellerPartyId = partyId;
        if (allocated !== applied) {
          throw new CollectionError(
            "a seller collection must be fully allocated to that seller's sales",
          );
        }
      }

      const customer = await client.query(
        `SELECT 1
         FROM parties.customer AS customer
         JOIN parties.party AS party
           ON party.workspace_id = customer.workspace_id AND party.id = customer.party_id
         WHERE customer.workspace_id = $1 AND customer.party_id = $2 AND party.status = 'active'`,
        [input.workspaceId, customerPartyId],
      );
      if ((customer.rowCount ?? 0) !== 1) {
        throw new CollectionError("customer must be an active customer in this workspace");
      }

      let kind: "bank" | "cash" | "canje" | "check";
      let movesCash = false;
      if (check !== null) {
        kind = "check";
      } else {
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
          throw new CollectionError("financial account must be active in this workspace");
        }
        if (accountRow.currency.trim() !== currency) {
          throw new CollectionError("collection currency must match the financial account");
        }
        if (
          accountRow.kind !== "bank" &&
          accountRow.kind !== "cash" &&
          accountRow.kind !== "canje"
        ) {
          throw new CollectionError("financial account kind is not a collection account");
        }
        kind = accountRow.kind;
        if (kind === "canje") {
          if (accountRow.moves_cash) {
            throw new CollectionError("canje cancels a receivable and does not move cash");
          }
          if (withholding > 0n) {
            throw new CollectionError("canje does not carry a withholding");
          }
          if (allocated !== amount) {
            throw new CollectionError("a canje collection must be fully allocated");
          }
        } else if (!accountRow.moves_cash) {
          throw new CollectionError("bank and cash accounts move cash");
        } else {
          movesCash = true;
        }
      }

      const locked: LockedSale[] = [];
      for (const allocation of allocations) {
        const sale = await client.query<{
          customer_party_id: string;
          seller_party_id: string;
          currency: string;
          original_amount_minor: string;
          collected_amount_minor: string;
        }>(
          `SELECT sale.customer_party_id::text AS customer_party_id,
                  sale.seller_party_id::text AS seller_party_id,
                  sale.currency,
                  receivable.original_amount_minor::text AS original_amount_minor,
                  (
                    COALESCE((
                      SELECT SUM(existing.amount_minor)
                      FROM reconciliation.collection_sale_allocation AS existing
                      WHERE existing.workspace_id = receivable.workspace_id
                        AND existing.sale_id = receivable.sale_id
                    ), 0)
                    -
                    COALESCE((
                      SELECT SUM(reversal.amount_minor)
                      FROM reconciliation.collection_allocation_reversal AS reversal
                      WHERE reversal.workspace_id = receivable.workspace_id
                        AND reversal.sale_id = receivable.sale_id
                    ), 0)
                  )::text AS collected_amount_minor
           FROM sales.receivable AS receivable
           JOIN sales.sale AS sale
             ON sale.workspace_id = receivable.workspace_id AND sale.id = receivable.sale_id
           WHERE receivable.workspace_id = $1 AND receivable.sale_id = $2
           FOR UPDATE OF receivable`,
          [input.workspaceId, allocation.saleId],
        );
        const row = sale.rows[0];
        if ((sale.rowCount ?? 0) !== 1 || row === undefined) {
          throw new CollectionError("allocation sale must be a confirmed sale in this workspace");
        }
        if (row.customer_party_id !== customerPartyId) {
          throw new CollectionError("allocation sale must belong to the collection customer");
        }
        if (row.currency.trim() !== currency) {
          throw new CollectionError("allocation sale currency must match the collection");
        }
        if (sellerPartyId !== null && row.seller_party_id !== sellerPartyId) {
          throw new CollectionError("a seller can collect only that seller's sales");
        }
        const original = BigInt(row.original_amount_minor);
        const collected = BigInt(row.collected_amount_minor);
        const open = original - collected;
        if (allocation.amount > open) {
          throw new CollectionError("allocation cannot exceed the open receivable");
        }
        locked.push({
          saleId: allocation.saleId,
          amount: allocation.amount,
          customerPartyId: row.customer_party_id,
          sellerPartyId: row.seller_party_id,
          currency: row.currency.trim(),
          original,
          collected,
        });
      }

      await client.query(
        `INSERT INTO treasury.collection (
           workspace_id, id, customer_party_id, financial_account_id, instrument, currency,
           amount_minor, withholding_amount_minor, withholding_kind, collection_date, note
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          input.workspaceId,
          collectionId,
          customerPartyId,
          financialAccountId,
          instrument,
          currency,
          amount.toString(),
          withholding.toString(),
          withholdingKind,
          collectionDate,
          note,
        ],
      );

      let cashMovementId: string | null = null;
      if (movesCash && financialAccountId !== null) {
        cashMovementId = randomUUID();
        await client.query(
          `INSERT INTO treasury.cash_movement (
             workspace_id, id, financial_account_id, collection_id, direction,
             currency, amount_minor, movement_date
           ) VALUES ($1, $2, $3, $4, 'in', $5, $6, $7)`,
          [
            input.workspaceId,
            cashMovementId,
            financialAccountId,
            collectionId,
            currency,
            amount.toString(),
            collectionDate,
          ],
        );
      }

      const recordedAllocations: RecordedAllocation[] = [];
      for (const allocation of locked) {
        await client.query(
          `INSERT INTO reconciliation.collection_sale_allocation (
             workspace_id, id, collection_id, sale_id, amount_minor
           ) VALUES ($1, $2, $3, $4, $5)`,
          [
            input.workspaceId,
            randomUUID(),
            collectionId,
            allocation.saleId,
            allocation.amount.toString(),
          ],
        );
        const open = allocation.original - allocation.collected - allocation.amount;
        recordedAllocations.push({
          saleId: allocation.saleId,
          amountMinor: allocation.amount.toString(),
          receivableOpenAmountMinor: open.toString(),
          collectionState: stateFor(open, allocation.original),
        });
      }

      let checkId: string | null = null;
      if (check !== null) {
        checkId = randomUUID();
        await client.query(
          `INSERT INTO treasury.received_check (
             workspace_id, id, collection_id, check_number, issuer_bank, issue_date, due_date,
             currency, amount_minor, status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'in_portfolio')`,
          [
            input.workspaceId,
            checkId,
            collectionId,
            check.checkNumber,
            check.issuerBank,
            check.issueDate,
            check.dueDate,
            currency,
            amount.toString(),
          ],
        );
      }

      const unallocated = instrument === "account" && withholding === 0n ? amount - allocated : 0n;
      return {
        collectionId,
        customerPartyId,
        financialAccountId,
        accountKind: kind,
        instrument,
        currency,
        amountMinor: amount.toString(),
        withholdingAmountMinor: withholding.toString(),
        withholdingKind,
        allocatedAmountMinor: allocated.toString(),
        unallocatedAmountMinor: unallocated.toString(),
        collectionDate,
        note,
        cashMoved: cashMovementId !== null,
        cashMovementId,
        checkId,
        commissionGenerated: false,
        allocations: recordedAllocations,
      };
    },
  );
}

export async function readAccountBalance(
  pool: pg.Pool,
  workspaceId: string,
  financialAccountId: string,
): Promise<string> {
  requireToken(workspaceId, "workspaceId");
  const accountId = requireToken(financialAccountId, "financialAccountId");
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{ balance_minor: string }>(
        `SELECT COALESCE(SUM(
           CASE WHEN movement.direction = 'in' THEN movement.amount_minor ELSE -movement.amount_minor END
         ), 0)::text AS balance_minor
         FROM (
           SELECT direction, amount_minor
           FROM treasury.cash_movement
           WHERE workspace_id = $1 AND financial_account_id = $2
           UNION ALL
           SELECT direction, amount_minor
           FROM treasury.cash_position_movement
           WHERE workspace_id = $1 AND financial_account_id = $2
           UNION ALL
           SELECT direction, amount_minor
           FROM treasury.commission_cash_movement
           WHERE workspace_id = $1 AND financial_account_id = $2
         ) AS movement`,
        [workspaceId, accountId],
      );
      return result.rows[0]?.balance_minor ?? "0";
    },
  );
}

export async function readConsolidatedCash(pool: pg.Pool, workspaceId: string): Promise<string> {
  requireToken(workspaceId, "workspaceId");
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{ balance_minor: string }>(
        `SELECT COALESCE(SUM(
           CASE WHEN movement.direction = 'in' THEN movement.amount_minor ELSE -movement.amount_minor END
         ), 0)::text AS balance_minor
         FROM (
           SELECT workspace_id, financial_account_id, direction, amount_minor
           FROM treasury.cash_movement
           UNION ALL
           SELECT workspace_id, financial_account_id, direction, amount_minor
           FROM treasury.cash_position_movement
           UNION ALL
           SELECT workspace_id, financial_account_id, direction, amount_minor
           FROM treasury.commission_cash_movement
         ) AS movement
         JOIN treasury.financial_account AS account
           ON account.workspace_id = movement.workspace_id
          AND account.id = movement.financial_account_id
         WHERE movement.workspace_id = $1
           AND account.included_in_cash = true`,
        [workspaceId],
      );
      return result.rows[0]?.balance_minor ?? "0";
    },
  );
}

function stateFor(open: bigint, original: bigint): "pending" | "partial" | "collected" {
  if (open === original) {
    return "pending";
  }
  if (open === 0n) {
    return "collected";
  }
  if (open > 0n && open < original) {
    return "partial";
  }
  throw new CollectionError("receivable balance is inconsistent");
}

function normalizeAllocations(
  value: readonly CollectionAllocationInput[],
): readonly { saleId: string; amount: bigint }[] {
  if (!Array.isArray(value)) {
    throw new CommandInputError("allocations must be a list");
  }
  const seen = new Set<string>();
  const normalized = value.map((allocation) => {
    const saleId = requireToken(allocation.saleId, "saleId");
    if (seen.has(saleId)) {
      throw new CommandInputError("a collection allocates each sale once");
    }
    seen.add(saleId);
    return { saleId, amount: requireMinor(allocation.amountMinor, "allocation amountMinor") };
  });
  return [...normalized].sort((left, right) => (left.saleId < right.saleId ? -1 : 1));
}

function optionalMinor(value: string | undefined): bigint {
  if (value === undefined || value === "0") {
    return 0n;
  }
  return requireMinor(value, "withholdingAmountMinor");
}

function withholdingKindOf(
  amount: bigint,
  kind: WithholdingKind | undefined,
): WithholdingKind | null {
  if (amount === 0n) {
    if (kind !== undefined) {
      throw new CommandInputError("a zero withholding has no kind");
    }
    return null;
  }
  if (kind === undefined || !WITHHOLDING_KINDS.has(kind)) {
    throw new CommandInputError("withholding kind is required");
  }
  return kind;
}

function normalizeCheck(value: ReceivedCheckInput): {
  checkNumber: string;
  issuerBank: string;
  issueDate: string | null;
  dueDate: string;
} {
  const checkNumber = requireShort(value.checkNumber, "checkNumber", 40);
  const issuerBank = requireShort(value.issuerBank, "issuerBank", 120);
  const dueDate = requireDate(value.dueDate, "dueDate");
  const issueDate =
    value.issueDate === undefined ? null : requireDate(value.issueDate, "issueDate");
  if (issueDate !== null && issueDate > dueDate) {
    throw new CommandInputError("issueDate must be on or before dueDate");
  }
  return { checkNumber, issuerBank, issueDate, dueDate };
}

function requireShort(value: string, field: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > max) {
    throw new CommandInputError(`${field} is required and must be at most ${max} characters`);
  }
  return trimmed;
}

function requireMinor(value: string, field: string): bigint {
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new CommandInputError(`${field} must be a positive integer minor amount`);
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

function optionalNote(value: string | undefined): string | null {
  if (value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > MAX_NOTE) {
    throw new CommandInputError(`note must be at most ${MAX_NOTE} characters`);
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

export type ChatCollectionVoid = CommandIdentity & {
  readonly collectionId: string;
  readonly allowedRoles?: readonly string[];
};

export type VoidedChatCollection = { readonly collectionId: string; readonly removed: true };

/**
 * Anular from Telegram (Bloque 2B, Flujo 3). Removes a collection the chat just
 * recorded: its allocations, its cash movement and, for a check, the check while it
 * is still in the portfolio. It refuses when the check moved on, an allocation was
 * reversed, or a receipt is linked, so real corrections stay in the web.
 */
export async function voidChatCollection(
  pool: pg.Pool,
  input: ChatCollectionVoid,
): Promise<CommandSuccess<VoidedChatCollection>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to void a collection");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const collectionId = requireToken(input.collectionId, "collectionId");
  return executeCommand(
    pool,
    {
      workspaceId: input.workspaceId,
      actorId,
      idempotencyKey: input.idempotencyKey,
      commandId: input.commandId,
      correlationId: input.correlationId,
      ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
      scope: "treasury.collection",
      action: "treasury.collection.void_from_chat",
      subjectType: "collection",
      subjectId: collectionId,
      outboxType: "treasury.collection.voided_from_chat",
      payload: { collectionId },
    },
    async (client) => {
      const actor = await client.query(
        `SELECT 1 FROM access.membership
         WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
        [input.workspaceId, actorId, [...(input.allowedRoles ?? ["ADMIN", "OPERATOR"])]],
      );
      if ((actor.rowCount ?? 0) !== 1) {
        throw new CollectionError("only an active admin or operator can void a collection");
      }
      const found = await client.query(
        `SELECT 1 FROM treasury.collection WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
        [input.workspaceId, collectionId],
      );
      if ((found.rowCount ?? 0) !== 1) {
        throw new CollectionError("El cobro ya no existe.");
      }
      const check = await client.query<{ status: string }>(
        `SELECT status FROM treasury.received_check WHERE workspace_id = $1 AND collection_id = $2`,
        [input.workspaceId, collectionId],
      );
      if (check.rows.some((row) => row.status !== "in_portfolio")) {
        throw new CollectionError("El cheque ya no está en cartera. Anulalo desde la web.");
      }
      const reversal = await client.query(
        `SELECT 1 FROM reconciliation.collection_allocation_reversal
         WHERE workspace_id = $1 AND collection_id = $2`,
        [input.workspaceId, collectionId],
      );
      const linked = await client.query(
        `SELECT 1 FROM documents.review_item
         WHERE workspace_id = $1 AND subject_type = 'collection' AND subject_id = $2`,
        [input.workspaceId, collectionId],
      );
      if ((reversal.rowCount ?? 0) > 0 || (linked.rowCount ?? 0) > 0) {
        throw new CollectionError("El cobro tiene movimientos posteriores. Anulalo desde la web.");
      }
      await client.query(
        `DELETE FROM reconciliation.collection_sale_allocation WHERE workspace_id = $1 AND collection_id = $2`,
        [input.workspaceId, collectionId],
      );
      await client.query(
        `DELETE FROM treasury.received_check WHERE workspace_id = $1 AND collection_id = $2`,
        [input.workspaceId, collectionId],
      );
      await client.query(
        `DELETE FROM treasury.cash_movement WHERE workspace_id = $1 AND collection_id = $2`,
        [input.workspaceId, collectionId],
      );
      await client.query(`DELETE FROM treasury.collection WHERE workspace_id = $1 AND id = $2`, [
        input.workspaceId,
        collectionId,
      ]);
      return { collectionId, removed: true as const };
    },
  );
}
