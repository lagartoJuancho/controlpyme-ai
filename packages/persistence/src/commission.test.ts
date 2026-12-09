import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CommissionError,
  accrueSaleCommission,
  listSaleCommissions,
  listSellerCommissionRates,
  recordCommissionPayment,
  setSellerCommissionRate,
  type CommissionPaymentRecording,
  type SellerCommissionRateChange,
} from "./commission.js";
import { CommandInputError } from "./command-runtime.js";

const harness = vi.hoisted(() => ({
  client: null as {
    query: (
      text: string,
      values?: readonly unknown[],
    ) => Promise<{ rowCount: number | null; rows: unknown[] }>;
  } | null,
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
  new URL("../migrations/0016_seller_commission.sql", import.meta.url),
  "utf8",
);
const pool = {} as pg.Pool;
const workspaceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const sellerPartyId = "00000000-0000-4000-8000-000000000032";
const saleCommissionId = "00000000-0000-4000-8000-000000000080";
const paymentId = "00000000-0000-4000-8000-000000000081";
const accountId = "00000000-0000-4000-8000-000000000060";

type Script = { match: string; rowCount?: number | null; rows?: unknown[] };

function scripted(steps: Script[]) {
  let index = 0;
  harness.client = {
    query: async (text: string) => {
      const step = steps[index];
      index += 1;
      if (step === undefined || !text.includes(step.match)) {
        throw new Error(`unexpected SQL: ${text}`);
      }
      return { rowCount: step.rowCount === undefined ? 1 : step.rowCount, rows: step.rows ?? [] };
    },
  };
}

const claimed = { match: "INSERT INTO system.idempotency_record" };
const writer = { match: "access.membership" };
const seller = { match: "FROM parties.seller", rows: [{ display_name: "Ada" }] };
const updateRate = { match: "SET commission_rate" };
const audit = { match: "audit.command_audit_event" };
const outbox = { match: "system.outbox_message" };
const complete = { match: "UPDATE system.idempotency_record" };
const account = {
  match: "treasury.financial_account",
  rows: [{ kind: "cash", currency: "ARS", status: "active" }],
};
const locked = {
  match: "FOR UPDATE",
  rows: [
    {
      seller_party_id: sellerPartyId,
      currency: "ARS",
      accrued_amount_minor: "10000",
      paid_amount_minor: "0",
    },
  ],
};
const insertPayment = { match: "INSERT INTO commissions.commission_payment" };
const insertCash = { match: "INSERT INTO treasury.commission_cash_movement" };

describe("seller commission migration", () => {
  it("adds the percent, the accrual and an outgoing cash movement under forced RLS", () => {
    expect(migration).toContain("ADD COLUMN \"commission_rate\" numeric DEFAULT '0' NOT NULL");
    expect(migration).toContain('CREATE TABLE "commissions"."sale_commission"');
    expect(migration).toContain('CREATE TABLE "treasury"."commission_cash_movement"');
    expect(migration).toContain(
      'ALTER TABLE "commissions"."sale_commission" FORCE ROW LEVEL SECURITY',
    );
    expect(migration).toContain(
      'ALTER TABLE "treasury"."commission_cash_movement" FORCE ROW LEVEL SECURITY',
    );
    expect(migration).not.toContain("DROP ");
  });
});

describe("commission percent command", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("stores a percent for an active seller and leaves past sales alone", async () => {
    scripted([claimed, writer, seller, updateRate, audit, outbox, complete]);
    const saved = await setSellerCommissionRate(pool, rateChange());
    expect(saved.replayed).toBe(false);
    expect(saved.result).toEqual({
      sellerPartyId,
      displayName: "Ada",
      commissionPercent: "10.5",
    });
  });

  it("rejects a percent, an actor or a seller that cannot be changed", async () => {
    await expect(
      setSellerCommissionRate(pool, rateChange({ actorId: undefined })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      setSellerCommissionRate(pool, rateChange({ commissionPercent: "100.01" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();

    scripted([claimed, { ...writer, rowCount: 0 }]);
    await expect(setSellerCommissionRate(pool, rateChange())).rejects.toBeInstanceOf(
      CommissionError,
    );

    scripted([claimed, writer, { ...seller, rowCount: 0, rows: [] }]);
    await expect(setSellerCommissionRate(pool, rateChange())).rejects.toBeInstanceOf(
      CommissionError,
    );
  });
});

describe("commission payment command", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("pays part of one commission from cash and records no expense", async () => {
    scripted([
      claimed,
      writer,
      account,
      locked,
      insertPayment,
      insertCash,
      audit,
      outbox,
      complete,
    ]);
    const paid = await recordCommissionPayment(pool, payment());
    expect(paid.result).toMatchObject({
      amountMinor: "4000",
      paidAmountMinor: "4000",
      pendingAmountMinor: "6000",
      accountKind: "cash",
      cashMoved: true,
      expenseGenerated: false,
      vatCreditGenerated: false,
    });

    scripted([
      claimed,
      writer,
      { ...account, rows: [{ kind: "bank", currency: "ARS", status: "active" }] },
      locked,
      insertPayment,
      insertCash,
      audit,
      outbox,
      complete,
    ]);
    const bank = await recordCommissionPayment(pool, payment({ amountMinor: "1" }));
    expect(bank.result.accountKind).toBe("bank");
    expect(bank.result.pendingAmountMinor).toBe("9999");
  });

  it("fails closed on the account, the currency, the balance and the actor", async () => {
    await expect(
      recordCommissionPayment(pool, payment({ amountMinor: "0" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      recordCommissionPayment(pool, payment({ paymentDate: "2026-02-31" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      recordCommissionPayment(pool, payment({ currency: "ars" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();

    scripted([
      claimed,
      writer,
      { ...account, rows: [{ kind: "canje", currency: "ARS", status: "active" }] },
    ]);
    await expect(recordCommissionPayment(pool, payment())).rejects.toBeInstanceOf(CommissionError);

    scripted([
      claimed,
      writer,
      { ...account, rows: [{ kind: "cash", currency: "USD", status: "active" }] },
    ]);
    await expect(recordCommissionPayment(pool, payment())).rejects.toBeInstanceOf(CommissionError);

    scripted([claimed, writer, account, { ...locked, rowCount: 0, rows: [] }]);
    await expect(recordCommissionPayment(pool, payment())).rejects.toBeInstanceOf(CommissionError);

    scripted([
      claimed,
      writer,
      account,
      {
        ...locked,
        rows: [
          {
            seller_party_id: sellerPartyId,
            currency: "ARS",
            accrued_amount_minor: "10000",
            paid_amount_minor: "9000",
          },
        ],
      },
    ]);
    await expect(recordCommissionPayment(pool, payment())).rejects.toBeInstanceOf(CommissionError);
  });
});

describe("commission reads", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("lists percents and the accrued, paid and pending amounts", async () => {
    scripted([
      {
        match: "FROM parties.seller",
        rows: [{ seller_party_id: sellerPartyId, display_name: "Ada", commission_rate: "10" }],
      },
    ]);
    await expect(listSellerCommissionRates(pool, workspaceId, sellerPartyId)).resolves.toEqual([
      { sellerPartyId, displayName: "Ada", commissionPercent: "10" },
    ]);

    scripted([
      {
        match: "FROM commissions.sale_commission",
        rows: [
          {
            sale_commission_id: saleCommissionId,
            sale_id: "00000000-0000-4000-8000-000000000030",
            sale_date: "2026-12-01",
            description: "Mesada",
            seller_party_id: sellerPartyId,
            seller_name: "Ada",
            net_amount_minor: "100000",
            commission_percent: "10",
            accrued_amount_minor: "10000",
            paid_amount_minor: "4000",
          },
        ],
      },
    ]);
    const listed = await listSaleCommissions(pool, workspaceId, null);
    expect(listed[0]).toMatchObject({
      accruedAmountMinor: "10000",
      paidAmountMinor: "4000",
      pendingAmountMinor: "6000",
    });

    scripted([
      {
        match: "FROM commissions.sale_commission",
        rows: [
          {
            sale_commission_id: saleCommissionId,
            sale_id: "00000000-0000-4000-8000-000000000030",
            sale_date: "2026-12-01",
            description: "Mesada",
            seller_party_id: sellerPartyId,
            seller_name: "Ada",
            net_amount_minor: "100000",
            commission_percent: null,
            accrued_amount_minor: "10000",
            paid_amount_minor: "0",
          },
        ],
      },
    ]);
    await expect(listSaleCommissions(pool, workspaceId, null)).rejects.toBeInstanceOf(
      CommissionError,
    );
    await expect(listSellerCommissionRates(pool, " ", null)).rejects.toBeInstanceOf(
      CommandInputError,
    );
  });
});

describe("accrual helper", () => {
  it("rejects a percent that cannot be frozen", () => {
    expect(accrueSaleCommission({ net: 100n, commissionPercent: "10" })).toEqual({
      percent: "10",
      amount: 10n,
    });
    expect(() => accrueSaleCommission({ net: 100n, commissionPercent: "no" })).toThrow(
      CommissionError,
    );
  });
});

function rateChange(
  overrides: Partial<SellerCommissionRateChange> = {},
): SellerCommissionRateChange {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "rate-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    sellerPartyId,
    commissionPercent: "10.5",
    ...overrides,
  };
}

function payment(overrides: Partial<CommissionPaymentRecording> = {}): CommissionPaymentRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "pay-1",
    commandId: "00000000-0000-4000-8000-000000000012",
    correlationId: "00000000-0000-4000-8000-000000000013",
    paymentId,
    saleCommissionId,
    financialAccountId: accountId,
    amountMinor: "4000",
    paymentDate: "2026-12-09",
    currency: "ARS",
    ...overrides,
  };
}
