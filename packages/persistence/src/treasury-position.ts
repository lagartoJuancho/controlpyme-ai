/**
 * Opening balances, partner withdrawals, account transfers (EP-14-013) and
 * partner reimbursements (Bloque 1B).
 *
 * An active admin or operator records one opening balance per cash account, with
 * the date and provenance they submit. That movement is not period income. An
 * active admin or operator records a partner withdrawal: one outgoing movement,
 * no expense and no payable. An active admin or operator transfers between two
 * own accounts: one outgoing and one incoming movement in the same commit.
 * Consolidated cash changes only
 * when one account is excluded from the cash total. A withdrawal stays in ARS.
 * The blue-dollar quote is optional; when present, the USD cents are calculated
 * once and stored. Capital contributions, bank fees, commissions and cash
 * adjustments are absent.
 * A partner reimbursement repays an expense a partner paid out of pocket. It is
 * one outgoing ARS movement that lowers the debt to that partner. It never adds
 * an expense, so the monthly result is unchanged. It is not a withdrawal.
 */
import { randomUUID } from "node:crypto";
import { assertIso4217CurrencyCode } from "@controlpyme/shared-kernel";
import { usdMinorFromArsAtRate } from "./blue-dollar.js";
import type pg from "pg";
import { CommandInputError, executeCommand, type CommandSuccess } from "./command-runtime.js";
import { withTenantDbContext } from "./tenant-db-context.js";

const MAX_MINOR = 9223372036854775807n;
const MAX_TEXT = 200;

export class TreasuryPositionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TreasuryPositionError";
  }
}

