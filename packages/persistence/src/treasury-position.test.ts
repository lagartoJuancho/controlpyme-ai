import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import {
  listAccountTransfers,
  listOpeningBalances,
  listPartnerWithdrawals,
  recordAccountTransfer,
  recordOpeningBalance,
  recordPartnerWithdrawal,
  TreasuryPositionError,
  type AccountTransferRecording,
  type OpeningBalanceRecording,
  type PartnerWithdrawalRecording,
} from "./treasury-position.js";

const harness = vi.hoisted(() => ({
  client: null as {
    query: (
      text: string,
      values?: readonly unknown[],
    ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
  } | null,
  queries: [] as { text: string; values?: readonly unknown[] }[],
}));

vi.mock("./tenant-db-context.js", () => ({
  withTenantDbContext: async (
    _pool: unknown,
    _options: unknown,
    fn: (client: NonNullable<(typeof harness)["client"]>) => Promise<unknown>,
  ) => {
    if (harness.client === null) {
      throw new Error("missing scripted client");
    }
    return fn(harness.client);
  },
}));

const migration = readFileSync(
  new URL("../migrations/0012_partner_treasury.sql", import.meta.url),
  "utf8",
);
const quoteMigration = readFileSync(
  new URL("../migrations/0015_withdrawal_blue_quote.sql", import.meta.url),
  "utf8",
);
const pool = {} as pg.Pool;
const workspaceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const accountId = "00000000-0000-4000-8000-000000000060";
const otherAccountId = "00000000-0000-4000-8000-000000000061";
const partnerPartyId = "00000000-0000-4000-8000-000000000071";

const cash = {
  match: "treasury.financial_account",
  rows: [
    {
      kind: "cash",
      currency: "ARS",
      moves_cash: true,
      included_in_cash: true,
      status: "active",
    },
  ],
};

function scripted(steps: { match: string; rowCount?: number | null; rows?: unknown[] }[]) {
  let index = 0;
  harness.queries = [];
  harness.client = {
    query: async (text: string, values?: readonly unknown[]) => {
      harness.queries.push({ text, values });
      const step = steps[index];
      index += 1;
      if (step === undefined || !text.includes(step.match)) {
        throw new Error(`unexpected SQL: ${text}`);
      }
      return { rowCount: step.rowCount === undefined ? 1 : step.rowCount, rows: step.rows ?? [] };
    },
  };
}

function membershipRoles(): readonly unknown[] | undefined {
  const query = harness.queries.find((item) => item.text.includes("access.membership"));
  const roles = query?.values?.[2];
  return Array.isArray(roles) ? roles : undefined;
}

function opening(overrides: Partial<OpeningBalanceRecording> = {}): OpeningBalanceRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "opening-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    openingBalanceId: "00000000-0000-4000-8000-000000000080",
    financialAccountId: accountId,
    amountMinor: "100000",
    balanceDate: "2026-12-01",
    currency: "ARS",
    provenance: "arqueo",
    ...overrides,
  };
}

function withdrawal(
  overrides: Partial<PartnerWithdrawalRecording> = {},
): PartnerWithdrawalRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "withdrawal-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    withdrawalId: "00000000-0000-4000-8000-000000000081",
    partnerPartyId,
    financialAccountId: accountId,
    amountMinor: "15000",
    withdrawalDate: "2026-12-09",
    currency: "ARS",
    ...overrides,
  };
}

function transfer(overrides: Partial<AccountTransferRecording> = {}): AccountTransferRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "transfer-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    transferId: "00000000-0000-4000-8000-000000000082",
    sourceAccountId: accountId,
    destinationAccountId: otherAccountId,
    amountMinor: "20000",
    transferDate: "2026-12-09",
    currency: "ARS",
    ...overrides,
  };
}

const tail = [
  { match: "audit.command_audit_event" },
  { match: "system.outbox_message" },
  { match: "UPDATE system.idempotency_record" },
];

