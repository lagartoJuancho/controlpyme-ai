import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandInputError } from "./command-runtime.js";
import {
  MonthEndDashboardReadError,
  monthPeriod,
  readMonthEndDashboard,
} from "./month-end-dashboard.js";

const WORKSPACE = "22222222-2222-4222-8222-222222222222";
const RENT = "88888888-8888-4888-8888-888888888888";
const POWER = "99999999-9999-4999-8999-999999999999";

const harness = vi.hoisted(() => ({
  calls: [] as { text: string; values: readonly unknown[] }[],
  scalar: null as Record<string, string> | null,
  templates: [] as Record<string, string | null>[],
}));

vi.mock("./tenant-db-context.js", () => ({
  withTenantDbContext: async (
    _pool: unknown,
    _options: unknown,
    fn: (client: unknown) => Promise<unknown>,
  ) =>
    fn({
      query: async (text: string, values: readonly unknown[] = []) => {
        harness.calls.push({ text, values });
        if (text.includes("recurring_expense_template")) {
          return { rowCount: harness.templates.length, rows: harness.templates };
        }
        return harness.scalar === null
          ? { rowCount: 0, rows: [] }
          : { rowCount: 1, rows: [harness.scalar] };
      },
    }),
}));

function scalar(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    sales_invoiced: "100000",
    sales_pending_invoice: "50000",
    sales_no_invoice: "20000",
    expenses_fixed: "30000",
    expenses_variable: "10000",
    expenses_partner_paid: "4000",
    commissions_accrued: "17000",
    commissions_pending: "12000",
    vat_debit: "21000",
    vat_credit: "2100",
    liquid_cash: "500000",
    partner_advanced: "9680",
    partner_reimbursed: "4840",
    checks_amount: "80000",
    checks_count: "2",
    ...overrides,
  };
}

async function read(asOf = "2026-12-12", year = 2026, month = 11) {
  return readMonthEndDashboard({} as never, { workspaceId: WORKSPACE, year, month, asOf });
}

describe("month-end dashboard", () => {
  beforeEach(() => {
    harness.calls = [];
    harness.scalar = scalar();
    harness.templates = [
      { template_id: RENT, name: "Alquiler", expected_amount_minor: "15000" },
      { template_id: POWER, name: "Luz", expected_amount_minor: null },
    ];
  });

  it("bounds the month and reads stocks at the earlier of month end and today", () => {
    expect(monthPeriod(2026, 11, "2026-12-12")).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
      cutoff: "2026-11-30",
    });
    expect(monthPeriod(2026, 12, "2026-12-12")).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
      cutoff: "2026-12-12",
    });
    expect(monthPeriod(2028, 2, "2028-03-01").to).toBe("2028-02-29");
    expect(() => monthPeriod(2027, 1, "2026-12-12")).toThrow(CommandInputError);
    expect(() => monthPeriod(2026, 13, "2026-12-12")).toThrow(CommandInputError);
    expect(() => monthPeriod(2026.5, 1, "2026-12-12")).toThrow(CommandInputError);
  });

  it("computes net profit with every billing status and partner-paid expenses", async () => {
    const dashboard = await read();
    expect(dashboard.profitability).toEqual({
      basis: "net",
      sales: {
        invoicedAmountMinor: "100000",
        pendingInvoiceAmountMinor: "50000",
        noInvoiceAmountMinor: "20000",
        totalAmountMinor: "170000",
      },
      fixedExpensesAmountMinor: "30000",
      variableExpensesAmountMinor: "10000",
      partnerPaidExpensesAmountMinor: "4000",
      commissionsAmountMinor: "17000",
      // 170000 - 30000 - 10000 - 17000
      netProfitAmountMinor: "113000",
    });
    expect(harness.calls[0]?.values).toEqual([WORKSPACE, "2026-11-01", "2026-11-30", "2026-11-30"]);
    expect(harness.calls[1]?.values).toEqual([WORKSPACE, "2026-11-01", "2026-11-30"]);
  });

  it("subtracts debts, pending fixed costs, payable VAT and commissions from liquid cash", async () => {
    const dashboard = await read();
    expect(dashboard.missingFixedExpenses).toEqual({
      count: 2,
      expectedAmountMinor: "15000",
      withoutAmountCount: 1,
      items: [
        { templateId: RENT, name: "Alquiler", expectedAmountMinor: "15000" },
        { templateId: POWER, name: "Luz", expectedAmountMinor: null },
      ],
    });
    expect(dashboard.availableForWithdrawals).toEqual({
      liquidCashAmountMinor: "500000",
      partnerDebtAmountMinor: "4840",
      pendingFixedExpensesAmountMinor: "15000",
      pendingFixedWithoutAmountCount: 1,
      estimatedVat: {
        basis: "invoiced_sales",
        debitAmountMinor: "21000",
        creditAmountMinor: "2100",
        netAmountMinor: "18900",
        payableAmountMinor: "18900",
      },
      pendingCommissionsAmountMinor: "12000",
      // 500000 - 4840 - 15000 - 18900 - 12000
      availableAmountMinor: "449260",
    });
    expect(dashboard.checksReceivable).toEqual({ amountMinor: "80000", count: 2 });
  });

  it("never subtracts a VAT credit balance and can go below zero", async () => {
    harness.scalar = scalar({ vat_debit: "1000", vat_credit: "5000", liquid_cash: "10000" });
    harness.templates = [];
    const dashboard = await read();
    expect(dashboard.availableForWithdrawals.estimatedVat).toMatchObject({
      netAmountMinor: "-4000",
      payableAmountMinor: "0",
    });
    // 10000 - 4840 - 0 - 0 - 12000
    expect(dashboard.availableForWithdrawals.availableAmountMinor).toBe("-6840");
    expect(dashboard.missingFixedExpenses.count).toBe(0);
  });

  it("refuses unreadable figures", async () => {
    harness.scalar = scalar({ sales_invoiced: "-1" });
    await expect(read()).rejects.toBeInstanceOf(MonthEndDashboardReadError);
    harness.scalar = null;
    await expect(read()).rejects.toBeInstanceOf(MonthEndDashboardReadError);
    await expect(read("2026-02-31")).rejects.toBeInstanceOf(CommandInputError);
  });
});