/** A reimbursement rule the user can act on. The message is shown in Spanish. */
export class PartnerReimbursementError extends TreasuryPositionError {
  constructor(message: string) {
    super(message);
    this.name = "PartnerReimbursementError";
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
  readonly blueRateArsPerUsd?: string;
};

export type RecordedPartnerWithdrawal = {
  readonly withdrawalId: string;
  readonly partnerPartyId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly withdrawalDate: string;
  readonly reference: string | null;
  readonly blueRateArsPerUsd: string | null;
  readonly usdAmountMinor: string | null;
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

export type PartnerReimbursementRecording = CommandIdentity & {
  readonly reimbursementId: string;
  readonly partnerPartyId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly reimbursedOn: string;
  readonly currency: string;
  readonly note?: string;
};

export type RecordedPartnerReimbursement = {
  readonly reimbursementId: string;
  readonly partnerPartyId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly reimbursedOn: string;
  readonly note: string | null;
  readonly outstandingAfterMinor: string;
  readonly cashMovementId: string;
  readonly cashMoved: true;
  readonly expenseGenerated: false;
  readonly payableCreated: false;
};

export type ListedPartnerReimbursement = {
  readonly reimbursementId: string;
  readonly partnerPartyId: string;
  readonly partnerName: string;
  readonly financialAccountId: string;
  readonly accountName: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly reimbursedOn: string;
  readonly note: string | null;
};

/** What the company owes one partner for expenses that partner paid out of pocket. */
export type PartnerDebt = {
  readonly partnerPartyId: string;
  readonly partnerName: string;
  readonly advancedMinor: string;
  readonly reimbursedMinor: string;
  readonly outstandingMinor: string;
};

export type PartnerDebtSummary = {
  readonly partners: readonly PartnerDebt[];
  readonly totalOutstandingMinor: string;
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
        ["ADMIN", "OPERATOR"],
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
  const quote = blueQuote(amount, input.blueRateArsPerUsd);
  const payload = {
    withdrawalId,
    partnerPartyId,
    financialAccountId,
    amountMinor: amount.toString(),
    currency,
    withdrawalDate,
    reference,
    blueRateArsPerUsd: quote.blueRateArsPerUsd,
    usdAmountMinor: quote.usdAmountMinor,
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
        ["ADMIN", "OPERATOR"],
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
           amount_minor, withdrawal_date, reference, blue_rate_ars_per_usd, usd_amount_minor
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::numeric, $10)`,
        [
          input.workspaceId,
          withdrawalId,
          partnerPartyId,
          financialAccountId,
          currency,
          amount.toString(),
          withdrawalDate,
          reference,
          quote.blueRateArsPerUsd,
          quote.usdAmountMinor,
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

export type ListedOpeningBalance = {
  readonly openingBalanceId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly balanceDate: string;
  readonly provenance: string;
  readonly countedAsPeriodIncome: false;
};

export type ListedPartnerWithdrawal = {
  readonly withdrawalId: string;
  readonly partnerPartyId: string;
  readonly financialAccountId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly withdrawalDate: string;
  readonly reference: string | null;
  readonly blueRateArsPerUsd: string | null;
  readonly usdAmountMinor: string | null;
  readonly cashMoved: true;
  readonly expenseGenerated: false;
  readonly payableCreated: false;
};

export type ListedAccountTransfer = {
  readonly transferId: string;
  readonly sourceAccountId: string;
  readonly destinationAccountId: string;
  readonly amountMinor: string;
  readonly currency: string;
  readonly transferDate: string;
  readonly reference: string | null;
  readonly consolidatedUnchanged: boolean;
  readonly expenseGenerated: false;
};

export async function listOpeningBalances(
  pool: pg.Pool,
  workspaceId: string,
): Promise<ListedOpeningBalance[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        opening_balance_id: string;
        financial_account_id: string;
        amount_minor: string;
        currency: string;
        balance_date: string;
        provenance: string;
      }>(
        `SELECT id::text AS opening_balance_id,
                financial_account_id::text AS financial_account_id,
                amount_minor::text AS amount_minor,
                currency,
                balance_date::text AS balance_date,
                provenance
         FROM treasury.opening_balance
         WHERE workspace_id = $1
         ORDER BY balance_date, id`,
        [workspaceId],
      );
      return result.rows.map((row) => ({
        openingBalanceId: row.opening_balance_id,
        financialAccountId: row.financial_account_id,
        amountMinor: row.amount_minor,
        currency: row.currency.trim(),
        balanceDate: row.balance_date,
        provenance: row.provenance,
        countedAsPeriodIncome: false,
      }));
    },
  );
}

export async function listPartnerWithdrawals(
  pool: pg.Pool,
  workspaceId: string,
): Promise<ListedPartnerWithdrawal[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        withdrawal_id: string;
        partner_party_id: string;
        financial_account_id: string;
        amount_minor: string;
        currency: string;
        withdrawal_date: string;
        reference: string | null;
        blue_rate_ars_per_usd: string | null;
        usd_amount_minor: string | null;
      }>(
        `SELECT id::text AS withdrawal_id,
                partner_party_id::text AS partner_party_id,
                financial_account_id::text AS financial_account_id,
                amount_minor::text AS amount_minor,
                currency,
                withdrawal_date::text AS withdrawal_date,
                reference,
                blue_rate_ars_per_usd::text AS blue_rate_ars_per_usd,
                usd_amount_minor::text AS usd_amount_minor
         FROM treasury.partner_withdrawal
         WHERE workspace_id = $1
         ORDER BY withdrawal_date, id`,
        [workspaceId],
      );
      return result.rows.map((row) => ({
        withdrawalId: row.withdrawal_id,
        partnerPartyId: row.partner_party_id,
        financialAccountId: row.financial_account_id,
        amountMinor: row.amount_minor,
        currency: row.currency.trim(),
        withdrawalDate: row.withdrawal_date,
        reference: row.reference,
        ...storedQuote(row.blue_rate_ars_per_usd, row.usd_amount_minor),
        cashMoved: true,
        expenseGenerated: false,
        payableCreated: false,
      }));
    },
  );
}

export async function listAccountTransfers(
  pool: pg.Pool,
  workspaceId: string,
): Promise<ListedAccountTransfer[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        transfer_id: string;
        source_account_id: string;
        destination_account_id: string;
        amount_minor: string;
        currency: string;
        transfer_date: string;
        reference: string | null;
        source_included: boolean;
        destination_included: boolean;
      }>(
        `SELECT transfer.id::text AS transfer_id,
                transfer.source_account_id::text AS source_account_id,
                transfer.destination_account_id::text AS destination_account_id,
                transfer.amount_minor::text AS amount_minor,
                transfer.currency,
                transfer.transfer_date::text AS transfer_date,
                transfer.reference,
                source.included_in_cash AS source_included,
                destination.included_in_cash AS destination_included
         FROM treasury.account_transfer AS transfer
         JOIN treasury.financial_account AS source
           ON source.workspace_id = transfer.workspace_id
          AND source.id = transfer.source_account_id
         JOIN treasury.financial_account AS destination
           ON destination.workspace_id = transfer.workspace_id
          AND destination.id = transfer.destination_account_id
         WHERE transfer.workspace_id = $1
         ORDER BY transfer.transfer_date, transfer.id`,
        [workspaceId],
      );
      return result.rows.map((row) => ({
        transferId: row.transfer_id,
        sourceAccountId: row.source_account_id,
        destinationAccountId: row.destination_account_id,
        amountMinor: row.amount_minor,
        currency: row.currency.trim(),
        transferDate: row.transfer_date,
        reference: row.reference,
        consolidatedUnchanged: row.source_included === row.destination_included,
        expenseGenerated: false,
      }));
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
    partnerReimbursementId?: string;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO treasury.cash_position_movement (
       workspace_id, id, financial_account_id, direction, currency, amount_minor,
       movement_date, opening_balance_id, partner_withdrawal_id, account_transfer_id,
       partner_reimbursement_id
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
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
      input.partnerReimbursementId ?? null,
    ],
  );
}

export async function recordPartnerReimbursement(
  pool: pg.Pool,
  input: PartnerReimbursementRecording,
): Promise<CommandSuccess<RecordedPartnerReimbursement>> {
  const actorId = requireActor(input.actorId, "record a partner reimbursement");
  const reimbursementId = requireToken(input.reimbursementId, "reimbursementId");
  const partnerPartyId = requireToken(input.partnerPartyId, "partnerPartyId");
  const financialAccountId = requireToken(input.financialAccountId, "financialAccountId");
  const amount = requireMinor(input.amountMinor, "amountMinor");
  const reimbursedOn = requireDate(input.reimbursedOn, "reimbursedOn");
  const currency = requireCurrency(input.currency);
  if (currency !== "ARS") {
    throw new CommandInputError("partner reimbursements are recorded in ARS");
  }
  const note = optionalText(input.note, "note");
  const payload = {
    reimbursementId,
    partnerPartyId,
    financialAccountId,
    amountMinor: amount.toString(),
    currency,
    reimbursedOn,
    note,
  };
  return executeCommand(
    pool,
    command(input, actorId, {
      scope: "treasury.partner_reimbursement",
      action: "treasury.partner_reimbursement.record",
      subjectType: "partner_reimbursement",
      subjectId: reimbursementId,
      outboxType: "treasury.partner_reimbursement.recorded",
      payload,
    }),
    async (client) => {
      await requireMembership(
        client,
        input.workspaceId,
        actorId,
        ["ADMIN", "OPERATOR"],
        "record a partner reimbursement",
      );
      // Locking the partner serializes concurrent reimbursements to the same partner,
      // so two requests cannot both pass the outstanding-balance check.
      const partner = await client.query(
        `SELECT 1
         FROM parties.partner AS partner
         JOIN parties.party AS party
           ON party.workspace_id = partner.workspace_id AND party.id = partner.party_id
         WHERE partner.workspace_id = $1 AND partner.party_id = $2 AND party.status = 'active'
         FOR UPDATE OF partner`,
        [input.workspaceId, partnerPartyId],
      );
      if ((partner.rowCount ?? 0) !== 1) {
        throw new PartnerReimbursementError("El socio tiene que estar activo en esta empresa.");
      }
      const account = await readCashAccount(client, input.workspaceId, financialAccountId);
      assertCashAccount(account, currency, "partner reimbursement");
      const outstanding = await readPartnerOutstanding(client, input.workspaceId, partnerPartyId);
      if (outstanding <= 0n) {
        throw new PartnerReimbursementError("No hay saldo pendiente con este socio.");
      }
      if (amount > outstanding) {
        throw new PartnerReimbursementError(
          `El reembolso supera el saldo pendiente con el socio (${formatArsMinor(outstanding)}).`,
        );
      }
      await client.query(
        `INSERT INTO treasury.partner_reimbursement (
           workspace_id, id, partner_party_id, financial_account_id, currency,
           amount_minor, reimbursed_on, note
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          input.workspaceId,
          reimbursementId,
          partnerPartyId,
          financialAccountId,
          currency,
          amount.toString(),
          reimbursedOn,
          note,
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
        movementDate: reimbursedOn,
        partnerReimbursementId: reimbursementId,
      });
      return {
        ...payload,
        outstandingAfterMinor: (outstanding - amount).toString(),
        cashMovementId,
        cashMoved: true,
        expenseGenerated: false,
        payableCreated: false,
      };
    },
  );
}

