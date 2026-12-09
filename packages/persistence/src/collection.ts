/**
 * Collection (EP-14-010).
 *
 * An active admin, or a seller on that seller's own sales, records money received
 * or a canje. Bank and cash write one incoming cash movement for the full amount.
 * Only the allocated part reduces the receivable. A canje writes no movement and
 * must be fully allocated. No commission is generated: no rate is configured.
 * The live receivable is the sale total minus allocations. Opening balances are absent.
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

export type CollectionAllocationInput = {
  readonly saleId: string;
  readonly amountMinor: string;
};

export type CollectionRecording = CommandIdentity & {
  readonly collectionId: string;
  readonly customerPartyId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly collectionDate: string;
  readonly currency: string;
  readonly note?: string;
  readonly allocations: readonly CollectionAllocationInput[];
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
  readonly financialAccountId: string;
  readonly accountKind: "bank" | "cash" | "canje";
  readonly currency: string;
  readonly amountMinor: string;
  readonly allocatedAmountMinor: string;
  readonly unallocatedAmountMinor: string;
  readonly collectionDate: string;
  readonly note: string | null;
  readonly cashMoved: boolean;
  readonly cashMovementId: string | null;
  readonly commissionGenerated: false;
  readonly allocations: readonly RecordedAllocation[];
};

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
  const financialAccountId = requireToken(input.financialAccountId, "financialAccountId");
  const amount = requireMinor(input.amountMinor, "amountMinor");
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
  if (allocated > amount) {
    throw new CommandInputError("allocations cannot exceed the collection");
  }

  const payload = {
    collectionId,
    customerPartyId,
    financialAccountId,
    currency,
    amountMinor: amount.toString(),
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
         WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role IN ('ADMIN', 'SELLER')`,
        [input.workspaceId, actorId],
      );
      const role = actor.rows[0]?.role;
      if ((actor.rowCount ?? 0) !== 1 || (role !== "ADMIN" && role !== "SELLER")) {
        throw new CollectionError(
          "only an active admin, or a seller on that seller's sales, can record a collection",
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
        if (allocated !== amount) {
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
      const kind = accountRow.kind;
      if (kind !== "bank" && kind !== "cash" && kind !== "canje") {
        throw new CollectionError("financial account kind is not a collection account");
      }
      if (kind === "canje") {
        if (accountRow.moves_cash) {
          throw new CollectionError("canje cancels a receivable and does not move cash");
        }
        if (allocated !== amount) {
          throw new CollectionError("a canje collection must be fully allocated");
        }
      } else if (!accountRow.moves_cash) {
        throw new CollectionError("bank and cash accounts move cash");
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
                  COALESCE((
                    SELECT SUM(existing.amount_minor)
                    FROM reconciliation.collection_sale_allocation AS existing
                    WHERE existing.workspace_id = receivable.workspace_id
                      AND existing.sale_id = receivable.sale_id
                  ), 0)::text AS collected_amount_minor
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
           workspace_id, id, customer_party_id, financial_account_id, currency,
           amount_minor, collection_date, note
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          input.workspaceId,
          collectionId,
          customerPartyId,
          financialAccountId,
          currency,
          amount.toString(),
          collectionDate,
          note,
        ],
      );

      let cashMovementId: string | null = null;
      if (accountRow.moves_cash) {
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

      return {
        collectionId,
        customerPartyId,
        financialAccountId,
        accountKind: kind,
        currency,
        amountMinor: amount.toString(),
        allocatedAmountMinor: allocated.toString(),
        unallocatedAmountMinor: (amount - allocated).toString(),
        collectionDate,
        note,
        cashMoved: cashMovementId !== null,
        cashMovementId,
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
