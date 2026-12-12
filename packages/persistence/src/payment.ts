/**
 * Payment (EP-14-013).
 *
 * An active admin or operator records a payment to a supplier from a bank or
 * cash account. One outgoing cash movement covers the full amount. Only the
 * allocated part reduces a payable. The remainder is supplier credit. Canje is
 * not a payment: the baseline does not define it for an expense. No commission,
 * transfer, partner withdrawal, perception or withholding is written.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";

const MAX_MINOR = 9223372036854775807n;
const MAX_NOTE = 200;

export class PaymentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentError";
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

export type PaymentAllocationInput = {
  readonly expenseId: string;
  readonly amountMinor: string;
};

export type PaymentRecording = CommandIdentity & {
  readonly paymentId: string;
  readonly supplierPartyId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly paymentDate: string;
  readonly currency: string;
  readonly note?: string;
  readonly allocations: readonly PaymentAllocationInput[];
  /** Roles allowed to record. Defaults to ADMIN and OPERATOR (the web). */
  readonly allowedRoles?: readonly string[];
};

export type RecordedPaymentAllocation = {
  readonly expenseId: string;
  readonly amountMinor: string;
  readonly payableOpenAmountMinor: string;
  readonly paymentState: "pending" | "partial" | "paid";
};

export type RecordedPayment = {
  readonly paymentId: string;
  readonly supplierPartyId: string;
  readonly financialAccountId: string;
  readonly accountKind: "bank" | "cash";
  readonly currency: string;
  readonly amountMinor: string;
  readonly allocatedAmountMinor: string;
  readonly unallocatedAmountMinor: string;
  readonly paymentDate: string;
  readonly note: string | null;
  readonly cashMoved: true;
  readonly cashMovementId: string;
  readonly allocations: readonly RecordedPaymentAllocation[];
};

type LockedExpense = {
  readonly expenseId: string;
  readonly amount: bigint;
  readonly original: bigint;
  readonly paid: bigint;
};