export async function listPartnerReimbursements(
  pool: pg.Pool,
  workspaceId: string,
): Promise<ListedPartnerReimbursement[]> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        reimbursement_id: string;
        partner_party_id: string;
        partner_name: string;
        financial_account_id: string;
        account_name: string;
        amount_minor: string;
        currency: string;
        reimbursed_on: string;
        note: string | null;
      }>(
        `SELECT reimbursement.id::text AS reimbursement_id,
                reimbursement.partner_party_id::text AS partner_party_id,
                party.display_name AS partner_name,
                reimbursement.financial_account_id::text AS financial_account_id,
                account.name AS account_name,
                reimbursement.amount_minor::text AS amount_minor,
                reimbursement.currency,
                reimbursement.reimbursed_on::text AS reimbursed_on,
                reimbursement.note
         FROM treasury.partner_reimbursement AS reimbursement
         JOIN parties.party AS party
           ON party.workspace_id = reimbursement.workspace_id AND party.id = reimbursement.partner_party_id
         JOIN treasury.financial_account AS account
           ON account.workspace_id = reimbursement.workspace_id AND account.id = reimbursement.financial_account_id
         WHERE reimbursement.workspace_id = $1
         ORDER BY reimbursement.reimbursed_on DESC, reimbursement.id`,
        [workspaceId],
      );
      return result.rows.map((row) => ({
        reimbursementId: row.reimbursement_id,
        partnerPartyId: row.partner_party_id,
        partnerName: row.partner_name,
        financialAccountId: row.financial_account_id,
        accountName: row.account_name,
        amountMinor: row.amount_minor,
        currency: row.currency.trim(),
        reimbursedOn: row.reimbursed_on,
        note: row.note,
      }));
    },
  );
}

