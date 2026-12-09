/**
 * Opening balances, partner withdrawals and account transfers (EP-14-013).
 *
 * An active admin records one opening balance per cash account, with an explicit
 * date and provenance. That movement is not period income. An active admin
 * records a partner withdrawal: one outgoing movement, no expense and no payable.
 * An active admin or operator transfers between two own accounts: one outgoing
 * and one incoming movement in the same commit. Consolidated cash changes only
 * when one account is excluded from the cash total. Capital contributions,
 * bank fees, commissions and cash adjustments are absent.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";

const MAX_MINOR = 9223372036854775807n;
const MAX_TEXT = 200;

export class TreasuryPositionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TreasuryPositionError";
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

type CashAccount = {
  readonly kind: string;
  readonly currency: string;
  readonly movesCash: boolean;
  readonly includedInCash: boolean;
  readonly status: string;
};

export type OpeningBalanceRecording = CommandIdentity & {
  readonly openingBalanceId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly balanceDate: string;
  readonly currency: string;
  readonly provenance: string;
};

export type RecordedOpeningBalance = {
  readonly openingBalanceId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly balanceDate: string;
  readonly provenance: string;
  readonly cashMovementId: string;
  readonly countedAsPeriodIncome: false;
};

export type PartnerWithdrawalRecording = CommandIdentity & {
  readonly withdrawalId: string;
  readonly partnerPartyId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly withdrawalDate: string;
  readonly currency: string;
  readonly reference?: string;
};

export type RecordedPartnerWithdrawal = {
  readonly withdrawalId: string;
  readonly partnerPartyId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly withdrawalDate: string;
  readonly reference: string | null;
  readonly cashMovementId: string;
  readonly cashMoved: true;
  readonly expenseGenerated: false;
  readonly payableCreated: false;
};

export type AccountTransferRecording = CommandIdentity & {
  readonly transferId: string;
  readonly sourceAccountId: string;
  readonly destinationAccountId: string;
  readonly amountMinor: string;
  readonly transferDate: string;
  readonly currency: string;
  readonly reference?: string;
};

export type RecordedAccountTransfer = {
  readonly transferId: string;
  readonly sourceAccountId: string;
  readonly destinationAccountId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly transferDate: string;
  readonly reference: string | null;
  readonly sourceMovementId: string;
  readonly destinationMovementId: string;
  readonly consolidatedUnchanged: boolean;
  readonly expenseGenerated: false;
};

export async function recordOpeningBalance(
  pool: pg.Pool,
  input: OpeningBalanceRecording,
): Promise<CommandSuccess<RecordedOpeningBalance>> {
  const actorId = requireActor(input.actorId, "record an opening balance");
  const openingBalanceId = requireToken(input.openingBalanceId, "openingBalanceId");
  const financialAccountId = requireToken(input.financialAccountId, "financialAccountId");
  const amount = requireMinor(input.amountMinor, "amountMinor");
  const balanceDate = requireDate(input.balanceDate, "balanceDate");
  const provenance = requireText(input.provenance, "provenance");
  const currency = requireCurrency(input.currency);
  const payload = {
    openingBalanceId,
    financialAccountId,
    amountMinor: amount.toString(),
    currency,
    balanceDate,
    provenance,
  };
  return executeCommand(
    pool,
    command(input, actorId, {
      scope: "treasury.opening_balance",
      action: "treasury.opening_balance.record",
      subjectType: "opening_balance",
      subjectId: openingBalanceId,
      outboxType: "treasury.opening_balance.recorded",
      payload,
    }),
    async (client) => {
      await requireMembership(
        client,
        input.workspaceId,
        actorId,
        ["ADMIN"],
        "record an opening balance",
      );
      const account = await readCashAccount(client, input.workspaceId, financialAccountId);
      assertCashAccount(account, currency, "opening balance");
      const existing = await client.query(
        `SELECT 1 FROM treasury.opening_balance
         WHERE workspace_id = $1 AND financial_account_id = $2`,
        [input.workspaceId, financialAccountId],
      );
      if ((existing.rowCount ?? 0) !== 0) {
        throw new TreasuryPositionError("an account has one opening balance");
      }
      await client.query(
        `INSERT INTO treasury.opening_balance (
           workspace_id, id, financial_account_id, currency, amount_minor, balance_date, provenance
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          input.workspaceId,
          openingBalanceId,
          financialAccountId,
          currency,
          amount.toString(),
          balanceDate,
          provenance,
        ],
      );
      const cashMovementId = randomUUID();
      await insertPositionMovement(client, {
        workspaceId: input.workspaceId,
        movementId: cashMovementId,
        financialAccountId,
        direction: "in",
        currency,
        amount,
        movementDate: balanceDate,
        openingBalanceId,
      });
      return { ...payload, cashMovementId, countedAsPeriodIncome: false };
    },
  );
}

export async function recordPartnerWithdrawal(
  pool: pg.Pool,
  input: PartnerWithdrawalRecording,
): Promise<CommandSuccess<RecordedPartnerWithdrawal>> {
  const actorId = requireActor(input.actorId, "record a partner withdrawal");
  const withdrawalId = requireToken(input.withdrawalId, "withdrawalId");
  const partnerPartyId = requireToken(input.partnerPartyId, "partnerPartyId");
  const financialAccountId = requireToken(input.financialAccountId, "financialAccountId");
  const amount = requireMinor(input.amountMinor, "amountMinor");
  const withdrawalDate = requireDate(input.withdrawalDate, "withdrawalDate");
  const reference = optionalText(input.reference, "reference");
  const currency = requireCurrency(input.currency);
  const payload = {
    withdrawalId,
    partnerPartyId,
    financialAccountId,
    amountMinor: amount.toString(),
    currency,
    withdrawalDate,
    reference,
  };
  return executeCommand(
    pool,
    command(input, actorId, {
      scope: "treasury.partner_withdrawal",
      action: "treasury.partner_withdrawal.record",
      subjectType: "partner_withdrawal",
      subjectId: withdrawalId,
      outboxType: "treasury.partner_withdrawal.recorded",
      payload,
    }),
    async (client) => {
      await requireMembership(
        client,
        input.workspaceId,
        actorId,
        ["ADMIN"],
        "record a partner withdrawal",
      );
      const partner = await client.query(
        `SELECT 1
         FROM parties.partner AS partner
         JOIN parties.party AS party
           ON party.workspace_id = partner.workspace_id AND party.id = partner.party_id
         WHERE partner.workspace_id = $1 AND partner.party_id = $2 AND party.status = 'active'`,
        [input.workspaceId, partnerPartyId],
      );
      if ((partner.rowCount ?? 0) !== 1) {
        throw new TreasuryPositionError("partner must be an active partner in this workspace");
      }
      const account = await readCashAccount(client, input.workspaceId, financialAccountId);
      assertCashAccount(account, currency, "partner withdrawal");
      await client.query(
        `INSERT INTO treasury.partner_withdrawal (
           workspace_id, id, partner_party_id, financial_account_id, currency,
           amount_minor, withdrawal_date, reference
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          input.workspaceId,
          withdrawalId,
          partnerPartyId,
          financialAccountId,
          currency,
          amount.toString(),
          withdrawalDate,
          reference,
        ],
      );
      const cashMovementId = randomUUID();
      await insertPositionMovement(client, {
        workspaceId: input.workspaceId,
        movementId: cashMovementId,
        financialAccountId,
        direction: "out",
        currency,
        amount,
        movementDate: withdrawalDate,
        partnerWithdrawalId: withdrawalId,
      });
      return {
        ...payload,
        cashMovementId,
        cashMoved: true,
        expenseGenerated: false,
        payableCreated: false,
      };
    },
  );
}

export async function recordAccountTransfer(
  pool: pg.Pool,
  input: AccountTransferRecording,
): Promise<CommandSuccess<RecordedAccountTransfer>> {
  const actorId = requireActor(input.actorId, "record an account transfer");
  const transferId = requireToken(input.transferId, "transferId");
  const sourceAccountId = requireToken(input.sourceAccountId, "sourceAccountId");
  const destinationAccountId = requireToken(input.destinationAccountId, "destinationAccountId");
  if (sourceAccountId === destinationAccountId) {
    throw new CommandInputError("a transfer uses two different accounts");
  }
  const amount = requireMinor(input.amountMinor, "amountMinor");
  const transferDate = requireDate(input.transferDate, "transferDate");
  const reference = optionalText(input.reference, "reference");
  const currency = requireCurrency(input.currency);
  const payload = {
    transferId,
    sourceAccountId,
    destinationAccountId,
    amountMinor: amount.toString(),
    currency,
    transferDate,
    reference,
  };
  return executeCommand(
    pool,
    command(input, actorId, {
      scope: "treasury.account_transfer",
      action: "treasury.account_transfer.record",
      subjectType: "account_transfer",
      subjectId: transferId,
      outboxType: "treasury.account_transfer.recorded",
      payload,
    }),
    async (client) => {
      await requireMembership(
        client,
        input.workspaceId,
        actorId,
        ["ADMIN", "OPERATOR"],
        "record an account transfer",
      );
      const source = await readCashAccount(client, input.workspaceId, sourceAccountId);
      const destination = await readCashAccount(client, input.workspaceId, destinationAccountId);
      assertCashAccount(source, currency, "transfer source");
      assertCashAccount(destination, currency, "transfer destination");
      await client.query(
        `INSERT INTO treasury.account_transfer (
           workspace_id, id, source_account_id, destination_account_id, currency,
           amount_minor, transfer_date, reference
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          input.workspaceId,
          transferId,
          sourceAccountId,
          destinationAccountId,
          currency,
          amount.toString(),
          transferDate,
          reference,
        ],
      );
      const sourceMovementId = randomUUID();
      const destinationMovementId = randomUUID();
      await insertPositionMovement(client, {
        workspaceId: input.workspaceId,
        movementId: sourceMovementId,
        financialAccountId: sourceAccountId,
        direction: "out",
        currency,
        amount,
        movementDate: transferDate,
        accountTransferId: transferId,
      });
      await insertPositionMovement(client, {
        workspaceId: input.workspaceId,
        movementId: destinationMovementId,
        financialAccountId: destinationAccountId,
        direction: "in",
        currency,
        amount,
        movementDate: transferDate,
        accountTransferId: transferId,
      });
      return {
        ...payload,
        sourceMovementId,
        destinationMovementId,
        consolidatedUnchanged: source.includedInCash === destination.includedInCash,
        expenseGenerated: false,
      };
    },
  );
}

function command(
  input: CommandIdentity,
  actorId: string,
  fields: {
    scope: string;
    action: string;
    subjectType: string;
    subjectId: string;
    outboxType: string;
    payload: unknown;
  },
) {
  return {
    workspaceId: input.workspaceId,
    actorId,
    idempotencyKey: input.idempotencyKey,
    commandId: input.commandId,
    correlationId: input.correlationId,
    ...(input.causationId === undefined ? {} : { causationId: input.causationId }),
    ...fields,
  };
}

async function requireMembership(
  client: pg.PoolClient,
  workspaceId: string,
  actorId: string,
  roles: readonly string[],
  action: string,
): Promise<void> {
  const actor = await client.query(
    `SELECT 1 FROM access.membership
     WHERE workspace_id = $1 AND user_id = $2 AND status = 'ACTIVE' AND role::text = ANY($3::text[])`,
    [workspaceId, actorId, roles],
  );
  if ((actor.rowCount ?? 0) !== 1) {
    throw new TreasuryPositionError(
      `only an active ${roles.join(" or ").toLowerCase()} can ${action}`,
    );
  }
}

async function readCashAccount(
  client: pg.PoolClient,
  workspaceId: string,
  accountId: string,
): Promise<CashAccount> {
  const account = await client.query<{
    kind: string;
    currency: string;
    moves_cash: boolean;
    included_in_cash: boolean;
    status: string;
  }>(
    `SELECT kind, currency, moves_cash, included_in_cash, status
     FROM treasury.financial_account
     WHERE workspace_id = $1 AND id = $2`,
    [workspaceId, accountId],
  );
  const row = account.rows[0];
  if ((account.rowCount ?? 0) !== 1 || row === undefined || row.status !== "active") {
    throw new TreasuryPositionError("financial account must be active in this workspace");
  }
  return {
    kind: row.kind,
    currency: row.currency.trim(),
    movesCash: row.moves_cash,
    includedInCash: row.included_in_cash,
    status: row.status,
  };
}

function assertCashAccount(account: CashAccount, currency: string, label: string): void {
  if (account.kind === "canje" || !account.movesCash) {
    throw new TreasuryPositionError(`a ${label} uses a bank or cash account`);
  }
  if (account.kind !== "bank" && account.kind !== "cash") {
    throw new TreasuryPositionError(`a ${label} uses a bank or cash account`);
  }
  if (account.currency !== currency) {
    throw new TreasuryPositionError(`${label} currency must match the financial account`);
  }
}

async function insertPositionMovement(
  client: pg.PoolClient,
  input: {
    workspaceId: string;
    movementId: string;
    financialAccountId: string;
    direction: "in" | "out";
    currency: string;
    amount: bigint;
    movementDate: string;
    openingBalanceId?: string;
    partnerWithdrawalId?: string;
    accountTransferId?: string;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO treasury.cash_position_movement (
       workspace_id, id, financial_account_id, direction, currency, amount_minor,
       movement_date, opening_balance_id, partner_withdrawal_id, account_transfer_id
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      input.workspaceId,
      input.movementId,
      input.financialAccountId,
      input.direction,
      input.currency,
      input.amount.toString(),
      input.movementDate,
      input.openingBalanceId ?? null,
      input.partnerWithdrawalId ?? null,
      input.accountTransferId ?? null,
    ],
  );
}

function requireActor(actorId: string | undefined, action: string): string {
  if (actorId === undefined) {
    throw new CommandInputError(`actorId is required to ${action}`);
  }
  return requireToken(actorId, "actorId");
}

function requireCurrency(value: string): string {
  try {
    return assertIso4217CurrencyCode(value);
  } catch (error) {
    throw new CommandInputError(error instanceof Error ? error.message : "invalid currency");
  }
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

function requireText(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > MAX_TEXT) {
    throw new CommandInputError(`${field} is required and must be at most ${MAX_TEXT} characters`);
  }
  return trimmed;
}

function optionalText(value: string | undefined, field: string): string | null {
  if (value === undefined) {
    return null;
  }
  return requireText(value, field);
}

function requireToken(value: string, field: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > 256) {
    throw new CommandInputError(`${field} is required and must be at most 256 characters`);
  }
  return trimmed;
}