export async function recordPayment(
  pool: pg.Pool,
  input: PaymentRecording,
): Promise<CommandSuccess<RecordedPayment>> {
  if (input.actorId === undefined) {
    throw new CommandInputError("actorId is required to record a payment");
  }
  const actorId = requireToken(input.actorId, "actorId");
  const paymentId = requireToken(input.paymentId, "paymentId");
  const supplierPartyId = requireToken(input.supplierPartyId, "supplierPartyId");
  const financialAccountId = requireToken(input.financialAccountId, "financialAccountId");
  const amount = requireMinor(input.amountMinor, "amountMinor");
  const paymentDate = requireDate(input.paymentDate, "paymentDate");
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
    throw new CommandInputError("allocations cannot exceed the payment");
  }
  const payload = {
    paymentId,
    supplierPartyId,
    financialAccountId,
    currency,
    amountMinor: amount.toString(),
    paymentDate,
    note,
    allocations: allocations.map((allocation) => ({
      expenseId: allocation.expenseId,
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
      scope: "treasury.payment",
      action: "treasury.payment.record",
      subjectType: "payment",
      subjectId: paymentId,
      outboxType: "treasury.payment.recorded",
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
        throw new PaymentError("only an active admin or operator can record a payment");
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
        throw new PaymentError("supplier must be an active supplier in this workspace");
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
        throw new PaymentError("financial account must be active in this workspace");
      }
      if (accountRow.currency.trim() !== currency) {
        throw new PaymentError("payment currency must match the financial account");
      }
      if (accountRow.kind === "canje") {
        throw new PaymentError("canje is not a payment and does not move cash");
      }
      if (accountRow.kind !== "bank" && accountRow.kind !== "cash") {
        throw new PaymentError("a payment leaves a bank or cash account");
      }
      if (!accountRow.moves_cash) {
        throw new PaymentError("bank and cash accounts move cash");
      }

      const locked: LockedExpense[] = [];
      for (const allocation of allocations) {
        // A partner paid this expense out of pocket: it never takes a payment from company cash.
        const partnerPaid = await client.query<{ paid_by_partner_id: string | null }>(
          `SELECT paid_by_partner_id::text AS paid_by_partner_id
           FROM expenses.expense
           WHERE workspace_id = $1 AND id = $2`,
          [input.workspaceId, allocation.expenseId],
        );
        if (partnerPaid.rows[0]?.paid_by_partner_id) {
          throw new PaymentError("un gasto pagado por un socio no admite pagos desde caja");
        }
        const expense = await client.query<{
          supplier_party_id: string;
          currency: string;
          original_amount_minor: string;
          paid_amount_minor: string;
        }>(
          `SELECT expense.supplier_party_id::text AS supplier_party_id,
                  expense.currency,
                  payable.original_amount_minor::text AS original_amount_minor,
                  COALESCE((
                    SELECT SUM(existing.amount_minor)
                    FROM reconciliation.payment_expense_allocation AS existing
                    WHERE existing.workspace_id = payable.workspace_id
                      AND existing.expense_id = payable.expense_id
                  ), 0)::text AS paid_amount_minor
           FROM expenses.payable AS payable
           JOIN expenses.expense AS expense
             ON expense.workspace_id = payable.workspace_id AND expense.id = payable.expense_id
           WHERE payable.workspace_id = $1 AND payable.expense_id = $2
           FOR UPDATE OF payable`,
          [input.workspaceId, allocation.expenseId],
        );
        const row = expense.rows[0];
        if ((expense.rowCount ?? 0) !== 1 || row === undefined) {
          throw new PaymentError(
            "allocation expense must be a confirmed expense in this workspace",
          );
        }
        if (row.supplier_party_id !== supplierPartyId) {
          throw new PaymentError("allocation expense must belong to the payment supplier");
        }
        if (row.currency.trim() !== currency) {
          throw new PaymentError("allocation expense currency must match the payment");
        }
        const original = BigInt(row.original_amount_minor);
        const paid = BigInt(row.paid_amount_minor);
        if (allocation.amount > original - paid) {
          throw new PaymentError("allocation cannot exceed the open payable");
        }
        locked.push({ expenseId: allocation.expenseId, amount: allocation.amount, original, paid });
      }

      await client.query(
        `INSERT INTO treasury.payment (
           workspace_id, id, supplier_party_id, financial_account_id, currency,
           amount_minor, payment_date, note
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          input.workspaceId,
          paymentId,
          supplierPartyId,
          financialAccountId,
          currency,
          amount.toString(),
          paymentDate,
          note,
        ],
      );
      const cashMovementId = randomUUID();
      await client.query(
        `INSERT INTO treasury.cash_movement (
           workspace_id, id, financial_account_id, payment_id, direction,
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
      const recordedAllocations: RecordedPaymentAllocation[] = [];
      for (const allocation of locked) {
        await client.query(
          `INSERT INTO reconciliation.payment_expense_allocation (
             workspace_id, id, payment_id, expense_id, amount_minor
           ) VALUES ($1, $2, $3, $4, $5)`,
          [
            input.workspaceId,
            randomUUID(),
            paymentId,
            allocation.expenseId,
            allocation.amount.toString(),
          ],
        );
        const open = allocation.original - allocation.paid - allocation.amount;
        recordedAllocations.push({
          expenseId: allocation.expenseId,
          amountMinor: allocation.amount.toString(),
          payableOpenAmountMinor: open.toString(),
          paymentState: open === allocation.original ? "pending" : open === 0n ? "paid" : "partial",
        });
      }
      return {
        paymentId,
        supplierPartyId,
        financialAccountId,
        accountKind: accountRow.kind,
        currency,
        amountMinor: amount.toString(),
        allocatedAmountMinor: allocated.toString(),
        unallocatedAmountMinor: (amount - allocated).toString(),
        paymentDate,
        note,
        cashMoved: true,
        cashMovementId,
        allocations: recordedAllocations,
      };
    },
  );
}

function normalizeAllocations(
  value: readonly PaymentAllocationInput[],
): readonly { expenseId: string; amount: bigint }[] {
  if (!Array.isArray(value)) {
    throw new CommandInputError("allocations must be a list");
  }
  const seen = new Set<string>();
  const normalized = value.map((allocation) => {
    const expenseId = requireToken(allocation.expenseId, "expenseId");
    if (seen.has(expenseId)) {
      throw new CommandInputError("an expense can be allocated once in a payment");
    }
    seen.add(expenseId);
    return { expenseId, amount: requireMinor(allocation.amountMinor, "allocation amountMinor") };
  });
  return [...normalized].sort((left, right) => (left.expenseId < right.expenseId ? -1 : 1));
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