describe("treasury position migration", () => {
  it("forces workspace RLS and keeps both transfer legs", () => {
    for (const table of [
      '"parties"."partner"',
      '"treasury"."opening_balance"',
      '"treasury"."partner_withdrawal"',
      '"treasury"."account_transfer"',
      '"treasury"."cash_position_movement"',
    ]) {
      expect(migration).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(migration).toContain("account_transfer_distinct_accounts");
    expect(migration).not.toContain("DROP TABLE");
    expect(migration).not.toContain("DROP CONSTRAINT");
    expect(quoteMigration).toContain('ADD COLUMN "blue_rate_ars_per_usd" numeric');
    expect(quoteMigration).toContain('ADD COLUMN "usd_amount_minor" bigint');
    expect(quoteMigration).toContain("partner_withdrawal_blue_quote");
    expect(quoteMigration).not.toContain("DROP");
    expect(quoteMigration).not.toContain("NOT NULL");
  });
});

describe("treasury position input", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("rejects an incomplete position before opening a transaction", async () => {
    const { actorId: _actor, ...withoutActor } = opening();
    await expect(recordOpeningBalance(pool, withoutActor)).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(recordOpeningBalance(pool, opening({ provenance: " " }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(recordOpeningBalance(pool, opening({ amountMinor: "0" }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(
      recordAccountTransfer(pool, transfer({ destinationAccountId: accountId })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });
});

describe("treasury position commands", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("records an opening balance that is not period income", async () => {
    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership" },
      cash,
      { match: "treasury.opening_balance", rowCount: 0, rows: [] },
      { match: "INSERT INTO treasury.opening_balance" },
      { match: "INSERT INTO treasury.cash_position_movement" },
      ...tail,
    ]);
    const created = await recordOpeningBalance(pool, opening());
    expect(created.result).toMatchObject({
      amountMinor: "100000",
      provenance: "arqueo",
      countedAsPeriodIncome: false,
      balanceDate: "2026-12-01",
    });
    expect(membershipRoles()).toEqual(["ADMIN", "OPERATOR"]);
  });

  it("rejects a second opening and a canje withdrawal", async () => {
    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership" },
      cash,
      { match: "treasury.opening_balance", rowCount: 1, rows: [{}] },
    ]);
    await expect(recordOpeningBalance(pool, opening())).rejects.toBeInstanceOf(
      TreasuryPositionError,
    );
    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership" },
      { match: "parties.partner" },
      {
        ...cash,
        rows: [
          {
            kind: "canje",
            currency: "ARS",
            moves_cash: false,
            included_in_cash: false,
            status: "active",
          },
        ],
      },
    ]);
    await expect(recordPartnerWithdrawal(pool, withdrawal())).rejects.toBeInstanceOf(
      TreasuryPositionError,
    );
    expect(membershipRoles()).toEqual(["ADMIN", "OPERATOR"]);
  });

  it("stores the blue-dollar snapshot and keeps an omitted quote empty", async () => {
    harness.client = null;
    await expect(
      recordPartnerWithdrawal(pool, withdrawal({ blueRateArsPerUsd: "0" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();

    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership" },
      { match: "parties.partner", rowCount: 1, rows: [{}] },
      cash,
      { match: "INSERT INTO treasury.partner_withdrawal" },
      { match: "INSERT INTO treasury.cash_position_movement" },
      ...tail,
    ]);
    const created = await recordPartnerWithdrawal(
      pool,
      withdrawal({ amountMinor: "1450000", blueRateArsPerUsd: "1450.50" }),
    );
    expect(created.result).toMatchObject({
      amountMinor: "1450000",
      blueRateArsPerUsd: "1450.50",
      usdAmountMinor: "1000",
      expenseGenerated: false,
      cashMoved: true,
    });
    const insert = harness.queries.find((query) =>
      query.text.includes("INSERT INTO treasury.partner_withdrawal"),
    );
    expect(insert?.values?.slice(-2)).toEqual(["1450.50", "1000"]);
    const movement = harness.queries.find((query) =>
      query.text.includes("INSERT INTO treasury.cash_position_movement"),
    );
    expect(movement?.values?.[5]).toBe("1450000");
  });

  it("writes both transfer legs when the accounts are included alike", async () => {
    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership" },
      cash,
      {
        ...cash,
        rows: [
          {
            kind: "bank",
            currency: "ARS ",
            moves_cash: true,
            included_in_cash: false,
            status: "active",
          },
        ],
      },
      { match: "INSERT INTO treasury.account_transfer" },
      { match: "INSERT INTO treasury.cash_position_movement" },
      { match: "INSERT INTO treasury.cash_position_movement" },
      ...tail,
    ]);
    const created = await recordAccountTransfer(pool, transfer());
    expect(created.result.consolidatedUnchanged).toBe(false);
    expect(created.result.expenseGenerated).toBe(false);
    expect(created.result.sourceMovementId).not.toBe(created.result.destinationMovementId);
    expect(membershipRoles()).toEqual(["ADMIN", "OPERATOR"]);
  });

  it("lists the recorded positions for the workspace", async () => {
    scripted([
      {
        match: "FROM treasury.opening_balance",
        rows: [
          {
            opening_balance_id: "00000000-0000-4000-8000-000000000080",
            financial_account_id: accountId,
            amount_minor: "100000",
            currency: "ARS ",
            balance_date: "2026-11-15",
            provenance: "arqueo",
          },
        ],
      },
    ]);
    await expect(listOpeningBalances(pool, workspaceId)).resolves.toEqual([
      {
        openingBalanceId: "00000000-0000-4000-8000-000000000080",
        financialAccountId: accountId,
        amountMinor: "100000",
        currency: "ARS",
        balanceDate: "2026-11-15",
        provenance: "arqueo",
        countedAsPeriodIncome: false,
      },
    ]);
    expect(harness.queries[0]?.values).toEqual([workspaceId]);

    scripted([
      {
        match: "FROM treasury.partner_withdrawal",
        rows: [
          {
            withdrawal_id: "00000000-0000-4000-8000-000000000081",
            partner_party_id: partnerPartyId,
            financial_account_id: accountId,
            amount_minor: "15000",
            currency: "ARS",
            withdrawal_date: "2026-12-09",
            reference: null,
            blue_rate_ars_per_usd: null,
            usd_amount_minor: null,
          },
        ],
      },
    ]);
    const withdrawals = await listPartnerWithdrawals(pool, workspaceId);
    expect(withdrawals[0]).toMatchObject({
      cashMoved: true,
      expenseGenerated: false,
      payableCreated: false,
      reference: null,
      blueRateArsPerUsd: null,
      usdAmountMinor: null,
    });

    scripted([
      {
        match: "FROM treasury.account_transfer",
        rows: [
          {
            transfer_id: "00000000-0000-4000-8000-000000000082",
            source_account_id: accountId,
            destination_account_id: otherAccountId,
            amount_minor: "20000",
            currency: "ARS",
            transfer_date: "2026-12-09",
            reference: "interna",
            source_included: true,
            destination_included: false,
          },
        ],
      },
    ]);
    const transfers = await listAccountTransfers(pool, workspaceId);
    expect(transfers[0]).toMatchObject({
      consolidatedUnchanged: false,
      expenseGenerated: false,
      reference: "interna",
    });
  });
});
