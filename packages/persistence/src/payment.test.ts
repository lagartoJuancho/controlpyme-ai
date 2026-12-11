import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import { PaymentError, recordPayment, type PaymentRecording } from "./payment.js";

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
  new URL("../migrations/0011_expense_payment.sql", import.meta.url),
  "utf8",
);
const pool = {} as pg.Pool;
const workspaceId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
const paymentId = "00000000-0000-4000-8000-000000000080";
const supplierPartyId = "00000000-0000-4000-8000-000000000071";
const accountId = "00000000-0000-4000-8000-000000000060";
const expenseId = "00000000-0000-4000-8000-000000000070";

function recording(overrides: Partial<PaymentRecording> = {}): PaymentRecording {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "payment-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    paymentId,
    supplierPartyId,
    financialAccountId: accountId,
    amountMinor: "100000",
    paymentDate: "2026-12-09",
    currency: "ARS",
    allocations: [{ expenseId, amountMinor: "40000" }],
    ...overrides,
  };
}

function scripted(steps: { match: string; rowCount?: number | null; rows?: unknown[] }[]) {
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
const membership = { match: "access.membership" };
const supplier = { match: "parties.supplier" };
const cash = {
  match: "treasury.financial_account",
  rows: [{ kind: "cash", currency: "ARS", moves_cash: true, status: "active" }],
};
const expense = {
  match: "expenses.payable",
  rows: [
    {
      supplier_party_id: supplierPartyId,
      currency: "ARS",
      original_amount_minor: "121000",
      paid_amount_minor: "0",
    },
  ],
};
const notPartnerPaid = { match: "paid_by_partner_id", rows: [{ paid_by_partner_id: null }] };
const audit = { match: "audit.command_audit_event" };
const outbox = { match: "system.outbox_message" };
const complete = { match: "UPDATE system.idempotency_record" };

describe("payment migration", () => {
  it("forces workspace RLS and lets one movement be a payment", () => {
    expect(migration).toContain('ALTER TABLE "treasury"."payment" FORCE ROW LEVEL SECURITY;');
    expect(migration).toContain(
      'ALTER TABLE "reconciliation"."payment_expense_allocation" FORCE ROW LEVEL SECURITY;',
    );
    expect(migration).toContain("cash_movement_one_source");
    expect(migration).toContain(`direction" = 'out'`);
    expect(migration).not.toContain("DROP TABLE");
    expect(migration).not.toContain("DROP CONSTRAINT");
  });
});

describe("payment input", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("rejects a payment that is not explicit before opening a transaction", async () => {
    const { actorId: _actor, ...withoutActor } = recording();
    await expect(recordPayment(pool, withoutActor)).rejects.toBeInstanceOf(CommandInputError);
    await expect(recordPayment(pool, recording({ currency: "ars" }))).rejects.toBeInstanceOf(
      CommandInputError,
    );
    await expect(
      recordPayment(pool, recording({ allocations: [{ expenseId, amountMinor: "100001" }] })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });
});

describe("payment command", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("writes one outgoing movement for the full amount", async () => {
    scripted([
      claimed,
      membership,
      supplier,
      cash,
      notPartnerPaid,
      expense,
      { match: "INSERT INTO treasury.payment" },
      { match: "INSERT INTO treasury.cash_movement" },
      { match: "INSERT INTO reconciliation.payment_expense_allocation" },
      audit,
      outbox,
      complete,
    ]);
    const created = await recordPayment(pool, recording());
    expect(created.result).toMatchObject({
      accountKind: "cash",
      cashMoved: true,
      amountMinor: "100000",
      allocatedAmountMinor: "40000",
      unallocatedAmountMinor: "60000",
      allocations: [
        {
          expenseId,
          amountMinor: "40000",
          payableOpenAmountMinor: "81000",
          paymentState: "partial",
        },
      ],
    });
  });

  it("rejects canje before writing a movement", async () => {
    scripted([
      claimed,
      membership,
      supplier,
      {
        ...cash,
        rows: [{ kind: "canje", currency: "ARS", moves_cash: false, status: "active" }],
      },
    ]);
    await expect(recordPayment(pool, recording())).rejects.toBeInstanceOf(PaymentError);
  });

  it("rejects an allocation above the open payable", async () => {
    scripted([
      claimed,
      membership,
      supplier,
      cash,
      notPartnerPaid,
      {
        ...expense,
        rows: [
          {
            supplier_party_id: supplierPartyId,
            currency: "ARS",
            original_amount_minor: "121000",
            paid_amount_minor: "100000",
          },
        ],
      },
    ]);
    await expect(
      recordPayment(pool, recording({ allocations: [{ expenseId, amountMinor: "40000" }] })),
    ).rejects.toBeInstanceOf(PaymentError);
  });

  it("rejects a payment allocated to an expense a partner paid, before any movement", async () => {
    scripted([
      claimed,
      membership,
      supplier,
      cash,
      { match: "paid_by_partner_id", rows: [{ paid_by_partner_id: supplierPartyId }] },
    ]);
    await expect(
      recordPayment(pool, recording({ allocations: [{ expenseId, amountMinor: "40000" }] })),
    ).rejects.toThrow("un gasto pagado por un socio no admite pagos desde caja");
  });
});