/**
 * Debt to each partner: expenses that partner paid, less reimbursements already
 * made. Partner-paid expenses are in ARS, so the totals are ARS minor units.
 */
export async function readPartnerDebts(
  pool: pg.Pool,
  workspaceId: string,
): Promise<PartnerDebtSummary> {
  return withTenantDbContext(
    pool,
    { tenantContext: { workspaceId }, readOnly: true },
    async (client) => {
      const result = await client.query<{
        partner_party_id: string;
        partner_name: string;
        advanced_minor: string;
        reimbursed_minor: string;
      }>(
        `SELECT partner.party_id::text AS partner_party_id,
                party.display_name AS partner_name,
                (COALESCE((
                  SELECT SUM(expense.total_amount_minor)
                  FROM expenses.expense AS expense
                  WHERE expense.workspace_id = partner.workspace_id
                    AND expense.paid_by_partner_id = partner.party_id
                ), 0))::bigint::text AS advanced_minor,
                (COALESCE((
                  SELECT SUM(reimbursement.amount_minor)
                  FROM treasury.partner_reimbursement AS reimbursement
                  WHERE reimbursement.workspace_id = partner.workspace_id
                    AND reimbursement.partner_party_id = partner.party_id
                ), 0))::bigint::text AS reimbursed_minor
         FROM parties.partner AS partner
         JOIN parties.party AS party
           ON party.workspace_id = partner.workspace_id AND party.id = partner.party_id
         WHERE partner.workspace_id = $1
         ORDER BY party.display_name, party.id`,
        [workspaceId],
      );
      let total = 0n;
      const partners = result.rows.map((row) => {
        const outstanding = BigInt(row.advanced_minor) - BigInt(row.reimbursed_minor);
        total += outstanding;
        return {
          partnerPartyId: row.partner_party_id,
          partnerName: row.partner_name,
          advancedMinor: row.advanced_minor,
          reimbursedMinor: row.reimbursed_minor,
          outstandingMinor: outstanding.toString(),
        };
      });
      return { partners, totalOutstandingMinor: total.toString() };
    },
  );
}

async function readPartnerOutstanding(
  client: pg.PoolClient,
  workspaceId: string,
  partnerPartyId: string,
): Promise<bigint> {
  const result = await client.query<{ outstanding: string }>(
    `SELECT (
       COALESCE((
         SELECT SUM(expense.total_amount_minor)
         FROM expenses.expense AS expense
         WHERE expense.workspace_id = $1 AND expense.paid_by_partner_id = $2
       ), 0)
       -
       COALESCE((
         SELECT SUM(reimbursement.amount_minor)
         FROM treasury.partner_reimbursement AS reimbursement
         WHERE reimbursement.workspace_id = $1 AND reimbursement.partner_party_id = $2
       ), 0)
     )::bigint::text AS outstanding`,
    [workspaceId, partnerPartyId],
  );
  return BigInt(result.rows[0]?.outstanding ?? "0");
}

function formatArsMinor(minor: bigint): string {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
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

function blueQuote(
  amount: bigint,
  rate: string | undefined,
): { blueRateArsPerUsd: string | null; usdAmountMinor: string | null } {
  if (rate === undefined) {
    return { blueRateArsPerUsd: null, usdAmountMinor: null };
  }
  try {
    return {
      blueRateArsPerUsd: rate,
      usdAmountMinor: usdMinorFromArsAtRate(amount, rate).toString(),
    };
  } catch (error) {
    throw new CommandInputError(
      error instanceof Error ? error.message : "invalid blue-dollar quote",
    );
  }
}

function storedQuote(
  rate: string | null,
  usdAmountMinor: string | null,
): { blueRateArsPerUsd: string | null; usdAmountMinor: string | null } {
  if (rate === null && usdAmountMinor === null) {
    return { blueRateArsPerUsd: null, usdAmountMinor: null };
  }
  if (
    rate === null ||
    usdAmountMinor === null ||
    !/^\d+$/.test(usdAmountMinor) ||
    !/^(?:[1-9]\d*(?:\.\d+)?|0\.\d*[1-9]\d*)$/.test(rate)
  ) {
    throw new TreasuryPositionError("withdrawal quote is not readable");
  }
  return { blueRateArsPerUsd: rate, usdAmountMinor };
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
