import { readFileSync } from "node:fs";
import type pg from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import {
  confirmExpense,
  ExpenseError,
  ExpenseRuleError,
  type ExpenseConfirmation,
} from "./expense.js";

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
const expenseId = "00000000-0000-4000-8000-000000000070";
const supplierPartyId = "00000000-0000-4000-8000-000000000071";

function confirmation(overrides: Partial<ExpenseConfirmation> = {}): ExpenseConfirmation {
  return {
    workspaceId,
    actorId,
    idempotencyKey: "expense-1",
    commandId: "00000000-0000-4000-8000-000000000010",
    correlationId: "00000000-0000-4000-8000-000000000011",
    expenseId,
    supplierPartyId,
    description: "Alquiler",
    expenseDate: "2026-12-01",
    dueDate: "2026-12-31",
    expectedPaymentDate: "2026-12-20",
    currency: "ARS",
    invoiceKind: "A",
    netAmountMinor: "10",
    vatAmountMinor: "1",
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

describe("expense migration", () => {
  it("forces workspace RLS and keeps the payable snapshot", () => {
    for (const table of ['"expenses"."expense"', '"expenses"."payable"', '"parties"."supplier"']) {
      expect(migration).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`);
    }
    expect(migration).toContain("expense_payment_pending");
    expect(migration).toContain("payable_unpaid");
    expect(migration).not.toContain("USING (true)");
    expect(migration).not.toContain("DROP TABLE");
  });
});

describe("expense input", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("rejects an expense that is not explicit before opening a transaction", async () => {
    const { actorId: _actor, ...withoutActor } = confirmation();
    await expect(confirmExpense(pool, withoutActor)).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      confirmExpense(pool, confirmation({ invoiceKind: "B" as "A" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      confirmExpense(
        pool,
        confirmation({ invoiceKind: "C", totalAmountMinor: "10", vatAmountMinor: "1" }),
      ),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      confirmExpense(pool, confirmation({ netAmountMinor: undefined })),
    ).rejects.toBeInstanceOf(CommandInputError);
    await expect(
      confirmExpense(pool, confirmation({ expenseDate: "2026-02-31" })),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });
});

describe("expense command", () => {
  beforeEach(() => {
    harness.client = null;
  });

  it("stores invoice A net and entered VAT without moving cash", async () => {
    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership" },
      { match: "parties.supplier" },
      { match: "INSERT INTO expenses.expense" },
      { match: "INSERT INTO expenses.payable" },
      { match: "audit.command_audit_event" },
      { match: "system.outbox_message" },
      { match: "UPDATE system.idempotency_record" },
    ]);
    const created = await confirmExpense(pool, confirmation({ category: "Alquiler" }));
    expect(created.result).toMatchObject({
      invoiceKind: "A",
      vatComputable: true,
      netAmountMinor: "10",
      vatAmountMinor: "1",
      totalAmountMinor: "11",
      economicAmountMinor: "10",
      payableOpenAmountMinor: "11",
      paymentState: "pending",
      cashMoved: false,
      category: "Alquiler",
    });
  });

  it("rejects a seller before writing the expense", async () => {
    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership", rowCount: 0 },
    ]);
    await expect(confirmExpense(pool, confirmation())).rejects.toBeInstanceOf(ExpenseError);
  });
  it("records an expense a partner paid out of pocket with no payable and no cash", async () => {
    const partnerPartyId = "00000000-0000-4000-8000-000000000072";
    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership" },
      { match: "parties.supplier" },
      { match: "parties.partner", rows: [{ display_name: "Socio Norte" }] },
      { match: "INSERT INTO expenses.expense" },
      { match: "audit.command_audit_event" },
      { match: "system.outbox_message" },
      { match: "UPDATE system.idempotency_record" },
    ]);
    const created = await confirmExpense(
      pool,
      confirmation({ paidByPartnerPartyId: partnerPartyId }),
    );
    // The script has no INSERT INTO expenses.payable step: a payable would fail the script.
    expect(created.result).toMatchObject({
      paymentState: "paid_by_partner",
      payableId: null,
      payableOpenAmountMinor: "0",
      paidByPartnerId: partnerPartyId,
      paidByPartnerName: "Socio Norte",
      cashMoved: false,
    });
  });

  it("refuses a partner-paid expense in a foreign currency before writing", async () => {
    harness.client = null;
    await expect(
      confirmExpense(
        pool,
        confirmation({
          currency: "USD",
          paidByPartnerPartyId: "00000000-0000-4000-8000-000000000072",
        }),
      ),
    ).rejects.toBeInstanceOf(CommandInputError);
    expect(harness.client).toBeNull();
  });

  it("refuses a partner who is not an active partner", async () => {
    scripted([
      { match: "INSERT INTO system.idempotency_record" },
      { match: "access.membership" },
      { match: "parties.supplier" },
      { match: "parties.partner", rowCount: 0, rows: [] },
    ]);
    await expect(
      confirmExpense(
        pool,
        confirmation({ paidByPartnerPartyId: "00000000-0000-4000-8000-000000000072" }),
      ),
    ).rejects.toBeInstanceOf(ExpenseRuleError);
  });
});
